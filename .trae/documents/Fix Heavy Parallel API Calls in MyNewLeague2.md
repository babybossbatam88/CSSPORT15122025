## Summary

Your cache-first proposal directly removes the hidden MyNewLeague2 loader and hydrates featured data synchronously from localStorage. This is stronger than my original concurrency-based mitigation because it eliminates the offscreen heavy calls entirely and produces instant first paint when cache exists. I recommend implementing your plan, plus two small safeguards.

## Comparison

* Your approach:

  * Pros: Eliminates hidden MyNewLeague2 heavy calls; instant load via synchronous cache; saves fresh data to storage; reduces repeated canvas work with color cache; simpler operationally.

  * Cons: Potential localStorage size/TTL management; risk of stale cache if not updated carefully.

* My earlier approach:

  * Pros: Retains live robustness via visibility gating and concurrency limits; no reliance on localStorage for first paint.

  * Cons: Still allows some background traffic; more complexity.

Given your constraints and the explicit lag root cause, your approach is better for the Home view. We can still refine MyNewLeague2 elsewhere with concurrency control later.

## Implementation Plan

1. Add cache helpers (global scope)

* Add MATCH\_CACHE\_KEY and COLOR\_CACHE\_KEY; implement getStoredCache helper.

1. Synchronous hydration of state

* Replace `useState` initializers for `featuredMatches` and `teamLogoColors` to read from localStorage synchronously.

* Default `isLoading` to `false` when cache exists; remove `loaderCount` and its timeout effect.

1. Optimize color extraction

* Replace `extractDominantColorFromLogo` with RAM + localStorage cache checks; write computed colors back to storage after calculation.

* Keep your existing pixel sampling loop logic; write results via `localStorage.setItem(COLOR_CACHE_KEY, ...)`.

* Add try/catch around localStorage writes to avoid quota errors.

1. Persist fetched matches

* Inside `fetchFeaturedMatches`, when setting new matches in state, also write to localStorage via `localStorage.setItem(MATCH_CACHE_KEY, JSON.stringify(allMatches))` right before returning `allMatches`.

1. Remove hidden MyNewLeague2 loader block

* Delete the entire hidden `<div style={{ display: "none" }}> ... <MyNewLeague2 .../> ...</div>` block to prevent offscreen heavy calls.

1. Image loading priority

* Ensure `MyWorldTeamLogo` and its wrapper allow immediate painting; add `loading="eager"` and `priority={true}` props if supported, or pass through to the underlying `LazyImage` to set `loading="eager"` and `priority='high'`.

## Safeguards

* Wrap localStorage accesses in try/catch; validate JSON contents before use.

* Consider a small TTL for `MATCH_CACHE_KEY` (e.g., store `{ data, timestamp }`) and skip hydration if older than 8h to prevent stale states.

## Afterward

* Verify initial load is instant when cache exists; confirm hidden MyNewLeague2 calls no longer fire; ensure color cache writes/reads work and images paint eagerly.

