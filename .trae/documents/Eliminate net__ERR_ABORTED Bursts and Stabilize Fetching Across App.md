## What The Error Means

* `net::ERR_ABORTED` signals the browser aborted a request. Common causes:

  * Component unmount or React Query cancelling in-flight requests.

  * Navigation/Suspense lazy swaps canceling older requests.

  * Our explicit `AbortController` timeouts (e.g., 8s date fetch) and concurrency limits.

  * Image `srcSet` choosing a different size after the first request starts.

## Where Requests Come From (Code Pointers)

* Batch fixtures: `client/src/components/matches/MyNewLeague2.tsx:1097` (`fetch('/api/leagues/batch/fixtures')`).

* League fixtures/standings: `client/src/lib/backgroundCache.ts:156-158` and `client/src/lib/cacheConfig.ts:153,191` use `/api/leagues/${id}/fixtures` and `/api/leagues/${id}/standings`.

* Featured-date fetch with timeout: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:589-593` and `695-696`.

* Team logos (multiple sizes):

  * Preload in featured: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:295-297, 2221-2224`.

  * MyWorldTeamLogo src: `client/src/components/common/MyWorldTeamLogo.tsx:67,273,385-387`.

  * LazyImage srcSet variants: `client/src/components/common/LazyImage.tsx:426-428` (32,48,64,70,96).

  * Error fallback adds cache-busting: `client/src/components/common/LazyImage.tsx:199` (`?t=${Date.now()}`).

* Many other raw `fetch()` calls exist (see `client/src/lib/*` and providers), bypassing shared timeouts/concurrency (`client/src/lib/http.ts:81`).

## Root Causes

1. Uncoordinated raw `fetch()` usage across the app bypasses the shared `httpRequest` limits and produces many overlapping calls.
2. React Query cancels on refetch/unmount, generating aborted requests (acceptable but noisy).
3. Our explicit `AbortController` timeouts produce intentional aborts (e.g., featured date fetch at 8s).
4. Images request multiple sizes via `srcSet`, plus preloads trigger size 64 and then a final 96, causing aborted earlier image requests.
5. Background prefetchers (`backgroundCache`, preloads) and hidden loaders previously caused additional bursts (we already removed the hidden loader).

## Plan to Stabilize (No Code Changes Yet)

1. Consolidate network layer

* Replace raw `fetch()` calls with the shared `apiRequest/httpRequest` to adopt max concurrency (`client/src/lib/http.ts:13-33`) and timeouts.

* Targets: `MyNewLeague2` events and batch fetch, `backgroundCache`, `cachingHelper`, `fixtureCache`, `generateCompleteTeamMapping`, `flagUtils`, providers.

1. Abort-aware logging and suppression

* Standardize logging so `AbortError` is recognized and suppressed; treat abort as non-error (use existing errorHandler categories).

* Ensure components don’t `console.error` for expected aborts.

1. Reduce image request churn

* Limit `LazyImage` `srcSet` to fewer variants (e.g., only 64 and 96), or align prefetch size with final render size to avoid duplicate aborted requests.

* Remove or narrow cache-busting `?t=` in `LazyImage` to reduce redundant fetches; only use for 4xx/5xx cases.

1. Gate background work

* Keep visibility gating; ensure prefetchers (`backgroundCache`) do not run when the view is hidden, and avoid aggressive parallel prefetch across endpoints.

* Confirm hidden loader remains removed (done in `MyHomeFeaturedMatchNew.tsx:2508-2519`).

1. Keep featured-date timeout but annotate

* The 8s `AbortController` (featured date fetch) is fine; treat its abort as informational and suppress logs.

1. Verification

* Add debug counters for aborted vs completed requests per module.

* Confirm network panel shows fewer aborted bursts and requests align to visible UI.

## Implementation Outline (After Approval)

* Refactor raw `fetch` to `apiRequest`:

  * MyNewLeague2 batch/events: `client/src/components/matches/MyNewLeague2.tsx:1097, 1940, 2115`.

  * Background cache prefetch: `client/src/lib/backgroundCache.ts:64`.

  * Shared caches and helpers: `client/src/lib/cachingHelper.ts:160,180,197,207`; `client/src/lib/fixtureCache.ts:864`; `client/src/lib/generateCompleteTeamMapping.ts:22,189,297,611,523`; `client/src/lib/flagUtils.ts:1375,2765,2806,2827,2850,3216`; providers `client/src/providers/CentralDataProvider.tsx:60,269`.

* Adjust `LazyImage`:

  * Trim `srcSet` in `client/src/components/common/LazyImage.tsx:427-428`.

  * Limit cache-busting at `client/src/components/common/LazyImage.tsx:199` to specific error statuses.

* Central logging normalization in error handler to detect and suppress `AbortError` for known cancelled operations.

* Keep featured-date abort; only log at `warn` with clear tag.

## Expected Outcome

* Network requests align with visible UI.

* Aborted logs drop significantly (intentional aborts suppressed), images stop double-fetching sizes, and batch endpoints run under shared limits.

* No regression in live updates; fewer background spikes.

