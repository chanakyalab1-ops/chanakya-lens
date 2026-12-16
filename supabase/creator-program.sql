-- Run once in the Supabase SQL editor. Safe to re-run.
-- Creators who earn 20% of the subscription amount from members who join through their link.

create table if not exists creator_accounts (
  email text primary key,
  ref text not null unique,
  name text not null default '',
  created_at timestamptz not null default now()
);

-- One row per paid Polar order that came through a creator link.
create table if not exists referral_orders (
  order_id text primary key,
  ref text not null,
  subscription_id text,
  buyer_user_id text,
  net_cents int not null default 0,
  refunded_cents int not null default 0,
  commission_cents int not null default 0,
  eligible boolean not null default true,
  occurred_at timestamptz not null default now()
);
create index if not exists referral_orders_ref_idx on referral_orders (ref);
create index if not exists referral_orders_sub_idx on referral_orders (subscription_id);

-- Wire transfers you have sent.
create table if not exists creator_payouts (
  id uuid primary key default gen_random_uuid(),
  ref text not null,
  amount_cents int not null check (amount_cents > 0),
  reference text not null default '',
  paid_at timestamptz not null default now()
);
create index if not exists creator_payouts_ref_idx on creator_payouts (ref);

alter table creator_accounts enable row level security;
alter table referral_orders enable row level security;
alter table creator_payouts enable row level security;
