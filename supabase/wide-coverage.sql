-- Run once in the Supabase SQL editor. Safe to re-run.
-- Holds the list of outlets that ran each story (filled by /api/wide-coverage).
alter table stories add column if not exists coverage jsonb;
