-- 회원 탈퇴 처리 (관리자 → 회원 → 더보기 → 탈퇴 처리). Applied as migration "member_withdrawal".
--
-- Deleting the auth.users row would cascade into orders, charges and the cash
-- ledger, which must be kept for 5 years (전자상거래법, 국세기본법). So the row
-- stays as an empty shell: no email, no sign-in, no profile. What the law makes
-- us keep about a person (입금자명, 증빙 발행 정보, 문의 기록) moves out of the
-- everyday tables into ark_ops.withdrawals, reachable only through
-- admin_withdrawals(). What members are told: /account-deletion/.
-- A daily job erases the rest when the retention period ends.
-- Run after member_operations.sql, referrals.sql, bank_auto_confirm.sql, order_files.sql.
begin;
set local lock_timeout = '5s';

create table ark_ops.withdrawals (
  user_id      uuid primary key,            -- no FK: purge_withdrawals() erases both
  withdrawn_at timestamptz not null default now(),
  withdrawn_by uuid,
  paid_cash    bigint not null default 0 check (paid_cash >= 0),
  bonus_cash   bigint not null default 0 check (bonus_cash >= 0),
  refund_krw   bigint not null default 0 check (refund_krw >= 0),
  waived       boolean not null default false,
  retain_until date not null,
  request_ids  uuid[] not null default '{}', -- 탈퇴 신청 문의: contact stays 30 days to report back
  archive      jsonb not null default '{}'   -- { charges: [...], inquiries: [...] }
);
alter table ark_ops.withdrawals enable row level security;
revoke all on ark_ops.withdrawals from public, anon, authenticated;

-- A session opened before the withdrawal can live up to an hour, and a late
-- order cancel would refund into a dead wallet. Neither may add records.
create function ark_ops.block_withdrawn() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from ark_ops.withdrawals where user_id = new.user_id) then
    raise exception '탈퇴 처리한 회원이에요.';
  end if;
  return new;
end $$;
revoke all on function ark_ops.block_withdrawn() from public, anon, authenticated;
create trigger ark_block_withdrawn before insert on public.cash_transactions for each row execute function ark_ops.block_withdrawn();
create trigger ark_block_withdrawn before insert on public.orders            for each row execute function ark_ops.block_withdrawn();
create trigger ark_block_withdrawn before insert on public.charge_requests   for each row execute function ark_ops.block_withdrawn();
create trigger ark_block_withdrawn before insert on public.deliverables      for each row execute function ark_ops.block_withdrawn();
create trigger ark_block_withdrawn before insert on public.consent_logs      for each row execute function ark_ops.block_withdrawn();

