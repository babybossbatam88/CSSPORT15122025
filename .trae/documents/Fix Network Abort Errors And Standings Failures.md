## Findings
- AbortErrors originate from multiple places:
  - Client HTTP wrapper (`client/src/lib/http.ts`) aborts after `timeoutMs` (default 15s). Aborts propagate into React Query when a long request is in flight, returning `null` in `getQueryFn`.
  - Image HEAD validation in `client/src/lib/imageCache.ts:60–76` uses `AbortController` with a 2s timeout; frequent aborts during slow CDNs produce noise.
  - Background prefetch (`client/src/lib/backgroundCache.ts:62–71`) uses a 12s abort timeout; long idle prefetches trigger aborts.
  - Components often do not guard `null` results; React Query returns `null` on abort and components expect arrays/objects.
- Standings route works server-side (`server/routes.ts:938–1011` → `rapidApiService.getLeagueStandings`), returning `response[0].league.standings` (double array). Client `LeagueStandings.tsx` calls `/api/leagues/${leagueId}/standings` but:
  - Does not pass `season` (uses default `2024` but ignores it in the request).
  - Assumes data shape without fallback; if server returns `null` (e.g., rate-limit or missing league), component shows generic error.
- Route review (broken/fragile patterns):
  - Duplicate `GET /api/fixtures/live` handlers in `server/routes.ts` (lines ~334 and ~2790), causing route redefinition. This can make handler selection order unclear.
  - In sportsradar comparison block (server/routes.ts:2066–2132), `awayTeam` mistakenly uses `away_score` as the team name; a logic bug (not standings-related but worth fixing).
  - Logo routes now include optional Redis cache; absent `REDIS_URL` falls back to Map correctly.

## Fix Plan
### A) Network Abort Stabilization
1) HTTP wrapper resilience
- Update `http.ts` to catch AbortError and return a safe fallback:
  - If React Query has previous data for the `queryKey`, return it instead of `null`.
  - Otherwise, return a typed empty structure (e.g., `[]` for lists) to keep components stable.
- Lower `timeoutMs` for non-critical endpoints and increase for critical ones (standings, fixtures) with per-call overrides.
2) Image validation path
- Replace HEAD validation in `imageCache.validateAndCache` with `Image.onload/onerror` (already used in `logoCache.validateLogoUrl`). This avoids abort noise on image HEAD requests.
- Keep validation asynchronous and silent; on error, cache fallback without throwing.
3) Background prefetch
- Remove the 12s abort timer or reduce to 5s; swallow abort errors and never propagate to console. Prefetch should be best-effort, no user-visible errors.
4) Global handlers
- Ensure `errorHandler` continues suppressing AbortErrors and runtime overlay issues; reduce noisy logs to `debug` level for aborts.

### B) Standings Reliability
1) Client query
- Modify `LeagueStandings.tsx` to include `?season=YYYY` (from prop) in the fetch URL and use `safeFetch` to verify JSON.
- Add defensive rendering: handle `null` and missing `league.standings` gracefully; display "No standings" with context if server returns `null`.
- Use React Query `placeholderData` and `keepPreviousData: true` to avoid UI flicker on refetch and to prevent `null` from breaking tables.
2) Server
- `rapidApiService.getLeagueStandings` already resolves correct season from league metadata; keep that behavior, but accept explicit `season` from client when provided.

### C) Route Cleanups
- Remove duplicate `GET /api/fixtures/live` route to a single implementation.
- Fix sportsradar compare: use `away_team?.name` instead of `away_score` for name; improve matching logic.
- Add explicit cache headers for standings responses (short max-age + ETag) to reduce repeat calls during navigation.

### D) Verification
- Add an integration test script (manual or unit) to:
  - Call standings for a set of popular leagues; verify non-null structure and double-array shape.
  - Simulate slow responses to ensure abort returns previous data, not null.
  - Validate logos load without HEAD aborts.
- Use existing `CacheMonitor` and `centralizedDebugCache` to confirm reduced abort logs and improved hit rates.

### E) Rollout
- Implement client changes first (guards and safe fetch) to stop crashes.
- Then adjust server routes and utility functions.
- Finally run a warm-cache benchmark (Home → League → Standings) to compare error logs and render timings.

## Deliverables
- Patched `http.ts`, `LeagueStandings.tsx`, `imageCache.ts`, `backgroundCache.ts` and route cleanup.
- Reduced AbortError logs; components show placeholders instead of errors under aborts.
- Standings render consistently with season selection.
- Summary metrics from `PerformanceMonitor` and `centralizedDebugCache` demonstrating fewer aborts and stable UI.

## Notes
- No changes to data model are required; goal is to stabilize network flows and add defensive UI handling.
- We will keep existing cache TTLs and avoid changing rate-limit guards server-side, focusing on client resilience.
