## Overview
Implement a multi‑layer caching system for league/team logos and related sports data that leverages browser HTTP caching, app in‑memory caches, and persistent storage on both client and server. Integrate predictive prefetching, smart invalidation, first‑load optimizations, and instrumentation to monitor performance and cache hit rates.

## Current Baseline
- Server generates strong ETags and sets Cache‑Control on images (`server/index.ts:12`, `server/routes/logoRoutes.ts:100–107`, `server/routes/logoRoutes.ts:205–211`, `server/routes/logoRoutes.ts:397–403`).
- Client has multiple caches and loaders but some are effectively disabled (`client/src/lib/imageCache.ts:12` MAX_AGE=0, `client/src/lib/enhancedLogoManager.ts:26` cacheDuration=0).
- React Query configured (`client/src/lib/queryClient.ts`) with sane defaults and `cacheConfig.ts` presets; background JSON prefetch exists (`client/src/lib/backgroundCache.ts`).

## Architecture
- Browser‑level: Keep strong ETag (`server/index.ts:12`). Ensure all logo endpoints set `Cache-Control` with sensible TTLs (league 24h, team 7d) already present in `logoRoutes.ts`. Add `Last‑Modified` consistently and ensure static `client/public/assets` also return long‑lived cache headers.
- App in‑memory: Consolidate `logoCache` as the canonical in‑memory cache and enable TTLs (`client/src/lib/logoCache.ts`). Remove zero‑TTL from `imageCache`/`enhancedLogoManager` and reuse `CACHE_DURATIONS` (`client/src/lib/cacheConfig.ts`).
- Persistent client: Add `IndexedDBLogoStore` to persist logo blobs + metadata (etag, source, width/height, updatedAt, ttl). Fallback to `localStorage` for metadata when IndexedDB unavailable.
- Persistent server: Add Redis for binary buffers + metadata with TTL and `ETag` (hash of buffer). Fallback to current in‑memory `Map` if Redis is not configured.

## Data Model
- LeagueMeta: `{ id: number; name: string; season: number; country?: string }` (extend `LeagueData` in `client/src/lib/leagueDataCache.ts`).
- TeamInfo: `{ id: number; name: string; abbr?: string; leagueId?: number }`.
- LogoAsset: `{ url: string; format: 'png'|'webp'|'avif'|'svg'; width?: number; height?: number; etag?: string; lastModified?: string; source: string; updatedAt: number }`.
- CacheKey scheme: `league:<sport>:<id>`, `team:<sport>:<id>`, `flag:<cc>` (aligns with `client/src/lib/logoCache.ts:225–235`).

## API Integration Points
- Client logo resolution: use `getOptimalLogoUrl` and `leagueLogoCache/teamLogoCache` (`client/src/lib/logoCache.ts:280–315`). Replace direct `<img src>` paths in logo components with `CachedImage`/`LazyImage` feeds and cache keys (`client/src/components/common/CachedImage.tsx`).
- League logo components: `MyLeagueLogo` already uses `enhancedLogoManager` (`client/src/components/common/MyLeagueLogo.tsx`). Wire it to persistent cache first, then in‑memory, then network.
- Team logo components: move `TeamLogo.tsx` to use `LazyImage`/`CachedTeamLogo` and `/api/team-logo/*` endpoints with srcset/sizes; preserve fallbacks.
- Server routes: enhance `logoRoutes` to consult Redis first; on miss, fetch, optimize (`sharp`), store and return with `ETag`/`Cache‑Control`.

## Performance Optimization
- Initial load prefetch:
  - JSON: use `CachePreloader.preloadTodayFixtures`, `preloadPopularLeagues` (`client/src/lib/cachingHelper.ts:151–201`).
  - Logos: on app boot and after fixtures load, HEAD prefetch league/team logos for visible cards and popular leagues using `backgroundCache.prefetch` (`client/src/lib/backgroundCache.ts`).
- Idle time: schedule logo prefetch via `requestIdleCallback` (fallback to `setTimeout`) targeting upcoming items (next tabs/leagues).
- Predictive loading: use `useIntersectionObserver` (`client/src/hooks/useIntersectionObserver.ts`) to prefetch logos for items approaching viewport; bind to list containers (standings, fixtures, popular leagues).
- Image delivery:
  - Use `/api/team-logo/square/:id?size=32|48|64` with `srcset/sizes` already supported in `LazyImage.tsx:405–421`.
  - Prefer WebP, add AVIF variant where supported (server `sharp.avif` with quality param) and provide content negotiation via extension or query flag.

