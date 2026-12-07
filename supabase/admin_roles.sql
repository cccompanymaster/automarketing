-- 관리자 권한 부여 — 관리자가 관리자 화면(회원 탭)에서 다른 회원을 관리자로 지정·해제합니다.
-- public.admin_users 가 서버 측 기준이고(is_admin()), 화면 표시는 am_i_admin()으로 확인합니다.
-- 가입하고 이메일 인증을 마친 회원만 지정할 수 있고, 자기 자신·마지막 관리자는 해제할 수 없습니다.

alter table public.admin_users add column if not exists added_at timestamptz not null default now();
alter table public.admin_users add column if not exists added_by text;

-- 로그인한 사람이 관리자인지 (관리자 메뉴·화면 표시용).
create or replace function public.am_i_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin();
$$;

revoke all on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

create or replace function public.admin_list_admins()
returns table (email text, added_at timestamptz, added_by text, is_member boolean)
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
    select a.email, a.added_at, a.added_by,
           exists (select 1 from auth.users u where lower(u.email) = a.email and u.email_confirmed_at is not null)
    from public.admin_users a
    order by a.added_at, a.email;
end;
$$;

revoke all on function public.admin_list_admins() from public, anon;
grant execute on function public.admin_list_admins() to authenticated;

create or replace function public.admin_add_admin(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception '이메일 형식이 아니에요.';
  end if;
  if not exists (select 1 from auth.users u where lower(u.email) = v_email and u.email_confirmed_at is not null) then
    raise exception '가입하고 이메일 인증을 마친 회원만 관리자로 지정할 수 있어요.';
  end if;
  insert into public.admin_users (email, added_by)
  values (v_email, lower(coalesce(auth.jwt() ->> 'email', '')))
  on conflict (email) do nothing;
end;
$$;

revoke all on function public.admin_add_admin(text) from public, anon;
grant execute on function public.admin_add_admin(text) to authenticated;

create or replace function public.admin_remove_admin(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_me text;
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  select lower(u.email) into v_me from auth.users u where u.id = auth.uid();
  if v_email = v_me then
    raise exception '자기 자신의 관리자 권한은 해제할 수 없어요.';
  end if;
  -- Serialize removals so two admins can't remove each other at once.
  perform pg_advisory_xact_lock(hashtextextended('admin_users', 0));
  if (select count(*) from public.admin_users) <= 1 then
    raise exception '마지막 관리자는 해제할 수 없어요.';
  end if;
  delete from public.admin_users where email = v_email;
end;
$$;

revoke all on function public.admin_remove_admin(text) from public, anon;
grant execute on function public.admin_remove_admin(text) to authenticated;
