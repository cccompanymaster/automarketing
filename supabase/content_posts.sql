-- 예약 원고(블로그·칼럼) — 공개일 전까지 관리자만 읽고 고칠 수 있게 데이터베이스에 둡니다.
-- 저장소(공개)에는 공개일이 지난 글만 들어가지 않고, 배포 때 public_due_posts()로
-- 공개일이 된 글만 받아 content/<blog|column>/<slug>.md 로 써서 빌드합니다
-- (scripts/sync-posts.ts). 원고 추가는 매일 작업이 SQL로, 수정은 관리자 RPC로만 합니다.

create table if not exists public.content_posts (
  collection   text not null check (collection in ('blog', 'column')),
  slug         text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  publish_date date not null,
  meta         jsonb not null,           -- frontmatter (datePublished 포함)
  body         text not null,            -- Markdown 본문
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  updated_by   text,
  primary key (collection, slug)
);

create index if not exists content_posts_publish_date_idx on public.content_posts (publish_date);

alter table public.content_posts enable row level security;
revoke all on public.content_posts from anon, authenticated;
-- 정책 없음 → 아래 함수로만 접근.

-- 공개일(한국 시간)이 된 글만 — 배포 빌드가 익명 키로 호출합니다.
create or replace function public.public_due_posts()
returns table (collection text, slug text, meta jsonb, body text)
language sql
stable
security definer
set search_path = public
as $$
  select p.collection, p.slug, p.meta, p.body
  from public.content_posts p
  where p.publish_date <= (now() at time zone 'Asia/Seoul')::date
  order by p.publish_date, p.collection, p.slug;
$$;

revoke all on function public.public_due_posts() from public;
grant execute on function public.public_due_posts() to anon, authenticated;

-- 관리자: 원고 목록(공개 전 + 데이터베이스에서 공개된 글).
create or replace function public.admin_content_posts()
returns table (collection text, slug text, publish_date date, meta jsonb, body text, updated_at timestamptz, updated_by text)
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
    select p.collection, p.slug, p.publish_date, p.meta, p.body, p.updated_at, p.updated_by
    from public.content_posts p
    order by p.publish_date desc, p.collection, p.slug
    limit 300;
end;
$$;

revoke all on function public.admin_content_posts() from public, anon;
grant execute on function public.admin_content_posts() to authenticated;

-- 관리자: 원고 수정. 고칠 수 있는 항목만 받고, 발행 게이트 기본 규칙(길이·FAQ·기준일)을
-- 여기서도 확인해 배포가 깨지지 않게 합니다. 이미 공개된 글을 고치면 dateModified를
-- 오늘로 올리고 changelog에 한 줄 남깁니다. 공개일 변경은 공개 전 글만, 내일 이후로만.
create or replace function public.admin_update_content_post(p_collection text, p_slug text, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.content_posts%rowtype;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_meta jsonb;
  v_body text;
  v_fields jsonb;
  v_new_date date;
  v_old_date text;
  v_faq jsonb;
  v_line text;
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;

  select * into v_row from public.content_posts where collection = p_collection and slug = p_slug for update;
  if not found then
    raise exception '원고를 찾을 수 없습니다.';
  end if;

  -- 고칠 수 있는 항목만 남김.
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_fields
  from jsonb_each(coalesce(p_patch, '{}'::jsonb))
  where key in ('title', 'question', 'answer', 'description', 'thumb', 'emoji', 'faq', 'datePublished');

  v_meta := v_row.meta || v_fields;
  v_body := coalesce(p_patch ->> 'body', v_row.body);
  v_old_date := v_row.meta ->> 'datePublished';

  if char_length(coalesce(v_meta ->> 'title', '')) not between 1 and 60 then
    raise exception '제목은 1~60자로 써 주세요.';
  end if;
  if char_length(coalesce(v_meta ->> 'question', '')) < 1 then
    raise exception '검색 질문을 비울 수 없어요.';
  end if;
  if char_length(coalesce(v_meta ->> 'answer', '')) not between 1 and 80 then
    raise exception '핵심 답변은 1~80자로 써 주세요.';
  end if;
  if char_length(coalesce(v_meta ->> 'description', '')) not between 70 and 160 then
    raise exception '요약 설명은 70~160자로 써 주세요.';
  end if;
  v_faq := v_meta -> 'faq';
  if jsonb_typeof(v_faq) <> 'array' or jsonb_array_length(v_faq) < 2
     or exists (select 1 from jsonb_array_elements(v_faq) f
                where btrim(coalesce(f ->> 'q', '')) = '' or btrim(coalesce(f ->> 'a', '')) = '') then
    raise exception '자주 묻는 질문은 질문·답을 모두 채워 2개 이상 있어야 해요.';
  end if;
  if btrim(v_body) = '' then
    raise exception '본문을 비울 수 없어요.';
  end if;
  if position((v_meta ->> 'data_asof') in v_body) = 0 then
    raise exception '본문에 기준일(%)을 남겨 주세요.', v_meta ->> 'data_asof';
  end if;
  if v_body ~ '(^|\n)#\s' then
    raise exception '본문에 # 제목(H1)은 쓸 수 없어요. ## 부터 써 주세요.';
  end if;

  -- 공개일 변경.
  begin
    v_new_date := (v_meta ->> 'datePublished')::date;
  exception when others then
    raise exception '공개일은 YYYY-MM-DD 형식이어야 해요.';
  end;
  if v_new_date <> v_row.publish_date then
    if v_row.publish_date <= v_today then
      raise exception '이미 공개된 글은 공개일을 바꿀 수 없어요.';
    end if;
    if v_new_date <= v_today then
      raise exception '공개일은 내일 이후로만 바꿀 수 있어요.';
    end if;
    v_meta := jsonb_set(v_meta, '{datePublished}', to_jsonb(v_new_date::text));
    v_meta := jsonb_set(v_meta, '{dateModified}', to_jsonb(v_new_date::text));
    v_meta := jsonb_set(v_meta, '{changelog}', coalesce((
      select jsonb_agg(case when e = to_jsonb(v_old_date || ' 발행') then to_jsonb(v_new_date::text || ' 발행') else e end)
      from jsonb_array_elements(coalesce(v_meta -> 'changelog', '[]'::jsonb)) e
    ), '[]'::jsonb));
  elsif v_row.publish_date <= v_today then
    -- 공개된 글 수정: 수정일과 변경 기록.
    v_line := v_today::text || ' 내용 수정';
    v_meta := jsonb_set(v_meta, '{dateModified}', to_jsonb(v_today::text));
    if not coalesce(v_meta -> 'changelog', '[]'::jsonb) @> to_jsonb(array[v_line]) then
      v_meta := jsonb_set(v_meta, '{changelog}', to_jsonb(array[v_line]) || coalesce(v_meta -> 'changelog', '[]'::jsonb));
    end if;
  end if;

  update public.content_posts
     set meta = v_meta, body = v_body, publish_date = v_new_date,
         updated_at = now(), updated_by = lower(coalesce(auth.jwt() ->> 'email', ''))
   where collection = p_collection and slug = p_slug;

  return jsonb_build_object('meta', v_meta, 'body', v_body, 'publish_date', v_new_date);
end;
$$;

revoke all on function public.admin_update_content_post(text, text, jsonb) from public, anon;
grant execute on function public.admin_update_content_post(text, text, jsonb) to authenticated;
