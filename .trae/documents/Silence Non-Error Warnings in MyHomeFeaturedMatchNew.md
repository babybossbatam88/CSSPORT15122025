## What’s Happening
- On refresh, the component logs multiple `console.warn` messages even for normal flow (start, date, totals, completion) and logs warnings for expected aborts (8s timeout) in the date-based fetch. These show as warnings despite being non-errors.
- Actual errors appear when the live or date endpoints fail; these are logged via `console.error` in catch blocks.

## Goal
- Show no warnings on normal refresh and no warnings for expected timeouts/cancellations. Only log real failures as errors.

## Changes (No Side Effects Yet)
1. Add a local debug gate
- `const debugEnabled = !!import.meta.env.DEV && false;`
- Helper: `const debug = (...a) => { if (debugEnabled) console.debug(...a) };`
2. Downgrade non-error logs
- Replace `console.warn`/`console.log` in the success path with `debug(...)` and combine multiple phase logs into one summary after success: counts, date, duration.
3. Classify aborts/timeouts
- In catch blocks, if `error.name === 'AbortError'` or message includes `timeout`/`aborted`, log `console.info` (or nothing) and return; only use `console.error` for real failures.
4. Optionally gate by first paint/force refresh
- Only emit the single summary when `forceRefresh || featuredMatches.length === 0`.
5. Add cache TTL check before fetch
- If local cache is fresh (<8h), skip fetch and skip logs entirely.

## Expected Outcome
- No warnings during a normal refresh; aborts/timeouts are silent or informational; only genuine failures emit errors. Console stays clean in production.

## After Approval
- Implement the logging helpers and replacements in `client/src/components/matches/MyHomeFeaturedMatchNew.tsx` and add a quick TTL check before triggering fetch; verify with a page refresh that the console shows no warnings or only a single debug summary in dev.