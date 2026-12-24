-- Admin page lock (applied as migration "admin_page_lock").
--
-- A second password in front of /admin, checked server-side. Only a bcrypt
-- hash is stored, as the Vault secret "admin_lock_hash" (set or changed with
-- the statement at the bottom; the password never goes in this repo).
-- Five misses in 10 minutes lock that admin out for the rest of the window.

create table if not exists public.admin_lock_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists admin_lock_attempts_user_at_idx
  on public.admin_lock_attempts (user_id, at desc);
alter table public.admin_lock_attempts enable row level security;
-- No policies: only admin_unlock() (security definer) touches it.
revoke all on public.admin_lock_attempts from anon, authenticated;

create or replace function public.admin_unlock(p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_hash text;
  v_ok   boolean;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if (select count(*) from public.admin_lock_attempts
        where user_id = v_uid and at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  select decrypted_secret into v_hash
    from vault.decrypted_secrets
   where name = 'admin_lock_hash'
   limit 1;

  -- Lock not configured yet: let admins through.
  if v_hash is null or v_hash = '' then
    return true;
  end if;

  v_ok := extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash;

  if v_ok then
    delete from public.admin_lock_attempts where user_id = v_uid;
  else
    insert into public.admin_lock_attempts (user_id) values (v_uid);
  end if;
  return v_ok;
end;
$$;

revoke all on function public.admin_unlock(text) from public, anon;
grant execute on function public.admin_unlock(text) to authenticated;

-- Set or change the password (run in the SQL editor; do not commit the value):
--   select vault.create_secret(extensions.crypt('<새 비밀번호>', extensions.gen_salt('bf', 10)),
--                              'admin_lock_hash', 'Admin page lock (bcrypt hash)');
--   -- or, when it already exists:
--   select vault.update_secret((select id from vault.secrets where name = 'admin_lock_hash'),
--                              extensions.crypt('<새 비밀번호>', extensions.gen_salt('bf', 10)));
