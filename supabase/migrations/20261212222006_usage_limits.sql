-- ConvoCraft: daily usage limits.
-- Applied automatically when pushed to main (see the README). Safe to run again.
--
-- One row per user, day (UTC) and kind ("message" or "addition") with how many
-- times it was used. Only the server (service role) touches this table.

create table if not exists usage_counts (
  user_id text not null,
  day date not null default current_date,
  kind text not null,
  count integer not null default 0,
  primary key (user_id, day, kind)
);

-- No policies: with row level security on, only the service role can read or write it.
alter table usage_counts enable row level security;

-- Counts one use for today and returns true, or returns false (and counts
-- nothing) once the user has reached the limit. Checking and counting happen
-- in one statement, so parallel requests can't both slip under the limit.
create or replace function use_quota(p_user_id text, p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  insert into usage_counts as u (user_id, day, kind, count)
  values (p_user_id, current_date, p_kind, 1)
  on conflict (user_id, day, kind)
  do update set count = u.count + 1
  where u.count < p_limit
  returning u.count into new_count;

  return new_count is not null and new_count <= p_limit;
end;
$$;

-- Only the server may call it; signed-out visitors and browsers can't.
revoke execute on function use_quota(text, text, integer) from public, anon, authenticated;
grant execute on function use_quota(text, text, integer) to service_role;
