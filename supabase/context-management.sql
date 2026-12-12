-- ConvoCraft: context management.
-- Run once in Supabase > SQL Editor, after the documents table and
-- match_documents function from the README exist. Safe to run again.
--
-- Each thing a user adds (a typed note or a website) becomes one row in
-- "contexts". The searchable pieces in "documents" point to it, so deleting a
-- context deletes its pieces, and editing it replaces them.

create table if not exists contexts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,                          -- Firebase uid of the owner
  kind text not null check (kind in ('text', 'url')),
  title text,                                     -- first line of a note
  source text,                                    -- the address of a website
  content text,                                   -- the full text of a note, for editing
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contexts_user_idx on contexts (user_id, updated_at desc);

-- Only the app's server (service role key) reads and writes this table.
alter table contexts enable row level security;

alter table documents
  add column if not exists context_id uuid references contexts (id) on delete cascade;

create index if not exists documents_context_idx on documents (context_id);

-- Bring pieces saved before this change under a context, so they can be
-- managed too. Websites: one context per user and address.
insert into contexts (user_id, kind, source)
select distinct coalesce(metadata->>'by', 'unknown'), 'url', metadata->>'source'
from documents
where context_id is null and metadata->>'source' ~ '^https?://'
  and not exists (
    select 1 from contexts c
    where c.kind = 'url' and c.user_id = coalesce(documents.metadata->>'by', 'unknown')
      and c.source = documents.metadata->>'source'
  );

update documents d
set context_id = c.id
from contexts c
where d.context_id is null and c.kind = 'url'
  and c.user_id = coalesce(d.metadata->>'by', 'unknown')
  and c.source = d.metadata->>'source';

-- Typed notes: each saved piece becomes its own note (it keeps its id).
insert into contexts (id, user_id, kind, title, content)
select id, coalesce(metadata->>'by', 'unknown'), 'text',
       left(split_part(content, E'\n', 1), 80), content
from documents
where context_id is null;

update documents set context_id = id where context_id is null;