create function ark_ops.phone_key(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^82', '0')
$$;

-- 탈퇴 신청 문의 of this member: sent while signed in, or naming their email / phone.
create function ark_ops.withdrawal_requests(p_user uuid) returns setof public.inquiries
language sql stable security definer set search_path = '' as $$
  select i.*
    from public.inquiries i
    join auth.users u on u.id = p_user
    cross join lateral (select ark_ops.phone_key(coalesce(
        nullif(u.raw_user_meta_data -> 'profile' ->> 'phone', ''),
        u.raw_user_meta_data ->> 'phone_number',
        u.raw_user_meta_data -> 'custom_claims' ->> 'phone_number', u.phone)) as phone) k
   where i.topic = '회원 탈퇴 신청'
     and (i.user_id = p_user
       or lower(u.email) = any (regexp_split_to_array(lower(concat_ws(' ', i.message, i.contact, i.email)), '[\s,]+'))
       or (length(k.phone) >= 10 and k.phone in (
             select ark_ops.phone_key(l) from regexp_split_to_table(concat_ws(E'\n', i.message, i.contact), E'\n') l)))
$$;

-- What a withdrawal involves, and what has to be settled first.
create function ark_ops.withdrawal_state(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u auth.users%rowtype; v_wallet bigint; v_bonus bigint; v_block text[] := '{}'; n int;
begin
  select * into u from auth.users where id = p_user and deleted_at is null;
  if not found then raise exception '이미 탈퇴 처리했거나 없는 회원이에요.'; end if;

  select coalesce((select balance_after from public.cash_transactions
                    where user_id = p_user order by created_at desc, id limit 1), 0) into v_wallet;
  select coalesce(sum(remaining), 0) into v_bonus from ark_ops.bonus_lots where user_id = p_user;

  if exists (select from public.admin_users where email = lower(u.email)) then
    v_block := v_block || '관리자로 지정된 회원이에요. 관리자 권한을 먼저 해제하세요.'::text;
  end if;
  select count(*) into n from public.orders where user_id = p_user and status in ('received', 'in_progress');
  if n > 0 then v_block := v_block || format('진행 중인 주문이 %s건 있어요. 주문 탭에서 완료하거나 취소하세요.', n); end if;
  select count(*) into n from public.charge_requests where user_id = p_user and status = 'pending';
  if n > 0 then v_block := v_block || format('입금 확인을 기다리는 충전 신청이 %s건 있어요. 충전·입금 탭에서 확인하거나 취소하세요.', n); end if;
  select count(*) into n from public.charge_requests
   where user_id = p_user and status = 'confirmed' and receipt_type <> 'none' and not receipt_issued;
  if n > 0 then v_block := v_block || format('아직 발행하지 않은 현금영수증·세금계산서가 %s건 있어요. 발행한 뒤 발행 완료로 표시하세요.', n); end if;
  if v_wallet < v_bonus or v_wallet <> (select coalesce(sum(amount), 0) from public.cash_transactions where user_id = p_user) then
    v_block := v_block || '캐시 잔액 기록이 맞지 않아 확인이 필요해요.'::text;
  end if;

  return jsonb_build_object(
    'email', coalesce(u.email, ''),
    'paidCash', greatest(v_wallet - v_bonus, 0),
    'bonusCash', v_bonus,
    'orders', (select count(*) from public.orders where user_id = p_user),
    'charges', (select count(*) from public.charge_requests where user_id = p_user and status = 'confirmed'),
    'files', (select count(*) from storage.objects where bucket_id = 'order-files' and name like p_user::text || '/%'),
    'blockers', to_jsonb(v_block),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('code', r.code, 'name', r.name, 'contact', r.contact,
                                                             'createdAt', r.created_at) order by r.created_at desc)
                            from ark_ops.withdrawal_requests(p_user) r), '[]'::jsonb));
end $$;

