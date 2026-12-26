-- 무통장입금 자동 확인 (applied as migrations "bank_auto_confirm" and
-- "bank_deposit_amount_mismatch").
--
-- The owner's Android phone forwards 케이뱅크 app notifications to the
-- bank-deposit Edge Function, which parses them and calls ingest_bank_deposit().
-- A deposit is credited only when the amount AND the server-issued depositor code
-- ("박찬철27") match exactly one pending request. A bare name ("박찬철") is only
-- pointed out to the owner: the name is typed by the member, so it must never be
-- enough on its own. Everything else is recorded and e-mailed, and the owner
-- confirms by hand as before. Auto-crediting is OFF until a real deposit has
-- matched once (admin_set_bank_auto enforces it). See docs/BANK_AUTO_CONFIRM.md.

-- One row of settings.
create table if not exists public.bank_auto_settings (
  id           boolean primary key default true check (id),
  auto_confirm boolean not null default false,
  max_amount   bigint  not null default 1100000 check (max_amount between 1100 and 11000000),
  last_seen_at timestamptz
);
insert into public.bank_auto_settings (id) values (true) on conflict (id) do nothing;

-- Deposit notifications. `raw` (names, balance) is cleared after 30 days.
create table if not exists public.bank_deposits (
  id                uuid primary key default gen_random_uuid(),
  received_at       timestamptz not null default now(),
  amount            bigint,
  raw               text,
  raw_hash          text not null,
  status            text not null check (status in ('credited', 'would_match', 'unmatched', 'unclear')),
  reason            text,
  charge_request_id uuid references public.charge_requests (id) on delete set null
);
create index if not exists bank_deposits_received_idx on public.bank_deposits (received_at desc);
create index if not exists bank_deposits_hash_idx on public.bank_deposits (raw_hash, received_at desc);

alter table public.bank_auto_settings enable row level security;
alter table public.bank_deposits enable row level security;
revoke all on public.bank_auto_settings, public.bank_deposits from anon, authenticated;

-- Shared token the phone sends. Lives in Vault; admins read it in 관리자 → 충전·입금.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'bank_notify_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'bank_notify_token',
                                'Token for the bank-deposit notification webhook');
  end if;
end $$;

