# currant database (release 1)

Review page with diagrams: https://claude.ai/artifact/BvuFwBf5vP9JJQ1mnRvvya

## Files

| file | what it holds |
| --- | --- |
| `supabase/migrations/20261204000001_retire_onetwothreefour.sql` | moves every old OneTwoThreeFour table, with its rows, into the `archive_jamboree` schema (not exposed by the API); drops the old functions and timers |
| `20261204000002_currant_schema.sql` | 22 tables in five groups: people, places, jams, pushes, safety; Seattle neighborhoods |
| `20261204000003_currant_rules.sql` | row level security: who can see and change what |
| `20261204000004_currant_actions.sql` | every action as one function (create, join, offer, set place, we're on, edit, leave, close, remove, friends, report) and the read functions the app uses (`map_jams`, `jam_page`, `get_address`, `invite_preview`) |
| `20261204000005_currant_timers_pushes.sql` | the clock (`private.tick`, every minute), jam events to pushes, hand-off to `send-push`, live updates |
| `supabase/functions/send-push` | claims waiting pushes and sends them through Expo |
| `supabase/seed.sql` | made-up people (555-01xx numbers), places and jams for the test project only |
| `supabase/tests/currant_test.sql` | the rules as tests; `supabase/tests/local/run.sh` runs them on a plain local Postgres |

## Choices and why

1. **Rules live in the database.** Visibility, the address lock, one jam at a time and "no place, no on" are row level security and functions, so the app, the invite page and anything added later can't get around them.
2. **The app never writes jams directly.** It calls one function per action. Each action writes one row to `jam_events`, in the same transaction.
3. **Pushes come from events.** A trigger on `jam_events` writes `push_outbox` rows for the right people, respecting each person's ping/quiet/off setting. Pushes that keep people from showing up to a cancelled or moved jam (`closed`, `place_pulled`, `fizzled`, `removed`, `edited`, `clash`) still arrive quietly when set to off.
4. **The clock runs in the database.** `pg_cron` runs `private.tick()` every minute: heads-up 15 min before fizzle, fizzle 30 min after start (+30 min per "give it more time"), one reminder 1 hour before start if a place is set but not on, "still going?" at end time, wrapped 30 min after that with no answer.
5. **Locations stay rough.** A place's exact address sits in `place_addresses`, readable only by its owner and through `get_address()` once the jam is on. Everyone else gets a point rounded to about 1 km. A person's area comes from the phone's location, rounded to a neighborhood, and the location itself isn't stored.
6. **Seattle time.** Push wording uses America/Los_Angeles; release 1 is Seattle only.

## Setup still to do in the dashboard

- Vault secrets `project_url` and `send_push_key` (lets the database wake `send-push`).
- Test phone numbers with fixed codes for the made-up people (Authentication, Phone).
- Twilio Verify before the crew test.
