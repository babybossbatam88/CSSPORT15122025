## Goal
- Ensure `TodaysMatchesByCountryNew.tsx` always shows a superset of fixtures compared to `MyNewLeague2.tsx`, without mirroring or depending on store data.

## Data Sources
- Primary: `GET /api/fixtures/date/{selectedDate}?all=true` via `useCentralData()` (provider date feed).
- Fallback: `POST /api/leagues/batch/fixtures` with a shared `leagueIds` list to fill gaps.

## League IDs (Shared)
- Extract the league IDs currently used in `MyNewLeague2.tsx:651–657` (including 7902, 860, 7566, 1039) to `lib/popularLeagueIds.ts`.
- Import this list in both components to avoid drift.

## Batch Fallback Logic
- Add `useQuery(["countryView","batch", selectedDate])` in `TodaysMatchesByCountryNew.tsx`:
  - `queryFn`: POST `/api/leagues/batch/fixtures` with `{ data: { leagueIds, date: selectedDate } }` and `await res.json()`.
  - `enabled`: only when provider is clearly incomplete, e.g.:
    - `providerFixtures.length < MIN_COUNT` (e.g., 30), OR
    - Missing key leagues: `[39, 140, 135, 78, 2, 3, 848].some(id => providerMissing(id))`.
  - Tuning: `staleTime 10 min`, `refetchOnWindowFocus false`, `retry 2`.

## Union & Dedupe (No Store)
- `mergedFixtures = union(providerFixtures, batchFixtures)` keyed by `fixture.id` using a `Map<number, Fixture>`; provider wins on conflicts.
- Keep provider-only independence; do not read from store or mirror `MyNewLeague2`.

## Date Matching
- Use local day equality to match the selected date: `format(new Date(date), "yyyy-MM-dd") === selectedDate` in both provider and batch paths.
- Optional config to switch to UTC equality if you want backend bucket alignment.

## Validity & Inclusion
- Require minimal fields: `fixture.id`, `league`, `teams.home/away`. If batch fixes incomplete provider items, include the batch version.
- Do not apply store’s `shouldExcludeFixture`; show full coverage.

## Country Mapping
- Prefer `league.country`. If missing, map `league.id → country` via a small lookup file (e.g., `lib/leagueCountryMap.ts`).
- Final fallback: heuristic buckets (World/Europe/Asia/etc.). Never drop due to missing country; use `Unknown` grouping when necessary.

## Grouping & Rendering
- Group `country → leagues → matches`, identical sorting rules as today.
- Ensure the country header labels are always country names; league names appear only within league rows.

## Diagnostics (Dev-Only)
- Log counts and diffs:
  - `providerCount`, `batchCount`, `mergedCount`.
  - `onlyInBatch`, `onlyInProvider` fixture ID samples.
  - Missing key leagues list.
- Keep behind a dev flag or environment setting.

## Performance & Caching
- Batch only on incomplete provider data; avoid duplicate work.
- Use `AbortController` for timeout protection (8–10s).
- Preload next-day date sparingly to avoid load spikes.

## Verification
- Pick dates where `MyNewLeague2` shows popular leagues; confirm country view shows those plus more.
- Check early/late fixtures render with the correct selected local date.
- Validate country grouping totals and live badges match expectations.

## No Mirroring
- Country view does not depend on store or `MyNewLeague2` outputs; it derives data from provider-plus-batch union independently.
- Guarantees comprehensive coverage even when provider omits leagues for the selected date.