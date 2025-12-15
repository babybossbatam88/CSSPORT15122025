## What I Found
- Initial data load runs in `useEffect` and calls `fetchFeaturedMatches(true)` in `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:1981-1987`.
- `fetchFeaturedMatches` performs multiple network requests:
  - Live: `apiRequest('GET', '/api/featured-match/live?skipFilter=true')` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:619-623`.
  - Date-based: tries to enforce an 8s timeout via `AbortController`, then calls `apiRequest('GET', '/api/featured-match/date/...', { signal })` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:724-731`.
  - Cached per-day loops: more `apiRequest('GET', '/api/featured-match/date/...')` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:830-834`, `1135-1137`.
- Errors are logged but mostly caught:
  - Live fetch errors: `console.error('Error fetching live matches', error)` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:703-705`.
  - Date-based fetch errors: `console.error('Error fetching date-based fixtures', error)` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:813`.
  - Cached data errors: `console.error('Error fetching cached data ...', error)` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:1119-1121`.
  - Expanded search errors: `console.error('Error in expanded search ...', error)` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:1362-1364`.
  - Final catch: `console.error('Error:', error)` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:1867`.

## Error Type on Initial Load
- Not a true "network abort" from the component’s `AbortController`. The `signal` is passed incorrectly to the `apiRequest` helper, so the abort never reaches `fetch`.
- Most likely observed error is a network error (`Failed to fetch`, `NetworkError`) or non-OK HTTP (`HTTP <status>`) logged by the catch blocks on first render.

## Root Cause
- `apiRequest(method, url, data?)` defined in `client/src/lib/queryClient.ts:36-42` forwards only `{ data, timeoutMs: 300000 }` to `httpJson`. It does not forward `signal` or other `RequestOptions`.
- In the component, the call `apiRequest('GET', url, { signal: controller.signal })` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:726-731` places the `signal` inside the `data` field (and because it's a GET, it is ignored). As a result:
  - The 8-second abort intended in `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:720-721` never reaches the network layer.
  - The actual timeout used is 300,000 ms (5 minutes) from `queryClient.ts:41`, so slow or stalled requests hang and then surface as generic network errors.

## Evidence Pointers
- Abort setup: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:720-731`.
- Wrong parameter type: `client/src/lib/queryClient.ts:36-42`.
- Error logs visible on initial load: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:703, 813, 1119, 1362, 1867`.

## Fix Plan
1. Update the HTTP helper to properly accept `RequestOptions` (including `signal`) for `apiRequest`.
   - Change `apiRequest(method, url, options?)` to forward `{ ...options, timeoutMs: options?.timeoutMs ?? 15000 }` into `httpJson`.
   - Keep a safe default timeout (e.g., 15s) and allow per-call override.
2. Wire the component’s `AbortController` into the date-based request.
   - Pass `{ signal: controller.signal, timeoutMs: 8000 }` when fetching `/api/featured-match/date/...`.
   - Remove manual `clearTimeout` since the request options now control timeout, or keep the abort as a hard cap.
3. Reduce concurrent initial calls to avoid spikes.
   - Batch or sequence requests, or rely on the already fetched today’s data before fanning out to the other dates.
4. Tighten error handling to prevent noisy console errors.
   - Normalize logs for non-OK HTTP with status codes; treat aborted requests separately.
5. Verify in dev with throttled network.
   - Confirm abort logs show as `AbortError`, and initial load completes without lingering 5-minute hangs.

## What I Will Change (once approved)
- Modify `client/src/lib/queryClient.ts` `apiRequest` to take `options: RequestOptions` and forward `signal` to `httpRequest`/`httpJson`.
- Replace the date-based fetch call in `MyHomeFeaturedMatchNew.tsx` to pass `signal` and `timeoutMs` via the updated `apiRequest`.
- Ensure other `apiRequest` usages in the file keep working and adopt shorter timeouts where appropriate.
- Add minimal, consistent error logs to distinguish abort vs network vs HTTP errors.

Please confirm and I’ll implement the changes and verify the initial load behavior end-to-end.