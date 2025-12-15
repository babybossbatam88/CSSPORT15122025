## Goal
- Reduce first-time load latency for `MyHomeFeaturedMatchNew.tsx` by showing 1–3 featured slides immediately, then progressively hydrate the rest.

## Network & Data Fetch
- Dual-path fetch on mount (file: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx`):
  - Fire two small queries in parallel: live (`/api/featured-match/live?skipFilter=true`) and today (`/api/featured-match/date/{yyyy-MM-dd}?all=true&skipFilter=true`), return only top 3 using `PRIORITY_LEAGUE_IDS`.
  - As soon as either returns ≥1 match, render `initialFeaturedSlides` and skip skeletons.
  - Keep the existing expanded sweeps (today+N days) running in the background to build the full `allMatches` list.
  - Use `AbortController` to cancel the long sweeps if we’ve already built ≥6 slides to save time on slow networks.

## Caching & Placeholder
- LocalStorage bootstrap:
  - Read last `MATCH_CACHE_KEY` and pass as `placeholderData` to the initial queries (avoid blank UI).
  - Use `initialDataUpdatedAt` to mark cache as fresh for ~10–20s.
- React Query tuning:
  - `staleTime: 15s` for live/today initial queries, `keepPreviousData: true` to avoid flicker on date changes.
  - Longer `staleTime` for background sweeps.

## Rendering Optimization
- Render only the current slide and its neighbors (±1) until full data arrives:
  - In the carousel map, slice to `[currentIndex-1, currentIndex, currentIndex+1]` when `allMatches` length > 3.
  - Defer mounting offscreen slides until navigation (reduces layout and image work).
- Defer heavy UI work to idle:
  - Move color extraction (`canvas`) and gradient building to `requestIdleCallback` and only for visible slides (`2294–2330`, `2418–2430`, `2950–2957`, `3125–3133`).
  - Compute `rounds` via `/api/fixtures/rounds` lazily when a slide becomes visible (currently `315–340`).

## Images & Assets
- For visible logos only:
  - `loading="eager"` and `fetchpriority="high"` for current slide’s league and team logos.
  - Set `loading="lazy"` and `fetchpriority="low"` for non-visible slides.
- Preconnect and cache:
  - Add `<link rel="preconnect" href="/api/team-logo">` and `<link rel="preconnect" href="/api/league-logo">` at app root.
  - Ensure HTTP caching headers for logo endpoints; keep size to the smallest that matches rendered dimensions.
- Reduce filters on initial paint:
  - Drop expensive `filter: drop-shadow(...)` until idle to reduce paint cost on the first frame.

## Scheduling & UX
- Use `useTransition`/`useDeferredValue` to decouple slide updates from network completion; already present, but increase transition budget for first paint.
- Keep countdown logic only for visible slide; pause timers for offscreen slides (countdown: `2331–2416`).
- Limit slide indicators to the first 6 until full data arrives to reduce DOM nodes (`3302–3321`).

## Integration Points (Concrete Edits)
- Initial fetch orchestration: `fetchFeaturedMatches` (365–1759) — add parallel short queries with fast-path render and background sweeps controlled by `AbortController`.
- Placeholder & query config: where `isLoading` and skeletons are shown (2458–2519) — switch to immediate render when `initialFeaturedSlides.length > 0`.
- Carousel rendering: navigation and slide container (2599–2639) — render only current and neighbors until hydration.
- Lazy rounds fetch: only when a slide becomes visible (315–340).
- Image loading attributes: adjust `LazyImage` and team logos in the visible slide (2674–2686, 2981–2985, 3175–3179).

## Verification
- Measure time-to-first-slide on a cold start; should show a featured slide as soon as one small query returns.
- Confirm that full `allMatches` populates progressively and navigation continues to work smoothly.
- Validate that live overlays update correctly on the currently visible slide and do not regress.