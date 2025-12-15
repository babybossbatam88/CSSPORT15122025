## Decision
- Adopt the cache-first approach. It removes the hidden MyNewLeague2 loader traffic and gives instant first paint when cache exists.
- Add two safeguards: TTL on cached matches and robust localStorage try/catch to avoid stale or corrupted entries.

## Why This Beats Concurrency Control
- Eliminates ~6 hidden heavy API calls entirely (see hidden loader at client/src/components/matches/MyHomeFeaturedMatchNew.tsx:2500-2519).
- Hydrates synchronously from localStorage for featured data and team colors, preventing skeleton flash and canvas rework.
- Simpler, predictable behavior for the Home view; we can tune live updates later without background bursts.

## Implementation Steps
1) Add cache helpers (global scope)
- Insert below imports and before popular teams code in client/src/components/matches/MyHomeFeaturedMatchNew.tsx:
```
const MATCH_CACHE_KEY = "featured-matches-v1";
const COLOR_CACHE_KEY = "team-colors-v1";
const getStoredCache = <T>(key: string, defaultVal: T): T => {
  if (typeof window === "undefined") return defaultVal;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultVal;
  } catch {
    return defaultVal;
  }
};
```

2) Replace state initialization
- Replace featured state initializers inside component (current state at client/src/components/matches/MyHomeFeaturedMatchNew.tsx:224-236):
```
const [featuredMatches, setFeaturedMatches] = useState<DayMatches[]>(() =>
  getStoredCache<DayMatches[]>(MATCH_CACHE_KEY, [])
);
const [teamLogoColors, setTeamLogoColors] = useState<Record<string, string>>(() =>
  getStoredCache<Record<string, string>>(COLOR_CACHE_KEY, {})
);
const [isLoading, setIsLoading] = useState(false);
const [selectedDay, setSelectedDay] = useState(0);
```
- Delete loaderCount and its timeout effect (client/src/components/matches/MyHomeFeaturedMatchNew.tsx:235-245).

3) Optimize color extraction
- Replace the existing `extractDominantColorFromLogo` with RAM + localStorage cache checks; write the calculated color back to localStorage and state. Use your current pixel sampling loop.
- Place writes in try/catch to avoid quota errors.

4) Persist fetched matches
- In `fetchFeaturedMatches` state update block (client/src/components/matches/MyHomeFeaturedMatchNew.tsx:1832-1865), before returning `allMatches` add:
```
localStorage.setItem(MATCH_CACHE_KEY, JSON.stringify(allMatches));
```

5) Remove hidden MyNewLeague2 loader
- Delete the entire `<div style={{ display: "none" }}> ... </div>` containing MyNewLeague2 entries at client/src/components/matches/MyHomeFeaturedMatchNew.tsx:2500-2519.

6) Image loading priority
- MyWorldTeamLogo already renders `LazyImage` with `loading="eager"` and `priority="high"` (client/src/components/common/MyWorldTeamLogo.tsx:385-387). No change needed; verify the parent wrappers don’t delay painting.

## Safeguards
- TTL for matches: optionally store `{ data, timestamp }` under `MATCH_CACHE_KEY` and skip hydration when older than 8 hours.
- Validate parsed JSON structures before use to avoid runtime errors.

## Verification
- Reload Home page: confirm featured content renders immediately from cache; network panel shows no hidden MyNewLeague2 traffic.
- Trigger a fresh fetch and confirm new data persists; subsequent reloads hydrate synchronously.
- Confirm team color cache prevents repeated canvas work.
