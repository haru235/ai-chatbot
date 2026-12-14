-- ConvoCraft: file uploads.
-- Run once in Supabase > SQL Editor, after context-management.sql. Safe to
-- run again.
--
-- Lets a context be an uploaded file (PDF, Word, text or Markdown) as well as
-- a typed note or a web page. The file itself isn't kept: its text is split
-- into pieces like any note, and the file name is the context's title.

alter table contexts drop constraint if exists contexts_kind_check;
alter table contexts add constraint contexts_kind_check check (kind in ('text', 'url', 'file'));
