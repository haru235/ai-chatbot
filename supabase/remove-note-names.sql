-- ConvoCraft: remove names from typed notes.
-- Run once in Supabase > SQL Editor, after the app version that stopped saving
-- them is live. Safe to run again.
--
-- Typed notes used to be saved with their owner's Google name as the source of
-- each searchable piece. New notes say "note" instead; this changes the old
-- ones to match. Web pages and files keep their address or file name.

update documents d
set metadata = jsonb_set(d.metadata, '{source}', '"note"')
from contexts c
where d.context_id = c.id
  and c.kind = 'text'
  and d.metadata->>'source' is distinct from 'note';
