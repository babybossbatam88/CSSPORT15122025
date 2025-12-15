## Cause
- `apiRequest` currently returns parsed JSON (via `httpJson`), but call sites treat it like a `Response` and call `.json()`. That throws `TypeError: (intermediate value).json is not a function` in `MyHomeFeaturedMatchNew` when fetching cached days (e.g., Tuesday, Wednesday).

## Fix
1. Make `apiRequest` return a real `Response` by switching its internal call from `httpJson` to `httpRequest`.
2. Keep `httpJson` exported for modules that need direct JSON.
3. Verify `MyHomeFeaturedMatchNew` calls like `response.ok` and `response.json()` work after the change.
4. Scan and validate other modules using `apiRequest` (we already updated several) to ensure they expect `Response` and parse appropriately.

## Steps
- Edit `client/src/lib/queryClient.ts`:
  - Change `httpRequestInternal` to call `httpRequest(method, url, merged)` and return `Response`.
- Rebuild/diagnose to confirm the TypeError disappears in featured cached-day fetches.

## Outcome
- All `apiRequest(...)` usages can safely check `.ok` and call `.json()`, eliminating the TypeError in MyHomeFeaturedMatchNew Tuesday/Wednesday logs.
