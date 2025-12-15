## Goal

* Make `TodaysMatchesByCountryNew.tsx` use the same UTC date filter as `MyAllLeagueList.tsx` and keep provider-only input.

## Changes

* Update `relevantFixtures` filter to use `new Date(fixture.fixture.date).toISOString().split('T')[0] === selectedDate` exclusively.

* Remove `isFixtureOnClientDate` import and usage.

* Keep existing provider-only combinedFixtures; no store merge and no batch augmentation.

## Verification

* Confirm fixtures shown match provider date endpoint exactly across both components for the selected date.

* Ensure no new lints are introduced and that performance remains unchanged.

