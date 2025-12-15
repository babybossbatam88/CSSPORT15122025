## Current Slide Construction
- Slides are built from per-day lists in `MyHomeFeaturedMatchNew.tsx:2069–2179` and assembled via `buildSlides` in `client/src/lib/featuredSort.ts:30–49`.
- Per-day limits:
  - Today: 3 live + 3 ended + 3 upcoming
  - Tomorrow (+1): 2
  - In 2 days (+2): 2
  - In 3 days (+3): 2
  - Later (+4/+5): all
- Lists come from two sources:
  - Provider fixtures (`providerFixturesByDate[...]`) populated by hidden `<MyNewLeague2 />` loaders.
  - Fallback fixtures (`featuredMatches`) built by date fetches.

## Why +2 and +3/+4/+5 May Not Show
1) Provider fixtures never populated
- `providerFixturesByDate` starts empty (`useState({})` at 250) and hidden pre-loaders depend on `loaderCount`, which was removed; additionally the block is `display: none` (2576–2595). Thus provider lists for +3/+4/+5 are empty.

2) Fallback misses dates beyond +2
- The cached and expanded fetch loops only iterate `dates = [Tomorrow, Day After]` (425–428), not +3/+4/+5, so `fallbackFlat` contains today/+1/+2 only; +3/+4/+5 lists are empty unless provider fills them.

3) Timezone offset misclassification
- `offsetOf` uses `differenceInCalendarDays(parseISO(toDateStr(m.fixture.date)), parseISO(todayStr))` (2114–2115). Converting to ISO UTC may shift dates across midnight, classifying a +2 match as +3 or vice versa if local tz differs, reducing expected list membership.

4) Filters eliminate candidates
- Additional filters exclude women’s and lower leagues (747–799), club friendlies without popular teams, and conflicting statuses/time windows; this can reduce +2/+3 counts.

5) Slice limits
- `buildSlides` caps +2 and +3 to 2 slides each; if lists are too small after filters, you may not see any; later (+4/+5) has no cap but needs data.

## What To Change (No Edits Yet)
- Populate +3/+4/+5 via fallback:
  - Extend date fetch loops to include +3/+4/+5 using `httpJson` and apply the same filters/dedupe.
- Remove hidden loader block and `loaderCount`; implement progressive append of +3/+4/+5 after initial load (idle or timeout) and update `allMatches`.
- Fix offset calculation to be timezone-stable:
  - Use local calendar-day comparison (e.g., `differenceInCalendarDays(new Date(m.fixture.date), new Date())` without ISO normalization) or apply `startOfDay` in local tz to both sides.
- Temporarily relax aggressive filters to confirm visibility:
  - Disable lower-league exclusions to test whether +2/+3 slides appear.
- Keep per-day limits or adjust if you need more than 2 per future day.

## Expected Outcome
- +2 (Day After Tomorrow) slides appear consistently.
- +3/+4/+5 populate after initial load via progressive append, with clear caps (2 each for +3; all for later).
- No off-by-one due to timezone conversion; filters no longer suppress intended matches.

## Next Steps After Approval
- Implement extended date fetch (+3/+4/+5) and progressive append.
- Remove hidden loader, rely on clean fallback.
- Adjust `offsetOf` to local-day comparison.
- Validate with a hard reload and confirm dots/slide navigation reflect new items.