## Root Causes
- Different data source: country view reads from `useCentralData` (`GET /api/fixtures/date/{selectedDate}?all=true`), while `MyNewLeague2` uses `POST /api/leagues/batch/fixtures` with explicit league IDs.
- Date filter mismatch: `TodaysMatchesByCountryNew` uses `isFixtureOnClientDate(fixture.fixture.date, selectedDate)`; `MyNewLeague2` compares `format(new Date(date), "yyyy-MM-dd") === selectedDate`. UTC↔local differences can drop valid fixtures.
- Friendlies augmentation bug: sends `apiRequest("POST", "/api/leagues/batch/fixtures", { leagueIds, date })` and treats the response as an array. In `MyNewLeague2`, the request body is `{ data: { leagueIds, date } }` and the code reads `await response.json()`; this mismatch likely yields no extras.
- Provider alignment: if the central provider’s cache is stale or keyed to a different selected date, it can return empty while `MyNewLeague2` has fresh fixtures.

## Fix Plan
- Unify date filtering:
  - Replace `isFixtureOnClientDate` usage with a common helper that normalizes to local day and compares strings identical to `MyNewLeague2` (or update `isFixtureOnClientDate` to the same logic).
- Correct Friendlies augmentation:
  - Call batch endpoint with `{ data: { leagueIds: [10,667], date: selectedDate } }` and parse `await res.json()`; set `extras = data.fixtures || []`.
- Use store fallback from `MyNewLeague2`:
  - Read `selectFixturesByDate(selectedDate)` from the store when provider fixtures are empty, since `MyNewLeague2` dispatches `fixturesActions.setFixturesByDate({ date, fixtures })`.
  - Merge: `combinedFixtures = unique(providerFixtures ∪ storeFixtures ∪ extraFriendlies)`.
- Background sync:
  - If both provider and store are empty, perform a lightweight batch fetch using the same `leagueIds` as `MyNewLeague2` and populate country view; respect caching to avoid repeated loads.
- Grouping robustness:
  - Prefer `league.country` first; for World/UEFA/CAF/CONMEBOL, keep fallbacks. Never drop a fixture solely due to missing country—group under `Unknown` and show it.
- UX behavior:
  - If `combinedFixtures` length > 0 but grouping yields no countries, show a message indicating filters excluded items; otherwise render grouped list.
  - Log a concise debug summary with counts for provider/store/extras to aid troubleshooting.

## Edit Locations
- Friendlies augmentation and response parsing: `client/src/components/matches/TodaysMatchesByCountryNew.tsx:417–424`.
- Date filter application: `client/src/components/matches/TodaysMatchesByCountryNew.tsx:467–470`.
- Store fallback and merge:
  - Imports: `selectFixturesByDate` from store; near top with other selectors.
  - Merge into `combinedFixtures` before processing: around `431–440`.

## Verification
- Pick a date where `MyNewLeague2` shows fixtures (e.g., a Colombia league example). Confirm country view lists the same fixtures grouped under the correct country.
- Confirm friendlies appear after augmentation.
- Validate counts in debug logs and ensure no regressions to performance or caching.