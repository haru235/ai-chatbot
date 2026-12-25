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

  -- Knowledge: a file context, its pieces, search scoped to the owner
  insert into contexts (user_id, kind, title, source) values ('test-user', 'file', 'menu.pdf', 'menu.pdf')
    returning id into context_id;
  insert into documents (content, embedding, metadata, context_id)
    values ('Menu => Latte $5', near, '{"source": "menu.pdf", "by": "test-user", "kind": "file"}', context_id);
  assert (select count(*) from match_documents(near, 0.5, 5, 'test-user')) = 1, 'owner finds their piece';
  assert (select count(*) from match_documents(near, 0.5, 5, 'someone-else')) = 0, 'others find nothing';

  -- Deleting a context deletes its pieces
  delete from contexts where id = context_id;
  assert (select count(*) from documents where metadata->>'by' = 'test-user') = 0, 'pieces deleted with context';

  -- Stats
  insert into chat_events (user_id, question, matches, best_match, answered) values ('test-user', 'Hi?', 0, null, false);
  assert (select count(*) from chat_events where user_id = 'test-user') = 1, 'stats saved';

  -- Unknown kinds of knowledge are refused
  begin
    insert into contexts (user_id, kind) values ('test-user', 'video');
    raise exception 'kind "video" was allowed';
  exception when check_violation then
    null;
  end;
end
$$;
