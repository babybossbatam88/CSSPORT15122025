## Targets
- Duplicate key in league→country map
- Undefined penalty values in penalty display
- Incorrect use of translateLeagueName on a limited object
- Narrowing for unknown cachedData

## Changes
1. Duplicate key
- Inspect the country mapping object around ~2850 and remove/merge the duplicate numeric key (e.g., `73`) so each league ID maps once.

2. Penalty values
- Guard `penaltyHome`/`penaltyAway` accesses (lines ~3546, ~3558):
  - Use optional chaining and nullish coalescing; render only if numbers are present.
  - Example: `const ph = score?.penalty?.home ?? penaltyHome ?? null; const pa = score?.penalty?.away ?? penaltyAway ?? null; if (ph != null && pa != null) { ... }`.

3. translateLeagueName reference
- Ensure calls use the correct helper:
  - If a local `translateLeagueName(name)` function exists, call that directly.
  - Otherwise destructure `translateLeagueName` from `useLanguage()` rather than `{ t, currentLanguage }`.

4. cachedData narrowing
- Narrow type before usage:
  - `const cached = Array.isArray(cachedData) ? cachedData : [];` or cast to expected `FixtureData[]` when safe.

## Verification
- Re-run diagnostics; ensure all TypeScript errors are cleared.
- Review the UI paths touched: penalty banner and league header remain identical visually.
- Keep all styles, logic, and ordering unchanged except for safeguards and correctness fixes.