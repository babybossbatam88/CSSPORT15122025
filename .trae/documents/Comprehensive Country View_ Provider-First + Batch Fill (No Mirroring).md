## Data Sources
- Primary: `GET /api/fixtures/date/{selectedDate}?all=true` via `useCentralData()`
- Fallback: `POST /api/leagues/batch/fixtures` with shared `leagueIds` (same list the league component uses), but triggered only when provider looks incomplete

## Shared Inputs
- Create `lib/popularLeagueIds.ts` exporting the union of popular IDs (include 7902, 860, 7566, 1039). Import in both components for consistency

## Fallback Trigger (Independence Preserved)
- Enable batch query only when:
  - Provider count `< MIN_COUNT` (e.g., 30), OR
  - Missing key leagues: `[39, 140, 135, 78, 2, 3, 848].some(id => providerMissing(id))`
- `providerMissing(id)` checks presence by `league.id` in provider fixtures for the selected date

## Batch Query
- `useQuery(["countryView","batch", selectedDate], queryFn, { enabled, staleTime: 10*60*1000, refetchOnWindowFocus: false, retry: 2 })`
- `queryFn`: `POST /api/leagues/batch/fixtures` with `{ data: { leagueIds, date: selectedDate }, headers: { 'Content-Type':'application/json' } }`, then `await res.json(); return data.fixtures || []`
- Add `AbortController` with `timeoutMs: 8000` to avoid stalls

## Union & Dedupe
- Build `mergedFixtures` without store:
  - `const map = new Map<number, Fixture>()`
  - Insert all provider fixtures first (preferred source), then insert batch fixtures only when `!map.has(fixture.id)`
- Date filter: local day equality: `format(new Date(fixture.fixture.date),'yyyy-MM-dd') === selectedDate`

## Inclusion Rules
- Require minimal validity: `fixture.id`, `league`, `teams.home/away` present
- Do NOT apply store exclusion filters; show full coverage for the selected date

## Country Mapping
- Prefer `league.country`
- If missing, use a `leagueId -> country` lookup (`lib/leagueCountryMap.ts`)
- Final fallback: heuristic buckets (World/Europe/Asia/North America/South America/Africa); use `Unknown` when necessary (never drop items)

## Grouping & Display
- Group `country -> league -> matches`
- Sort countries: World/Europe first, then countries with popular leagues, then others
- Sort leagues: popular first, then alphabetical
- Ensure country header always shows country name; league names appear inside the expanded country section

## Diagnostics (Dev Only)
- Log counts: `providerCount`, `batchCount`, `mergedCount`
- Diff samples: `onlyInBatch` and `onlyInProvider` fixture IDs/leagues
- Missing key leagues list (to verify fallback triggers)

## Performance & Caching
- Batch only when provider is incomplete (keep network minimal)
- `staleTime`: 10 minutes; `refetchOnWindowFocus`: false; `retry`: 2
- Use `AbortController` and a safe `timeoutMs` to avoid UI stalls

## Verification
- On a date with popular leagues in MyNewLeague2, confirm country view shows those fixtures plus additional leagues
- Check early/late fixtures: grouped under the correct selected local date
- Validate totals and live badges per country/league are correct

## No Mirroring
- Country view never reads from store or MyNewLeague2 outputs
- It derives independently from provider + on-demand batch union, guaranteeing comprehensive coverage without coupling