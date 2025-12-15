## Goal
- Show all country league fixtures for the selected date in `TodaysMatchesByCountryNew.tsx` without depending on `MyNewLeague2` store data.

## Data Strategy
- Primary: `GET /api/fixtures/date/{selectedDate}?all=true` via `useCentralData()`
- Secondary: `POST /api/leagues/batch/fixtures` with a shared `leagueIds` list to fill gaps the provider may miss
- Union: render the deduped union of provider + batch for the selected date

## Implementation
1. Remove auxiliary sources
- Delete store merge (`selectFixturesByDate`) and Friendlies augmentation code paths
- Set `combinedFixtures = providerFixtures` initially

2. Add batch fetch (parallel)
- `useQuery(["countryView","batch",selectedDate], queryFn)` → `POST /api/leagues/batch/fixtures` with `{ data: { leagueIds, date: selectedDate } }`, parse `res.json()`, use `data.fixtures`
- Use a shared `leagueIds` constant file to avoid drift with the league component

3. Date filter harmonization
- Introduce `isOnSelectedDate(dateStr, selectedDate): boolean` that returns `isFixtureOnClientDate(...) || format(new Date(dateStr),'yyyy-MM-dd')===selectedDate`
- Apply to both provider and batch fixtures before union

4. Union & dedupe
- `unionById = new Map()` keyed by `fixture.id`, insert provider fixtures first, then batch
- Exclude only invalid entries (missing `fixture.id`, `teams`, `league`); do not apply store exclusion filters

5. Grouping & display
- Resolve `country = league.country` when present; otherwise map known `league.id → country` and finally fall back to heuristics/"Unknown"
- Group `country → leagues → matches`, sort countries (World/Europe first, then popular, then others), sort leagues by popularity then name

6. Diagnostics (dev-only)
- Log counts: provider total, batch total, union total; diff sets by fixture IDs to observe coverage gaps
- Keep logging behind a flag to avoid noise in production

7. Caching & performance
- `staleTime` 5–10 min; `refetchOnWindowFocus: false`; minimal retries
- Optionally enable batch fetch only when provider count < threshold or missing key leagues, to reduce network load

## Alternatives
- Provider-only: simplest; relies fully on backend coverage
- Batch-only: ensures targeted coverage for popular leagues; more network cost

## Verification
- Pick a date with World and Colombia fixtures; confirm union shows all in the correct countries
- Validate no league names appear as country headers; counts match expectations; performance is stable