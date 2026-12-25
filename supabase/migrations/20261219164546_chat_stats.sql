-- ConvoCraft: stats about the questions a bot gets.
-- Applied automatically when pushed to main (see the README). Safe to run again.
--
-- One row per question asked of a user's own bot (not the built-in sample):
-- the question, how many knowledge pieces matched it, the best match, and
-- whether the reply answered it (null if that couldn't be judged). Questions
-- without a match or an answer tell the owner what to add. Rows older than 90
-- days are removed as new ones come in. Only the server (service role) touches
-- this table.

create table if not exists chat_events (
  id bigint generated always as identity primary key,
  user_id text not null,
  question text not null,
  matches integer not null,
  best_match real,
  answered boolean,
  created_at timestamptz not null default now()
);

-- For a table made before replies were judged
alter table chat_events add column if not exists answered boolean;

create index if not exists chat_events_user_idx on chat_events (user_id, created_at desc);

-- No policies: with row level security on, only the service role can read or write it.
alter table chat_events enable row level security;
