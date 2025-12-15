## Findings

- MyMainLayout warning repeats when `fixtures` is empty and `selectedDate` is set (`2025-12-13`). The memo logs an invalid state at first render and on subsequent re-renders; this is expected before data arrives. File: `client/src/components/layout/MyMainLayout.tsx:45–49`.

- PopularTeamsList fails with HTML returned instead of JSON (`Unexpected token '<'`) when calling `/api/teams/popular`. The server route exists and sets `Content-Type: application/json` (server/routes.ts:801–882), but the client still sometimes gets HTML (likely dev overlay or upstream mismatch). Client code uses `.json()` directly and throws.

- League logo DNS errors come from hardcoded `CURRENT_POPULAR_LEAGUES.logo` values using `https://media.api.sports.io/...` instead of `https://media.api-sports.io/...`, and are used as `secondarySrc`, causing repeated external hits despite the primary proxy `/api/league-logo/:id`.

## Causes

- Warning noise: no debounce/gate on initial invalid state; memo runs frequently.
- JSON parse error: `.json()` on an HTML body; content-type check exists but overlay or dev page can still slip through; robust parsing needed.
- DNS failures: wrong domain and unnecessary secondarySrc usage.

## Fixes

1) MyMainLayout warning suppression and gating
- Gate the invalid-data warning so it logs once (dev-only) and not on every re-render.
- Debounce re-computation or guard on `fixtures?.length === 0` to skip logs until data changes.

2) PopularTeamsList robust JSON parsing
- Use `safeJsonParse(response)` (existing helper) instead of raw `.json()`; detect HTML and throw a controlled error.
- If response isn’t ok or content-type isn’t JSON, fall back without throwing parse errors.

3) Remove/repair external league logo sources
- In PopularLeaguesList, remove `secondarySrc={league.logo}` or correct constants to `media.api-sports.io`.
- Prefer proxy `/api/league-logo/:id` only to avoid DNS errors entirely.

4) Adopt `httpJson` for JSON-only reads
- Replace `.json()` patterns in cached/expanded featured-day fetches and popular lists with `httpJson` to normalize parsing.

## Expected Outcome

- No repeated invalid-data warnings in MyMainLayout during initial render.
- PopularTeamsList loads successfully or cleanly falls back; no `Unexpected token '<'` errors.
- League logos load via proxy; DNS errors disappear.

## Next Steps to Implement

- Update MyMainLayout.tsx: add dev-only `debugEnabled` and guard logs; avoid repeated warning prints.
- Update PopularTeamsList.tsx: replace `.json()` with `safeJsonParse` or `httpJson`; retain content-type checks.
- Update PopularLeaguesList.tsx: remove `secondarySrc` or fix domain; rely on proxy.
- Update Featured component cached/expanded paths to use `httpJson` and drop `.json()`.