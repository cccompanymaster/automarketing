-- Manual member grants. Apply once after member_operations, referrals and member_withdrawal.
begin;
set local lock_timeout = '5s';

do $$ begin
  if to_regprocedure('ark_ops.invite_entry(uuid,bigint,text)') is null
    or to_regprocedure('ark_ops.bonus_deadline(timestamptz)') is null
    or to_regprocedure('ark_ops.phone_key(text)') is null
    or to_regclass('ark_ops.withdrawals') is null
    or (select count(*) from pg_trigger where tgrelid='public.cash_transactions'::regclass
        and tgname in ('ark_cash_record','ark_prepare_cash') and tgenabled in ('O','A'))<>2
    then raise exception 'Review existing wallet prerequisites'; end if;
end $$;

create table ark_ops.member_point_grants (
  request_id uuid primary key,
  tx_id uuid not null unique references public.cash_transactions(id) on delete cascade,
  granted_by uuid not null
);
alter table ark_ops.member_point_grants enable row level security;
revoke all on ark_ops.member_point_grants from public,anon,authenticated;

-- Protect the order of later writes that began before a grant acquired the wallet lock.
-- The referral clock already covers invited accounts.
create function ark_ops.point_wallet_clock() returns trigger
language plpgsql security definer set search_path='' as $$
declare latest timestamptz;
begin
  select t.created_at into latest from public.cash_transactions t
    where t.user_id=new.user_id order by t.created_at desc limit 1;
  if latest is null or latest < new.created_at then return new; end if;
  if exists (
    select from ark_ops.member_point_grants g join public.cash_transactions t on t.id=g.tx_id
    where t.user_id=new.user_id
  ) then
    new.created_at:=latest+interval '1 microsecond';
  end if;
  return new;
end $$;
revoke all on function ark_ops.point_wallet_clock() from public,anon,authenticated;
create trigger ark_point_clock before insert on public.cash_transactions
for each row execute function ark_ops.point_wallet_clock();

