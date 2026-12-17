-- Keeps story_candidates small. It held ~215 MB of the ~252 MB database, almost all
-- of it raw articles that were never used. Candidates older than `keep_days` are
-- deleted unless a draft still points at them. Published stories copy their own
-- sources, so they do not depend on these rows.
--
-- Run this whole file once in the Supabase SQL editor. Then run
--   select trim_story_candidates(21);
-- again and again until it returns 0 (each call removes up to 20,000 rows).
-- After that, the daily cleanup (/api/trim-data) keeps it small.

create or replace function trim_story_candidates(keep_days int default 21)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  with keep as (
    select distinct m[1]::uuid as id
    from story_drafts d,
         regexp_matches(d.articles::text, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') as m
  ),
  doomed as (
    select c.id
    from story_candidates c
    where c.seen_date is not null
      and c.seen_date::timestamptz < now() - make_interval(days => keep_days)
      and c.status <> 'batch_pending'
      and not exists (select 1 from keep k where k.id = c.id)
    limit 20000
  )
  delete from story_candidates where id in (select id from doomed);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function trim_story_candidates(int) from public, anon, authenticated;
grant execute on function trim_story_candidates(int) to service_role;
