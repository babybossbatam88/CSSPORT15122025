## Findings
- Warning and error lines in `client/src/components/matches/MyHomeFeaturedMatchNew.tsx`:
  - `console.warn` on rounds fetch failure: MyHomeFeaturedMatchNew.tsx:322.
  - Verbose `console.log` for refresh triggers and fetch phases: MyHomeFeaturedMatchNew.tsx:414, 435–441, 478–500, 507, 516.
  - Live matches summary log: MyHomeFeaturedMatchNew.tsx:561–563.
  - Live fetch error: `console.error("Error fetching live matches")` MyHomeFeaturedMatchNew.tsx:565–567.
  - Date-based fetch flow downgraded to `console.warn`: start 576, date 587, received count 602, filtered count 669, aborted timeout 674, error 676, complete 684.

## What Errors You’ll See
- `❌ [MyHomeFeaturedMatchNew] Error fetching live matches` when live endpoint returns non-OK or network issues (565–567).
- `❌ [MyHomeFeaturedMatchNew] Error fetching date-based fixtures` for non-OK or network errors (676). Abort timeouts log as warning (674).
- The rest are high-visibility warnings during normal operation: start, date, totals, filtered totals, completion.

## Recommendations
- Suppress expected aborts from this module in dev: treat `AbortError` as info, not error, for both live and date queries.
- Reduce verbose logs in non-error paths to `debug` or gate by `import.meta.env.DEV`.
- Add one consolidated summary after successful fetch instead of multiple intermediate warns to cut noise.
- Include fixture counts and league IDs only when `forceRefresh` or first paint.

## Proposed Changes (After Approval)
- Wrap logs under a local `debugEnabled` flag (enabled in dev) and downgrade non-critical logs to `console.debug`.
- In catch blocks, branch on `AbortError` and log with `console.info`; keep `console.error` only for actual failures.
- Collapse multiple warn logs in the date-based path into a single summary line with totals and duration.

## Expected Outcome
- Cleaner console during initial load; only actionable errors remain.
- Aborts and routine flow no longer flood the console while retaining useful visibility in dev.