## Cause
- The country view switched to strict UTC filtering (`toISOString().split('T')[0]`), but `selectedDate` is a client-local day. When local time is ahead of UTC, early-morning matches can cross the boundary and appear under the wrong day.

## Fix
- Use local date equality for filtering: `format(new Date(fixture.fixture.date), 'yyyy-MM-dd') === selectedDate`.
- Optionally keep `isFixtureOnClientDate(...)` as a guard for non-standard strings.

## Changes
- Update `relevantFixtures` filter in `TodaysMatchesByCountryNew.tsx` to local day equality.
- Keep provider-only input and current grouping.

## Verification
- Check early-morning fixtures; they should now appear under the correct selected local date.
- Confirm counts match the provider date dataset for the selected date.