-- Apply once as a single transaction. This migration never debits an existing balance.
begin;
set local lock_timeout = '5s';
create extension if not exists pg_cron;
create schema ark_ops;
revoke all on schema ark_ops from public, anon, authenticated;
lock table public.cash_transactions in share row exclusive mode;
-- Existing accounts must have an unambiguous paid balance before enabling expiry.
do $$ begin
  if exists (select 1 from public.cash_transactions where type not in ('charge','use'))
     or exists (select 1 from (
       select balance_after, sum(amount) over (partition by user_id order by created_at,id) as running
       from public.cash_transactions
     ) t where running <> balance_after or balance_after < 0) then
    raise exception 'Review historical wallet composition before applying';
  end if;
end $$;

alter table public.cash_transactions drop constraint cash_transactions_type_check,
  add constraint cash_transactions_type_check check (type in ('charge','use','refund','bonus','expire'));
alter table public.deliverables drop constraint deliverables_status_check,
  add constraint deliverables_status_check check (status in ('delivered','pending_review','approved','revision_requested')),
  alter column status set default 'delivered';
revoke execute on function public.review_deliverable(uuid,boolean,text) from public, anon, authenticated;

create table ark_ops.bonus_lots (
  id uuid primary key references public.cash_transactions on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  remaining bigint not null check (remaining>=0),
  expires_at timestamptz not null
);
create index bonus_expiry on ark_ops.bonus_lots(expires_at,user_id) where remaining>0;
create table ark_ops.bonus_spend (
  order_id uuid not null references public.orders on delete cascade,
  lot_id uuid not null references ark_ops.bonus_lots on delete cascade,
  amount bigint not null check (amount>0),
  primary key (order_id,lot_id)
);
create table ark_ops.member_notice (
  id uuid primary key default gen_random_uuid(),
  -- This random ticket is sent only from pg_net to the dedicated server function.
  ticket uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('charge','delivery','paid_expiry')),
  event_key text not null unique,
  amount bigint,
  due_at timestamptz,
  next_try timestamptz not null default now(),
  first_try timestamptz,
  sent_at timestamptz,
  attempts int not null default 0
);
create index notices_pending on ark_ops.member_notice(next_try) where sent_at is null;
alter table ark_ops.member_notice enable row level security;
alter table ark_ops.bonus_lots enable row level security;
alter table ark_ops.bonus_spend enable row level security;

create function ark_ops.bonus_deadline(granted timestamptz) returns timestamptz
language sql immutable set search_path='' as $$
  select ((granted at time zone 'Asia/Seoul')::date + interval '6 months 1 day') at time zone 'Asia/Seoul'
$$;
create function ark_ops.prepare_wallet_entry() returns trigger
language plpgsql security definer set search_path='' as $$
declare reserved bigint;
begin
  if new.type='bonus' then
    new.memo := concat_ws(' · ',nullif(new.memo,''),'사용기한 '||
      to_char((ark_ops.bonus_deadline(new.created_at) at time zone 'Asia/Seoul')-interval '1 day','YYYY-MM-DD'));
  elsif new.type='use' then
    select coalesce(sum(remaining),0) into reserved from ark_ops.bonus_lots
      where user_id=new.user_id and expires_at<=clock_timestamp();
    if new.balance_after<reserved then raise exception '사용 기한이 지난 보너스를 제외하면 캐시가 부족합니다.'; end if;
  end if;
  return new;
end $$;
create trigger ark_prepare_cash before insert on public.cash_transactions
for each row execute function ark_ops.prepare_wallet_entry();

create function ark_ops.record_wallet_entry() returns trigger
language plpgsql security definer set search_path='' as $$
declare lot record; needed bigint := -new.amount; used bigint; linked_order uuid;
begin
  if new.type='charge' then
    insert into ark_ops.member_notice(user_id,kind,event_key,amount)
      values (new.user_id,'charge','charge/'||new.id,new.amount);
  elsif new.type='bonus' then
    insert into ark_ops.bonus_lots values (new.id,new.user_id,new.amount,ark_ops.bonus_deadline(new.created_at));
  elsif new.type='use' then
    -- place_order inserts its order just before the spend within the same transaction.
    select id into linked_order from public.orders
      where user_id=new.user_id and amount_cash=needed and xmin=pg_current_xact_id()::text::xid
      order by created_at desc,id limit 1;
    for lot in select * from ark_ops.bonus_lots where user_id=new.user_id
      and remaining>0 and expires_at>clock_timestamp() order by expires_at,id for update loop
      used:=least(lot.remaining,needed);
      update ark_ops.bonus_lots set remaining=remaining-used where id=lot.id;
      if linked_order is not null then
        insert into ark_ops.bonus_spend values(linked_order,lot.id,used);
      end if;
      needed:=needed-used;
      exit when needed=0;
    end loop;
  end if;
  return null;
end $$;
create trigger ark_cash_record after insert on public.cash_transactions
for each row execute function ark_ops.record_wallet_entry();

create function ark_ops.restore_order_bonus() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- The order RPC has already credited the total refund. Restore only its paid/bonus split.
  update ark_ops.bonus_lots l set remaining=l.remaining+s.amount
    from ark_ops.bonus_spend s where s.order_id=new.id and l.id=s.lot_id;
  return null;
end $$;
create trigger ark_restore_bonus after update of status on public.orders for each row
when (new.status='canceled' and old.status is distinct from new.status)
execute function ark_ops.restore_order_bonus();

create function ark_ops.record_delivery() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into ark_ops.member_notice(user_id,kind,event_key)
    values (new.user_id,'delivery','delivery/'||new.id);
  return null;
