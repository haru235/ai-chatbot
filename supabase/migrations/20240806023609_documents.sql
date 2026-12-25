-- ConvoCraft: the searchable pieces of knowledge, and the search itself.
-- Applied automatically when pushed to main (see the README). Safe to run again.
--
-- Each row is one piece of a note, web page or file with its embedding
-- (OpenAI text-embedding-3-small, 1536 numbers). match_documents finds a
-- user's pieces most similar to a question.

create extension if not exists vector;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  embedding vector(1536),
  metadata jsonb
);

create or replace function match_documents(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  user_id text default null
)
returns table (
  id uuid,
  content text,
  similarity float,
  metadata jsonb
)
language plpgsql
as $$
begin
  return query
  select
    documents.id,
    documents.content,
    1 - (documents.embedding <=> query_embedding) as similarity,
    documents.metadata
  from documents
  where 1 - (documents.embedding <=> query_embedding) > match_threshold
    and (user_id is null or documents.metadata->>'by' = user_id)
  order by documents.embedding <=> query_embedding
  limit match_count;
end;
$$;