-- Short name that survives a bank's "받는 통장 표시" limit.
--   "🐏🐏  모란 대가 참치  박찬철" → 박찬철 · "대가 참치" → 대가참치
create or replace function public.deposit_name_base(p text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v_words text := btrim(regexp_replace(coalesce(p, ''), '[^가-힣A-Za-z0-9]+', ' ', 'g'));
  v_all   text := regexp_replace(replace(v_words, ' ', ''), '[0-9]+$', '');
  v_last  text := regexp_replace(regexp_replace(v_words, '^.* ', ''), '[0-9]+$', '');
begin
  if v_all = '' then return '입금'; end if;
  if char_length(v_all) <= 5 then return v_all; end if;
  if v_last ~ '^[가-힣]{2,4}$' then return v_last; end if;
  return left(v_all, 5);
end $$;

-- request_bank_charge: same as before, except the stored depositor is the short
-- name plus two digits ("박찬철27"), unique among pending requests.
create or replace function public.request_bank_charge(
  p_amount bigint, p_depositor text, p_receipt_type text default 'none', p_receipt_info jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_dep text := btrim(coalesce(p_depositor, ''));
  v_info jsonb := coalesce(p_receipt_info, '{}'::jsonb);
  v_vat boolean := now() >= timestamptz '2026-11-06 00:00:00+09';
  v_id uuid;
  v_base text;
  v_code int;
  k text;
begin
  if v_uid is null then raise exception 'login_required'; end if;
  if p_amount is null or p_amount < 1000 or p_amount > 11000000 then raise exception 'invalid_amount'; end if;
  if char_length(v_dep) < 1 or char_length(v_dep) > 30 then raise exception 'invalid_depositor'; end if;
  if p_receipt_type not in ('none', 'cash_receipt', 'tax_invoice') then raise exception 'invalid_receipt_type'; end if;
  if p_receipt_type = 'cash_receipt' and coalesce(btrim(v_info->>'number'), '') = '' then
    raise exception 'receipt_number_required';
  end if;
  if p_receipt_type = 'tax_invoice' then
    foreach k in array array['company', 'bizNo', 'ceo', 'address', 'bizType', 'bizItem', 'email', 'managerName', 'managerPhone'] loop
      if coalesce(btrim(v_info->>k), '') = '' then raise exception 'tax_invoice_info_required'; end if;
    end loop;
  end if;
  if length(v_info::text) > 2000 then raise exception 'receipt_info_too_long'; end if;
  if (select count(*) from public.charge_requests where user_id = v_uid and status = 'pending') >= 3 then
    raise exception 'too_many_pending';
  end if;

  v_base := public.deposit_name_base(v_dep);
  perform pg_advisory_xact_lock(hashtextextended('deposit_code:' || lower(v_base), 0));
  select n into v_code
    from generate_series(10, 999) n
   where not exists (select 1 from public.charge_requests c
                      where c.status = 'pending' and lower(c.depositor) = lower(v_base || n))
   order by (n > 99), random()
   limit 1;

  insert into public.charge_requests (user_id, amount, cash_amount, depositor, receipt_type, receipt_info)
  values (v_uid, p_amount, case when v_vat then (p_amount * 10) / 11 else p_amount end,
          v_base || coalesce(v_code::text, ''), p_receipt_type,
          case when p_receipt_type = 'none' then '{}'::jsonb else v_info end)
  returning id into v_id;
  return v_id;
end $$;

-- Called only by the bank-deposit Edge Function (service_role).
-- p_kind: 'deposit' | 'unclear' (money text we could not read) | 'ignore'.
-- p_tokens: the words of the notification, for matching the depositor name.
create or replace function public.ingest_bank_deposit(
  p_token text, p_kind text, p_amount bigint, p_tokens text[], p_raw text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg      public.bank_auto_settings%rowtype;
  r        public.charge_requests%rowtype;
  v_token  text;
  v_hash   text := md5(coalesce(p_raw, ''));
  v_words  text[] := array(select lower(t) from unnest(coalesce(p_tokens, '{}')) t);
  v_ids    uuid[];
  v_repeat boolean;
  v_name_only boolean := false;
  v_wrong_amount boolean := false;
  v_status text;
  v_reason text;
begin
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'bank_notify_token' limit 1;
  if v_token is null or p_token is null or md5(p_token) <> md5(v_token) then
    raise exception 'bad_token' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('bank_deposits', 0));
  update public.bank_auto_settings set last_seen_at = now() where id returning * into cfg;
  update public.bank_deposits set raw = null where raw is not null and received_at < now() - interval '30 days';

  if p_kind not in ('deposit', 'unclear') then return jsonb_build_object('status', 'ignored'); end if;
  -- The phone can fire twice for one notification (update / group summary).
  if exists (select 1 from public.bank_deposits where raw_hash = v_hash and received_at > now() - interval '10 minutes') then
    return jsonb_build_object('status', 'duplicate');
  end if;
  v_repeat := exists (select 1 from public.bank_deposits where raw_hash = v_hash and received_at > now() - interval '24 hours');

  if p_kind = 'unclear' or p_amount is null or p_amount <= 0 then
    insert into public.bank_deposits (amount, raw, raw_hash, status, reason)
    values (p_amount, left(p_raw, 500), v_hash, 'unclear', 'format');
    return jsonb_build_object('status', 'unclear');
  end if;

  -- 1) the exact code ("박찬철27") may be credited.
  select array_agg(id) into v_ids from public.charge_requests
   where status = 'pending' and amount = p_amount and created_at > now() - interval '14 days'
     and depositor ~ '[0-9]{2,3}$' and lower(depositor) = any (v_words);
  -- 2) the bare name only suggests a request to the owner.
  if v_ids is null then
    select array_agg(id) into v_ids from public.charge_requests
     where status = 'pending' and amount = p_amount and created_at > now() - interval '14 days'
       and public.deposit_name_base(depositor) <> '입금'
       and lower(public.deposit_name_base(depositor)) = any (v_words);
    v_name_only := v_ids is not null;
  end if;
  -- 3) right code, wrong amount (usually the VAT left out): name the request.
  if v_ids is null then
    select array_agg(id) into v_ids from public.charge_requests
     where status = 'pending' and created_at > now() - interval '14 days'
       and depositor ~ '[0-9]{2,3}$' and lower(depositor) = any (v_words);
    v_wrong_amount := v_ids is not null;
  end if;

  if coalesce(array_length(v_ids, 1), 0) = 1 then
    select * into r from public.charge_requests where id = v_ids[1] for update;
    if r.status <> 'pending' then
      v_status := 'unmatched'; v_reason := 'no_request';
    elsif v_wrong_amount then
      v_status := 'unmatched'; v_reason := 'amount_mismatch';
    elsif v_name_only then
      v_status := 'would_match'; v_reason := 'name_only';
    elsif not cfg.auto_confirm then
      v_status := 'would_match'; v_reason := 'auto_off';
    elsif p_amount > cfg.max_amount then
      v_status := 'would_match'; v_reason := 'over_limit';
    elsif v_repeat then
      v_status := 'would_match'; v_reason := 'repeat';
    else
      perform public.charge_cash(coalesce(r.cash_amount, (r.amount * 10) / 11),
                                 '무통장입금 충전 (' || r.depositor || ')', r.user_id);
      update public.charge_requests
         set status = 'confirmed', processed_at = now(), admin_memo = '입금 알림으로 자동 확인'
       where id = r.id;
      v_status := 'credited';
    end if;
  else
    v_status := 'unmatched';
    v_reason := case
      when coalesce(array_length(v_ids, 1), 0) > 1 then 'ambiguous'
      when exists (select 1 from public.charge_requests
                    where status = 'pending' and amount = p_amount and created_at > now() - interval '14 days') then 'name_mismatch'
      else 'no_request' end;
  end if;

  insert into public.bank_deposits (amount, raw, raw_hash, status, reason, charge_request_id)
  values (p_amount, left(p_raw, 500), v_hash, v_status, v_reason, r.id);

  return jsonb_build_object('status', v_status, 'reason', v_reason, 'amount', p_amount,
                            'depositor', r.depositor, 'cashAmount', r.cash_amount, 'requestAmount', r.amount,
                            'email', (select email from auth.users where id = r.user_id));
