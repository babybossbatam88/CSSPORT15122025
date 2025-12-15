## What the Error Means
- React lazy-loading performs `import()` to fetch the module from the dev server.
- The browser fails to fetch `http://localhost:5000/src/components/matches/MyHomeFeaturedMatchNew.tsx?t=<timestamp>` and throws `TypeError: Failed to fetch dynamically imported module`.
- This is a network/serving failure for the module file itself, not an exception inside the component code.

## Likely Causes (Observed in Codebase)
- The component is lazy-loaded via `lazyWithRetry(() => import('@/components/matches/MyHomeFeaturedMatchNew'))` in:
  - `client/src/components/layout/MyRightContent.tsx:12-14`
  - `client/src/components/layout/MyScoresRight.tsx:6`
- `lazyWithRetry` retries only twice with 500ms delay (`client/src/lib/lazyWithRetry.ts:7-20`). If the dev server is busy or the origin connection pool is saturated (many `/api/featured-match/...` requests in parallel), the module fetch can fail within those small windows.
- The module is large (~143KB) and logs heavily; initial transform could be slower under dev load.
- The app already tries to prefetch in `MyRightContent` (`client/src/components/layout/MyRightContent.tsx:33-35`), but it races with many same-origin API calls at startup.

## Secondary Contributors
- Very heavy initial data fetching in `MyHomeFeaturedMatchNew` (`client/src/components/matches/MyHomeFeaturedMatchNew.tsx:479-1872`), though triggered after mount, still competes for connections and CPU.
- Dev-only dynamic import inside the component (`client/src/components/matches/MyHomeFeaturedMatchNew.tsx:2363-2366`) can trigger additional module fetches during development.

## Optimization & Fix Plan
1. Harden lazy loader
- Update `lazyWithRetry` to exponential backoff (e.g., 0.5s, 1s, 2s, 4s) and increase retries to 4–5.
- Add an optional `preload(factory)` API that triggers `import()` early and attaches a `<link rel="modulepreload">` to warm the module.

2. Preload critical module earlier
- In the parent layout (e.g., `MyRightContent`), move prefetch to a top-level `modulepreload` utility executed immediately (not in `useEffect`) and keep the existing `import()` prefetch.

3. Split the heavy component
- Extract large constants (POPULAR_TEAM lists, league IDs) and helper logic into `client/src/lib/featured/constants.ts` and `client/src/lib/featured/fetch.ts`.
- Keep the view component smaller to reduce transform/serve time for the main module. Import helpers only when needed.

4. Dev-only guard for secondary dynamic import
- Wrap `import('@/lib/featuredSort.test')` in a `if (import.meta.env.DEV) { ... }` and ensure it is inside a try/catch, or remove in dev for stability.

5. Fallback strategy for development
- In dev mode, bypass lazy-loading for `MyHomeFeaturedMatchNew` (static import) to prevent dynamic import fetch errors while iterating.
- Keep lazy-loading in production.

6. Observability
- Log the module fetch failures distinctly (status code, retry attempts) in `lazyWithRetry`.
- Verify that the Network tab shows 200 for `/src/components/matches/MyHomeFeaturedMatchNew.tsx?t=...` after preloading.

## Deliverables (once approved)
- Update `client/src/lib/lazyWithRetry.ts` with exponential backoff and a `preload` helper using `modulepreload`.
- Apply early preloading in `client/src/components/layout/MyRightContent.tsx` and `MyScoresRight.tsx`.
- Extract constants/helpers out of `MyHomeFeaturedMatchNew.tsx` into `client/src/lib/featured/*` and refactor imports.
- Guard or remove dev-only test import inside `MyHomeFeaturedMatchNew`.
- Add a dev-only static import path switch for `MyHomeFeaturedMatchNew` to eliminate lazy in dev.
- Test under throttled network to confirm the error no longer appears and initial render stays responsive.