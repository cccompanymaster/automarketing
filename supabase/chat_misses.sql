-- 상담 챗봇이 답하지 못한 질문 모음 (FAQ 학습용).
-- 질문 문장만 저장하고, 이메일·전화·계좌처럼 보이는 부분은 저장 전에 가립니다.
-- 회원 ID·IP는 저장하지 않습니다. 180일이 지난 기록은 자동으로 지웁니다.
-- 방문자는 log_chat_miss()로만 쓰고, 읽기는 관리자 RPC로만 합니다.

create table if not exists public.chat_misses (
  id bigint generated always as identity primary key,
  question text not null check (char_length(question) between 2 and 300),
  page text check (page is null or char_length(page) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists chat_misses_created_at_idx on public.chat_misses (created_at desc);

alter table public.chat_misses enable row level security;
revoke all on public.chat_misses from anon, authenticated;

create or replace function public.log_chat_miss(p_question text, p_page text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  q text;
  recent int;
begin
  q := left(btrim(coalesce(p_question, '')), 300);
  if char_length(q) < 2 then
    return;
  end if;
  q := regexp_replace(q, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[이메일]', 'g');
  q := regexp_replace(q, '[0-9][0-9 .-]{6,}[0-9]', '[번호]', 'g');

  -- Flood guard: at most 300 logged questions per hour in total.
  select count(*) into recent from public.chat_misses where created_at > now() - interval '1 hour';
  if recent >= 300 then
    return;
  end if;

  delete from public.chat_misses where created_at < now() - interval '180 days';
  insert into public.chat_misses (question, page) values (q, left(nullif(btrim(coalesce(p_page, '')), ''), 200));
end;
$$;

revoke all on function public.log_chat_miss(text, text) from public;
grant execute on function public.log_chat_miss(text, text) to anon, authenticated;

-- 관리자: 최근 N일 동안 답하지 못한 질문 (같은 문장은 묶어서 횟수와 마지막 시각).
create or replace function public.admin_chat_misses(p_days int default 30)
returns table (question text, times bigint, last_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  return query
    select m.question, count(*)::bigint, max(m.created_at)
    from public.chat_misses m
    where m.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365))
    group by m.question
    order by count(*) desc, max(m.created_at) desc
    limit 200;
end;
$$;

revoke all on function public.admin_chat_misses(int) from public, anon;
grant execute on function public.admin_chat_misses(int) to authenticated;

-- 관리자: FAQ에 반영한 질문을 목록에서 지우기.
create or replace function public.admin_delete_chat_miss(p_question text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  delete from public.chat_misses where question = p_question;
end;
$$;

revoke all on function public.admin_delete_chat_miss(text) from public, anon;
grant execute on function public.admin_delete_chat_miss(text) to authenticated;
