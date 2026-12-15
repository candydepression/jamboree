# currant

All UI follows docs/look/CURRANT-LOOK.md. Never set a colour, size or font in a screen.

- Colours, type and the grid live in `src/currant/ui/tokens.ts`; the paper in `src/currant/ui/paper.tsx`;
  every part in `src/currant/ui/parts.tsx`. Screens only arrange parts.
- `/parts` (development and test builds) shows every part, to compare with `docs/look/rulebook/6-Parts.png`.
- The drawings in `docs/look/pages/` are what "done" looks like. Names and times in them are made up.
- Screens never call Supabase directly (see README).
