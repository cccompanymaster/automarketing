-- 주문 보너스 캐시 — 관리자가 주문 1건마다 한 번, 그 주문 회원에게 무상 캐시를 지급합니다.
-- 원장(cash_transactions)에 type='bonus'로 남고, order_id로 어느 주문의 보너스인지 묶습니다.
-- 무상 지급 캐시는 약관상 캐시로 환불하지 않습니다.

alter table public.cash_transactions
  add column if not exists order_id uuid references public.orders (id) on delete set null;

-- 같은 주문에 보너스 두 번 지급 방지(더블클릭·중복 요청).
create unique index if not exists cash_transactions_one_bonus_per_order
  on public.cash_transactions (order_id) where type = 'bonus' and order_id is not null;

create or replace function public.admin_grant_order_bonus(p_order_id uuid, p_amount bigint, p_memo text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_balance bigint;
  v_memo text;
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then
    raise exception '보너스는 1~1,000,000캐시 사이로 입력해 주세요.';
  end if;

  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception '주문을 찾을 수 없습니다.';
  end if;
  if v_order.status = 'canceled' then
    raise exception '취소된 주문에는 보너스를 줄 수 없어요.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_order.user_id::text, 0));

  if exists (select 1 from public.cash_transactions where order_id = p_order_id and type = 'bonus') then
    raise exception '이미 보너스를 지급한 주문이에요.';
  end if;

  select coalesce((
    select balance_after from public.cash_transactions
    where user_id = v_order.user_id order by created_at desc limit 1
  ), 0) into v_balance;

  v_memo := left(coalesce(nullif(btrim(p_memo), ''), '주문 보너스: ' || v_order.product_name), 200);
  v_balance := v_balance + p_amount;
  insert into public.cash_transactions (user_id, type, amount, balance_after, memo, order_id)
  values (v_order.user_id, 'bonus', p_amount, v_balance, v_memo, p_order_id);

  return v_balance;
end;
$$;

revoke all on function public.admin_grant_order_bonus(uuid, bigint, text) from public, anon;
grant execute on function public.admin_grant_order_bonus(uuid, bigint, text) to authenticated;

-- 관리자: 주문별 지급한 보너스(주문 목록에 표시).
create or replace function public.admin_order_bonuses()
returns table (order_id uuid, amount bigint, memo text, created_at timestamptz)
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
    select t.order_id, t.amount, t.memo, t.created_at
    from public.cash_transactions t
    where t.type = 'bonus' and t.order_id is not null
    order by t.created_at desc
    limit 500;
end;
$$;

revoke all on function public.admin_order_bonuses() from public, anon;
grant execute on function public.admin_order_bonuses() to authenticated;
