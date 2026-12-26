-- Apply once, after member_operations.sql. Default OFF until reviewed.
begin;
set local lock_timeout='5s';
do $$ begin
  if not exists(select 1 from pg_trigger where tgrelid='public.cash_transactions'::regclass
    and tgname='ark_cash_record' and tgenabled in ('O','A')) then
    raise exception 'Install and verify member_operations.sql first';
  end if;
end $$;

create table ark_ops.referral_program (
  singleton boolean primary key default true check(singleton),
  live_from timestamptz,
  enabled boolean not null default false,
  check(not enabled or live_from is not null)
);
insert into ark_ops.referral_program default values;
create table ark_ops.invite_codes (
  owner_id uuid primary key references auth.users on delete cascade,
  code text not null unique check(code ~ '^[0-9A-F]{10}$'),
  created_at timestamptz not null default clock_timestamp()
);
create table ark_ops.referrals (
  member_id uuid primary key references auth.users on delete cascade,
  referrer_id uuid references auth.users on delete set null,
  joined_at timestamptz not null default clock_timestamp(),
  first_order uuid unique,
  debit uuid unique,
  paid bigint check(paid>=0),
  closed_at timestamptz,
  reward_tx uuid unique,
  reversed_at timestamptz,
  review_cash bigint not null default 0 check(review_cash>=0),
  check(member_id<>referrer_id)
);
create index referrals_by_owner on ark_ops.referrals(referrer_id);
alter table ark_ops.referral_program enable row level security;
alter table ark_ops.invite_codes enable row level security;
alter table ark_ops.referrals enable row level security;
revoke all on ark_ops.referral_program,ark_ops.invite_codes,ark_ops.referrals from public,anon,authenticated;

-- Only the first verified signup consent can consume an invitation. Do not store
-- codes on the user's permanent consent history or expose referral identities.
alter table public.consent_logs add column signup_invite text check(signup_invite is null or signup_invite ~ '^[A-F0-9]{10}$');

create function public.referral_available(p_code text default null) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select from ark_ops.referral_program where enabled and live_from<=now())
     and (p_code is null or exists(
       select from ark_ops.invite_codes where code=p_code and owner_id is distinct from auth.uid()
     ))
$$;
revoke all on function public.referral_available(text) from public;
grant execute on function public.referral_available(text) to anon,authenticated;

create function public.my_referral() returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); c text;
begin
  if uid is null or not public.referral_available(null) or not exists(
    select from auth.users where id=uid and email_confirmed_at is not null
  ) then return null; end if;
  select code into c from ark_ops.invite_codes where owner_id=uid;
  if c is null then
    for i in 1..5 loop
      insert into ark_ops.invite_codes(owner_id,code)
        values(uid,upper(left(replace(gen_random_uuid()::text,'-',''),10))) on conflict do nothing;
      select code into c from ark_ops.invite_codes where owner_id=uid;
      exit when c is not null;
    end loop;
  end if;
  return jsonb_build_object('code',c,
     'joins',(select count(*) from ark_ops.referrals where referrer_id=uid));
end $$;
revoke all on function public.my_referral() from public,anon;
grant execute on function public.my_referral() to authenticated;

-- The wallet reader sorts by created_at. A transaction waiting on an
-- invitation grant can have an earlier now() than the previous entry.
create function ark_ops.invite_wallet_clock() returns trigger
language plpgsql security definer set search_path='' as $$
declare last_time timestamptz;
begin
  if exists(select from ark_ops.referrals where member_id=new.user_id or referrer_id=new.user_id) then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    select created_at into last_time from public.cash_transactions where user_id=new.user_id
      order by created_at desc limit 1;
    new.created_at:=greatest(new.created_at,last_time+interval '1 microsecond');
  end if;
  return new;
end $$;
revoke all on function ark_ops.invite_wallet_clock() from public,anon,authenticated;
create trigger ark_invite_clock before insert on public.cash_transactions
for each row execute function ark_ops.invite_wallet_clock();

-- Same per-wallet transaction lock as place_order and admin_grant_charge_bonus.
-- Only private triggers choose amounts. All grants enter the six-month lot ledger.
create function ark_ops.invite_entry(uid uuid, delta bigint, reason text) returns uuid
language plpgsql security definer set search_path='' as $$
declare wallet bigint; latest timestamptz; tx uuid;
begin
  if delta=0 then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select balance_after,created_at into wallet,latest from public.cash_transactions
    where user_id=uid order by created_at desc,id limit 1;
  wallet:=coalesce(wallet,0);
  if wallet+delta<0 or wallet<>(select coalesce(sum(amount),0) from public.cash_transactions where user_id=uid)
    then raise exception 'Wallet requires reconciliation'; end if;
  insert into public.cash_transactions(user_id,type,amount,balance_after,memo,created_at)
    values(uid,case when delta>0 then 'bonus' else 'expire' end,delta,wallet+delta,reason,
      greatest(clock_timestamp(),latest+interval '1 microsecond')) returning id into tx;
  return tx;