end $$;
create trigger ark_delivery after insert on public.deliverables
for each row execute function ark_ops.record_delivery();

-- Only the specific dated notice may authorize paid expiry. Charge or use starts a new period.
create function ark_ops.paid_deadline(activity timestamptz) returns timestamptz
language sql immutable set search_path='' as $$
  select ((activity at time zone 'Asia/Seoul')::date + interval '5 years 1 day') at time zone 'Asia/Seoul'
$$;
create function ark_ops.settle_wallets() returns void
language plpgsql security definer set search_path='' as $$
declare member record; wallet bigint; bonus bigint; due_bonus bigint; paid bigint;
  activity timestamptz; deadline timestamptz; notice_key text; notice_time timestamptz;
begin
  for member in
    select user_id from ark_ops.bonus_lots where remaining>0 and expires_at<=now()
    union
    select user_id from public.cash_transactions where type in ('charge','use')
      group by user_id having ark_ops.paid_deadline(max(created_at))<=now()+interval '30 days'
  loop
    perform pg_advisory_xact_lock(hashtextextended(member.user_id::text,0));
    select balance_after into wallet from public.cash_transactions
      where user_id=member.user_id order by created_at desc,id limit 1;
    select coalesce(sum(remaining),0),coalesce(sum(remaining) filter(where expires_at<=now()),0)
      into bonus,due_bonus from ark_ops.bonus_lots where user_id=member.user_id;
    -- Reconcile the current ledger and lots before any debit. An inconsistent account is untouched.
    if wallet<bonus or wallet<>(select coalesce(sum(amount),0) from public.cash_transactions where user_id=member.user_id) then
      raise warning 'Wallet reconciliation failure; expiry skipped'; continue;
    end if;
    if due_bonus>0 then
      update ark_ops.bonus_lots set remaining=0 where user_id=member.user_id and expires_at<=now() and remaining>0;
      insert into public.cash_transactions(user_id,type,amount,balance_after,memo)
        values(member.user_id,'expire',-due_bonus,wallet-due_bonus,'충전 보너스 사용기한 만료');
    end if;
    paid:=wallet-bonus;
    if paid<=0 then continue; end if;
    select max(created_at) into activity from public.cash_transactions
      where user_id=member.user_id and type in ('charge','use');
    deadline:=ark_ops.paid_deadline(activity);
    if deadline>now()+interval '30 days' or deadline is null then continue; end if;
    notice_key:='paid/'||member.user_id||'/'||extract(epoch from activity)||'/'||paid;
    insert into ark_ops.member_notice(user_id,kind,event_key,amount,due_at)
      values(member.user_id,'paid_expiry',notice_key,paid,deadline) on conflict(event_key) do nothing;
    select sent_at into notice_time from ark_ops.member_notice where event_key=notice_key;
    if deadline<=now() and notice_time+interval '30 days'<=now() then
      insert into public.cash_transactions(user_id,type,amount,balance_after,memo)
        values(member.user_id,'expire',-paid,wallet-due_bonus-paid,'유상 캐시 사용기한 만료');
    end if;
  end loop;
end $$;

-- Requests carry one event and one unguessable DB-generated ticket. No public caller
-- can choose a recipient, message, or account. No key is embedded in the database job.
create function public.ark_notice_payload(p_id uuid,p_ticket uuid)
returns table(recipient text,kind text,amount bigint,due_at timestamptz)
language sql stable security definer set search_path='' as $$
  select u.email::text,n.kind,n.amount,n.due_at from ark_ops.member_notice n
    join auth.users u on u.id=n.user_id
    where n.id=p_id and n.ticket=p_ticket and n.sent_at is null and n.first_try is not null
      and n.first_try>now()-interval '23 hours' and u.email_confirmed_at is not null
      and (n.kind<>'paid_expiry' or n.due_at=(
        select ark_ops.paid_deadline(max(t.created_at)) from public.cash_transactions t
        where t.user_id=n.user_id and t.type in ('charge','use')));
$$;
create function public.ark_notice_sent(p_id uuid,p_ticket uuid) returns void
language sql security definer set search_path='' as $$
  update ark_ops.member_notice set sent_at=coalesce(sent_at,clock_timestamp())
    where id=p_id and ticket=p_ticket and first_try is not null;
$$;
revoke all on function public.ark_notice_payload(uuid,uuid),public.ark_notice_sent(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ark_notice_payload(uuid,uuid),public.ark_notice_sent(uuid,uuid) to service_role;
create function ark_ops.dispatch_notices() returns void
language plpgsql security definer set search_path='' as $$
declare item record;
begin
  for item in select * from ark_ops.member_notice
    where sent_at is null and next_try<=now() and (first_try is null or first_try>now()-interval '23 hours')
    order by next_try limit 20 for update skip locked loop
    perform net.http_post(
      url:='https://weytdwzwviamqrtzrjmg.supabase.co/functions/v1/notify-admin/member',
      headers:='{"Content-Type":"application/json"}'::jsonb,
      body:=jsonb_build_object('id',item.id,'ticket',item.ticket),timeout_milliseconds:=15000);
    update ark_ops.member_notice set attempts=attempts+1,first_try=coalesce(first_try,now()),
      next_try=now()+make_interval(mins=>least(60,5*(attempts+1))) where id=item.id;
  end loop;
end $$;
revoke all on all functions in schema ark_ops from public,anon,authenticated;
select cron.schedule('ark-wallet-expiry','*/5 * * * *','select ark_ops.settle_wallets()');
select cron.schedule('ark-member-notices','* * * * *','select ark_ops.dispatch_notices()');
commit;
