-- Member traffic source in 관리자 → 회원 (migration "member_source").
-- user_metadata.source is saved at signup by src/lib/attribution.ts; members who
-- joined with Kakao/Naver before that was fixed show the source of their first
-- inquiry instead. Patches the live admin_overview() so nothing else changes.
-- Run after inquiry_source.sql.
do $do$
declare
  v_old text := pg_get_functiondef('public.admin_overview()'::regprocedure);
  v_new text;
begin
  if v_old like '%as "source"%' then return; end if;
  v_new := regexp_replace(v_old, 'c\.marketing(\s+from auth\.users u)',
    $r$c.marketing,
               coalesce(nullif(u.raw_user_meta_data ->> 'source', ''),
                        (select i.source from public.inquiries i
                          where i.user_id = u.id and i.source is not null
                          order by i.created_at limit 1)) as "source"\1$r$);
  if v_new = v_old then raise exception 'admin_overview: members query not found'; end if;
  execute v_new;
end $do$;
