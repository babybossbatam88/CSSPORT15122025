## Goal
- Include leagues `7902`, `860`, `7566`, `1039` in MyNewLeague2 fixtures and display.
- Ensure these leagues appear before Liga Profesional Argentina (ID `22`) in the league cards ordering.

## Changes
- Add the IDs to the batch fetch list:
  - Edit `leagueIds` array in `client/src/components/matches/MyNewLeague2.tsx` (lines ~651–657) to append `7902, 860, 7566, 1039`.
- Adjust display priority order:
  - Update `priorityOrder` used for league card sorting (lines ~2396–2422) to insert `7902, 860, 7566, 1039` ahead of `22`.
  - Keep UEFA competitions precedence intact and preserve Friendlies placement after major leagues.
- Keep the dual-query fetching logic intact:
  - No change to `priorityLeagues` unless you want these four to be part of the primary immediate-load set; by default they will load with the existing logic and still show before `22` due to sorting.

## Implementation Details (Concrete Locations)
- `leagueIds`: ensure the new IDs are present so `/api/leagues/batch/fixtures` includes them.
- `priorityOrder`: e.g., place `[32, 38, 39, 29, 850, 15, 78, 140, 135, 79, 61, 2, 3, 848, 531, 5, 7902, 860, 7566, 1039, 22, ...]`.
- No changes required for country/translation; header already prefers API country and handles "World".

## Verification
- On today’s date, confirm league cards for IDs `7902, 860, 7566, 1039` appear and are positioned before Argentina (ID `22`).
- Confirm fixtures for these IDs are fetched and rendered with live/upcoming/ended status as usual.
- Ensure no regressions to caching and live overlays.

## Optional (If Desired)
- If you want any of these new leagues to render in the first-immediate block, add them to `priorityLeagues` so they are fetched in the primary query and auto-expanded on load. Otherwise, sorting alone will place them correctly without changing the first-paint set.