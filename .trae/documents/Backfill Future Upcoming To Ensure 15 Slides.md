## Goal
Keep today and tomorrow buckets fixed, and when in-2-days or in-3-days upcoming are missing, backfill those four slots from in-4-days then in-5-days upcoming, capping at 15 slides total.

## Changes
- Add hidden `MyNewLeague2` providers for +4 and +5 days to populate `providerFixturesByDate`.
- Extend `allMatches` to read `providerIn4` and `providerIn5`, strictly filtering by each date.
- Update `buildStrictSlidesFromProvider` to accept backfill lists and fill only the in-2-days and in-3-days slots from day-4 then day-5 upcoming, preserving order and deduping by fixture id.
- Maintain current strict mapping for: 1–3 today live, 4–6 today upcoming, 7–9 today ended, 10–11 tomorrow upcoming. Only 12–13 and 14–15 are backfillable.

## Implementation Steps
1. Create `in4daysStr`, `in5daysStr` date keys and mount two more hidden `MyNewLeague2` instances.
2. Read and filter `providerIn4`, `providerIn5` by exact date string.
3. Modify `providerSlides.ts` to support backfill from day-4/day-5 upcoming for slots 12–15.
4. Update the call site in `MyHomeFeaturedMatchNew.tsx` to pass backfill lists into the strict builder.
5. Validate with a smoke test that empty in-2/in-3 buckets are filled from day-4/day-5 up to 15 slides.

## Safety
- Continue requiring valid `league.id` and existing teams.
- Deduplicate by `fixture.id` globally.
- Never exceed 15 slides; if backfill insufficient, show fewer slides.

## Deliverables
- Updated provider-only carousel supporting backfill from +4/+5 days
- Utility builder updated to fill only the last four slots
- Smoke test updated to cover backfill behavior