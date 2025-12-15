## What’s Still Failing

* Error logs show TypeError: “.json is not a function” inside the cached-day and expanded search loops (Tomorrow/Day After/Tuesday). These correspond to our catch blocks:
  * Cached-day loop: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:981–987`
  * Expanded loop: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:1225–1230`
* The stack frames (`…DbHVCFEs.js:9:15407`) map to those loops where response parsing happens.
* Remaining `.json()` sites:
  * Rounds: `313`
  * Live fixtures: `485`
  * Today date fixtures: `601`
  * Cached loop: `697` now uses a guard (but compiled output may still reflect old code or other paths still use `.json()` implicitly).
  * Expanded loop: `1003` likewise uses a guard.

## Root Cause

* Mixed contract at call sites: Some paths expect a `Response` and call `.json()`, others have historically received parsed JSON. When a JSON value reaches a path expecting `Response`, `.json()` throws the TypeError. The cached/expanded loops are the primary sources in the initial load.
* Dev tooling cache can keep old compiled code around briefly, so even fixed sources can still run previous logic until a hard reload. But we should make the code deterministic.

## Fix Strategy (Deterministic Parsing)

1. Replace response parsing in both loops with `httpJson` so call sites always receive JSON:
  * Cached-day loop (693–699):
    * `const fixtures = await httpJson<any[]>("GET", "/api/featured-match/date/${date}", { params: { all: true, skipFilter: true }, timeoutMs: 8000 });`
  * Expanded loop (999–1005): same change.
  * Remove `.json()` and transitional guards.

2. Keep `apiRequest` only where status checks are required:
  * Today date fetch (589–601) relies on `res.ok` and `status`; keep as-is.
  * Live fixtures (481–487) can be `httpJson` if status isn’t critical; otherwise keep `apiRequest` with single `.json()`.

3. Add robust JSON parsing fallback for today date fetch:
  * Use `safeJsonParse(res)` to detect HTML (e.g., overlay) and throw controlled error rather than unexpected tokens.

4. Reduce warning noise on abort/timeouts:
  * Keep the 8s timeout warning, but suppress duplicate logs under a dev-only gate.

5. Hard reload guidance (non-code):
  * Clear dev server cache and perform a hard reload so the compiled chunk reflects new deterministic parsing.

## Expected Outcome

* No “.json is not a function” TypeErrors in cached/expanded loops on initial load.
* Controlled logging on timeouts, with consistent JSON parsing everywhere.

## Next Steps I Will Implement

* Switch cached/expanded loops to `httpJson` and remove `.json()` and guards.
* Optional: convert live fixtures to `httpJson` if acceptable; otherwise keep single `.json()`.
* Add `safeJsonParse` for the today date fetch to prevent HTML parse issues.
* Retain the 8s timeout warning, suppress duplicates in dev.

With these changes, initial load should be error-free and deterministic, regardless of prior cache or tooling state.