-- Search all active accounts, including members outside admin_overview's latest 500.
create function public.admin_point_members(p_query text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare q text:=lower(btrim(p_query)); digits text;
begin
  if auth.uid() is null or public.is_admin() is not true then raise exception 'forbidden' using errcode='42501'; end if;
  if q is null or length(q) not between 2 and 100 then raise exception 'invalid_query'; end if;
  if q ~ '^[+0-9 ()-]+$' then digits:=ark_ops.phone_key(q); end if;
  return coalesce((select jsonb_agg(m) from (
    select u.id,u.email,p.name,p.phone
    from auth.users u cross join lateral (
      select coalesce(nullif(u.raw_user_meta_data->'profile'->>'name',''),u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'full_name') as name,
             coalesce(nullif(u.raw_user_meta_data->'profile'->>'phone',''),u.raw_user_meta_data->>'phone_number',u.raw_user_meta_data->'custom_claims'->>'phone_number',u.phone) as phone
    ) p
    where u.deleted_at is null and u.email is not null
      and (strpos(lower(u.email),q)>0 or strpos(lower(p.name),q)>0
        or (length(digits)>=2 and strpos(ark_ops.phone_key(p.phone),digits)>0))
    order by (lower(u.email)=q) desc,u.created_at desc,u.id limit 21
  ) m),'[]'::jsonb);
end $$;

create function public.admin_point_preview(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare wallet bigint; latest uuid; recipient text;
begin
  if auth.uid() is null or public.is_admin() is not true then raise exception 'forbidden' using errcode='42501'; end if;
  select u.email into recipient from auth.users u where id=p_user and deleted_at is null;
  if nullif(recipient,'') is null then raise exception 'member_unavailable'; end if;
  select t.id,t.balance_after into latest,wallet from public.cash_transactions t
    where t.user_id=p_user order by t.created_at desc,t.id limit 1;
  return jsonb_build_object('email',recipient,'balance',coalesce(wallet,0),'latest',latest,
    'history',coalesce((select jsonb_agg(h order by h.at desc) from (
      select t.id,t.created_at as at,t.amount,t.memo,g.granted_by=auth.uid() as mine
      from public.cash_transactions t join ark_ops.member_point_grants g on g.tx_id=t.id
      where t.user_id=p_user order by t.created_at desc limit 5
    ) h),'[]'::jsonb));
end $$;

create function public.admin_grant_member_points(
  p_user uuid, p_email text, p_amount bigint, p_reason text, p_latest uuid, p_request uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); reason text:=btrim(p_reason); tx uuid; last_id uuid; previous record;
begin
  if actor is null or public.is_admin() is not true then raise exception 'forbidden' using errcode='42501'; end if;
  if actor=p_user then raise exception 'self_grant'; end if;
  if p_user is null or p_request is null or p_amount is null or p_amount not between 1 and 1000000
    or reason is null or length(reason) not between 1 and 80 or reason !~ '[^[:space:]]' or reason ~ '[[:cntrl:]]'
    then raise exception 'invalid_grant'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  perform 1 from auth.users where id=p_user and deleted_at is null and email=p_email and email<>''
    and (banned_until is null or banned_until<=now()) for update;
  if not found or exists (select from ark_ops.withdrawals where user_id=p_user) then
    raise exception 'member_unavailable';
  end if;
  select g.granted_by,t.id,t.user_id,t.amount,t.memo,t.created_at into previous
    from ark_ops.member_point_grants g join public.cash_transactions t on t.id=g.tx_id where g.request_id=p_request;
  if found then
    if previous.granted_by<>actor or previous.user_id<>p_user or previous.amount<>p_amount
      or previous.memo is distinct from '포인트 지급 · '||reason||' · 사용기한 '||
        to_char((ark_ops.bonus_deadline(previous.created_at) at time zone 'Asia/Seoul')-interval '1 day','YYYY-MM-DD')
      then raise exception 'request_conflict'; end if;
    tx:=previous.id;
  else
    select t.id into last_id from public.cash_transactions t where t.user_id=p_user order by t.created_at desc,t.id limit 1;
    if p_latest is distinct from last_id then raise exception 'wallet_changed'; end if;
    tx:=ark_ops.invite_entry(p_user,p_amount,'포인트 지급 · '||reason);
    if not exists(select from ark_ops.bonus_lots where id=tx and user_id=p_user and remaining=p_amount)
      then raise exception 'bonus_unavailable'; end if;
    insert into ark_ops.member_point_grants(request_id,tx_id,granted_by) values(p_request,tx,actor);
  end if;
  return (select jsonb_build_object('id',t.id,'amount',t.amount,'balance',t.balance_after,'memo',t.memo)
    from public.cash_transactions t where t.id=tx);
end $$;

revoke all on function public.admin_point_members(text),public.admin_point_preview(uuid),
  public.admin_grant_member_points(uuid,text,bigint,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_point_members(text),public.admin_point_preview(uuid),
  public.admin_grant_member_points(uuid,text,bigint,text,uuid,uuid) to authenticated;
do $$ begin
  if has_function_privilege('anon','public.admin_grant_member_points(uuid,text,bigint,text,uuid,uuid)','execute')
    or not has_function_privilege('authenticated','public.admin_grant_member_points(uuid,text,bigint,text,uuid,uuid)','execute')
    or has_table_privilege('authenticated','ark_ops.member_point_grants','insert')
    then raise exception 'Unexpected grant privileges'; end if;
end $$;
notify pgrst,'reload schema';
commit;

select to_regclass('ark_ops.member_point_grants') is not null as points_ready,
  not has_function_privilege('anon','public.admin_grant_member_points(uuid,text,bigint,text,uuid,uuid)','execute') as anon_blocked,
  (select count(*) from ark_ops.member_point_grants) as manual_grants;
