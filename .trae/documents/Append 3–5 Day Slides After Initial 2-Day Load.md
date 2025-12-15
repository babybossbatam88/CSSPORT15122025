## Goal
- After the first two days of fixtures load in `MyHomeFeaturedMatchNew.tsx`, progressively append slides for day +3, +4, and +5, exactly 2 slides per day.

## Approach
- Progressive loading: wait until initial 2-day data is set, then idle-prefetch extra days and append to the existing carousel.
- Keep it cache-first and low overhead; reuse the current filtering/dedup logic and `apiRequest`.

## Implementation Steps
1. State & flags
- Add `hasLoadedInitialDays` and `hasLoadedExtraDays` flags.
- Add `extraSlides` state keyed by date: `{ [yyyy-MM-dd]: Slide[] }`.

2. Trigger after initial load
- In the effect where initial featured data completes, set `hasLoadedInitialDays=true`.
- When true, schedule `prefetchAdditionalDays([3,4,5])` via `requestIdleCallback` or `setTimeout(0)`.

3. Fetch & filter per extra day
- For each date (today+3, +4, +5):
  - Use `apiRequest("GET", "/api/featured-match/date/:date", { params: { all:true, skipFilter:true }, timeoutMs: 8000 })`.
  - Reuse the same client-side filters (priority leagues, valid teams, exclude women/oberliga/regionalliga, exclude stale ended, etc.).
  - Deduplicate with the existing `fixtureMap` using fixture id.

4. Build exactly 2 slides per day
- Use existing `buildSlides(...)` or create `buildSlidesLimited(matches, 2)` to slice to two slides.
- Store in `extraSlides[date]`.

5. Append to UI
- Merge slides: `finalSlides = [...initialSlides, ...extraSlides[day3], ...extraSlides[day4], ...extraSlides[day5]]`.
- Ensure carousel/dots/prev-next controls receive the new array and update indices safely.

6. Concurrency & abort
- Limit parallel fetches to 1–2; use `AbortController` per request with 8s timeout.
- Recognize `AbortError` and skip logging (info only).

7. Caching & TTL
- Persist added slides to `MATCH_CACHE_KEY` with existing structure; include new dates.
- Add TTL (~8 hours) to avoid hydrating stale extra days.

8. Verification
- Refresh and confirm: initial two days render, then extra day slides append without UI flash.
- Check console: only one summary log in dev; no warnings/errors.

## Expected Outcome
- After initial two days, the carousel smoothly expands with 2 slides for day +3, +4, +5, with minimal network and clean console.
