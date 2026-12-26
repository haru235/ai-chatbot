-- ConvoCraft: handling OpenAI failures.
-- Applied automatically when pushed to main (see the README). Safe to run again.

-- Gives back one use counted by use_quota today, for a message that got no
-- answer. Never goes below zero.
create or replace function return_quota(p_user_id text, p_kind text)
returns void
language sql
security definer
set search_path = public
as $$
  update usage_counts set count = count - 1
  where user_id = p_user_id and day = current_date and kind = p_kind and count > 0;
$$;

-- Only the server may call it; signed-out visitors and browsers can't.
revoke execute on function return_quota(text, text) from public, anon, authenticated;
grant execute on function return_quota(text, text) to service_role;

-- Services the app can't use right now. One row, 'openai', while OpenAI refuses
-- requests because the budget is used up; `at` is when it last refused. The
-- row is deleted once OpenAI answers again.
create table if not exists outages (
  service text primary key,
  at timestamptz not null default now()
);

-- No policies: with row level security on, only the service role can read or write it.
alter table outages enable row level security;
