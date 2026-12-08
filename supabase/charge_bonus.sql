-- 충전 보너스 캐시 — 관리자가 충전 1건마다 한 번, 그 회원에게 무상 캐시를 지급합니다.
-- 원장(cash_transactions)에 type='bonus'로 남고, charge_id로 어느 충전의 보너스인지 묶습니다.
-- 무상 지급 캐시는 약관상 캐시로 환불하지 않습니다.
-- (처음엔 주문별 보너스였던 것을 충전별로 바꿈 — order_id 열과 주문 보너스 함수는 제거.)

drop function if exists public.admin_grant_order_bonus(uuid, bigint, text);
drop function if exists public.admin_order_bonuses();
drop index if exists public.cash_transactions_one_bonus_per_order;
alter table public.cash_transactions drop column if exists order_id;

alter table public.cash_transactions
  add column if not exists charge_id uuid references public.cash_transactions (id) on delete set null;

-- 같은 충전에 보너스 두 번 지급 방지(더블클릭·중복 요청).
create unique index if not exists cash_transactions_one_bonus_per_charge
  on public.cash_transactions (charge_id) where type = 'bonus' and charge_id is not null;

create or replace function public.admin_grant_charge_bonus(p_charge_id uuid, p_amount bigint, p_memo text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_charge public.cash_transactions%rowtype;
  v_balance bigint;
  v_memo text;
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then
    raise exception '보너스는 1~1,000,000캐시 사이로 입력해 주세요.';
  end if;

  select * into v_charge from public.cash_transactions where id = p_charge_id;
  if not found or v_charge.type <> 'charge' then
    raise exception '충전 내역을 찾을 수 없습니다.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_charge.user_id::text, 0));

  if exists (select 1 from public.cash_transactions where charge_id = p_charge_id and type = 'bonus') then
    raise exception '이미 보너스를 지급한 충전이에요.';
  end if;

  select coalesce((
    select balance_after from public.cash_transactions
    where user_id = v_charge.user_id order by created_at desc limit 1
  ), 0) into v_balance;

  v_memo := left(coalesce(nullif(btrim(p_memo), ''),
                          '충전 보너스 (' || to_char(v_charge.amount, 'FM999,999,999') || '캐시 충전)'), 200);
  v_balance := v_balance + p_amount;
  insert into public.cash_transactions (user_id, type, amount, balance_after, memo, charge_id)
  values (v_charge.user_id, 'bonus', p_amount, v_balance, v_memo, p_charge_id);

  return v_balance;
end;
$$;

revoke all on function public.admin_grant_charge_bonus(uuid, bigint, text) from public, anon;
grant execute on function public.admin_grant_charge_bonus(uuid, bigint, text) to authenticated;

-- 관리자: 충전별 지급한 보너스(충전 목록에 표시).
create or replace function public.admin_charge_bonuses()
returns table (charge_id uuid, amount bigint, memo text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  return query
    select t.charge_id, t.amount, t.memo, t.created_at
    from public.cash_transactions t
    where t.type = 'bonus' and t.charge_id is not null
    order by t.created_at desc
    limit 500;
end;
$$;

revoke all on function public.admin_charge_bonuses() from public, anon;
grant execute on function public.admin_charge_bonuses() to authenticated;