end $$;
revoke all on function ark_ops.invite_entry(uuid,bigint,text) from public,anon,authenticated;

create function ark_ops.join_invite() returns trigger
language plpgsql security definer set search_path='' as $$
declare sender uuid; code_in text:=new.signup_invite; joined timestamptz; confirmed timestamptz; meta text;
begin
  new.signup_invite:=null;
  if new.source<>'signup' or not new.terms or not new.privacy or auth.uid() is distinct from new.user_id then return new; end if;
  select created_at,email_confirmed_at,raw_user_meta_data->>'ark_invite'
    into joined,confirmed,meta from auth.users where id=new.user_id;
  code_in:=coalesce(meta,code_in);
  if confirmed is null or code_in is null or not public.referral_available(code_in) then return new; end if;
  select c.owner_id into sender from ark_ops.invite_codes c,ark_ops.referral_program p
    where c.code=code_in and c.created_at<=joined and joined>=p.live_from and p.enabled;
  if sender is null or sender=new.user_id then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(sender,new.user_id)::text,0));
  perform pg_advisory_xact_lock(hashtextextended(greatest(sender,new.user_id)::text,0));
  if exists(select from public.consent_logs where user_id=new.user_id and terms and privacy)
     or exists(select from public.orders where user_id=new.user_id) then return new; end if;
  insert into ark_ops.referrals(member_id,referrer_id) values(new.user_id,sender)
    on conflict(member_id) do nothing;
  if found then
    perform ark_ops.invite_entry(new.user_id,1000,'추천코드 가입 1,000P');
    perform ark_ops.invite_entry(sender,1000,'친구 가입 1,000P');
  end if;
  return new;
end $$;
revoke all on function ark_ops.join_invite() from public,anon,authenticated;
create trigger ark_join_invite before insert on public.consent_logs
for each row execute function ark_ops.join_invite();

-- Reserve the first *placed* order. Completing a later one first cannot steal the award.
create function ark_ops.reserve_first_order() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update ark_ops.referrals set first_order=new.id
    where member_id=new.user_id and first_order is null and referrer_id is not null;
  return null;
end $$;
revoke all on function ark_ops.reserve_first_order() from public,anon,authenticated;
create trigger ark_reserve_first after insert on public.orders
for each row execute function ark_ops.reserve_first_order();

-- Same transaction as place_order, after ark_cash_record has allocated the bonus lots.
create function ark_ops.match_first_debit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update ark_ops.referrals r set debit=new.id,
    paid=(-new.amount)-(select coalesce(sum(s.amount),0) from ark_ops.bonus_spend s where s.order_id=o.id)
  from public.orders o where o.id=r.first_order and o.user_id=new.user_id and r.member_id=new.user_id
    and o.xmin=pg_current_xact_id()::text::xid and o.amount_cash=-new.amount
    and r.debit is null and r.closed_at is null;
  return null;
end $$;
revoke all on function ark_ops.match_first_debit() from public,anon,authenticated;
create trigger ark_referral_debit after insert on public.cash_transactions
for each row when(new.type='use' and new.amount<0) execute function ark_ops.match_first_debit();

create function ark_ops.complete_invite() returns trigger
language plpgsql security definer set search_path='' as $$
declare r ark_ops.referrals%rowtype; grant_id uuid; unspent bigint; reward bigint;
begin
  select * into r from ark_ops.referrals where first_order=new.id and member_id=new.user_id for update;
  if not found or r.referrer_id is null then return null; end if;
  reward:=coalesce(r.paid,0)/10;
  if new.status='done' and r.closed_at is null then
    if r.debit is null then
      raise warning 'No matched debit for referral, review required';
      return null;
    end if;
    grant_id:=ark_ops.invite_entry(r.referrer_id,reward,'친구 첫 주문 유상 캐시 10%');
    update ark_ops.referrals set reward_tx=grant_id,closed_at=clock_timestamp() where member_id=r.member_id;
  elsif new.status='canceled' and r.reversed_at is null then
    unspent:=0;
    if r.reward_tx is not null then
      perform pg_advisory_xact_lock(hashtextextended(r.referrer_id::text,0));
      select remaining into unspent from ark_ops.bonus_lots where id=r.reward_tx for update;
      -- Never take paid funds. Restorations into this lot will also be expired.
      update ark_ops.bonus_lots set remaining=0,expires_at=least(expires_at,clock_timestamp()) where id=r.reward_tx;
      perform ark_ops.invite_entry(r.referrer_id,-unspent,'친구 첫 주문 취소 · 미사용 추천 보너스 회수');
    end if;
    update ark_ops.referrals set closed_at=coalesce(closed_at,clock_timestamp()),reversed_at=clock_timestamp(),
      review_cash=case when reward_tx is null then 0 else greatest(0,reward-unspent) end where member_id=r.member_id;
  end if;
  return null;
end $$;
revoke all on function ark_ops.complete_invite() from public,anon,authenticated;
create trigger ark_invite_finish after update of status on public.orders
for each row when(new.status in ('done','canceled') and old.status is distinct from new.status)
execute function ark_ops.complete_invite();
commit;
