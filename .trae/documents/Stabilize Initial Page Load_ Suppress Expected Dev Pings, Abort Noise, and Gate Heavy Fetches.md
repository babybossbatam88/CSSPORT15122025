## Observed Symptoms
- Intermittent `net::ERR_CONNECTION_REFUSED` and `net::ERR_ABORTED` on `http://localhost:5000/` during initial load, then disappear once content settles.
- Previously, repeated “Invalid hook call” due to a stray hook; resolved.
- Heavy initial network activity (batch fixtures, events, logos) causes transient timeouts/aborts.

## Likely Causes
- Dev-time ping/HMR requests are being throttled or delayed by a global `fetch` override, producing refused/aborted pings.
- Abort signals from React Query and `AbortController` (expected) are logged as errors by global error handlers.
- Initial burst of data fetching (fixtures/events/logos) hits the server while Vite middlewares warm up.

## Remediation Plan

### 1) Make Dev Fetch Override Safe
- Update `client/src/lib/replitAssistantProtection.ts` to:
  - Only throttle API calls containing `/api` and never intercept root (`/`) or Vite client/HMR (`/@vite`, `@vite/client`) requests.
  - In dev (`import.meta.env.DEV`), disable throttling entirely if needed.

### 2) Filter Expected Errors in Global Handler
- In `client/src/lib/errorHandler.ts`:
  - Ignore `AbortError`, messages containing `signal is aborted`, `net::ERR_ABORTED`, and `net::ERR_CONNECTION_REFUSED` for root or HMR paths.
  - Downlevel them to `console.debug` in dev, keep real API errors at `console.error`.

### 3) Quiet Query Abort Noise
- In `client/src/lib/queryClient.ts`:
  - We already return `null` on abort; add `console.debug` instead of `console.warn` for network-side aborts in dev.
  - Keep retries/backoff, but cap logs to avoid spam while mounting.

### 4) Gate Heavy Fetches Until UI Is Ready
- In `client/src/pages/Home.tsx`:
  - Delay mounting the heavy layout until `isReady` (already present). Increase initial delay slightly (e.g., 200–300ms) and stagger large batch calls via `requestIdleCallback`.
  - Ensure components that trigger `/api/leagues/batch/fixtures` wait for initial render.

### 5) Add Dev-Only Guards Around HMR
- In `client/src/components/common/ErrorBoundary.tsx`:
  - Detect HMR-origin stack (paths containing `@vite/client`) and suppress boundary reports for those frames.

### 6) Reduce Initial Concurrency
- In `client/src/lib/http.ts`:
  - Lower `maxConcurrent` from 6 to 3 during initial 2 seconds after page load (simple time-based gate) to smooth server warmup.

### 7) Verify Server Side
- Confirm Express+Vite dev integration serves `@vite/client` via `server/vite.ts` correctly.
- Ensure no middleware blocks root path during startup. No changes expected, just verification.

## Expected Outcome
- Dev pings/HMR no longer produce `ERR_CONNECTION_REFUSED/ABORTED` logs.
- Abort-related noise is suppressed; only real API errors surface.
- Initial content load becomes smoother without transient red errors, while keeping resilience.

## Minimal Code Changes (References)
- `client/src/lib/replitAssistantProtection.ts`: limit override to `/api` and skip root/Vite paths.
- `client/src/lib/errorHandler.ts`: filter and downlevel expected abort/refused logs in dev.
- `client/src/lib/queryClient.ts`: log aborts via `debug` in dev.
- `client/src/pages/Home.tsx`: adjust `isReady` gate delay and stagger heavy loads.
- `client/src/components/common/ErrorBoundary.tsx`: suppress HMR frames.
- `client/src/lib/http.ts`: lower initial concurrency window.

Would you like me to implement these now and verify in the preview?