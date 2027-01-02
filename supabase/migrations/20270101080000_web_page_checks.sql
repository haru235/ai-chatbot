-- ConvoCraft: check web pages for changes every day.
-- Applied automatically when pushed to main (see the README). Safe to run again.
--
-- checked_at: when a web page was last read to see if it changed. Pages saved
-- before this column existed start with when they were last updated.
-- failing_since: when it first couldn't be read, or null if the last try worked.
-- Neither is used for notes and files.
alter table contexts add column if not exists checked_at timestamptz;
update contexts set checked_at = updated_at where checked_at is null;
alter table contexts alter column checked_at set default now();
alter table contexts alter column checked_at set not null;
alter table contexts add column if not exists failing_since timestamptz;

create index if not exists contexts_check_idx on contexts (checked_at) where kind = 'url';
