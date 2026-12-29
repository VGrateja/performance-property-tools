-- 143_remove_arena_tool_keys.sql: the six Arena tool keys leave the group rows.
--
-- The Arena was removed from the hub on 2026-12-29 (pages, dock tile, registry keys). Two
-- group rows still listed its keys in hub_groups.tools: the company baseline (six) and
-- the admins group (four). They did nothing, because no code looks up a key that is not in
-- shared/tool-registry.js, but saving a group in the Groups panel would have kept writing
-- them back. Every other key keeps its place and order.
--
-- A snapshot of all group rows was saved to a local, gitignored file first
-- (scratch/hub-slim/groups-snapshot-2026-12-29.json). Re-runnable: a second run matches
-- no row.

begin;

update public.hub_groups g
   set tools = coalesce((
         select jsonb_agg(t.e order by t.ord)
           from jsonb_array_elements(g.tools) with ordinality as t(e, ord)
          where (t.e #>> '{}') not in
                ('arena', 'arena-typing', 'arena-chess', 'arena-scrabble', 'arena-skribbl', 'arena-sudoku')
       ), '[]'::jsonb)
 where g.tools ?| array['arena', 'arena-typing', 'arena-chess', 'arena-scrabble', 'arena-skribbl', 'arena-sudoku'];

commit;
