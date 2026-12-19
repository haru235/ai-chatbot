-- ConvoCraft: stats about the questions a bot gets.
-- Run once in Supabase > SQL Editor. Safe to run again.
--
-- One row per question asked of a user's own bot (not the built-in sample):
-- the question, how many knowledge pieces matched it, and the best match.
-- A question with no matches is one the bot's knowledge doesn't cover, which
-- tells the owner what to add. Rows older than 90 days are removed as new
-- ones come in. Only the server (service role) touches this table.

create table if not exists chat_events (
  id bigint generated always as identity primary key,
  user_id text not null,
  question text not null,
  matches integer not null,
  best_match real,
  created_at timestamptz not null default now()
);

create index if not exists chat_events_user_idx on chat_events (user_id, created_at desc);

-- No policies: with row level security on, only the service role can read or write it.
alter table chat_events enable row level security;