create function public.admin_withdrawal_preview(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return ark_ops.withdrawal_state(p_user);
end $$;

-- One transaction: either everything below happens or nothing does. Returns the
-- member's uploaded files; the admin page deletes those through the Storage API
-- (SQL may not), and admin_withdrawals() keeps listing any that are left.
create function public.admin_withdraw_member(p_user uuid, p_email text, p_refund_krw bigint default 0, p_waived boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st jsonb; v_paid bigint; v_bonus bigint; v_refund bigint := coalesce(p_refund_krw, 0);
  v_latest timestamptz; v_last timestamptz; v_requests uuid[]; v_archive jsonb;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  -- Same per-wallet lock as place_order and the charge functions.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  perform 1 from auth.users where id = p_user for update;
  st := ark_ops.withdrawal_state(p_user);
  if lower(btrim(coalesce(p_email, ''))) <> lower(st ->> 'email') then
    raise exception '회원 정보가 바뀌었어요. 새로고침한 뒤 다시 시도하세요.';
  end if;
  if jsonb_array_length(st -> 'blockers') > 0 then raise exception '%', st -> 'blockers' ->> 0; end if;

  -- 약관 제8조: paid cash goes back with its VAT, minus at most 10% cost. Bonus cash is not refunded.
  v_paid := (st ->> 'paidCash')::bigint;
  v_bonus := (st ->> 'bonusCash')::bigint;
  if v_paid = 0 or p_waived then
    if v_refund <> 0 then raise exception '환불할 유상 캐시가 없거나 환불을 받지 않기로 한 회원이에요.'; end if;
  elsif v_refund < floor(v_paid * 0.9) or v_refund > ceil(v_paid * 1.1) then
    raise exception '환불 금액을 확인하세요. %원에서 %원 사이여야 해요.',
      to_char(floor(v_paid * 0.9), 'FM999,999,999'), to_char(ceil(v_paid * 1.1), 'FM999,999,999');
  end if;

  if v_paid + v_bonus > 0 then
    select max(created_at) into v_latest from public.cash_transactions where user_id = p_user;
    insert into public.cash_transactions (user_id, type, amount, balance_after, memo, created_at)
    values (p_user, 'expire', -(v_paid + v_bonus), 0,
            '회원 탈퇴 정산 · 유상 ' || v_paid || '캐시(환불 ' || v_refund || '원) · 보너스 ' || v_bonus || '캐시',
            greatest(clock_timestamp(), v_latest + interval '1 microsecond'));
    update ark_ops.bonus_lots set remaining = 0 where user_id = p_user and remaining > 0;
  end if;

  select coalesce(array_agg(r.id), '{}') into v_requests from ark_ops.withdrawal_requests(p_user) r;
  v_archive := jsonb_build_object(
    'charges', coalesce((select jsonb_agg(jsonb_build_object(
        'createdAt', c.created_at, 'amount', c.amount, 'depositor', c.depositor,
        'receiptType', c.receipt_type, 'receiptInfo', c.receipt_info, 'memo', c.admin_memo) order by c.created_at)
      from public.charge_requests c where c.user_id = p_user and c.status = 'confirmed'), '[]'::jsonb),
    'inquiries', coalesce((select jsonb_agg(jsonb_build_object(
        'createdAt', i.created_at, 'code', i.code, 'topic', i.topic, 'name', i.name,
        'contact', i.contact, 'message', i.message) order by i.created_at)
      from public.inquiries i where i.user_id = p_user and i.id <> all (v_requests)
        and i.created_at > now() - interval '3 years'), '[]'::jsonb));

  select max(t) into v_last from (
    select max(created_at) t from public.orders where user_id = p_user
    union all select max(coalesce(processed_at, created_at)) from public.charge_requests where user_id = p_user and status = 'confirmed'
    union all select max(created_at) from public.cash_transactions where user_id = p_user and type in ('charge', 'use', 'refund')
    union all select max(created_at) from public.payment_events where user_id = p_user
    union all select now() where v_paid > 0) x;

  -- Everyday tables keep dates and amounts only.
  update public.charge_requests set depositor = '탈퇴회원', receipt_info = '{}'::jsonb, admin_memo = null where user_id = p_user;
  update public.cash_transactions set memo = case type when 'charge' then '충전' else '보너스 캐시' end
   where user_id = p_user and type in ('charge', 'bonus');
  update public.bank_deposits set raw = null
   where charge_request_id in (select id from public.charge_requests where user_id = p_user);
  delete from vault.secrets where id in (select secret_id from public.order_secrets where user_id = p_user);
  delete from public.order_secrets where user_id = p_user;
  update public.orders set request = null, attachments = '[]'::jsonb where user_id = p_user;
  delete from public.deliverables where user_id = p_user;
  delete from public.consent_logs where user_id = p_user;
  delete from public.inquiries where user_id = p_user and id <> all (v_requests);
  delete from ark_ops.member_notice where user_id = p_user;
  delete from ark_ops.invite_codes where owner_id = p_user;
  update ark_ops.referrals set referrer_id = null where referrer_id = p_user;

  -- Sign-in: gone. The email and social account can join again as a new member.
  delete from auth.identities where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  delete from auth.refresh_tokens where user_id = p_user::text;
  delete from auth.one_time_tokens where user_id = p_user;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.flow_state where user_id = p_user;
  update auth.users set
    email = null, email_confirmed_at = null, encrypted_password = null, phone = null, phone_confirmed_at = null,
    raw_user_meta_data = '{}'::jsonb, raw_app_meta_data = '{}'::jsonb, last_sign_in_at = null, invited_at = null,
    -- The auth server reads these as text and fails on null.
    confirmation_token = '', recovery_token = '', email_change = '', email_change_token_new = '',
    email_change_token_current = '', phone_change = '', phone_change_token = '', reauthentication_token = '',
    banned_until = now() + interval '100 years', deleted_at = now(), updated_at = now()
  where id = p_user;

  insert into ark_ops.withdrawals (user_id, withdrawn_by, paid_cash, bonus_cash, refund_krw, waived, retain_until, request_ids, archive)
  values (p_user, auth.uid(), v_paid, v_bonus, v_refund, v_paid > 0 and coalesce(p_waived, false),
          greatest((v_last at time zone 'Asia/Seoul')::date + interval '5 years', v_today + interval '30 days')::date,
          v_requests, v_archive);

  return jsonb_build_object('files', coalesce((select jsonb_agg(o.name) from storage.objects o
    where o.bucket_id = 'order-files' and o.name like p_user::text || '/%'), '[]'::jsonb));
end $$;

-- 탈퇴한 회원 기록 (관리자 → 회원 맨 아래).
create function public.admin_withdrawals() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', w.user_id, 'withdrawnAt', w.withdrawn_at, 'retainUntil', w.retain_until,
      'paidCash', w.paid_cash, 'bonusCash', w.bonus_cash, 'refundKrw', w.refund_krw, 'waived', w.waived,
      'orders', (select count(*) from public.orders o where o.user_id = w.user_id),
      'charges', w.archive -> 'charges', 'inquiries', w.archive -> 'inquiries',
      'files', coalesce((select jsonb_agg(o.name) from storage.objects o
                          where o.bucket_id = 'order-files' and o.name like w.user_id::text || '/%'), '[]'::jsonb)
    ) order by w.withdrawn_at desc) from ark_ops.withdrawals w), '[]'::jsonb);
