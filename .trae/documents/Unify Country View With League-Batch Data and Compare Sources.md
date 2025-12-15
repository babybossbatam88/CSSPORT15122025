## Goal
- Make `TodaysMatchesByCountryNew.tsx` render only the provider’s date dataset and align its inclusion logic so it shows all fixtures for the selected date, matching expectations without relying on store data or friendlies augmentation.

## Changes in TodaysMatchesByCountryNew
1. Use only provider fixtures
- Remove store merge: delete `selectFixturesByDate` usage and the merge at `431–440`.
- Remove friendlies augmentation: delete the `ensureFriendlies` effect and related `extraFixtures` state at `401–429`.
- `combinedFixtures = providerFixtures` from `useCentralData()` (`384`).

2. Date filter harmonization
- Use a shared helper `isOnSelectedDate(dateStr, selectedDate)` that returns true if `isFixtureOnClientDate(...)` OR `format(new Date(dateStr),'yyyy-MM-dd')===selectedDate`.
- Apply in the `relevantFixtures` filter (`467–470`).

3. Inclusion consistency
- Do not apply store-specific exclusions (e.g., `shouldExcludeFixture` from `store.ts`).
- Keep the existing validity checks (must have `fixture.id`, `teams`, `league`).
- Ensure grouping handles missing `league.country` by mapping known `league.id → country` before falling back to heuristics; group under “Unknown” only when truly unknown.

4. Grouping and ordering
- Keep current grouping by `country → league → matches` (`503–559`).
- Retain country sort (World/Europe first, then popular countries, then others), but inclusion is not restricted by popularity.

5. Diagnostics (dev-only)
- Log counts for the provider dataset:
  - Total provider fixtures, total `relevantFixtures`, grouped countries and per-country totals.
- If you want to inspect differences with `MyNewLeague2` without merging:
  - Read store fixtures only for diagnostics, compute diff sets (`providerIDs − storeIDs` and vice versa), log to console; do not render non-provider data.

## Verification
- Pick dates where `MyNewLeague2` shows fixtures and confirm the provider dataset includes the same fixtures under the correct countries once date matching is harmonized.
- Validate that country headers show country names with correct totals and no league names slip into headers.
- Confirm performance remains good since only one dataset is processed.

## Notes
- Inputs used after this change: only `useCentralData()` → `GET /api/fixtures/date/{selectedDate}?all=true`.
- Rendering stays identical; the change is to eliminate auxiliary sources and align date matching and grouping so provider data is fully represented.