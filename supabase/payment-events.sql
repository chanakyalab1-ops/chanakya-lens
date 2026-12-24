-- Log of payment webhook events, so you can see in the admin page what happened
-- to each one (saved, skipped, ignored, failed) without reading Vercel logs.
-- Safe to run more than once. Run it in the Supabase SQL editor.
create table if not exists payment_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  provider text not null default 'polar',
  type text not null,
  outcome text not null,
  note text
);
create index if not exists payment_events_at_idx on payment_events (at desc);
alter table payment_events enable row level security;
-- No policies on purpose: only the server (service role) reads and writes it.