end $$;

revoke all on function ark_ops.phone_key(text), ark_ops.withdrawal_requests(uuid), ark_ops.withdrawal_state(uuid) from public, anon, authenticated;
revoke all on function public.admin_withdrawal_preview(uuid), public.admin_withdraw_member(uuid, text, bigint, boolean), public.admin_withdrawals() from public, anon;
grant execute on function public.admin_withdrawal_preview(uuid), public.admin_withdraw_member(uuid, text, bigint, boolean), public.admin_withdrawals() to authenticated;

-- Admins may delete order files, but only those of withdrawn members.
create function public.is_withdrawn_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() and exists (select from ark_ops.withdrawals where user_id::text = split_part(p_name, '/', 1))
$$;
revoke all on function public.is_withdrawn_file(text) from public, anon;
grant execute on function public.is_withdrawn_file(text) to authenticated;
create policy "order files: admin delete after withdrawal" on storage.objects for delete to authenticated
  using (bucket_id = 'order-files' and public.is_withdrawn_file(name));

-- Daily: contacts on 탈퇴 신청 after 30 days, 문의 기록 after 3 years, and the
-- empty shell with its orders, charges and ledger once retain_until has passed.
create function ark_ops.purge_withdrawals() returns void
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date; w record;
begin
  delete from public.inquiries i using ark_ops.withdrawals d
   where i.id = any (d.request_ids) and d.withdrawn_at < now() - interval '30 days';
  update ark_ops.withdrawals set request_ids = '{}' where request_ids <> '{}' and withdrawn_at < now() - interval '30 days';
  update ark_ops.withdrawals set archive = jsonb_set(archive, '{inquiries}', coalesce((
      select jsonb_agg(i) from jsonb_array_elements(archive -> 'inquiries') i
       where (i ->> 'createdAt')::timestamptz > now() - interval '3 years'), '[]'::jsonb))
   where jsonb_array_length(coalesce(archive -> 'inquiries', '[]'::jsonb)) > 0;
  for w in select user_id from ark_ops.withdrawals d where d.retain_until < v_today
      and not exists (select from storage.objects o where o.bucket_id = 'order-files' and o.name like d.user_id::text || '/%')
  loop
    -- Only a shell this file emptied; the cascade removes its remaining records.
    delete from auth.users where id = w.user_id and deleted_at is not null and email is null;
    delete from ark_ops.withdrawals where user_id = w.user_id;
  end loop;
end $$;
revoke all on function ark_ops.purge_withdrawals() from public, anon, authenticated;
select cron.schedule('ark-withdrawal-purge', '20 18 * * *', 'select ark_ops.purge_withdrawals()');

-- Withdrawn members leave the member list and counts (orders and sales stay).
do $$
declare f text; g text;
begin
  f := pg_get_functiondef('public.admin_overview()'::regprocedure);
  g := replace(f, '(select count(*) from auth.users)', '(select count(*) from auth.users where deleted_at is null)');
  g := replace(g, ') c on true', ') c on true where u.deleted_at is null');
  if g = f or position('c on true where u.deleted_at is null' in g) = 0 or position('auth.users where deleted_at is null' in g) = 0 then
    raise exception 'admin_overview() changed; patch it by hand'; end if;
  execute g;
  f := pg_get_functiondef('public.admin_dashboard()'::regprocedure);
  g := replace(f, '''membersTotal'', (select count(*) from auth.users)', '''membersTotal'', (select count(*) from auth.users where deleted_at is null)');
  if g = f then raise exception 'admin_dashboard() changed; patch it by hand'; end if;
  execute g;
end $$;
commit;