## Cache Invalidation
- ETag/Last‑Modified:
  - Server: explicitly set `ETag` (hash of optimized buffer) and pass through `Last‑Modified` at fetch time.
  - Client: persistent layer stores etag; periodic HEAD checks refresh on mismatch or 304.
- TTLs:
  - Team logos: 12h (`CACHE_DURATIONS.TWELVE_HOURS`).
  - League logos: 24h.
  - Flags: 7d.
  - Fallback assets: 1h to retry sources (`client/src/lib/logoCache.ts:142–155`).
- Manual refresh:
  - Client: expose `window.logoManager.clear()` and per‑entity clears already present (`client/src/lib/enhancedLogoManager.ts:398–447`). Bind buttons in existing debug panels (`client/src/components/debug/CacheMonitor.tsx`).
  - Server: add `/api/cache/clear?scope=logos|league:<id>|team:<id>` to flush Redis/in‑memory.

## First‑Load Optimization
- Placeholders: reuse `ui/skeleton.tsx` and minimal placeholders in `MyLeagueLogo`, `LazyImage` (already show pulses and progressive opacity).
- Code splitting: continue preloading likely next pages (`client/src/hooks/usePagePreload.ts`). Defer heavy widgets until idle.
- Formats: prefer WebP; add AVIF with graceful fallback; keep SVG for flags where possible.
- Progressive: maintain `LazyImage` fast fallback path and srcset; ensure min sizes rendered to reduce CLS.

## Monitoring & Analytics
- Cache hit/miss:
  - Use `centralizedDebugCache` (`client/src/lib/centralizedDebugCache.ts`) to log logo loads and cache operations.
  - Extend `logoCache.getStats()` for periodic reporting to `UnifiedDebugPanel`.
- Page performance: keep `PerformanceMonitor` (`client/src/components/common/PerformanceMonitor.tsx`) and add counters for LCP improvement after logo cache hits.
- Resource popularity: aggregate endpoints and cache keys hit in `centralizedDebugCache.printSummary()`.

## Fallbacks
- Client: on error, swap to `/assets/fallback-logo.svg` or `/assets/matchdetaillogo/fallback.png` (
  `client/src/lib/logoCache.ts:310–314`, `client/src/components/common/LazyImage.tsx:214–221`).
- Server: redirect to fallback on error/timeouts (`server/routes/logoRoutes.ts:425–426`, `server/routes/logoRoutes.ts:160–166`).

## Benchmarks & Targets
- Methodology: measure FCP/LCP, total image requests, and cache hit rates before/after using `PerformanceMonitor` and `centralizedDebugCache`. Use a controlled set of navigations (Home → Football → Match Details) with cold and warm caches.
- Expected deltas (targets):
  - Reduce logo image requests by 50–80% on warm navigations.
  - Improve LCP on Home/League pages by 15–30% due to cached logos and predictive prefetch.
  - Cache hit rate for popular leagues >85% after first session.
- Reporting: add a console summary via `debugCache.summary()` and a lightweight UI badge showing current hit rate.

## Implementation Steps
1) Enable app‑level TTLs: set non‑zero TTLs in `imageCache` and `enhancedLogoManager` to reuse `CACHE_DURATIONS` values; route all logo lookups through `logoCache.getCached` first.
2) Add `IndexedDBLogoStore` with get/set/remove APIs and wire into `CachedImage`/`LazyImage` resolution path.
3) Integrate Redis on server for `/api/league-logo/*` and `/api/team-logo/*` with TTL + `ETag` generation and conditional gets.
4) Wire prefetch hooks: initial load (fixtures/leagues), idle prefetch, intersection‑based predictive logo prefetch.
5) Add clear/refresh endpoints and UI bindings for manual invalidation.
6) Add AVIF generation path and client format negotiation fallback.
7) Instrument logging for cache hits/misses and collect performance metrics; print summary on route changes.
8) Run benchmark suite and record baseline vs improved metrics; publish a short summary in the debug panel.

## Notes
- Keep existing fallbacks and special handling (national teams, champions league local assets) while centralizing cache decisions in `logoCache`/persistent store.
- Maintain security best practices: no secrets in client; Redis connection via env on server only.