end $$;

-- ---- admin --------------------------------------------------------------
create or replace function public.admin_bank_auto()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return (
    select jsonb_build_object(
      'autoConfirm', s.auto_confirm,
      'maxAmount', s.max_amount,
      'lastSeenAt', s.last_seen_at,
      'token', (select decrypted_secret from vault.decrypted_secrets where name = 'bank_notify_token' limit 1),
      'tested', exists (select 1 from public.bank_deposits where status = 'credited' or reason in ('auto_off', 'over_limit', 'repeat')),
      'deposits', coalesce((
        select jsonb_agg(d order by d."receivedAt" desc) from (
          select b.id, b.received_at as "receivedAt", b.amount, b.raw, b.status, b.reason,
                 c.depositor, c.status as "requestStatus", c.amount as "requestAmount"
            from public.bank_deposits b
            left join public.charge_requests c on c.id = b.charge_request_id
           order by b.received_at desc limit 20) d), '[]'::jsonb))
    from public.bank_auto_settings s where s.id);
end $$;

create or replace function public.admin_set_bank_auto(p_auto boolean, p_max bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_max is null or p_max < 1100 or p_max > 11000000 then raise exception 'invalid_max'; end if;
  -- The real notification wording must have been read correctly at least once.
  if p_auto and not exists (select 1 from public.bank_deposits where status = 'credited' or reason in ('auto_off', 'over_limit', 'repeat')) then
    raise exception 'test_first';
  end if;
  update public.bank_auto_settings set auto_confirm = coalesce(p_auto, false), max_amount = p_max where id;
end $$;

create or replace function public.admin_rotate_bank_token()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  perform vault.update_secret((select id from vault.secrets where name = 'bank_notify_token'),
                              encode(extensions.gen_random_bytes(24), 'hex'));
end $$;

revoke all on function public.deposit_name_base(text) from public, anon, authenticated;
revoke all on function public.ingest_bank_deposit(text, text, bigint, text[], text) from public, anon, authenticated;
revoke all on function public.admin_bank_auto() from public, anon;
revoke all on function public.admin_set_bank_auto(boolean, bigint) from public, anon;
revoke all on function public.admin_rotate_bank_token() from public, anon;
grant execute on function public.ingest_bank_deposit(text, text, bigint, text[], text) to service_role;
grant execute on function public.admin_bank_auto() to authenticated;
grant execute on function public.admin_set_bank_auto(boolean, bigint) to authenticated;
grant execute on function public.admin_rotate_bank_token() to authenticated;
