## Root Causes

* TypeErrors: Some components call `.json()` on values that are already JSON, not `Response`. Mixed usage of `apiRequest` across the app led to ambiguity. Evidence:

  * MyHomeFeatured cached-day fetches: `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:693–699`, `999–1005`.

  * PopularLeaguesList API fetch: `client/src/components/leagues/PopularLeaguesList.tsx:273–275`.

* DNS failures: League logos point to a wrong host `https://media.api.sports.io/...` (should be `https://media.api-sports.io/...`), causing `net::ERR_NAME_NOT_RESOLVED`. Evidence:

  * Hardcoded constants in `client/src/components/leagues/PopularLeaguesList.tsx:87–250` (`CURRENT_POPULAR_LEAGUES`).

  * Secondary logo source in LazyImage uses these broken URLs: `PopularLeaguesList.tsx:490`.

## Fix Strategy

1. Standardize JSON parsing

* Use `httpJson<T>(method, url, options)` wherever JSON is expected, removing all `.json()` at call sites.

* Apply in:

  * MyHomeFeatured cached-day and expanded searches.

  * PopularLeaguesList fetch of `/api/leagues/popular`.

* Keep `apiRequest` for places needing raw `Response`.

1. Correct or avoid external CDN domain

* Fix `CURRENT_POPULAR_LEAGUES` logo fields to either:

  * Use server proxy: `/api/league-logo/:id` (preferred), or

  * Correct domain: `https://media.api-sports.io/football/leagues/:id.png`.

* Since `PopularLeaguesList` already requests `/api/league-logo/:id` as primary, remove `secondarySrc` or correct it to `api-sports.io` to prevent DNS errors.

1. Suppress non-actionable DNS noise in dev

* Keep the dev console filter for `net::ERR_NAME_NOT_RESOLVED` (already added) so the console stays clean while relying on proxy/local fallback.

## Steps To Implement

* Replace PopularLeaguesList fetch with `httpJson` and remove `.json()`:

  * `client/src/components/leagues/PopularLeaguesList.tsx:273–275` → `const leagues = await httpJson<any[]>("GET", "/api/leagues/popular");`

* Fix constants:

  * `client/src/components/leagues/PopularLeaguesList.tsx:87–250` → set `logo` to `/api/league-logo/${id}` or correct `api-sports.io`.

  * Optionally remove `secondarySrc={league.logo}` at `PopularLeaguesList.tsx:490` to avoid external hits.

* For Featured component extra days:

  * Swap cached-day and expanded-day fetches to `httpJson` and remove `.json()` at `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:693–699`, `999–1005`.

## Expected Outcome

* No more `.json is not a function` TypeErrors in both Featured and PopularLeagues.

* League logos resolve via proxy or correct CDN; DNS errors disappear.

* Dev console is quiet for non-actionable DNS warnings.

