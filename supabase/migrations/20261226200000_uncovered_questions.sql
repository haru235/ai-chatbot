-- ConvoCraft: keep the list of uncovered questions current, and group it.
-- Applied automatically when pushed to main (see the README). Safe to run again.
--
-- resolved: the reply didn't cover the question, but the owner's knowledge does now.
-- recheck: the knowledge changed since that was last checked. Questions saved
-- before this column existed start as true, so they're checked once; new ones
-- start as false, since they were just answered from the current knowledge.
-- topic: the first question asked that the same answer would settle, which
-- groups them. Null until the owner next opens Stats.
alter table chat_events add column if not exists resolved boolean not null default false;
alter table chat_events add column if not exists recheck boolean not null default true;
alter table chat_events alter column recheck set default false;
alter table chat_events add column if not exists topic text;
