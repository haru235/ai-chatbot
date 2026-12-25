-- ConvoCraft: bots that owners have put on their own websites.
-- Applied automatically when pushed to main (see the README). Safe to run again.
--
-- One row per owner. `id` is the public code in the embed snippet; it stays
-- the same when embedding is turned off and on again, so the pasted code keeps
-- working. `bot` is a copy of the owner's saved setup (the setup itself lives
-- in Firestore), updated whenever they save it. `sites` lists the domains
-- allowed to show the bot (empty: any site). `visitor_limit` is how many of the
-- owner's daily messages one visitor may use (null: all of them). Only the
-- server (service role) touches this table.

create table if not exists published_bots (
  id text primary key,
  user_id text not null unique,
  bot jsonb not null,
  sites text[] not null default '{}',
  visitor_limit integer check (visitor_limit is null or visitor_limit > 0),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

-- No policies: with row level security on, only the service role can read or write it.
alter table published_bots enable row level security;
