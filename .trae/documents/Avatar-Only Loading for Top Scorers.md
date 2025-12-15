## Outcome
- Keep the league selector visible and interactive at all times.
- When switching leagues, show loading only on the player image circles; keep names, positions, teams, and goal badges visible.
- Avoid full-list skeletons during refetch; use stale-while-revalidate for smooth transitions.

## Technical Changes
- Home list: `client/src/components/leagues/HomeTopScorersList.tsx`
  - Query: add `keepPreviousData: true` and read `isFetching` from `useCachedQuery` at 309–428.
  - Rendering: remove/limit the early `isLoading` skeleton return at 873–901 so the selector stays mounted.
  - Players list: at 998–1167, render avatar skeleton (`w-10 h-10 rounded-full bg-gray-200 animate-pulse border-2`) when `isFetching`, otherwise render `MyAvatarInfo`. Keep text/goals always visible.
  - Ensure initial load still shows a minimal list skeleton only if there is no cached data, but keep the selector visible.

- Compact list: `client/src/components/leagues/TopScorersList.tsx`
  - Query: add `keepPreviousData: true`; use `isFetching` alongside `isLoading` at 90–135.
  - Rendering: replace full-row skeleton at 171–185 with avatar-only skeleton when `isFetching && cachedData` is present; keep text/goals.

## UI Details
- Avatar skeleton: `div` with `w-10 h-10 rounded-full bg-gray-200 animate-pulse border-2 border-gray-300` to match existing style.
- Swap logic:
  - While `isFetching`, keep previous scorers data rendered (names/goals) and show skeleton in avatar spot.
  - After fetch resolves, render new scorers immediately; avatars continue to show fallback until their image loads.

## Edge Cases
- Initial mount with no cache: keep the selector visible; show 3-row skeleton with avatar + text placeholders once, then transition to data.
- Errors: display the existing error message block without hiding the selector.

## Verification
- Switch across several leagues and confirm only the avatar circles animate while data refetches; selector remains static.
- Confirm SSR/React Query cache does not flicker by checking `isFetching` transitions.
- Validate dark mode and border colors remain consistent.

## Next Step
- Implement the changes above and run the app to verify the behavior end-to-end.