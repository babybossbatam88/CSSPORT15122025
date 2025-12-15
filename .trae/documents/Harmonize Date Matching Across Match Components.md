## Goal
- Ensure `TodaysMatchesByCountryNew` and `MyNewLeague2` agree on which fixtures belong to the selected date by unifying date matching logic.

## Implementation Steps
- Create a shared helper (e.g., `lib/dateMatching.ts`) that exposes:
  - `isOnSelectedDate(dateStr: string, selectedDate: string): boolean`
  - Logic: `return isFixtureOnClientDate(dateStr, selectedDate) || format(new Date(dateStr), "yyyy-MM-dd") === selectedDate;`
- Update `TodaysMatchesByCountryNew.tsx`:
  - Replace direct `isFixtureOnClientDate(...)` calls in the `relevantFixtures` filter with `isOnSelectedDate(...)`.
  - Keep existing imports from `dateUtilsUpdated` and add the new helper import.
- Optionally update `MyNewLeague2.tsx`:
  - Swap any inline `format(new Date(date),'yyyy-MM-dd')===selectedDate` comparisons to the same `isOnSelectedDate(...)` helper for absolute consistency.

## Related Consistency Fixes (Already Planned or Implemented)
- Friendlies augmentation: use `{ data: { leagueIds, date } }` and `await res.json()` to parse; read `data.fixtures`.
- Store fallback: merge `selectFixturesByDate(selectedDate)` into the country view so it renders the same fixtures fetched by `MyNewLeague2`.

## Verification
- Pick dates around UTC boundaries (e.g., late-night fixtures). Confirm both components show the same fixtures.
- Add unit tests for `isOnSelectedDate` with cases: ISO with `Z`, local strings, and edge-of-day rollover.
- Log counts before/after filtering in dev mode to validate harmony without impacting production.
