-- Checks that the migrated database works the way the app uses it. Run after
-- the migrations on an empty test database (see .github/workflows/checks.yml).
-- Fails with an error if anything is wrong. Never run it on the real database.
do $$
declare
  context_id uuid;
  near vector(1536) := array_fill(0.1, array[1536])::vector;
begin
  -- Daily limits: counted once per call, refused at the limit
  assert use_quota('test-user', 'message', 2), 'first use allowed';
  assert use_quota('test-user', 'message', 2), 'second use allowed';
  assert not use_quota('test-user', 'message', 2), 'third use refused';
  perform return_quota('test-user', 'message');
  assert use_quota('test-user', 'message', 2), 'a returned use can be used again';
  assert not use_quota('test-user', 'message', 2), 'only one was returned';
  perform return_quota('nobody', 'message');
  assert not exists (select 1 from usage_counts where user_id = 'nobody'), 'returning nothing counts nothing';

  -- Outages: one row per service, updated in place
  insert into outages (service) values ('openai');
  insert into outages (service, at) values ('openai', now()) on conflict (service) do update set at = excluded.at;
  assert (select count(*) from outages) = 1, 'one outage per service';

  -- Knowledge: a file context, its pieces, search scoped to the owner
  insert into contexts (user_id, kind, title, source) values ('test-user', 'file', 'menu.pdf', 'menu.pdf')
    returning id into context_id;
  insert into documents (content, embedding, metadata, context_id)
    values ('Menu => Latte $5', near, '{"source": "menu.pdf", "by": "test-user", "kind": "file"}', context_id);
  assert (select count(*) from match_documents(near, 0.5, 5, 'test-user')) = 1, 'owner finds their piece';
  assert (select count(*) from match_documents(near, 0.5, 5, 'someone-else')) = 0, 'others find nothing';

  -- New knowledge counts as just checked, and isn't failing
  assert (select checked_at > now() - interval '1 minute' and failing_since is null from contexts where id = context_id), 'starts as checked';

  -- Deleting a context deletes its pieces
  delete from contexts where id = context_id;
  assert (select count(*) from documents where metadata->>'by' = 'test-user') = 0, 'pieces deleted with context';

  -- Stats
  insert into chat_events (user_id, question, matches, best_match, answered) values ('test-user', 'Hi?', 0, null, false);
  assert (select count(*) from chat_events where user_id = 'test-user') = 1, 'stats saved';
  assert (select not resolved and not recheck from chat_events where user_id = 'test-user'), 'a new question needs no second check';

  -- Website bots: one per owner, found by their public code
  insert into published_bots (id, user_id, bot, sites, visitor_limit)
    values ('abc123', 'test-user', '{"name": "Helper"}', '{example.com}', 5);
  assert (select bot->>'name' from published_bots where id = 'abc123' and enabled) = 'Helper', 'website bot saved';
  begin
    insert into published_bots (id, user_id, bot) values ('other', 'test-user', '{}');
    raise exception 'a second website bot for one owner was allowed';
  exception when unique_violation then
    null;
  end;
  begin
    update published_bots set visitor_limit = 0 where id = 'abc123';
    raise exception 'a visitor limit of 0 was allowed';
  exception when check_violation then
    null;
  end;

  -- Unknown kinds of knowledge are refused
  begin
    insert into contexts (user_id, kind) values ('test-user', 'video');
    raise exception 'kind "video" was allowed';
  exception when check_violation then
    null;
  end;
end
$$;
