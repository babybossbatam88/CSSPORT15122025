## Goal
- On initial load, immediately render match cards for 2–3 priority leagues at the top, without waiting for all leagues.

## Current Behavior (Summary)
- `client/src/components/matches/MyNewLeague2.tsx` fetches fixtures for 46 leagues in one batch and then renders grouped league sections.
- Uses `@tanstack/react-query` for fetching and caching (batch fixtures at ~1084–1153; live overlays at ~1155–1169).
- Grouping/sorting by league and status happens around ~1314–1512; rendering of league sections and match cards around ~2394–3571.
- A `priorityLeagues` array exists (~1078), but the batch request still sends the full `leagueIds` (lines ~1096–1104).

## Proposed Changes
- Split fetching into two concurrent queries:
  - Primary query: fetch only the top 2–3 priority leagues first and render them immediately.
  - Secondary query: fetch the remaining leagues in the background and append their sections when ready.
- Expand the top 2–3 leagues by default; keep others collapsed initially. Maintain the existing grouping and card UI.
- Keep live overlays (`/api/fixtures/live/selective`) and ended-match caching working for both primary and secondary fixtures.

## Data Fetching Strategy
- Define `PRIMARY_LEAGUE_COUNT` (default 3; configurable via prop).
- Derive `primaryLeagueIds` from existing `priorityLeagues.slice(0, PRIMARY_LEAGUE_COUNT)` and `secondaryLeagueIds = leagueIds.filter(id => !primaryLeagueIds.includes(id))`.
- Create two queries:
  - `useQuery({ queryKey: ["myNewLeague2","fixtures","primary", selectedDate], queryFn: POST /api/leagues/batch/fixtures { leagueIds: primaryLeagueIds, date }, enabled: true, staleTime/refetchInterval from dynamic config })`.
  - `useQuery({ queryKey: ["myNewLeague2","fixtures","secondary", selectedDate], queryFn: same endpoint with `secondaryLeagueIds`, enabled: true (non-blocking to UI), longer `staleTime`, slower `refetchInterval` })`.
- Merge results as `allFixtures = [...primaryFixtures, ...secondaryFixtures]` for store dispatch and callbacks, but render primary sections immediately to achieve fast first paint.
- Continue the live-selective overlay (`GET /api/fixtures/live/selective`) with the same enablement for today; apply overrides to whichever fixtures are present; re-apply when secondary data arrives.

## Rendering Changes
- Compute two grouped dictionaries: `groupedPrimary` and `groupedSecondary` using the existing grouping logic (~1314–1420).
- Render:
  - Top section: map over `groupedPrimary` leagues first; force them to be expanded initially.
  - Secondary section: map over `groupedSecondary` leagues; keep collapsed by default; render once their query finishes.
- Keep the existing sort within league (status-priority comparator ~1421–1487) and the league ordering; within each group use `classifyByStatus` to arrange `live`, then `upcoming`, then `ended` for match cards.

## Immediate Load Behavior
- The primary query is enabled on mount and fetches a small payload, so the top 2–3 leagues render as soon as the first response completes.
- Show a small skeleton only for the primary section while it loads; do not block on secondary.
- Secondary query runs concurrently; append remaining leagues seamlessly when ready.

## State Initialization
- Initialize `expandedLeagues` to include `primaryLeagueIds` so they show expanded by default.
- Leave `collapsedLeagues` untouched for secondary leagues; existing toggle handlers still apply.

## Edge Cases & Fallbacks
- If a priority league has zero matches on the selected date, fall back to the next league ID in `priorityLeagues` until 2–3 leagues are filled.
- If the primary query errors but secondary succeeds, render available secondary leagues and show an error card for the primary section.
- Maintain localStorage caching for ended matches per league+date for both primary and secondary.

## Integration Points (Concrete Locations)
- Insert the dual-query setup near the current batch `useQuery` (~1084–1169) and switch consumers to union of results.
- Adjust initial `expandedLeagues` around state init (~629–637) to include `primaryLeagueIds`.
- Rendering split is applied where league cards are mapped (~2394–3571), first rendering `groupedPrimary` then `groupedSecondary`.

## Optional Enhancement
- Later, replace the static `priorityLeagues` with dynamic selection using `pickTopLeagueIdsByCount(matches, priority)` from `client/src/lib/featuredSort.ts` to favor leagues with more fixtures today. For the immediate-load requirement, start with the static list to avoid precomputation.

## Verification
- Unit: add small tests for `pickTopLeagueIdsByCount` (already present) and the grouping helper to ensure leagues are split correctly.
- Manual: run the client and confirm on today’s date the top 3 leagues render within the first response, and the remaining leagues appear shortly after.
- Performance: observe network — first call should be a small batch; secondary payload larger; time-to-first-contentful-paint improves.
