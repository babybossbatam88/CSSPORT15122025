## Root Cause
- The home carousel merges provider fixtures from `MyNewLeague2` with a fallback `featuredMatches` API, then deduplicates and reorders them (`client/src/components/matches/MyHomeFeaturedMatchNew.tsx:2016–2031`).
- Provider fixtures are stored in local state (`providerFixturesByDate`) but are not wired to `MyNewLeague2` callbacks; when empty, the component uses the fallback source, introducing mismatches and “unknown league” items.
- Additional filtering rules (`excludeByRules`, country blacklist) differ from `MyNewLeague2`’s processing (`MyHomeFeaturedMatchNew.tsx:126–134`), further diverging results.

## Goal
Render slides using only fixtures produced by `MyNewLeague2.tsx`, with no fallback or external mixing, and enforce the exact slide layout:
- Slides 1–3: today’s live
- Slides 4–6: today’s upcoming
- Slides 7–9: today’s ended
- Slides 10–11: tomorrow upcoming
- Slides 12–13: in two days upcoming
- Slides 14–15: in three days upcoming

## Data Source Strategy
- Use `MyNewLeague2` as the single source of truth. It already fetches, normalizes, and dispatches fixtures, and supports a sharing hook: `onFixturesLoad?: (fixtures: FixtureData[]) => void` (`MyNewLeague2.tsx:146`).
- Instantiate `MyNewLeague2` invisibly in `MyHomeFeaturedMatchNew` for dates: today, +1, +2, +3. Pass `onFixturesLoad(date)` callbacks to populate `providerFixturesByDate[date]`.
- Do not use `featuredMatches` API or popular-league expansion paths in the carousel; all rendering derives from `providerFixturesByDate` only.

## Slide Builder Rules
Implement a strict builder that only consumes provider fixtures:
- Classify by status via existing `classifyByStatus` helper.
- Today:
  - Live → take up to 3 for slides 1–3
  - Upcoming → take up to 3 for slides 4–6
  - Ended → take up to 3 for slides 7–9
- Future days:
  - Tomorrow upcoming → take up to 2 for slides 10–11
  - In two days upcoming → take up to 2 for slides 12–13
  - In three days upcoming → take up to 2 for slides 14–15
- Sorting: stable by `fixture.date` ascending; dedupe by `fixture.id`.
- If any bucket under-fills, do not backfill from other buckets or external sources; show fewer slides rather than mixing.

## Filtering and Safety
- Apply `isValidFixture` and exclude “unknown league” by requiring `league.id` and `league.name` and visible teams.
- Reuse `excludeByRules` for country/league blacklist from `MyHomeFeaturedMatchNew` to keep noise out.
- Optional: add an allowlist of league IDs if you want tighter control later.

## Implementation Steps
1. Wire provider
   - In `MyHomeFeaturedMatchNew`, render four hidden `MyNewLeague2` instances with `selectedDate` set to today, +1, +2, +3.
   - For each, pass `onFixturesLoad(handleFixturesLoadForDate(date))` to populate `providerFixturesByDate[date]` (the handler already exists at `MyHomeFeaturedMatchNew.tsx:196–205`).
2. Remove fallback mixing
   - In the `allMatches` memo (`MyHomeFeaturedMatchNew.tsx:2009–2119`), delete the fallback path using `featuredMatches` and the expansion over popular leagues.
   - Build the `ordered` slides solely from `providerToday`, `providerTomorrow`, `providerIn2`, `providerIn3` (and ignore laterDates).
3. Build strict slides
   - Implement a local `buildStrictSlidesFromProvider` that maps classified lists into the exact slide indexes, returning an array length ≤ 15.
   - Update navigation and dot indicators to reflect the new max slide count (15), and disable arrows beyond bounds.
4. Rendering and UI
   - Keep existing card rendering and styling; only change the source arrays.
   - Ensure the “Featured Match” badge and score/status reflect provider data.
5. Verification
   - Add a small unit test (if test harness exists) for `buildStrictSlidesFromProvider` with mocked provider fixtures across dates.
   - Manually verify in the browser that:
     - No items appear from the fallback `featuredMatches` API
     - Slide counts and ordering match spec; arrows/dots cap at 15
     - Unknown league fixtures are excluded.

## Edge Cases
- If provider returns fewer than required matches for a bucket, that bucket shows fewer slides; no cross-bucket or external backfill.
- Live status normalization uses provider’s status; ensure status classification treats `LIVE`, `1H`, `2H`, `ET`, etc. as live and `FT`, `AET`, `PEN` as ended (reuse current `classifyByStatus`).

## Deliverables
- Updated `MyHomeFeaturedMatchNew` using only provider fixtures
- Strict slide builder meeting the 1–15 layout
- Verification notes and a minimal test for the builder