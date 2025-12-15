## What The Error Means
- `net::ERR_NAME_NOT_RESOLVED` is a DNS failure: the browser cannot resolve the hostname for an image URL. It is not an HTTP 404.
- Your console shows many ids like `140.png`, `39.png`, `78.png` — these map to league IDs (La Liga, Premier League, Bundesliga, etc.). The failing requests are league logo URLs sourced from external CDNs.

## Where It Comes From (Code Pointers)
- External sources are used for league logos:
  - `client/src/lib/leagueDataCache.ts:46–54` builds 365scores and API-Sports league logo URLs.
  - `client/src/lib/leagueDataCache.ts:104–113` default league logos reference `https://media.api-sports.io/football/leagues/<id>.png`.
  - `client/src/lib/MyAPIFallback.ts:152–176` league logo sources include server proxy and external CDN.
  - League logo success logs identified in `client/src/components/common/LazyImage.tsx:291–330` when images load.
- When those hosts are blocked/unreachable in dev, the browser emits `ERR_NAME_NOT_RESOLVED` per league id.

## Why It Happens In Dev
- DNS or connectivity to `imagecache.365scores.com` or `media.api-sports.io` is unavailable/intermittent.
- HEAD validation for external URLs (`leagueDataCache.ts:74–81`) attempts to contact remote hosts; failures produce console errors.
- Default data (`DEFAULT_LEAGUES`) hard-codes external URLs, so even without a view needing them, they can be preloaded/validated.

## Fix Strategy
1. Prioritize server proxy and local assets
- Use `/api/league-logo/:id` or `/api/league-logo/square/:id` first; avoid direct external CDNs in initial render.
- Add a strict URL guard that rejects non-HTTP(S) and malformed strings (e.g., bare `140.png`).

2. Gate external validation
- Only validate external URLs when `navigator.onLine` is true and a quick DNS preflight succeeds; otherwise fall back silently.
- Remove HEAD checks that hit remote CDNs in dev unless explicitly requested.

3. Replace defaults
- Change `DEFAULT_LEAGUES` logos to the server proxy path or local asset mapping to eliminate remote DNS dependencies during initial load.

4. Suppress expected noise
- Add `ERR_NAME_NOT_RESOLVED` to the global console filter (similar to abort suppressions) so these do not appear as errors in dev.

## Implementation Outline (After Approval)
- `leagueDataCache.ts`
  - Reorder `sources` to put `/api/league-logo/square/${leagueId}` before external CDNs.
  - Replace `DEFAULT_LEAGUES` logo URLs with `/api/league-logo/${id}`.
  - Remove or gate `fetch(..., { method: 'HEAD' })` validations for external domains; rely on server proxy.
- `MyAPIFallback.ts`
  - Ensure `generateLeagueLogoSources` has server proxy first; gate external sources behind `navigator.onLine` and a quick `isValidUrl` check.
- `logoCache.ts`
  - Enhance `validateLogoUrl` to immediately return false for non-HTTP(S) or bare filenames (e.g., `140.png`).
- `errorHandler.ts`
  - Add `net::ERR_NAME_NOT_RESOLVED` to the console error suppression list to keep dev console clean.

## Expected Outcome
- No more DNS error spam during page refreshes; league logos load via proxy or fall back to local assets.
- Remote CDN usage becomes optional and safe; only real failures are logged.