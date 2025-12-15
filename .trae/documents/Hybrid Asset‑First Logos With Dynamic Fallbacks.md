## Why Not "All Logos As Assets"
- Volume & churn: Thousands of clubs across multiple sports; promotions/relegations, cups, and rebrands change logos regularly.
- Bundle size: Shipping thousands of PNG/SVGs inflates initial JS/CSS payloads and first paint times, especially on mobile.
- Licensing/accuracy: Some logos have usage restrictions or change unexpectedly; CDN sources keep them updated.
- Variants & quality: Dark/light backgrounds, sizes (16–128+), and formats (SVG/PNG/WebP/AVIF) require multiple copies.

## Recommended Strategy: Hybrid
1) Asset‑First for Populars
- Maintain local assets for the most‑visited leagues/teams (e.g., top 50–200).
- Serve from `client/public/assets/(league-logos|team-logos)` with long Cache‑Control.
- Prefer these in components; render instantly.

2) Dynamic Fallbacks
- For anything not in the local manifest, use server proxy endpoints (`/api/league-logo`, `/api/team-logo`) with caching (ETag + Redis/in‑memory). This keeps rare logos fresh, without bloating the bundle.

3) Progressive Enhancement
- Use IndexedDB and in‑memory caches to make second‑view renders instant.
- Idle‑time prefetch of upcoming popular logos.

## Implementation Plan
- Create `localLogoManifest.ts` mapping `{ leagueId -> assetPath, teamId -> assetPath }`.
- Update logo resolution order:
  - Check manifest → in‑memory cache → IndexedDB → server proxy → external → fallback.
- Add curated assets for popular leagues/teams (and Champions League already handled in `LazyImage`).
- Ensure static asset headers: long TTL + strong ETag for `client/public/assets`.
- Add a small admin script to periodically sync/update local popular sets (optionally from CDN) and report missing items.
- Add monitoring: log cache hit/miss and fallback usage to identify candidates to move into assets.

## Expected Benefits
- Instant rendering for curated logos while keeping initial bundle lean.
- Fewer network calls for repeat views through caches.
- Safe updates for long‑tail logos via server proxy.

## Next Steps (upon approval)
- Ship the manifest and wire asset‑first lookups into `logoCache`, `MyLeagueLogo`, and `LazyImage`.
- Add 100–200 popular league/team assets (existing `client/public/assets/league-logos/` remains; add `team-logos/`).
- Set long cache headers for static assets and verify hit rates in `CacheMonitor` and `centralizedDebugCache`. 