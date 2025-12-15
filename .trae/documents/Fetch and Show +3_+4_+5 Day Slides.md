## Changes To Make
- Extend `dates` array to include +3, +4, +5:
  - `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:425–428` → add
    - `{ date: format(addDays(today, 3), "yyyy-MM-dd"), label: "In 3 Days" }`
    - `{ date: format(addDays(today, 4), "yyyy-MM-dd"), label: "In 4 Days" }`
    - `{ date: format(addDays(today, 5), "yyyy-MM-dd"), label: "In 5 Days" }`
- Use `httpJson` for these date fetches to avoid `.json()` TypeErrors in the cached/expanded loops.
- Progressive append:
  - After initial two-day load completes, schedule idle-prefetch of +3/+4/+5 and append exactly two slides per day to `allMatches`; persist to cache for subsequent refresh.
- Remove hidden loader block (2576–2595) and any `loaderCount` references.
- Fix offset classification to local calendar days to avoid off-by-one:
  - Replace ISO normalization in offset computation with local `differenceInCalendarDays(new Date(m.fixture.date), new Date())` or `startOfDay` comparisons.

## Expected Result
- Slides for +3 days appear immediately; +4/+5 appear after initial load via progressive append.
- No TypeErrors; dots and navigation will reflect added slides.