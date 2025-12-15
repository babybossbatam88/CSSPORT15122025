## Why 3–5 Day Slides Don’t Appear
- The fetch loop only includes +1 and +2 days:
  - `const dates = [ { +1 }, { +2 } ]` at client/src/components/matches/MyHomeFeaturedMatchNew.tsx:425–428.
- The hidden MyNewLeague2 loaders are inside `display: none` and depend on `loaderCount`, but `loaderCount` state was removed (comment at 251) → nothing renders and it’s invisible anyway: 2576–2595.
- There is no progressive append of +3/+4/+5 to `allMatches` after initial load.

## Fix
1) Extend fetch window
- Add +3, +4, +5 to `dates` with labels (e.g., “In 3 days”, “In 4 days”, “In 5 days”).
- Fetch with `httpJson` and apply the same filters/dedupe as existing days.
- Limit to 2 slides per added day by slicing.

2) Progressive append (preferred)
- After the initial two days complete, schedule idle-prefetch of +3/+4/+5 and append to `allMatches` → rebuild via `buildSlides`.
- Persist to cache (`MATCH_CACHE_KEY`) so refresh shows immediately.

3) Remove the hidden loader block entirely
- Delete the `display:none` block at 2576–2595 and any `loaderCount` references.

4) Parsing consistency
- Use `httpJson` in the added-day fetches to avoid `.json()` TypeErrors; keep `apiRequest` where status inspection is needed.

## Expected Outcome
- Initial slides (today, +1, +2) render; within an idle moment, +3/+4/+5 append with exactly 2 slides each.
- No background invisible loaders; no parsing errors.

## I Will Implement
- Update `dates` array and fetch logic to include +3/+4/+5 using `httpJson`, apply filters, dedupe, and slice to 2 per day.
- Add progressive append after initial load.
- Remove hidden MyNewLeague2 loader block.
- Persist updated slides to cache for fast subsequent loads.