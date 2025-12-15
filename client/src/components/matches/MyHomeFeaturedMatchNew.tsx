import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Trophy,
  Calendar,
  Clock,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { format, addDays, parseISO, differenceInCalendarDays } from "date-fns";
import { buildSlides, classifyByStatus, pickTopLeagueIdsByCount } from "@/lib/featuredSort";
import { buildStrictSlidesFromProvider } from "@/lib/providerSlides";
import type { FixtureMatch as FeaturedMatch } from "@/lib/featuredSort";
import { useAppSelector, RootState } from "@/lib/store";
import { selectFixturesByDate } from "@/lib/store";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { fixtureCache } from "@/lib/fixtureCache";
import TeamLogo from "./TeamLogo";
import LazyImage from "../common/LazyImage";
import MyWorldTeamLogo from "../common/MyWorldTeamLogo";
import {
  getTeamColor,
  getEnhancedHomeTeamGradient,
} from "@/lib/colorExtractor";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation, useLanguage } from "@/contexts/LanguageContext";
import { smartLeagueCountryTranslation } from "@/lib/smartLeagueCountryTranslation";
import MyNewLeague2 from "./MyNewLeague2";
import {
  POPULAR_TEAMS_DATA,
  CHAMPIONS_LEAGUE_ELITE_TEAMS,
  POPULAR_TEAM_IDS,
  POPULAR_TEAM_NAMES,
  POPULAR_TEAM_KEYWORDS,
  POPULAR_LEAGUES,
  FEATURED_MATCH_LEAGUE_IDS,
  EXPLICITLY_EXCLUDED_LEAGUE_IDS,
  PRIORITY_LEAGUE_IDS,
} from "@/lib/featured/constants";

// Removed unused MatchCard import

// --- OPTIMIZATION: Cache Helpers ---
const MATCH_CACHE_KEY = "featured-matches-v1";
const COLOR_CACHE_KEY = "team-colors-v1";

function getStoredCache<T>(key: string, defaultVal: T): T {  
  if (typeof window === "undefined") return defaultVal;  
  try {  
    const item = localStorage.getItem(key);  
    return item ? JSON.parse(item) : defaultVal;  
  } catch {  
    return defaultVal;  
  }  
}
// -----------------------------------
 

// Helper function to check if a match involves popular teams
const isPopularTeamMatch = (
  homeTeam: string,
  awayTeam: string,
  homeTeamId?: number,
  awayTeamId?: number,
  leagueId?: number, // Added leagueId parameter
): boolean => {
  // If it's Champions League, only consider elite teams
  const isChampionsLeague = leagueId === 2; // Assuming League ID 2 is Champions League
  const popularIdsToCheck = isChampionsLeague
    ? CHAMPIONS_LEAGUE_ELITE_TEAMS
    : POPULAR_TEAM_IDS;

  // First check by team ID (most accurate)
  if (homeTeamId && awayTeamId) {
    const hasPopularTeamById =
      popularIdsToCheck.includes(homeTeamId) ||
      popularIdsToCheck.includes(awayTeamId);
    if (hasPopularTeamById) {
      return true;
    }
  }

  // Fallback to name matching
  const homeTeamLower = homeTeam.toLowerCase();
  const awayTeamLower = awayTeam.toLowerCase();

  const popularNamesToCheck = isChampionsLeague
    ? CHAMPIONS_LEAGUE_ELITE_TEAMS.map(
        (id) =>
          POPULAR_TEAMS_DATA.find((team) => team.id === id)?.name.toLowerCase(),
      ).filter(Boolean)
    : POPULAR_TEAM_NAMES;

  const hasPopularTeamByName = popularNamesToCheck.some(
    (popularTeam) =>
      homeTeamLower.includes(popularTeam!) ||
      awayTeamLower.includes(popularTeam!),
  );

  if (hasPopularTeamByName) {
    return true;
  }

  // Enhanced keyword-based matching (can also be made league-specific if needed)
  const hasKeywordMatch = POPULAR_TEAM_KEYWORDS.some(
    (keyword) =>
      homeTeamLower.includes(keyword) || awayTeamLower.includes(keyword),
  );

  return hasKeywordMatch;
};
interface MyHomeFeaturedMatchNewProps {
  selectedDate: string;
  maxMatches?: number;
  onMatchCardClick?: (fixture: any) => void;
}

 

 

const EXCLUDED_COUNTRIES_SET = new Set(["Brazil", "Argentina", "Chile", "Russia", "Colombia"]);
const isValidFixture = (f: any) => !!(f && f.fixture && f.league && f.teams && f.teams.home && f.teams.away && f.league.name && f.league.country);
const excludeByRules = (f: any) => {
  const leagueName = String(f.league.name || "").toLowerCase();
  const country = String(f.league.country || "");
  if (leagueName.includes("segunda division") || leagueName.includes("segunda división")) return false;
  if (EXCLUDED_COUNTRIES_SET.has(country)) return false;
  return true;
};

const PROVIDER_CACHE_PREFIX = "provider-fixtures-";
const readProviderCache = (dateStr: string) => {
  try {
    const raw = localStorage.getItem(`${PROVIDER_CACHE_PREFIX}${dateStr}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};
const writeProviderCache = (dateStr: string, fixtures: any[]) => {
  try {
    localStorage.setItem(`${PROVIDER_CACHE_PREFIX}${dateStr}`, JSON.stringify(fixtures));
  } catch {}
};
const normalizeProviderFixtures = (fixtures: any[]) =>
  Array.isArray(fixtures)
    ? fixtures.map((f) => ({
        ...f,
        fixture: {
          ...(f?.fixture || {}),
          status: {
            ...((f?.fixture && f.fixture.status) || {}),
            elapsed:
              typeof f?.fixture?.status?.elapsed === "number"
                ? f.fixture.status.elapsed
                : undefined,
          },
        },
      }))
    : [];

 

// Use shared FixtureMatch type from featuredSort to keep types consistent

interface DayMatches {
  date: string;
  label: string;
  matches: FeaturedMatch[];
}

const MyHomeFeaturedMatchNew: React.FC<MyHomeFeaturedMatchNewProps> = ({
  selectedDate,
  maxMatches = 6,
  onMatchCardClick,
}) => {
  // Add CSS for truePulse animation
  const truePulseStyle = `
    @keyframes truePulse {
      0%, 100% {
        opacity: 1;
      }
      50% {
        opacity: 0.5;
      }
    }
  `;

  // Inject styles if not already present
  React.useEffect(() => {
    const styleId = "truePulse-animation";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = truePulseStyle;
      document.head.appendChild(style);
    }
  }, []);
  const [, navigate] = useLocation();
  const [featuredMatches, setFeaturedMatches] = useState<DayMatches[]>(() =>
    getStoredCache<DayMatches[]>(MATCH_CACHE_KEY, [])
  );
  const [isLoading, setIsLoading] = useState(false);
  const [selectedDay, setSelectedDay] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [countdownTimer, setCountdownTimer] = useState<string>("Loading...");
  const [roundsCache, setRoundsCache] = useState<Record<string, string[]>>({});
  const [fixturesByLeague, setFixturesByLeague] = useState<Record<number, FeaturedMatch[]>>({});
  const [expandedLeagues, setExpandedLeagues] = useState<Set<string>>(new Set());
  const [starredMatches, setStarredMatches] = useState<Set<number>>(new Set());
  const [slideDirection, setSlideDirection] = useState(0);
  const [providerFixturesByDate, setProviderFixturesByDate] = useState<Record<string, FeaturedMatch[]>>({});
  // removed hidden loaderCount for performance
  const deferredFeaturedMatches = React.useDeferredValue(featuredMatches);
  const [isPending, startTransition] = React.useTransition();

  const toDateStr = useCallback((d: Date | string) => {
    const dd = typeof d === "string" ? new Date(d) : d;
    return format(dd, "yyyy-MM-dd");
  }, []);

  const todayStr = useMemo(() => toDateStr(new Date()), [toDateStr]);
  const tomorrowStr = useMemo(() => toDateStr(addDays(new Date(), 1)), [toDateStr]);
  const in2daysStr = useMemo(() => toDateStr(addDays(new Date(), 2)), [toDateStr]);
  const in3daysStr = useMemo(() => toDateStr(addDays(new Date(), 3)), [toDateStr]);
  const in4daysStr = useMemo(() => toDateStr(addDays(new Date(), 4)), [toDateStr]);
  const in5daysStr = useMemo(() => toDateStr(addDays(new Date(), 5)), [toDateStr]);
  const [loadedDates, setLoadedDates] = useState<Set<string>>(() => new Set([todayStr]));
  const loadTimersRef = useRef<number[]>([]);
  useEffect(() => {
    loadTimersRef.current.forEach((t) => clearTimeout(t));
    loadTimersRef.current = [];
    const add = (ds: string) => setLoadedDates((prev) => new Set(prev).add(ds));
    add(todayStr);
    const timers = [
      setTimeout(() => add(tomorrowStr), 100),
      setTimeout(() => add(in2daysStr), 300),
      setTimeout(() => add(in3daysStr), 600),
      setTimeout(() => add(in4daysStr), 900),
      setTimeout(() => add(in5daysStr), 1200),
    ];
    loadTimersRef.current = timers as any;
    return () => {
      loadTimersRef.current.forEach((t) => clearTimeout(t));
      loadTimersRef.current = [];
    };
  }, [todayStr, tomorrowStr, in2daysStr, in3daysStr, in4daysStr, in5daysStr]);

  useEffect(() => {
    const todayExisting = providerFixturesByDate[todayStr];
    if (!todayExisting || todayExisting.length === 0) {
      const cached = readProviderCache(todayStr);
      if (Array.isArray(cached) && cached.length > 0) {
        const filtered = normalizeProviderFixtures(
          cached.filter(isValidFixture).filter(excludeByRules),
        );
        setProviderFixturesByDate((prev) => ({ ...prev, [todayStr]: filtered as any }));
      }
    }
  }, [todayStr, providerFixturesByDate]);

  const handleFixturesLoadForDate = useCallback(
    (dateStr: string) => (fixtures: any[]) => {
      const filtered = Array.isArray(fixtures)
        ? fixtures
            .filter(isValidFixture)
            .filter(excludeByRules)
            .filter((f) => !!(f && f.league && typeof f.league.id === "number"))
        : [];
      const normalized = normalizeProviderFixtures(filtered) as any;
      setProviderFixturesByDate((prev) => ({ ...prev, [dateStr]: normalized }));
      writeProviderCache(dateStr, normalized);
    },
    [],
  );

  const {
    translateTeamName,
    translateLeagueName,
    currentLanguage,
    getMatchStatusTranslation,
    learnFromFixtures,
  } = useLanguage();
  const { t } = useTranslation();

  const mountedRef = useRef(false);

  useEffect(() => {
    const day = deferredFeaturedMatches[selectedDay];
    const matches = day?.matches || [];
    const top = matches.slice(0, 8);
    const prefetch = (src?: string) => {
      if (!src) return;
      try {
        const img = new Image();
        img.decoding = 'async';
        img.loading = 'eager' as any;
        img.src = src;
      } catch {}
    };
    top.forEach((m) => {
      if (m?.teams?.home?.id) prefetch(`/api/team-logo/square/${m.teams.home.id}?size=64`);
      if (m?.teams?.away?.id) prefetch(`/api/team-logo/square/${m.teams.away.id}?size=64`);
      if (m?.league?.id) prefetch(`/api/league-logo/${m.league.id}`);
    });
  }, [deferredFeaturedMatches, selectedDay]);

  const fetchRoundsForLeague = useCallback(
    async (leagueId: number, season: number) => {
      const cacheKey = `${leagueId}-${season}`;
      if (roundsCache[cacheKey]) {
        return roundsCache[cacheKey];
      }

      try {
        const response = await apiRequest(
          "GET",
          `/api/fixtures/rounds?league=${leagueId}&season=${season}`,
        );
        const rounds = await response.json();

        setRoundsCache((prev) => ({
          ...prev,
          [cacheKey]: rounds,
        }));

        return rounds;
      } catch (error) {
        console.warn(`Failed to fetch rounds for league ${leagueId}:`, error);
        return [];
      }
    },
    [roundsCache],
  );

  // Check if a match ended more than 12 hours ago (keep more ended matches visible)
const isMatchOldEnded = useCallback((fixture: any): boolean => {
  const status = fixture.fixture?.status?.short;
  const isEnded = [
    "FT",
    "AET",
    "PEN",
    "AWD",
    "WO",
    "ABD",
    "CANC",
    "SUSP",
  ].includes(status);

  if (!isEnded) return false;

  const matchDate = new Date(fixture.fixture.date);
  const hoursAgo = (Date.now() - matchDate.getTime()) / (1000 * 60 * 60);

  // Use 24-hour rule to allow today's and recent ended matches to appear
  return hoursAgo > 24;
}, []);

  const fetchFeaturedMatches = useCallback(
    async (forceRefresh = false) => {
      try {
        // Only show loading on initial load or force refresh
        if (forceRefresh || featuredMatches.length === 0) {
          setIsLoading(true);
        }

        const now = new Date();
        // ENHANCED cache refresh logic - prioritize live matches and status transitions
        const shouldRefresh =
            forceRefresh ||
            featuredMatches.length === 0 || // Always refresh if no matches
            featuredMatches.some((dayData) =>
              dayData.matches.some((match) => {
                const status = match.fixture.status.short;
                const matchDate = new Date(match.fixture.date);
                const minutesFromKickoff =
                  (now.getTime() - matchDate.getTime()) / (1000 * 60);
                const hoursFromKickoff = minutesFromKickoff / 60;

                // Check if it's today's match
                const matchDateLocal = format(matchDate, "yyyy-MM-dd");
                const todayLocal = format(now, "yyyy-MM-dd");
                const isToday = matchDateLocal === todayLocal;

                // PRIORITY 1: Always refresh for live matches
                const isLive = [
                  "LIVE",
                  "LIV",
                  "1H",
                  "HT",
                  "2H",
                  "ET",
                  "BT",
                  "P",
                  "INT",
                ].includes(status);

                // PRIORITY 2: Matches that should have started (potential status transition)
                const shouldHaveStarted = status === "NS" && minutesFromKickoff > 0;

                // PRIORITY 3: Today's matches (any status)
                const isTodaysMatch = isToday;

                // PRIORITY 4: Recently ended matches (within 24 hours)
                const isRecentlyEndedMatch =
                  ["FT", "AET", "PEN"].includes(status) &&
                  Math.abs(hoursFromKickoff) <= 24;

                // PRIORITY 5: Upcoming matches within 2 hours (more aggressive)
                const isUpcomingSoon =
                  status === "NS" && Math.abs(minutesFromKickoff) <= 120;

                const shouldRefreshMatch =
                  isLive ||
                  shouldHaveStarted ||
                  isTodaysMatch ||
                  isRecentlyEndedMatch ||
                  isUpcomingSoon;

                if (shouldRefreshMatch) {
                  console.log(
                    `🔄 [REFRESH TRIGGER] Match: ${match.teams.home.name} vs ${match.teams.away.name} (${status}) - Live: ${isLive}, ShouldStart: ${shouldHaveStarted}, Today: ${isTodaysMatch}`,
                  );
                }

                return shouldRefreshMatch;
              }),
            );

        // Get dates for today and the next 5 days
        const today = new Date();
        const dates = [
          { date: format(today, "yyyy-MM-dd"), label: "Today" },
          { date: format(addDays(today, 1), "yyyy-MM-dd"), label: "Tomorrow" },
          { date: format(addDays(today, 2), "yyyy-MM-dd"), label: "Day After Tomorrow" },
          { date: format(addDays(today, 3), "yyyy-MM-dd"), label: "In 3 Days" },
          { date: format(addDays(today, 4), "yyyy-MM-dd"), label: "In 4 Days" },
          { date: format(addDays(today, 5), "yyyy-MM-dd"), label: "In 5 Days" },
          { date: format(addDays(today, 6), "yyyy-MM-dd"), label: "In 6 Days" },
        ];

        // Use priority leagues from our clean list
        const priorityLeagueIds = PRIORITY_LEAGUE_IDS;
        const allFixtures: FeaturedMatch[] = [];

        console.log(
          "🔍 [MyHomeFeaturedMatchNew] Starting fetch with priority leagues:",
          priorityLeagueIds,
        );
        console.log(
          "🔍 [MyHomeFeaturedMatchNew] All featured league IDs:",
          FEATURED_MATCH_LEAGUE_IDS,
        );

        // Helper function to determine if match is live
        const isLiveMatch = (status: string) => {
          return ["LIVE", "LIV", "1H", "HT", "2H", "ET", "BT", "P", "INT"].includes(
            status,
          );
        };

        // Helper function to determine if match is ended
        const isEndedMatch = (status: string) => {
          return [
            "FT",
            "AET",
            "PEN",
            "AWD",
            "WO",
            "ABD",
            "CANC",
            "SUSP",
          ].includes(status);
        };

        // Helper function to determine if match is upcoming
        const isUpcomingMatch = (status: string) => {
          return ["NS", "TBD", "PST"].includes(status);
        };

        // Simple validation - only check for valid team names
        const isValidMatch = (fixture: any) => {
          return !!(fixture?.teams?.home?.name && fixture?.teams?.away?.name);
        };

        // Fetch live matches from API for real-time updates - ALWAYS fetch for status transitions
        let liveFixtures: FeaturedMatch[] = [];
        try {
          console.log(
            "🔴 [MyHomeFeaturedMatchNew] Fetching live matches for status transitions",
          );
          const liveResponse = await apiRequest(
            "GET",
            "/api/featured-match/live?skipFilter=true",
          );
          const liveData = await liveResponse.json();

          if (Array.isArray(liveData)) {
            console.log(
              "🔍 [MyHomeFeaturedMatchNew] Processing live fixtures:",
              liveData.length,
            );

            // First filter by featured leagues, then by valid teams
            const featuredLiveFixtures = liveData.filter((fixture) =>
              FEATURED_MATCH_LEAGUE_IDS.includes(fixture.league?.id),
            );

            console.log(
              "🔍 [MyHomeFeaturedMatchNew] Featured live fixtures:",
              featuredLiveFixtures.length,
            );

            liveFixtures = featuredLiveFixtures
              .filter((fixture: any) => {
                const isValid = isValidMatch(fixture);
                if (!isValid) {
                  console.log(
                    "❌ [MyHomeFeaturedMatchNew] Filtered out invalid fixture:",
                    {
                      home: fixture.teams?.home?.name,
                      away: fixture.teams?.away?.name,
                      league: fixture.league?.name,
                    },
                  );
                } else {
                  console.log(
                    "✅ [MyHomeFeaturedMatchNew] Valid featured live fixture:",
                    {
                      home: fixture.teams?.home?.name,
                      away: fixture.teams?.away?.name,
                      league: fixture.league?.name,
                      leagueId: fixture.league?.id,
                    },
                  );
                }
                return isValid;
              })
              .map((fixture: any) => ({
                fixture: {
                  id: fixture.fixture.id,
                  date: fixture.fixture.date,
                  status: fixture.fixture.status,
                  venue: fixture.fixture.venue,
                },
                league: {
                  id: fixture.league.id,
                  name: fixture.league.name,
                  country: fixture.league.country,
                  logo: fixture.league.logo,
                  round: fixture.league.round,
                },
                teams: {
                  home: {
                    id: fixture.teams.home.id,
                    name: fixture.teams.home.name,
                    logo: fixture.teams.home.logo,
                  },
                  away: {
                    id: fixture.teams.away.id,
                    name: fixture.teams.away.name,
                    logo: fixture.teams.away.logo,
                  },
                },
                goals: {
                  home: fixture.goals?.home ?? null,
                  away: fixture.goals?.away ?? null,
                },
                venue: fixture.venue,
              }));
          }
          console.log(
            `✅ [MyHomeFeaturedMatchNew] Found ${liveFixtures.length} live matches (including all live matches regardless of league)`,
          );
        } catch (error) {
          console.error(
            "❌ [MyHomeFeaturedMatchNew] Error fetching live matches:",
            error,
            (error as any)?.name
          );
        }

        allFixtures.push(...liveFixtures);

        // OPTIMIZED: Fetch by date instead of by league (67% less data!)
        if (shouldRefresh || allFixtures.length === 0) {
          console.warn(`🚀 [MyHomeFeaturedMatchNew] Starting optimized date-based fetch for priority leagues: [${priorityLeagueIds.join(", ")}]`);
          
          // Create fixture deduplication map
          const fixtureMap = new Map<number, FeaturedMatch>();
          
          // Fetch fixtures for today only (3-day window handled by API)
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout
            
            const todayDate = format(today, "yyyy-MM-dd");
            console.warn(`📅 [MyHomeFeaturedMatchNew] Fetching all fixtures for date: ${todayDate}`);
            
            const fixturesResponse = await apiRequest(
              "GET",
              `/api/featured-match/date/${todayDate}?all=true&skipFilter=true`,
              { signal: controller.signal, timeoutMs: 8000 }
            );
            
            clearTimeout(timeoutId);
            
            if (!fixturesResponse.ok) {
              throw new Error(`HTTP ${fixturesResponse.status}`);
            }
            
            const allDateFixtures = await fixturesResponse.json();
            console.warn(`✅ [MyHomeFeaturedMatchNew] Received ${Array.isArray(allDateFixtures) ? allDateFixtures.length : 0} total fixtures from date endpoint`);
            
            if (Array.isArray(allDateFixtures)) {
              // Filter for priority leagues client-side
              const priorityFixtures = allDateFixtures
                .filter((fixture: any) => {
                  // Must be from a priority league
                  const isPriorityLeague = priorityLeagueIds.includes(fixture.league?.id);
                  if (!isPriorityLeague) return false;
                  
                  // Must have valid teams and NOT be live (live matches already fetched above)
                  const hasValidTeams = isValidMatch(fixture);
                  const isNotLive = !isLiveMatch(fixture.fixture?.status?.short);
                  
                  // Exclude old ended matches
                  const isOldEnded = isMatchOldEnded(fixture);
                  if (isOldEnded) return false;
                  
                  // Basic filtering for performance
                  const leagueName = fixture.league?.name?.toLowerCase() || "";
                  const isExcluded = EXPLICITLY_EXCLUDED_LEAGUE_IDS.includes(fixture.league?.id) ||
                    leagueName.includes("women") ||
                    leagueName.includes("oberliga") ||
                    leagueName.includes("regionalliga");
                  
                  return hasValidTeams && isNotLive && !isExcluded;
                })
                .map((fixture: any) => ({
                  fixture: {
                    id: fixture.fixture.id,
                    date: fixture.fixture.date,
                    status: fixture.fixture.status,
                    venue: fixture.fixture.venue,
                  },
                  league: {
                    id: fixture.league.id,
                    name: fixture.league.name,
                    country: fixture.league.country,
                    logo: fixture.league.logo,
                    round: fixture.league.round,
                  },
                  teams: {
                    home: {
                      id: fixture.teams.home.id,
                      name: fixture.teams.home.name,
                      logo: fixture.teams.home.logo,
                    },
                    away: {
                      id: fixture.teams.away.id,
                      name: fixture.teams.away.name,
                      logo: fixture.teams.away.logo,
                    },
                  },
                  goals: {
                    home: fixture.goals?.home ?? null,
                    away: fixture.goals?.away ?? null,
                  },
                  venue: fixture.venue,
                }));
              
              // Add to deduplication map
              priorityFixtures.forEach((fixture: FeaturedMatch) => {
                if (fixture.fixture.id && !fixtureMap.has(fixture.fixture.id)) {
                  fixtureMap.set(fixture.fixture.id, fixture);
                }
              });
              
              console.warn(`✅ [MyHomeFeaturedMatchNew] Filtered to ${priorityFixtures.length} priority league fixtures from ${allDateFixtures.length} total`);
            }
          } catch (error) {
            const isAbort = (error as any)?.name === "AbortError";
            if (isAbort) {
              console.warn(`⚠️ [MyHomeFeaturedMatchNew] Date-based fetch aborted by timeout`);
            } else {
              console.error(`❌ [MyHomeFeaturedMatchNew] Error fetching date-based fixtures:`, error, (error as any)?.name);
            }
          }
          
          // Convert map to array
          const priorityFixtures = Array.from(fixtureMap.values());
          allFixtures.push(...priorityFixtures);
          
          console.warn(`🚀 [MyHomeFeaturedMatchNew] Date-based fetch complete: ${priorityFixtures.length} fixtures from ${priorityLeagueIds.length} priority leagues`)

          // Fetch non-live matches from cached date-based data
          for (const dateInfo of dates) {
            try {
              console.log(
                `🔍 [MyHomeFeaturedMatchNew] Fetching cached data for ${dateInfo.label}: ${dateInfo.date}`,
              );

              const response = await apiRequest(
                "GET",
                `/api/featured-match/date/${dateInfo.date}?all=true&skipFilter=true`,
              );
              const fixtures = await (typeof (response as any)?.json === "function" ? (response as any).json() : response);

              if (fixtures?.length) {
                const cachedFixtures = fixtures
                  .filter((fixture: any) => {
                    // Must have valid teams, be from popular leagues, not priority leagues, and NOT be live
                    const hasValidTeams =
                      fixture.teams?.home?.name && fixture.teams?.away?.name;
                    const includeByStatusLiveEnded = isLiveMatch(
                      fixture.fixture.status.short,
                    ) || ["FT","AET","PEN"].includes(fixture.fixture.status.short);
                    const isNotPriorityLeague = !priorityLeagueIds.includes(
                      fixture.league?.id,
                    );

                    // ENHANCED: Exclude matches with conflicting status/time data (but preserve live matches)
                    const matchDate = new Date(fixture.fixture.date);
                    const minutesFromKickoff =
                      (now.getTime() - matchDate.getTime()) / (1000 * 60);
                    const hoursFromKickoff = minutesFromKickoff / 60;
                    const status = fixture.fixture.status.short;

                    // CRITICAL: Never exclude live matches regardless of time discrepancies
                    const isCurrentlyLive = [
                      "LIVE",
                      "LIV",
                      "1H",
                      "2H",
                      "HT",
                      "ET",
                      "BT",
                      "P",
                      "INT",
                    ].includes(status);
        if (isCurrentlyLive) {
          console.log(
            `🔴 [MyHomeFeaturedMatchNew] Preserving live match in date-based search:`,
            {
              home: fixture.teams?.home?.name,
              away: fixture.teams?.away?.name,
              league: fixture.league?.name,
              status: status,
              minutesFromKickoff: minutesFromKickoff.toFixed(1),
            },
          );
          // Skip all-based filtering for live matches
                    return hasValidTeams;
        }

                    // Exclude women's competitions and Oberliga leagues
                    const leagueName =
                      fixture.league?.name?.toLowerCase() || "";
                    const country =
                      fixture.league?.country?.toLowerCase() || "";

                    // Exclude women's competitions
                    const isWomensCompetition =
                      leagueName.includes("women") ||
                      leagueName.includes("femenina") ||
                      leagueName.includes("feminine") ||
                      leagueName.includes("feminin");

                    // Exclude Oberliga, Regionalliga, and 3. Liga leagues (German regional/lower leagues)
                    const isOberligaLeague = leagueName.includes("oberliga");
                    const isRegionalligaLeague =
                      leagueName.includes("regionalliga") ||
                      leagueName.includes("regional liga");
                    const is3Liga =
                      leagueName.includes("3. liga") ||
                      leagueName.includes("3 liga");

                    // Exclude Tercera División RFEF and Segunda División RFEF leagues (Spanish regional/lower leagues)
                    const isTerceraRFEF =
                      leagueName.includes("tercera división rfef") ||
                      leagueName.includes("tercera division rfef") ||
                      leagueName.includes("tercera rfef");

                    const isSegundaRFEF =
                      leagueName.includes("segunda división rfef") ||
                      leagueName.includes("segunda division rfef") ||
                      leagueName.includes("segunda rfef");

                    // Exclude Serie D leagues (Italian regional/lower leagues)
                    const isSerieD =
                      leagueName.includes("serie d") ||
                      leagueName.includes("serie d -") ||
                      leagueName.includes("serie d girone");

                    // Exclude Serie C leagues (Italian lower division leagues)
                    const isSerieC =
                      leagueName.includes("serie c") ||
                      leagueName.includes("serie c -") ||
                      leagueName.includes("serie c girone") ||
                      leagueName.includes("girone a") ||
                      leagueName.includes("girone b") ||
                      leagueName.includes("girone c");

                    // Exclude Primera División RFEF leagues (Spanish regional/lower leagues)
                    const isPrimeraRFEF =
                      leagueName.includes("primera división rfef") ||
                      leagueName.includes("primera division rfef") ||
                      leagueName.includes("primera rfef");

                    // Check for various types of conflicting data (excluding live matches)
                    let hasConflictingData = false;
                    let conflictReason = "";

                    // 1. Ended status but match is far in future (more than 12 hours away)
                    if (
                      minutesFromKickoff < -720 &&
                      [
                        "FT",
                        "AET",
                        "PEN",
                        "AWD",
                        "WO",
                        "ABD",
                        "CANC",
                        "SUSP",
                      ].includes(status)
                    ) {
                      hasConflictingData = true;
                      conflictReason = `ended status (${status}) for future match`;
                    }

                    // 2. "Not Started" status but match is more than 2 hours past kickoff
                    if (
                      minutesFromKickoff > 120 &&
                      ["NS", "TBD", "PST"].includes(status)
                    ) {
                      hasConflictingData = true;
                      conflictReason = `not started status (${status}) for overdue match`;
                    }

                    // 3. Ended match that's more than 8 hours old (stale ended matches for featured)
                    if (
                      hoursFromKickoff > 8 &&
                      [
                        "FT",
                        "AET",
                        "PEN",
                        "AWD",
                        "WO",
                        "ABD",
                        "CANC",
                        "SUSP",
                      ].includes(status)
                    ) {
                      hasConflictingData = true;
                      conflictReason = `stale ended match (${status}) more than 8 hours old`;
                    }

                    if (hasConflictingData) {
                      console.log(
                        `🔄 [MyHomeFeaturedMatchNew] Excluding match with conflicting data - ${conflictReason}:`,
                        {
                          home: fixture.teams?.home?.name,
                          away: fixture.teams?.away?.name,
                          league: fixture.league?.name,
                          date: fixture.fixture.date,
                          status: status,
                          hoursFromNow: hoursFromKickoff.toFixed(1),
                          conflictReason: conflictReason,
                        },
                      );
                      return false;
                    }

                    // Check if it's a popular league or from a popular country
                    const isPopularLeague = POPULAR_LEAGUES.some(
                      (league) => league.id === fixture.league?.id,
                    );

                    // Check if it's an international competition
                    const isInternationalCompetition =
                      leagueName.includes("champions league") ||
                      leagueName.includes("europa league") ||
                      leagueName.includes("uefa") ||
                      leagueName.includes("world cup") ||
                      leagueName.includes("fifa club world cup") ||
                      leagueName.includes("fifa") ||
                      leagueName.includes("conmebol") ||
                      leagueName.includes("copa america") ||
                      leagueName.includes("copa libertadores") ||
                      leagueName.includes("copa sudamericana") ||
                      leagueName.includes("libertadores") ||
                      leagueName.includes("sudamericana") ||
                      (leagueName.includes("friendlies") &&
                        !leagueName.includes("international") &&
                        !leagueName.includes("women")) ||
                      (leagueName.includes("international") &&
                        !leagueName.includes("women")) ||
                      country.includes("world") ||
                      country.includes("europe") ||
                      country.includes("international");

                    // Check if it's a club friendly with popular teams using the imported popular teams list
                    const isPopularClubFriendly = () => {
                      if (
                        leagueName.includes("club friendlies") ||
                        leagueName.includes("friendlies clubs") ||
                        (leagueName.includes("friendlies") &&
                          !leagueName.includes("international") &&
                          !leagueName.includes("women"))
                      ) {
                        const homeTeamId = fixture.teams?.home?.id;
                        const awayTeamId = fixture.teams?.away?.id;
                        const homeTeam = fixture.teams?.home?.name || "";
                        const awayTeam = fixture.teams?.away?.name || "";

                        const isPopular = isPopularTeamMatch(
                          homeTeam,
                          awayTeam,
                          homeTeamId,
                          awayTeamId,
                          fixture.league?.id, // Pass league ID
                        );

                        if (isPopular) {
                          console.log(
                            `✅ [MyHomeFeaturedMatchNew] Popular club friendly found: ${fixture.teams.home.name} vs ${fixture.teams.away.name} (League: ${fixture.league.name})`,
                          );
                          return true;
                        }

                        console.log(
                          `❌ [MyHomeFeaturedMatchNew] Club friendly excluded (no popular teams): ${fixture.teams.home.name} vs ${fixture.teams.away.name} (League: ${fixture.league.name})`,
                        );
                        return false;
                      }
                      return false;
                    };

                    const includeByStatusCache =
                      isLiveMatch(status) ||
                      isEndedMatch(status) ||
                      isUpcomingMatch(status);
                    return (
                      hasValidTeams &&
                      includeByStatusCache &&
                      isPopularLeague &&
                      !isWomensCompetition &&
                      !isOberligaLeague &&
                      !isRegionalligaLeague &&
                      !is3Liga &&
                      !isTerceraRFEF &&
                      !isSegundaRFEF &&
                      !isSerieD &&
                      !isSerieC &&
                      !isPrimeraRFEF
                    );
                  })
                  .map((fixture: any) => ({
                    fixture: {
                      id: fixture.fixture.id,
                      date: fixture.fixture.date,
                      status: fixture.fixture.status,
                      venue: fixture.fixture.venue,
                    },
                    league: {
                      id: fixture.league.id,
                      name: fixture.league.name,
                      country: fixture.league.country,
                      logo: fixture.league.logo,
                      round: fixture.league.round,
                    },
                    teams: {
                      home: {
                        id: fixture.teams.home.id,
                        name: fixture.teams.home.name,
                        logo: fixture.teams.home.logo,
                      },
                      away: {
                        id: fixture.teams.away.id,
                        name: fixture.teams.away.name,
                        logo: fixture.teams.away.logo,
                      },
                    },
                    goals: {
                      home: fixture.goals?.home ?? null,
                      away: fixture.goals?.away ?? null,
                    },
                    venue: fixture.venue,
                  }));

                allFixtures.push(...cachedFixtures);
              }
            } catch (error) {
              console.error(
                `❌ [MyHomeFeaturedMatchNew] Error fetching cached data for ${dateInfo.label}:`,
                error,
                (error as any)?.name
              );
            }
          }
        }

        // If we still don't have enough fixtures, expand search to all popular leagues
        if (allFixtures.length < 3) {
          console.log(
            `🔄 [MyHomeFeaturedMatchNew] Only ${allFixtures.length} fixtures found, expanding to all popular leagues`,
          );

          for (const dateInfo of dates) {
            try {
              const response = await apiRequest(
                "GET",
                `/api/featured-match/date/${dateInfo.date}?all=true&skipFilter=true`,
              );
              const fixtures = await (typeof (response as any)?.json === "function" ? (response as any).json() : response);

              if (fixtures?.length) {
                const expandedFixtures = fixtures
                  .filter((fixture: any) => {
                    const hasValidTeams =
                      fixture.teams?.home?.name && fixture.teams?.away?.name;
                    const isNotLive = !isLiveMatch(
                      fixture.fixture.status.short,
                    );
                    const isNotDuplicate = !allFixtures.some(
                      (existing) =>
                        existing.fixture.id === fixture.fixture.id,
                    );

                    // ENHANCED: Exclude matches with conflicting status/time data (but preserve live matches)
                    const matchDate = new Date(fixture.fixture.date);
                    const minutesFromKickoff =
                      (now.getTime() - matchDate.getTime()) / (1000 * 60);
                    const hoursFromKickoff = minutesFromKickoff / 60;
                    const status = fixture.fixture.status.short;

                    // CRITICAL: Never exclude live matches regardless of time discrepancies
                    const isCurrentlyLive = [
                      "LIVE",
                      "LIV",
                      "1H",
                      "2H",
                      "HT",
                      "ET",
                      "BT",
                      "P",
                      "INT",
                    ].includes(status);
                    if (isCurrentlyLive) {
                      console.log(
                        `🔴 [MyHomeFeaturedMatchNew] Preserving live match in expanded search:`,
                        {
                          home: fixture.teams?.home?.name,
                          away: fixture.teams?.away?.name,
                          league: fixture.league?.name,
                          status: status,
                          minutesFromKickoff: minutesFromKickoff.toFixed(1),
                        },
                      );
                      // Skip all filtering for live matches except basic validity
                      return (
                        hasValidTeams &&
                        isNotDuplicate
                      );
                    }

                    // Exclude women's competitions and Oberliga leagues
                    const leagueName =
                      fixture.league?.name?.toLowerCase() || "";
                    const country =
                      fixture.league?.country?.toLowerCase() || "";

                    // Exclude women's competitions
                    const isWomensCompetition =
                      leagueName.includes("women") ||
                      leagueName.includes("femenina") ||
                      leagueName.includes("feminine") ||
                      leagueName.includes("feminin");

                    // Exclude Oberliga, Regionalliga, and 3. Liga leagues (German regional/lower leagues)
                    const isOberligaLeague = leagueName.includes("oberliga");
                    const isRegionalligaLeague =
                      leagueName.includes("regionalliga") ||
                      leagueName.includes("regional liga");
                    const is3Liga =
                      leagueName.includes("3. liga") ||
                      leagueName.includes("3 liga");

                    // Exclude Tercera División RFEF and Segunda División RFEF leagues (Spanish regional/lower leagues)
                    const isTerceraRFEF =
                      leagueName.includes("tercera división rfef") ||
                      leagueName.includes("tercera division rfef") ||
                      leagueName.includes("tercera rfef");

                    const isSegundaRFEF =
                      leagueName.includes("segunda división rfef") ||
                      leagueName.includes("segunda division rfef") ||
                      leagueName.includes("segunda rfef");

                    // Exclude Serie D leagues (Italian regional/lower leagues)
                    const isSerieD =
                      leagueName.includes("serie d") ||
                      leagueName.includes("serie d -") ||
                      leagueName.includes("serie d girone");

                    // Exclude Serie C leagues (Italian lower division leagues)
                    const isSerieC =
                      leagueName.includes("serie c") ||
                      leagueName.includes("serie c -") ||
                      leagueName.includes("serie c girone") ||
                      leagueName.includes("girone a") ||
                      leagueName.includes("girone b") ||
                      leagueName.includes("girone c");

                    // Exclude Primera División RFEF leagues (Spanish regional/lower leagues)
                    const isPrimeraRFEF =
                      leagueName.includes("primera división rfef") ||
                      leagueName.includes("primera division rfef") ||
                      leagueName.includes("primera rfef");

                    // Check for various types of conflicting data (excluding live matches)
                    let hasConflictingData = false;
                    let conflictReason = "";

                    // 1. Ended status but match is far in future (more than 12 hours away)
                    if (
                      minutesFromKickoff < -720 &&
                      [
                        "FT",
                        "AET",
                        "PEN",
                        "AWD",
                        "WO",
                        "ABD",
                        "CANC",
                        "SUSP",
                      ].includes(status)
                    ) {
                      hasConflictingData = true;
                      conflictReason = `ended status (${status}) for future match`;
                    }

                    // 2. "Not Started" status but match is more than 2 hours past kickoff
                    if (
                      minutesFromKickoff > 120 &&
                      ["NS", "TBD", "PST"].includes(status)
                    ) {
                      hasConflictingData = true;
                      conflictReason = `not started status (${status}) for overdue match`;
                    }

                    // 3. Ended match that's more than 12 hours old (stale ended matches for featured)
                    if (
                      hoursFromKickoff > 12 &&
                      [
                        "FT",
                        "AET",
                        "PEN",
                        "AWD",
                        "WO",
                        "ABD",
                        "CANC",
                        "SUSP",
                      ].includes(status)
                    ) {
                      hasConflictingData = true;
                      conflictReason = `stale ended match (${status}) more than 12 hours old`;
                    }

                    if (hasConflictingData) {
                      console.log(
                        `🔄 [MyHomeFeaturedMatchNew] Excluding expanded search match with conflicting data - ${conflictReason}:`,
                        {
                          home: fixture.teams?.home?.name,
                          away: fixture.teams?.away?.name,
                          league: fixture.league?.name,
                          date: fixture.fixture.date,
                          status: status,
                          hoursFromNow: hoursFromKickoff.toFixed(1),
                          conflictReason: conflictReason,
                        },
                      );
                      return false;
                    }

                    const includeByStatus =
                      ["FT", "AET", "PEN"].includes(status) ||
                      ["NS", "TBD"].includes(status);

                    return (
                      hasValidTeams &&
                      includeByStatus &&
                      isNotDuplicate &&
                      !isWomensCompetition &&
                      !isOberligaLeague &&
                      !isRegionalligaLeague &&
                      !is3Liga &&
                      !isTerceraRFEF &&
                      !isSegundaRFEF &&
                      !isSerieD &&
                      !isSerieC &&
                      !isPrimeraRFEF
                    );
                  })
                  .slice(0, 3)
                  .map((fixture: any) => ({
                    fixture: {
                      id: fixture.fixture.id,
                      date: fixture.fixture.date,
                      status: fixture.fixture.status,
                      venue: fixture.fixture.venue,
                    },
                    league: {
                      id: fixture.league.id,
                      name: fixture.league.name,
                      country: fixture.league.country,
                      logo: fixture.league.logo,
                      round: fixture.league.round,
                    },
                    teams: {
                      home: {
                        id: fixture.teams.home.id,
                        name: fixture.teams.home.name,
                        logo: fixture.teams.home.logo,
                      },
                      away: {
                        id: fixture.teams.away.id,
                        name: fixture.teams.away.name,
                        logo: fixture.teams.away.logo,
                      },
                    },
                    goals: {
                      home: fixture.goals?.home ?? null,
                      away: fixture.goals?.away ?? null,
                    },
                    venue: fixture.venue,
                  }));

                allFixtures.push(...expandedFixtures);
              }
            } catch (error) {
              console.error(
                `❌ [MyHomeFeaturedMatchNew] Error in expanded search for ${dateInfo.label}:`,
                error,
                (error as any)?.name
              );
            }
          }
        }

        // Remove duplicates based on fixture ID
        const allUniqueFixtures = allFixtures.filter(
          (fixture, index, self) =>
            index ===
            self.findIndex((f) => f.fixture.id === fixture.fixture.id),
        );

        console.log(
          `📋 [MyHomeFeaturedMatchNew] Total unique fixtures found:`,
          allUniqueFixtures.length,
        );

        // Learn from fixtures data to improve translations
        try {
          learnFromFixtures(allUniqueFixtures);
          console.log(
            `📚 [MyHomeFeaturedMatchNew] Learning from ${allUniqueFixtures.length} fixtures for translation improvement`,
          );

          // Additional league-specific learning for comprehensive coverage
          smartLeagueCountryTranslation.learnFromFixtures(allUniqueFixtures);
          console.log(
            `🎓 [MyHomeFeaturedMatchNew] Enhanced league learning from ${allUniqueFixtures.length} fixtures for better coverage`,
          );
        } catch (error) {
          console.warn("Error learning from fixtures:", error);
        }

        // Enhanced debug logging with league IDs
        const fixtureDetails = allUniqueFixtures.map((f) => ({
          id: f.fixture.id,
          teams: `${f.teams.home.name} vs ${f.teams.away.name}`,
          league: f.league.name,
          leagueId: f.league.id,
          country: f.league.country,
          status: f.fixture.status.short,
          date: f.fixture.date,
        }));

        console.log(
          `📋 [MyHomeFeaturedMatchNew] Fixture details with League IDs:`,
          fixtureDetails,
        );

        // Special debug for Oberliga leagues
        const oberligaMatches = allUniqueFixtures.filter((f) =>
          f.league.name?.toLowerCase().includes("oberliga"),
        );

        if (oberligaMatches.length > 0) {
          console.log(
            `🎯 [OBERLIGA LEAGUES FOUND] Count: ${oberligaMatches.length}`,
          );
          oberligaMatches.forEach((match) => {
            console.log(`🏆 [OBERLIGA MATCH]`, {
              LEAGUE_ID: match.league.id,
              LEAGUE_NAME: match.league.name,
              MATCH: `${match.teams.home.name} vs ${match.teams.away.name}`,
              COUNTRY: match.league.country,
              STATUS: match.fixture.status.short,
            });
          });
        }

        // Special debug for Bayern Süd
        const bayernSudMatches = allUniqueFixtures.filter(
          (f) =>
            f.league.name?.toLowerCase().includes("bayern") &&
            f.league.name?.toLowerCase().includes("süd"),
        );

        if (bayernSudMatches.length > 0) {
          console.log(
            `🏰 [BAYERN SÜD LEAGUES FOUND] Count: ${bayernSudMatches.length}`,
          );
          bayernSudMatches.forEach((match) => {
            console.log(`⚽ [BAYERN SÜD MATCH]`, {
              LEAGUE_ID: match.league.id,
              LEAGUE_NAME: match.league.name,
              MATCH: `${match.teams.home.name} vs ${match.teams.away.name}`,
              COUNTRY: match.league.country,
              STATUS: match.fixture.status.short,
            });
          });
        }

        // Group fixtures by date
        const allMatches: DayMatches[] = [];
        const todayDateString = format(today, "yyyy-MM-dd");

        for (const dateInfo of dates) {
          const isToday = dateInfo.date === todayDateString;

          const fixturesForDay = allUniqueFixtures
            .filter((fixture) => {
              // EXPLICIT EXCLUSION: Never show UEFA Europa Conference League (ID 848), Regionalliga - Bayern (ID 169), League 940, or Ligue 2 (ID 62)
              if (fixture.league.id === 848) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] UEFA Europa Conference League match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 169) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - Bayern match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 940) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] League 940 match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 85) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - Nordost match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 80) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] 3. Liga match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 84) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - Nord match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 87) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - West match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }
              if (fixture.league.id === 41) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - SudWest match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }
              if (fixture.league.id === 183) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - SudWest match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }
              if (fixture.league.id === 86) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Regionalliga - SudWest match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 772) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] League 772 match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 62) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Ligue 2 match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 58) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Non League Premier - Isthmian match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 931) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Non League Premier - Southern Central match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 59) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] League 59 match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 60) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] League 60 match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 869) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] CECAFA Club Cup match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 180) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] Scotland Championship match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 67) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] National 2 - Group A match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 68) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] National 2 - Group B match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              if (fixture.league.id === 69) {
                console.log(
                  `🚫 [EXPLICIT EXCLUSION] National 2 - Group C match excluded: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }
              // Additional name-based exclusion for Regionalliga leagues and Non League Premier
              const leagueName = fixture.league?.name?.toLowerCase() || "";
              if (
                leagueName.includes("regionalliga") &&
                leagueName.includes("bayern")
              ) {
                console.log(
                  `🚫 [NAME-BASED EXCLUSION] Regionalliga - Bayern match excluded by name: ${fixture.teams.home.name} vs ${fixture.teams.away.name} (League: ${fixture.league.name})`,
                );
                return false;
              }
              if (leagueName.includes("non league premier")) {
                console.log(
                  `🚫 [NAME-BASED EXCLUSION] Non League Premier match excluded by name: ${fixture.teams.home.name} vs ${fixture.teams.away.name} (League: ${fixture.league.name})`,
                );
                return false;
              }

              // CRITICAL: Filter out stale "Starting now" matches
              const status = fixture.fixture.status.short;
              const matchDate = new Date(fixture.fixture.date);
              const minutesFromKickoff =
                (now.getTime() - matchDate.getTime()) / (1000 * 60);

              // Remove matches that show "NS" (Not Started) but are significantly past kickoff time
              if (status === "NS" && minutesFromKickoff > 120) {
                console.log(
                  `🚫 [STALE MATCH EXCLUSION] Removing stale "Starting now" match: ${fixture.teams.home.name} vs ${fixture.teams.away.name} (${Math.round(minutesFromKickoff)} min past kickoff)`,
                );
                return false;
              }

              // Remove matches that are postponed, cancelled, or suspended
              if (
                ["PST", "CANC", "SUSP", "ABD", "AWD", "WO"].includes(status)
              ) {
                console.log(
                  `🚫 [STATUS EXCLUSION] Removing ${status} match: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                );
                return false;
              }

              // ENHANCED: For today's matches, include all ended matches within 8 hours and all live matches
              if (isToday) {
                if (["LIVE", "LIV", "1H", "HT", "2H", "ET", "BT", "P", "INT"].includes(status)) {
                  console.log(
                    `🔴 [TODAY'S LIVE MATCH INCLUSION] Including live match: ${fixture.teams.home.name} vs ${fixture.teams.away.name} (${status})`,
                  );
                  return true;
                }
                if (["FT", "AET", "PEN"].includes(status)) {
                  console.log(
                    `✅ [TODAY'S ENDED MATCH INCLUSION] Including today's ended match: ${fixture.teams.home.name} vs ${fixture.teams.away.name}`,
                  );
                  // Always include same-day ended matches
                  return true;
                }
              }

              const year = matchDate.getFullYear();
              const month = String(matchDate.getMonth() + 1).padStart(2, "0");
              const day = String(matchDate.getDate()).padStart(2, "0");
              const matchDateString = `${year}-${month}-${day}`;
              return matchDateString === dateInfo.date;
            })
            .sort((a: FeaturedMatch, b: FeaturedMatch) => {
              // Special priority for specific FIFA Club World Cup match (Inter vs River Plate)
              const aIsSpecialMatch =
                a.league.id === 15 &&
                ((a.teams.home.name === "Inter" &&
                  a.teams.away.name === "River Plate") ||
                  (a.teams.home.name === "River Plate" &&
                    a.teams.away.name === "Inter"));
              const bIsSpecialMatch =
                b.league.id === 15 &&
                ((b.teams.home.name === "Inter" &&
                  b.teams.away.name === "River Plate") ||
                  (b.teams.home.name === "River Plate" &&
                    b.teams.away.name === "Inter"));

              // Special match always comes first
              if (aIsSpecialMatch && !bIsSpecialMatch) return -1;
              if (!aIsSpecialMatch && bIsSpecialMatch) return 1;

              // Define match status categories
              const aStatus = a.fixture.status.short;
              const bStatus = b.fixture.status.short;

              const aLive = isLiveMatch(aStatus);
              const bLive = isLiveMatch(bStatus);

              const aEnded = isEndedMatch(aStatus);
              const bEnded = isEndedMatch(bStatus);

              const aUpcoming = isUpcomingMatch(aStatus);
              const bUpcoming = isUpcomingMatch(bStatus);

              // NEW: Check if matches are today's matches
              const aMatchDate = new Date(a.fixture.date);
              const bMatchDate = new Date(b.fixture.date);
              const aIsToday = format(aMatchDate, "yyyy-MM-dd") === todayDateString;
              const bIsToday = format(bMatchDate, "yyyy-MM-dd") === todayDateString;

              // NEW: Today's upcoming matches get highest priority (after live matches)
              const aTodayUpcoming = aIsToday && aUpcoming;
              const bTodayUpcoming = bIsToday && bUpcoming;

              // NEW: Check for today's ended matches
              const aTodayEnded = aIsToday && aEnded;
              const bTodayEnded = bIsToday && bEnded;

              // ENHANCED Primary sort: Live > Today's Ended > Today's Upcoming > Other Ended > Other Upcoming
              if (aLive && !bLive) return -1;
              if (!aLive && bLive) return 1;

              if (aTodayEnded && !bTodayEnded && !bLive) return -1;
              if (!aTodayEnded && bTodayEnded && !aLive) return 1;

              if (aTodayUpcoming && !bTodayUpcoming && !bLive && !bTodayEnded) return -1;
              if (!aTodayUpcoming && bTodayUpcoming && !aLive && !aTodayEnded) return 1;

              if (aEnded && !bEnded && !bLive && !bTodayUpcoming && !bTodayEnded) return -1;
              if (!aEnded && bEnded && !aLive && !aTodayUpcoming && !aTodayEnded) return 1;

              if (aUpcoming && !bUpcoming && !bLive && !bEnded && !bTodayEnded) return -1;
              if (!aUpcoming && bUpcoming && !aLive && !aEnded && !aTodayEnded) return 1;

              // Within the same status category, apply additional sorting
              const aLeagueName = a.league.name?.toLowerCase() || "";
              const bLeagueName = b.league.name?.toLowerCase() || "";

              // Priority leagues
              const aPriority = priorityLeagueIds.indexOf(a.league.id);
              const bPriority = priorityLeagueIds.indexOf(b.league.id);

              if (aPriority !== -1 && bPriority === -1) return -1;
              if (aPriority === -1 && bPriority !== -1) return 1;
              if (aPriority !== -1 && bPriority !== -1)
                return aPriority - bPriority;


              // Premier League (ID 39) priority - always show first within same status category
              const aIsPremierLeague = a.league.id === 39;
              const bIsPremierLeague = b.league.id === 39;

              if (aIsPremierLeague && !bIsPremierLeague) return -1;
              if (!aIsPremierLeague && bIsPremierLeague) return 1;

              // Finally sort by time based on status
              if (aLive && bLive) {
                // For live matches, sort by elapsed time (shortest first)
                const aElapsed = Number(a.fixture.status.elapsed) || 0;
                const bElapsed = Number(b.fixture.status.elapsed) || 0;
                return aElapsed - bElapsed;
              }

              if (aEnded && bEnded) {
                // For ended matches, sort by most recent first
                return (
                  new Date(b.fixture.date).getTime() -
                  new Date(a.fixture.date).getTime()
                );
              }

              if (aUpcoming && bUpcoming) {
                // For upcoming matches, sort by earliest first
                return (
                  new Date(a.fixture.date).getTime() -
                  new Date(b.fixture.date).getTime()
                );
              }

              // Default time sorting
              return (
                new Date(a.fixture.date).getTime() -
                new Date(b.fixture.date).getTime()
              );
            })
            .slice(0, 3);

          console.log(
            `✅ [MyHomeFeaturedMatchNew] Found ${fixturesForDay.length} featured matches for ${dateInfo.label}`,
          );

          allMatches.push({
            date: dateInfo.date,
            label: dateInfo.label,
            matches: fixturesForDay,
          });
        }

        // Remove duplicates based on fixture ID for final processing
        const uniqueFixtures = allMatches.reduce((acc, dayData) => {
          dayData.matches.forEach((match) => {
            if (!acc.some((existingMatch) => existingMatch.fixture.id === match.fixture.id)) {
              acc.push(match);
            }
          });
          return acc;
        }, [] as FeaturedMatch[]);


        // Group fixtures by league and update state
        const leagueMap: Record<number, FeaturedMatch[]> = {};
        uniqueFixtures.forEach((match) => {
          const leagueId = match.league.id;
          if (!leagueMap[leagueId]) {
            leagueMap[leagueId] = [];
          }
          leagueMap[leagueId].push(match);
        });
        startTransition(() => setFixturesByLeague(leagueMap));
        setIsLoading(false);

        // Update state with the new matches using standings-like preservation logic
        return startTransition(() => setFeaturedMatches((prevMatches) => {
          // Compare match IDs for efficiency instead of full JSON stringify
          const prevIds = prevMatches.flatMap(day => day.matches.map(m => m.fixture.id)).sort();
          const newIds = uniqueFixtures.map(m => m.fixture.id).sort();

          if (prevIds.join(',') !== newIds.join(',')) {
            console.log(`🔄 [MyHomeFeaturedMatchNew] Match IDs changed, updating state`);
            try {
              localStorage.setItem(MATCH_CACHE_KEY, JSON.stringify(allMatches));
            } catch {}
            return allMatches;
          }

          // Check for status changes in existing matches
          const hasStatusChanges = allMatches.some(dayData =>
            dayData.matches.some(match => {
              const prevMatch = prevMatches
                .flatMap(day => day.matches)
                .find(m => m.fixture.id === match.fixture.id);
              // Compare status and score for changes
              return prevMatch && (
                prevMatch.fixture.status.short !== match.fixture.status.short ||
                (prevMatch?.goals?.home ?? null) !== (match?.goals?.home ?? null) ||
                (prevMatch?.goals?.away ?? null) !== (match?.goals?.away ?? null)
              );
            })
          );

          if (hasStatusChanges) {
            console.log(`⚽ [MyHomeFeaturedMatchNew] Match status/score changes detected, updating state`);
            try {
              localStorage.setItem(MATCH_CACHE_KEY, JSON.stringify(allMatches));
            } catch {}
            return allMatches;
          }

          console.log(`✅ [MyHomeFeaturedMatchNew] No changes detected, preserving existing state like standings cache`);
          return prevMatches;
        }));
      } catch (error) {
        console.error("❌ [MyHomeFeaturedMatchNew] Error:", error, (error as any)?.name);
      } finally {
        setIsLoading(false);
      }
    },
    [maxMatches, featuredMatches.length, learnFromFixtures, smartLeagueCountryTranslation, t, translateLeagueName, translateTeamName, getMatchStatusTranslation],
  );

  // Clear caches related to excluded leagues
  const clearExcludedLeaguesCaches = useCallback(() => {
    try {
      fixtureCache.clearCache(); // Clear fixture cache

      // Clear localStorage entries related to excluded leagues
      const keys = Object.keys(localStorage);
      const excludedLeagueKeys = keys.filter(
        (key) =>
          EXPLICITLY_EXCLUDED_LEAGUE_IDS.some(id => key.includes(String(id))) ||
          key.includes("conference") ||
          key.includes("regionalliga") ||
          key.includes("bayern") ||
          key.includes("national 2") ||
          key.includes("ligue 2") ||
          key.includes("l2") ||
          key.includes("tercera") ||
          key.includes("segunda") ||
          key.includes("rfef") ||
          key.includes("serie d") ||
          key.includes("serie c") ||
          key.includes("girone") ||
          key.includes("primera rfef") ||
          key.includes("fixtures_date") ||
          key.startsWith("ended_matches_") ||
          key.startsWith("league-fixtures-") ||
          key.startsWith("featured-match-") ||
          key.startsWith("all-fixtures-by-date"),
      );

      excludedLeagueKeys.forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch (error) {
          console.warn(`Failed to clear cache key: ${key}`, error);
        }
      });

      // Clear sessionStorage entries related to excluded leagues
      const sessionKeys = Object.keys(sessionStorage);
      const sessionExcludedKeys = sessionKeys.filter(
        (key) =>
          EXPLICITLY_EXCLUDED_LEAGUE_IDS.some(id => key.includes(String(id))) ||
          key.includes("conference") ||
          key.includes("regionalliga") ||
          key.includes("bayern") ||
          key.includes("national 2") ||
          key.includes("ligue 2") ||
          key.includes("l2") ||
          key.includes("tercera") ||
          key.includes("segunda") ||
          key.includes("rfef") ||
          key.includes("serie d") ||
          key.includes("serie c") ||
          key.includes("girone") ||
          key.includes("primera rfef") ||
          key.startsWith("league-fixtures-") ||
          key.startsWith("featured-match-"),
      );

      sessionExcludedKeys.forEach((key) => {
        try {
          sessionStorage.removeItem(key);
        } catch (error) {
          console.warn(`Failed to clear session cache key: ${key}`, error);
        }
      });

      // Clear React Query cache for these specific leagues
      if (typeof window !== "undefined" && (window as any).queryClient) {
        try {
          (window as any).queryClient.removeQueries({
            predicate: (query: any) => {
              const key = query.queryKey?.join("-") || "";
              return (
                EXPLICITLY_EXCLUDED_LEAGUE_IDS.some(id => key.includes(String(id))) ||
                key.includes("conference") ||
                key.includes("regionalliga") ||
                key.includes("bayern") ||
                key.includes("national 2") ||
                key.includes("ligue 2") ||
                key.includes("l2") ||
                key.includes("tercera") ||
                key.includes("segunda") ||
                key.includes("rfef") ||
                key.includes("serie d") ||
                key.includes("serie c") ||
                key.includes("girone") ||
                key.includes("primera rfef")
              );
            },
          });
        } catch (error) {
          console.warn("Failed to clear React Query cache:", error);
        }
      }

      console.log(
        `🧹 [CacheClean] Cleared cache entries for excluded leagues`,
      );
    } catch (error) {
      console.error("Error clearing excluded leagues caches:", error);
    }
  }, []);

  // Initial fetch and effect for managing selective updates
  useEffect(() => {
    mountedRef.current = true;
    fetchFeaturedMatches(true);
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // DISABLED: Smart cache interval management - causes continuous background polling that freezes Replit IDE
  // useEffect(() => {
  //   if (featuredMatches.length === 0) return;

  //   const now = new Date();
  //   let refreshInterval = 300000; // Default: 5 minutes
  //   let shouldRefresh = false;

  //   // Analyze current match states to determine optimal refresh strategy
  //   const analysis = featuredMatches.reduce(
  //     (analysis, dayData) => {
  //       dayData.matches.forEach((match) => {
  //         const status = match.fixture.status.short;
  //         const matchDate = new Date(match.fixture.date);
  //         const minutesFromKickoff =
  //           (now.getTime() - matchDate.getTime()) / (1000 * 60);

  //         // Categorize matches
  //         if (
  //           ["LIVE", "LIV", "1H", "HT", "2H", "ET", "BT", "P", "INT"].includes(status)
  //         ) {
  //           analysis.liveMatches++;
  //         } else if (status === "NS") {
  //           if (Math.abs(minutesFromKickoff) <= 30) {
  //             analysis.imminentMatches++; // Starting within 30 minutes
  //           } else if (Math.abs(minutesFromKickoff) <= 120) {
  //             analysis.upcomingMatches++; // Starting within 2 hours
  //           }

  //           // Check for stale "Starting now" matches (should have started already)
  //           if (minutesFromKickoff > 5 && minutesFromKickoff < 180) {
  //             analysis.staleMatches++;
  //           }
  //         }
  //       });
  //       return analysis;
  //     },
  //     {
  //       liveMatches: 0,
  //       imminentMatches: 0,
  //       upcomingMatches: 0,
  //       staleMatches: 0,
  //     },
  //   );

  //   // Count today's ended matches for enhanced refresh strategy
  //   const todayEndedMatches = featuredMatches.reduce((count, dayData) => {
  //     return count + dayData.matches.filter(match => {
  //       const matchDate = new Date(match.fixture.date);
  //       const matchDateString = format(matchDate, "yyyy-MM-dd");
  //       const todayString = format(now, "yyyy-MM-dd");
  //       const isToday = matchDateString === todayString;
  //       const isEnded = ["FT", "AET", "PEN"].includes(match.fixture.status.short);
  //       return isToday && isEnded;
  //     }).length;
  //   }, 0);

  //   // OPTIMIZED refresh strategy to reduce network overhead
  //   if (analysis.liveMatches > 0) {
  //     // Aggressive but not overwhelming: Live matches detected
  //     refreshInterval = 30000; // 30 seconds for live matches (reduced from 15s)
  //     shouldRefresh = true;
  //     console.log(
  //       `🔴 [MyHomeFeaturedMatchNew] ${analysis.liveMatches} live matches - using optimized refresh (30s)`,
  //     );
  //   } else if (todayEndedMatches > 0) {
  //     // Moderate for today's ended matches
  //     refreshInterval = 60000; // 1 minute (reduced from 30s)
  //     shouldRefresh = true;
  //     console.log(
  //       `📊 [MyHomeFeaturedMatchNew] ${todayEndedMatches} today's ended matches - using moderate refresh (1min)`,
  //     );
  //   } else if (analysis.staleMatches > 0) {
  //     // Moderate: Stale matches that should have started
  //     refreshInterval = 45000; // 45 seconds (reduced from 20s)
  //     shouldRefresh = true;
  //     console.log(
  //       `🟡 [MyHomeFeaturedMatchNew] ${analysis.staleMatches} stale matches detected - using moderate refresh (45s)`,
  //     );
  //   } else if (analysis.imminentMatches > 0) {
  //     // Less frequent: Matches starting within 30 minutes
  //     refreshInterval = 120000; // 2 minutes (reduced from 1min)
  //     shouldRefresh = true;
  //     console.log(
  //       `🟠 [MyHomeFeaturedMatchNew] ${analysis.imminentMatches} imminent matches - using balanced refresh (2min)`,
  //     );
  //   } else if (analysis.upcomingMatches > 0) {
  //     // Standard: Matches starting within 2 hours
  //     refreshInterval = 180000; // 3 minutes (reduced from 2min)
  //     shouldRefresh = true;
  //     console.log(
  //       `🟢 [MyHomeFeaturedMatchNew] ${analysis.upcomingMatches} upcoming matches - using standard refresh (3min)`,
  //     );
  //   } else {
  //     // Extended: No urgent matches
  //     refreshInterval = 600000; // 10 minutes (increased from 5min)
  //     shouldRefresh = false;
  //     console.log(
  //       `⏸️ [MyHomeFeaturedMatchNew] No urgent matches - using extended refresh (10min)`,
  //     );
  //   }

  //   if (!shouldRefresh) {
  //     console.log(`⭕ [MyHomeFeaturedMatchNew] No active refresh needed`);
  //     return;
  //   }

  //   // Prevent double intervals by checking if one is already running
  //   const intervalId = setInterval(() => {
  //     console.log(
  //       `🔄 [MyHomeFeaturedMatchNew] Smart refresh triggered (interval: ${refreshInterval / 1000}s)`,
  //     );
  //     fetchFeaturedMatches(false); // Background refresh without loading state
  //   }, refreshInterval);

  //   return () => {
  //     clearInterval(intervalId);
  //     console.log(`🧹 [MyHomeFeaturedMatchNew] Cleaned up refresh interval`);
  //   };
  // }, [featuredMatches, fetchFeaturedMatches]); // Depend on featuredMatches to re-evaluate interval

  const formatMatchTime = (dateString: string) => {
    try {
      return format(new Date(dateString), "HH:mm");
    } catch {
      return "--:--";
    }
  };

  const isValidDate = (d: Date) => !isNaN(d.getTime());
  const safeFormatDate = (d: Date, fmt: string, fallback = "") => {
    try {
      return isValidDate(d) ? format(d, fmt) : fallback;
    } catch {
      return fallback;
    }
  };

  const getStatusDisplay = (match: FeaturedMatch) => {
    const status = match.fixture.status.short;
    const elapsed = match.fixture.status.elapsed;

    if (status === "NS") {
      return {
        text: formatMatchTime(match.fixture.date),
        color: "bg-blue-500",
        isLive: false,
        isUpcoming: true,
      };
    }

    if (["LIVE", "LIV", "1H", "2H", "HT", "ET", "BT", "P", "INT"].includes(status)) {
      let displayText = status;

      if (status === "HT") {
        displayText = "Half Time";
      } else if (status === "1H" || status === "2H" || status === "LIVE" || status === "LIV") {
        displayText = elapsed ? `${elapsed}'` : "LIVE";
      } else if (status === "ET") {
        displayText = elapsed ? `${elapsed}' ET` : "Extra Time";
      } else if (status === "P") {
        displayText = "Penalties";
      }

      return {
        text: displayText,
        color: "bg-red-500 animate-pulse",
        isLive: true,
        isUpcoming: false,
      };
    }

    if (status === "FT") {
      return {
        text: "Full Time",
        color: "bg-gray-500",
        isLive: false,
        isUpcoming: false,
      };
    }

    if (status === "PST") {
      return {
        text: "Postponed",
        color: "bg-yellow-500",
        isLive: false,
        isUpcoming: false,
      };
    }

    if (status === "CANC") {
      return {
        text: "Cancelled",
        color: "bg-red-600",
        isLive: false,
        isUpcoming: false,
      };
    }

    return {
      text: status,
      color: "bg-gray-400",
      isLive: false,
      isUpcoming: false,
    };
  };

  // Memoize expensive calculations
  const selectedDateFromUI = useAppSelector((s: RootState) => s.ui.selectedDate);
  const fixturesByDate = useAppSelector(selectFixturesByDate);
  const reducedAnimations = useAppSelector((s: RootState) => s.ui.accessibility.reducedAnimations);
 
  const allMatches = useMemo(() => {
    const providerToday = (providerFixturesByDate[todayStr] || [])
      .filter(isValidFixture)
      .filter((m) => toDateStr(m.fixture.date) === todayStr);
    const providerTomorrow = (providerFixturesByDate[tomorrowStr] || [])
      .filter(isValidFixture)
      .filter((m) => toDateStr(m.fixture.date) === tomorrowStr);
    const providerIn2 = (providerFixturesByDate[in2daysStr] || [])
      .filter(isValidFixture)
      .filter((m) => toDateStr(m.fixture.date) === in2daysStr);
    const providerIn3 = (providerFixturesByDate[in3daysStr] || [])
      .filter(isValidFixture)
      .filter((m) => toDateStr(m.fixture.date) === in3daysStr);
    const providerIn4 = (providerFixturesByDate[in4daysStr] || [])
      .filter(isValidFixture)
      .filter((m) => toDateStr(m.fixture.date) === in4daysStr);
    const providerIn5 = (providerFixturesByDate[in5daysStr] || [])
      .filter(isValidFixture)
      .filter((m) => toDateStr(m.fixture.date) === in5daysStr);
    const ordered = buildStrictSlidesFromProvider(
      providerToday,
      providerTomorrow,
      providerIn2,
      providerIn3,
      [providerIn4, providerIn5],
      classifyByStatus,
    );
    return ordered;
  }, [providerFixturesByDate, todayStr, tomorrowStr, in2daysStr, in3daysStr, in4daysStr, in5daysStr]);

  const currentMatch = useMemo(() => {
    return allMatches[currentMatchIndex];
  }, [allMatches, currentMatchIndex]);

  const shortLeagueName = useCallback((id: number, name: string, lang: string) => {
    const n = name || "";
    const lower = n.toLowerCase();
    if (lang === "en") {
      if (id === 2 || lower.includes("champions league")) return "Champions League";
      if (id === 3 || lower.includes("europa league")) return "Europa League";
      if (id === 848 || lower.includes("conference league")) return "Conference League";
      const cleaned = n.replace(/^UEFA\s+/i, "").replace(/^FIFA\s+/i, "").replace(/^The\s+/i, "");
      if (cleaned.length > 24 && cleaned.toLowerCase().includes("europa conference league")) return "Conference League";
      return cleaned;
    }
    return n.replace(/^UEFA\s+/i, "").replace(/^FIFA\s+/i, "").replace(/^The\s+/i, "");
  }, []);
  useEffect(() => {
    if (isLoading && allMatches.length > 0) {
      setIsLoading(false);
    }
  }, [isLoading, allMatches.length]);

  useEffect(() => {
    if (currentMatchIndex >= allMatches.length && allMatches.length > 0) {
      setCurrentMatchIndex(0);
    }
  }, [allMatches.length, currentMatchIndex]);

  // Round data is provided by fixtures payload (league.round); no extra fetch needed

  const handlePrevious = useCallback(() => {
    if (allMatches.length > 0) {
      setSlideDirection(-1);
      setCurrentMatchIndex((prev) =>
        prev === 0 ? allMatches.length - 1 : prev - 1,
      );
    }
  }, [allMatches.length]);

  const handleNext = useCallback(() => {
    if (allMatches.length > 0) {
      setSlideDirection(1);
      setCurrentMatchIndex((prev) =>
        prev === allMatches.length - 1 ? 0 : prev + 1,
      );
    }
  }, [allMatches.length]);

  useEffect(() => {
    if (!allMatches.length) return;
    const idx = currentMatchIndex;
    const nextIdx = (idx + 1) % allMatches.length;
    const prevIdx = (idx - 1 + allMatches.length) % allMatches.length;
    const candidates = [allMatches[nextIdx], allMatches[prevIdx]].filter(Boolean) as typeof allMatches;
    const urls: string[] = [];
    candidates.forEach((m) => {
      if (m.league?.id) urls.push(`/api/league-logo/${m.league.id}`);
      if (m.teams?.home?.id) urls.push(`/api/team-logo/square/${m.teams.home.id}?size=64`);
      if (m.teams?.away?.id) urls.push(`/api/team-logo/square/${m.teams.away.id}?size=64`);
    });
    urls.forEach((u) => {
      const img = new Image();
      img.src = u;
    });
  }, [allMatches, currentMatchIndex]);

  // Background refresh disabled to prevent UI flicker during frequent updates
  // Intentionally left blank

  // Optional: expose test runner in dev (run once)
  useEffect(() => {
    if (import.meta.env.DEV) {
      try {
        import("@/lib/featuredSort.test")
          .then((mod) => {
            if (typeof (window as any).__featuredSortTestRun === 'undefined') {
              (window as any).__featuredSortTestRun = true;
              mod.runFeaturedSortTests();
            }
          })
          .catch(() => {});
      } catch {}
    }
  }, []);

  // State for storing extracted logo colors
  const [teamLogoColors, setTeamLogoColors] = useState<Record<string, string>>(
    {},
  );

  // Function to extract dominant color from logo
  const extractDominantColorFromLogo = useCallback(
    async (logoUrl: string, teamName: string) => {
      try {
        return new Promise<string>((resolve) => {
          const img = new Image();
          img.crossOrigin = "anonymous";

          img.onload = () => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");

            if (!ctx) {
              resolve(getTeamColor(teamName, true)); // fallback
              return;
            }

            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);

            const imageData = ctx.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            );
            const data = imageData.data;

            // Color frequency map
            const colorMap: Record<string, number> = {};

            // Sample every 4th pixel for performance
            for (let i = 0; i < data.length; i += 16) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const a = data[i + 3];

              // Skip transparent or near-transparent pixels
              if (a < 128) continue;

              // Skip near-white or near-black pixels
              if (
                (r > 240 && g > 240 && b > 240) ||
                (r < 20 && g < 20 && b < 20)
              )
                continue;

              // Group similar colors (reduce precision)
              const rGroup = Math.floor(r / 20) * 20;
              const gGroup = Math.floor(g / 20) * 20;
              const bGroup = Math.floor(b / 20) * 20;

              const colorKey = `${rGroup},${gGroup},${bGroup}`;
              colorMap[colorKey] = (colorMap[colorKey] || 0) + 1;
            }

            // Find most frequent color
            let dominantColor = "";
            let maxCount = 0;

            for (const [color, count] of Object.entries(colorMap)) {
              if (count > maxCount) {
                maxCount = count;
                dominantColor = color;
              }
            }

            if (dominantColor) {
              const [r, g, b] = dominantColor.split(",").map(Number);
              // Enhance the color for better visibility
              const enhancedR = Math.min(255, Math.max(40, r * 0.8));
              const enhancedG = Math.min(255, Math.max(40, g * 0.8));
              const enhancedB = Math.min(255, Math.max(40, b * 0.8));

              resolve(`rgb(${enhancedR}, ${enhancedG}, ${enhancedB})`);
            } else {
              resolve(getTeamColor(teamName, true)); // fallback
            }
          };

          img.onerror = () => {
            resolve(getTeamColor(teamName, true)); // fallback
          };

          img.src = logoUrl;
        });
      } catch (error) {
        console.warn("Error extracting color from logo:", error);
        return getTeamColor(teamName, true); // fallback
      }
    },
    [],
  );

  const scheduleIdle = useCallback((fn: () => void) => {
    const w: any = typeof window !== "undefined" ? window : null;
    if (w && typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(fn);
    } else {
      setTimeout(fn, 0);
    }
  }, []);

  // Extract colors from team logos when match changes
  useEffect(() => {
    if (currentMatch?.teams) {
      const extractColors = async () => {
        const homeTeamName = currentMatch.teams.home.name;
        const awayTeamName = currentMatch.teams.away.name;

        // Only extract if we don't already have the colors cached
        if (!teamLogoColors[homeTeamName] || !teamLogoColors[awayTeamName]) {
          const homeLogoUrl = currentMatch.teams.home.id
            ? `/api/team-logo/square/${currentMatch.teams.home.id}?size=64`
            : currentMatch.teams.home.logo;

          const awayLogoUrl = currentMatch.teams.away.id
            ? `/api/team-logo/square/${currentMatch.teams.away.id}?size=64`
            : currentMatch.teams.away.logo;

          scheduleIdle(async () => {
            try {
              const [homeColor, awayColor] = await Promise.all([
                extractDominantColorFromLogo(homeLogoUrl || "/assets/fallback-logo.svg", homeTeamName || ""),
                extractDominantColorFromLogo(awayLogoUrl || "/assets/fallback-logo.svg", awayTeamName || ""),
              ]);
              setTeamLogoColors((prev) => ({
                ...prev,
                [homeTeamName]: homeColor,
                [awayTeamName]: awayColor,
              }));
            } catch {}
          });
        }
      };

      extractColors();
    }
  }, [currentMatch, extractDominantColorFromLogo, teamLogoColors]);

  // Countdown timer effect for upcoming matches (today only)
  useEffect(() => {
    if (!currentMatch) {
      setCountdownTimer("--:--:--");
      return;
    }

    const statusInfo = getStatusDisplay(currentMatch);

    // Only show countdown for upcoming matches
    if (!statusInfo.isUpcoming) {
      setCountdownTimer("");
      return;
    }

    try {
      const matchDateStr = toDateStr(currentMatch.fixture.date);
      if (matchDateStr !== todayStr) {
        // Do not run timer for non-today matches
        setCountdownTimer("");
        return;
      }
    } catch {
      setCountdownTimer("");
      return;
    }

    function updateTimer() {
      try {
        const targetDate = parseISO(currentMatch.fixture.date);

        // Use current real time for accurate countdown
        const now = new Date();

        const diff = targetDate.getTime() - now.getTime();

        if (diff <= 0) {
          setCountdownTimer("Starting now");
          return;
        }

        // Calculate time components
        const totalHours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        // Show countdown if match is within 24 hours
        if (totalHours > 24) {
          setCountdownTimer("");
          return;
        }

        // If more than 99 hours, show days and hours
        if (totalHours > 99) {
          const days = Math.floor(totalHours / 24);
          const remainingHours = totalHours % 24;
          setCountdownTimer(`${days}d ${remainingHours}h`);
        } else {
          // Format with leading zeros for HH:mm:ss format
          const formattedHours = totalHours.toString().padStart(2, "0");
          const formattedMinutes = minutes.toString().padStart(2, "0");
          const formattedSeconds = seconds.toString().padStart(2, "0");

          setCountdownTimer(
            `${formattedHours}:${formattedMinutes}:${formattedSeconds}`,
          );
        }
      } catch (error) {
        console.error("Error calculating countdown:", error);
        setCountdownTimer("--:--:--");
      }
    }

    // Calculate initial time
    updateTimer();

    // Set interval to update every second
    const interval = setInterval(updateTimer, 1000);

    // Cleanup interval on unmount
    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [currentMatch, todayStr, toDateStr]);

  const getEnhancedTeamColor = useCallback(
    (teamName: string, isHome: boolean = false) => {
      // Use extracted logo color if available, otherwise fallback to team color
      const extractedColor = teamLogoColors[teamName];
      if (extractedColor) {
        return extractedColor;
      }

      // Fallback to existing color extraction
      return getTeamColor(teamName, isHome);
    },
    [teamLogoColors, getTeamColor],
  );

  // Handle match click navigation
  const handleMatchClick = useCallback((fixture: FeaturedMatch) => { // Changed parameter to fixture
    if (onMatchCardClick) {
      console.log(
        `🎯 [MyHomeFeaturedMatchNew] Selecting match for Details tab:`,
        fixture.fixture.id,
      );
      onMatchCardClick(fixture); // Pass the entire fixture object like standings
    } else {
      navigate(`/${currentLanguage}/match/${fixture.fixture.id}`);
    }
  }, [navigate, onMatchCardClick, currentLanguage]);

  // Toggle star for a match
  const toggleStar = useCallback((matchId: number) => {
    setStarredMatches((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(matchId)) {
        newSet.delete(matchId);
      } else {
        newSet.add(matchId);
      }
      return newSet;
    });
  }, []);

  if (isLoading && allMatches.length === 0 && !((providerFixturesByDate[todayStr] || []).length > 0)) {
    return (
      <>
        <Card className="px-0 pt-0 pb-2 relative shadow-md mb-4">
          <Badge
            variant="secondary"
            className="bg-gray-700 text-white text-xs font-medium py-1 px-2 rounded-bl-md absolute top-0 right-0 z-10 pointer-events-none"
          >
            Featured Match
          </Badge>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2 justify-center">
              <Skeleton className="h-6 w-6 rounded" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-4">
              <div className="text-center">
                <Skeleton className="h-4 w-20 mx-auto mb-2" />
                <Skeleton className="h-8 w-16 mx-auto" />
              </div>
              <div className="relative mt-4">
                <div className="flex relative h-[53px] rounded-md mb-8">
                  <div className="w-full h-full flex justify-between relative">
                    <div className="flex items-center w-[45%]">
                      <Skeleton className="h-16 w-16 rounded-full" />
                      <Skeleton className="h-6 w-24 ml-4" />
                    </div>
                    <div className="flex items-center justify-center">
                      <Skeleton className="h-12 w-12 rounded-full" />
                    </div>
                    <div className="flex items-center justify-end w-[45%]">
                      <Skeleton className="h-6 w-24 mr-4" />
                      <Skeleton className="h-16 w-16 rounded-full" />
                    </div>
                  </div>
                </div>
                <div className="text-center">
                  <Skeleton className="h-4 w-64 mx-auto" />
                </div>
              </div>
              <div className="flex justify-around border-t border-gray-200 pt-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex flex-col items-center">
                    <Skeleton className="h-5 w-5 mb-1" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                ))}
              </div>
              <div className="flex justify-center mt-4 gap-1">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="w-1.5 h-1.5 rounded-full" />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <div style={{ display: "none" }}>
        {loadedDates.has(todayStr) && (
          <MyNewLeague2 selectedDate={todayStr} onFixturesLoad={handleFixturesLoadForDate(todayStr)} />
        )}
        {loadedDates.has(tomorrowStr) && (
          <MyNewLeague2 selectedDate={tomorrowStr} onFixturesLoad={handleFixturesLoadForDate(tomorrowStr)} />
        )}
        {loadedDates.has(in2daysStr) && (
          <MyNewLeague2 selectedDate={in2daysStr} onFixturesLoad={handleFixturesLoadForDate(in2daysStr)} />
        )}
        {loadedDates.has(in3daysStr) && (
          <MyNewLeague2 selectedDate={in3daysStr} onFixturesLoad={handleFixturesLoadForDate(in3daysStr)} />
        )}
        {loadedDates.has(in4daysStr) && (
          <MyNewLeague2 selectedDate={in4daysStr} onFixturesLoad={handleFixturesLoadForDate(in4daysStr)} />
        )}
        {loadedDates.has(in5daysStr) && (
          <MyNewLeague2 selectedDate={in5daysStr} onFixturesLoad={handleFixturesLoadForDate(in5daysStr)} />
        )}
      </div>
      <Card className="px-0 pt-0 pb-2 relative shadow-md mb-4 overflow-hidden bg-white dark:bg-gray-800">
        <Badge
          variant="secondary"
          className="bg-gray-700 text-white text-xs font-medium py-1 px-2 rounded-bl-md absolute top-0 right-0 z-10 pointer-events-none"
        >
          Featured Match
        </Badge>

        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm"></CardTitle>
        </CardHeader>

        <CardContent className="pt-0">
          {allMatches.length === 0 ? (
            <>
              <div className="flex items-center gap-2 justify-center pb-2">
                <Skeleton className="h-6 w-6 rounded" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-16 rounded-full" />
              </div>
              <div className="relative mt-4">
                <div className="flex relative h-[53px] rounded-md mb-8">
                  <div className="w-full h-full flex justify-between relative">
                    <div className="flex items-center w-[45%]">
                      <Skeleton className="h-16 w-16 rounded-full" />
                      <Skeleton className="h-6 w-24 ml-4" />
                    </div>
                    <div className="flex items-center justify-center">
                      <Skeleton className="h-12 w-12 rounded-full" />
                    </div>
                    <div className="flex items-center justify-end w-[45%]">
                      <Skeleton className="h-6 w-24 mr-4" />
                      <Skeleton className="h-16 w-16 rounded-full" />
                    </div>
                  </div>
                </div>
                <div className="text-center">
                  <Skeleton className="h-4 w-64 mx-auto" />
                </div>
              </div>
              <div className="flex justify-around border-t border-gray-200 pt-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex flex-col items-center">
                    <Skeleton className="h-5 w-5 mb-1" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                ))}
              </div>
              <div className="flex justify-center mt-4 gap-1">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="w-1.5 h-1.5 rounded-full" />
                ))}
              </div>
            </>
          ) : (
            <div className="relative">
              {/* Navigation arrows */}
              {allMatches.length > 1 && (
                <>
                  <button
                    onClick={handlePrevious}
                    disabled={allMatches.length < 2 || !currentMatch}
                    className="absolute -left-8 top-1/2 transform -translate-y-1/2 z-10 dark:bg-gray-700 dark:hover:bg-gray-800 hover:bg-gray-200 border-2 border-gray-400 rounded-full p-3 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-4 w-3 text-gray-500" />
                  </button>

                  <button
                    onClick={handleNext}
                    disabled={allMatches.length < 2 || !currentMatch}
                    className="absolute -right-8 top-1/2 transform -translate-y-1/2 z-10 dark:bg-gray-700 dark:hover:bg-gray-800 hover:bg-gray-200 border-2 border-gray-400 rounded-full p-3 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="h-4 w-3 text-gray-500" />
                  </button>
                </>
              )}

              {/* Single match display */}
              <AnimatePresence mode="wait" initial={false}>
                {currentMatch && (
                  <motion.div
                    key={`match-${currentMatch.fixture.id}-${currentMatchIndex}`}
                    custom={slideDirection}
                    variants={{
                      enter: (dir: number) => ({ x: dir >= 0 ? 40 : -40, opacity: 0.85 }),
                      center: { x: 0, opacity: 1 },
                      exit: (dir: number) => ({ x: dir >= 0 ? -40 : 40, opacity: 0.85 }),
                    }}
                    initial={false}
                    animate="center"
                    exit="exit"
                    transition={{
                      type: "tween",
                      duration: reducedAnimations ? 0.04 : 0.10,
                      ease: "linear",
                    }}
                    className="cursor-pointer will-change-transform"
                    onClick={() => {
                      // Debug logging for league identification
                      console.log(
                        `🔍 [FEATURED MATCH DEBUG] League ID Debug:`,
                        {
                          leagueId: currentMatch.league.id,
                          leagueName: currentMatch.league.name,
                          leagueCountry: currentMatch.league.country,
                          matchId: currentMatch.fixture.id,
                          homeTeam: currentMatch.teams.home.name,
                          awayTeam: currentMatch.teams.away.name,
                          fixtureStatus: currentMatch.fixture.status.short,
                        },
                      );

                      // Call onMatchCardClick if provided, passing the fixture object
                      handleMatchClick(currentMatch);
                    }}
                  >
                    {/* League header */}
                    <div
                      className="flex items-center justify-center gap-2 mb-4 p-2"
                      onClick={() => {
                        console.log(
                          `🔍 [LEAGUE HEADER DEBUG] Clicked on league:`,
                          {
                            LEAGUE_ID: currentMatch.league.id,
                            LEAGUE_NAME: currentMatch.league.name,
                            LEAGUE_COUNTRY: currentMatch.league.country,
                            LEAGUE_LOGO: currentMatch.league.logo,
                          },
                        );
                      }}
                    >
                      <LazyImage
                        src={
                          currentMatch.league.name
                            ?.toLowerCase()
                            .includes("cotif")
                            ? "/assets/matchdetaillogo/SGCUNl9j-zkh3mv3i.png"
                            : `/api/league-logo/${currentMatch.league.id}`
                        }
                        alt={currentMatch.league.name}
                        className="w-6 h-6"
                        fallbackSrc="/assets/fallback-logo.svg"
                        secondarySrc={currentMatch.league.logo || undefined}
                        loading="eager"
                        priority="high"
                      />
                      <span
                        className="text-sm font-medium text-gray-700 dark:text-gray-300 text-center truncate max-w-[220px]"
                        title={`League ID: ${currentMatch.league.id} | ${currentMatch.league.name} | ${currentMatch.league.country}`}
                      >
                        {(() => {
                          const smartTranslation = smartLeagueCountryTranslation.translateLeagueName(
                            currentMatch.league.name,
                            currentLanguage,
                          );
                          const base = smartTranslation !== currentMatch.league.name
                            ? smartTranslation
                            : translateLeagueName(currentMatch.league.name);
                          return shortLeagueName(currentMatch.league.id, base, currentLanguage);
                        })()}
                      </span>

                      {currentMatch.league?.round && (
                        <div
                          className="inline-flex items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 text-xs px-2 py-1 font-medium border border-green-500 text-green-600 dark:!border-white dark:text-white dark:bg-green-900/20 ml-2"
                          title={`Round: ${currentMatch.league.round}`}
                        >
                          {currentMatch.league.round}
                        </div>
                      )}
                    </div>

                    {/* Match day indicator */}
                    <div className="text-center mb-4 ">
                      <div className="text-lg font-bold text-gray-800 dark:text-gray-200 ">
                        {(() => {
                          const statusInfo = getStatusDisplay(currentMatch);
                          const matchStatus = currentMatch.fixture.status.short;
                          const matchDate = parseISO(currentMatch.fixture.date || "");
                          const today = new Date();
                          const tomorrow = addDays(today, 1);

                          const matchDateString = safeFormatDate(matchDate, "yyyy-MM-dd", "");
                          const todayString = safeFormatDate(today, "yyyy-MM-dd", "");
                          const tomorrowString = safeFormatDate(tomorrow, "yyyy-MM-dd", "");

                          // Live matches - show elapsed time and live score
                          if (statusInfo.isLive) {
                            const elapsed = currentMatch.fixture.status.elapsed;
                            const homeScore = currentMatch.goals?.home ?? 0;
                            const awayScore = currentMatch.goals?.away ?? 0;

                            return (
                              <div className="space-y-1">
                                <div className="text-red-600 text-sm flex items-center justify-center gap-2">
                                  {elapsed && (
                                    <span
                                      className="animate-pulse"
                                      style={{
                                        animation:
                                          "truePulse 2s infinite ease-in-out",
                                      }}
                                    >
                                      {" "}
                                      {elapsed}'
                                    </span>
                                  )}
                                  {!elapsed && (
                                    <span
                                      className="animate-pulse"
                                      style={{
                                        animation:
                                          "truePulse 2s infinite ease-in-out",
                                      }}
                                    >
                                      {getMatchStatusTranslation(
                                        "LIVE",
                                        currentLanguage,
                                      )}
                                    </span>
                                  )}
                                </div>
                                <div className="text-2xl font-md">
                                  {homeScore} - {awayScore}
                                </div>
                              </div>
                            );
                          }

                          // Ended matches - show final score
                          if (
                            matchStatus === "FT" ||
                            matchStatus === "AET" ||
                            matchStatus === "PEN"
                          ) {
                            const homeScore = currentMatch.goals?.home ?? 0;
                            const awayScore = currentMatch.goals?.away ?? 0;

                            return (
                              <div className="space-y-0">
                                <div className="text-gray-600 dark:text-gray-400 text-sm ">
                                  {getMatchStatusTranslation(
                                    matchStatus,
                                    currentLanguage,
                                  )}
                                </div>
                                <div className="text-3xl font-bold">
                                  {homeScore} - {awayScore}
                                </div>
                                {/* Show penalty scores if match ended in penalties */}
                                {matchStatus === "PEN" &&
                                  (currentMatch as any).score?.penalty && (
                                    <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                      {t("penalties")}:{" "}
                                      {(currentMatch as any).score.penalty.home} -{" "}
                                      {(currentMatch as any).score.penalty.away}
                                    </div>
                                  )}
                              </div>
                            );
                          }

                          // Upcoming matches - show countdown timer if within 8 hours, otherwise date
                          const upcomingContent = (() => {
                            // Show countdown timer if available and not empty
                            if (
                              countdownTimer &&
                              countdownTimer !== "" &&
                              countdownTimer !== "Loading..." &&
                              countdownTimer !== "--:--:--"
                            ) {
                              // Check if countdown shows "Starting now" and translate it
                              if (countdownTimer === "Starting now") {
                                return getMatchStatusTranslation(
                                  "NS",
                                  currentLanguage,
                                );
                              }
                              return countdownTimer;
                            }

                            // Fallback to date labeling with translations
                            if (matchDateString === todayString) {
                              return t("today");
                            } else if (matchDateString === tomorrowString) {
                              return t("tomorrow") || "Tomorrow";
                            } else {
                              // Calculate days difference for upcoming matches using date-only comparison
                              const matchDateOnly = isValidDate(matchDate)
                                ? new Date(
                                    matchDate.getFullYear(),
                                    matchDate.getMonth(),
                                    matchDate.getDate(),
                                  )
                                : null;
                              const todayDateOnly = new Date(
                                today.getFullYear(),
                                today.getMonth(),
                                today.getDate(),
                              );
                              const daysDiff =
                                matchDateOnly
                                  ? Math.round(
                                      (matchDateOnly.getTime() -
                                        todayDateOnly.getTime()) /
                                        (1000 * 60 * 60 * 24),
                                    )
                                  : 0;

                              if (daysDiff > 0 && daysDiff <= 7) {
                                // For matches within a week, show just the number of days with translation
                                const dayText =
                                  daysDiff === 1
                                    ? t("day") !== "day"
                                      ? t("day")
                                      : "Day"
                                    : t("days") !== "days"
                                      ? t("days")
                                      : "Days";
                                return `${daysDiff} ${dayText}`;
                              } else if (daysDiff > 7) {
                                // For matches more than a week away, show translated date
                                const dayName = safeFormatDate(matchDate, "EEEE", "");
                                const monthName = safeFormatDate(matchDate, "MMMM", "");
                                const dayNumber = safeFormatDate(matchDate, "do", "");

                                const translatedDayName = (() => {
                                  const dayKey = dayName.toLowerCase();
                                  return t(dayKey) !== dayKey
                                    ? t(dayKey)
                                    : dayName;
                                })();

                                const translatedMonthName = (() => {
                                  const monthKey = monthName.toLowerCase();
                                  return t(monthKey) !== monthKey
                                    ? t(monthKey)
                                    : monthName;
                                })();

                                return `${translatedDayName}, ${dayNumber} ${translatedMonthName}`;
                              } else {
                                // For past matches that aren't ended (edge case)
                                const dayName = safeFormatDate(matchDate, "EEEE", "");
                                const monthName = safeFormatDate(matchDate, "MMM", "");
                                const dayNumber = safeFormatDate(matchDate, "d", "");

                                const translatedDayName = (() => {
                                  const dayKey = dayName.toLowerCase();
                                  return t(dayKey) !== dayKey
                                    ? t(dayKey)
                                    : dayName;
                                })();

                                const translatedMonthName = (() => {
                                  const monthKey = monthName.toLowerCase();
                                  return t(monthKey) !== monthKey
                                    ? t(monthKey)
                                    : monthName;
                                })();

                                return `${translatedDayName}, ${translatedMonthName} ${dayNumber}`;
                              }
                            }
                          })();

                          return (
                            <div className="space-y-1">
                              <div className="text-sm text-gray-600 dark:text-gray-400 invisible">
                                {/* // Hidden status placeholder to maintain spacing */}
                                Ended
                              </div>
                              <div className="text-2xl font-md min-h-[1rem] flex items-center justify-center">
                                {upcomingContent}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Teams display using colored bar like FixedScoreboard */}
                    <div className="relative mt-2">
                      <div
                        className="flex relative h-[53px] rounded-md mb-8"
                        onClick={() => {
                          const id = currentMatch?.fixture?.id;
                          if (id) navigate(`/${currentLanguage}/match/${id}`);
                        }}
                        style={{ cursor: "pointer" }}
                      >
                        <div className="w-full h-full flex justify-between relative">
                          {/* Home team colored bar and logo */}

                          <div
                            className="h-full w-[calc(50%+20px)] ml-[25px] transition-all duration-700 ease-in-out opacity-100 relative "
                            style={{
                              background: getEnhancedTeamColor(
                                currentMatch?.teams?.home?.name || "Home Team",
                                true,
                              ),
                              transition: "all 0.6s ease-in-out",
                              right: "-15px",
                            }}
                          >
                            {currentMatch?.teams?.home && (
                              <div
                                className="absolute z-20 w-[64px] h-[64px] transition-all duration-300 ease-in-out"
                                style={{
                                  cursor: "pointer",
                                  top: "calc(50% - 35px)",
                                  left: "-35px",
                                  filter: "contrast(115%) brightness(105%)",
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const id = currentMatch?.fixture?.id;
                                  if (id) navigate(`/${currentLanguage}/match/${id}`);
                                }}
                              >
                                <MyWorldTeamLogo
                                  teamName={
                                    currentMatch.teams.home.name || "Home Team"
                                  }
                                  teamLogo={
                                    currentMatch.teams.home.id
                                      ? `/api/team-logo/square/${currentMatch.teams.home.id}?size=64`
                                      : currentMatch.teams.home.logo ||
                                        "/assets/fallback-logo.svg"
                                  }
                                  alt={
                                    currentMatch.teams.home.name || "Home Team"
                                  }
                                  size="70px"
                                  className="w-full h-full object-contain"
                                  leagueContext={{
                                    name: currentMatch.league.name,
                                    country: currentMatch.league.country,
                                  }}
                                />
                              </div>
                            )}
                          </div>

                          <div
                            className="absolute text-white uppercase text-center max-w-[120px] truncate md:max-w-[200px] font-sans"
                            style={{
                              top: "calc(50% - 13px)",
                              left: "80px",
                              fontSize: "clamp(12px, 2.5vw, 16px)",
                              fontWeight: "normal",
                            }}
                          >
                            {(() => {
                              const originalName =
                                currentMatch?.teams?.home?.name || "TBD";
                              return translateTeamName(originalName);
                            })()}
                          </div>

                          {/* VS circle */}
                          <div
                            className="absolute text-white font-md text-3xl  h-[52px] w-[52px] flex items-center justify-center z-30 overflow-hidden"
                            style={{
                              background: "transparent",
                              left: "calc(50% - 35px)",
                              top: "calc(50% - 26px)",
                              minWidth: "52px",
                            }}
                          >
                            <span className="vs-text font-bold">VS</span>
                          </div>

                          {/* Match date and venue - centered below VS */}
                          <div
                            className=" absolute text-center text-xs text-black dark:text-gray-300 font-medium"
                            style={{
                              fontSize: "0.875rem",
                              whiteSpace: "nowrap",
                              overflow: "visible",
                              textAlign: "center",
                              position: "absolute",
                              left: "50%",
                              transform: "translateX(-50%)",

                              bottom: "-70px",
                              width: "max-content",
                              fontFamily: "'Inter', system-ui, sans-serif",
                            }}
                          >
                            {(() => {
                              try {
                                const matchDate = new Date(
                                  currentMatch.fixture.date,
                                );
                                const statusInfo =
                                  getStatusDisplay(currentMatch);

                                // Get day name and translate it
                                const dayName = format(matchDate, "EEEE");
                                const translatedDayName = (() => {
                                  const dayKey = dayName.toLowerCase();
                                  return t(dayKey) !== dayKey
                                    ? t(dayKey)
                                    : dayName;
                                })();

                                // Get month name and translate it
                                const monthName = format(matchDate, "MMMM");
                                const translatedMonthName = (() => {
                                  const monthKey = monthName.toLowerCase();
                                  return t(monthKey) !== monthKey
                                    ? t(monthKey)
                                    : monthName;
                                })();

                                // Get day number with ordinal
                                const dayNumber = format(matchDate, "do");
                                const timeOnly = format(matchDate, "HH:mm");

                                // Build translated date string
                                const translatedDate = `${translatedDayName}, ${dayNumber} ${translatedMonthName}`;

                                // Safely get venue with proper fallbacks - SHOW FOR ALL MATCH TYPES
                                let displayVenue =
                                  (currentMatch as any).fixture?.venue?.name ||
                                  (currentMatch as any).venue?.name ||
                                  null;

                                // Check if venue is missing or has placeholder values
                                if (
                                  !displayVenue ||
                                  displayVenue === "TBD" ||
                                  displayVenue === "Venue TBA" ||
                                  displayVenue === "" ||
                                  displayVenue === "Unknown" ||
                                  displayVenue === "null" ||
                                  displayVenue.trim() === ""
                                ) {
                                  displayVenue = null; // No valid venue found
                                }

                                // Format venue name with proper capitalization
                                const formattedVenue = displayVenue
                                  ? displayVenue
                                      .toLowerCase()
                                      .replace(/\b\w/g, (l: string) => l.toUpperCase())
                                  : null;

                                // Show date, time, and venue for ALL match types (upcoming, live, ended)
                                return (
                                  <>
                                    {translatedDate} | {timeOnly}
                                    {formattedVenue
                                      ? ` | ${formattedVenue}`
                                      : ""}
                                  </>
                                );
                              } catch (e) {
                                console.warn(
                                  "Error formatting match date/venue:",
                                  e,
                                );
                                return "Match details unavailable";
                              }
                            })()}
                          </div>

                          {/* Away team colored bar and logo */}
                          <div
                            className="h-full w-[calc(50%+16px)] mr-[45px] transition-all duration-700 ease-in-out opacity-100"
                            style={{
                              background: getEnhancedTeamColor(
                                currentMatch?.teams?.away?.name || "Away Team",
                                false,
                              ),
                              transition: "all 0.6s ease-in-out",
                              clipPath:
                                "polygon(15px 0, 100% 0, 100% 100%, 0 100%)",
                              marginLeft: "-15px",
                            }}
                          ></div>

                          <div
                            className="absolute text-white uppercase text-center max-w-[120px] truncate md:max-w-[200px] font-sans"
                            style={{
                              top: "calc(50% - 13px)",
                              right: "85px",
                              fontSize: "clamp(12px, 2.5vw, 16px)",
                              fontWeight: "normal",
                            }}
                          >
                            {(() => {
                              const originalName =
                                currentMatch?.teams?.away?.name || "Away Team";
                              return translateTeamName(originalName);
                            })()}
                          </div>

                          <div
                            className="absolute z-20 w-[64px] h-[64px] transition-all duration-300 ease-in-out"
                            style={{
                              cursor: "pointer",
                              top: "calc(50% - 38px)",
                              right: "55px",
                              transform: "translateX(50%)",
                              filter: "contrast(115%) brightness(105%)",
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              const id = currentMatch?.fixture?.id;
                              if (id) navigate(`/match/${id}`);
                            }}
                          >
                            <MyWorldTeamLogo
                              teamName={
                                currentMatch?.teams?.away?.name || "Away Team"
                              }
                              teamLogo={
                                currentMatch.teams.away.id
                                  ? `/api/team-logo/square/${currentMatch.teams.away.id}?size=70`
                                  : currentMatch?.teams?.away?.logo ||
                                    `/assets/fallback-logo.svg`
                              }
                              alt={
                                currentMatch?.teams?.away?.name || "Away Team"
                              }
                              size="75px"
                              className="w-full object-contain"
                              leagueContext={{
                                name: currentMatch.league.name,
                                country: currentMatch.league.country,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex justify-around border-t border-gray-200 dark:border-gray-700 pt-4 mt-20">
                      <button
                        className="flex flex-col items-center cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          const id = currentMatch?.fixture?.id;
                          if (id) navigate(`/${currentLanguage}/match/${id}`);
                        }}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          className="text-blue-500"
                        >
                          <path
                            d="M20 3H4C3.45 3 3 3.45 3 4V20C3 20.55 3.45 21 4 21H20C20.55 21 21 20.55 21 20V4C21 3.45 20.55 3 20 3ZM7 7H17V17H7V7Z"
                            fill="currentColor"
                          />
                        </svg>
                        <span className="text-xs text-gray-600 dark:text-white mt-1">
                          {t("match_page") || "Match Page"}
                        </span>
                      </button>
                      <button
                        className="flex flex-col items-center cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          // Placeholder for lineup navigation
                        }}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          className="text-blue-500"
                        >
                          <path
                            d="M21.5 4H2.5C2.22386 4 2 4.22386 2 4.5V19.5C2 19.7761 2.22386 20 2.5 20H21.5C21.7761 20 22 19.7761 22 19.5V4.5C22 4.22386 21.7761 4 21.5 4Z"
                            stroke="currentColor"
                            strokeWidth="2"
                            fill="none"
                          />
                          <path
                            d="M21.5 9H18.5C18.2239 9 18 9.22386 18 9.5V14.5C18 14.7761 18.2239 15 18.5 15H21.5C21.7761 15 22 14.7761 22 14.5V9.5C22 9.22386 21.7761 9 21.5 9Z"
                            stroke="currentColor"
                            strokeWidth="2"
                            fill="none"
                          />
                          <path
                            d="M5.5 9H2.5C2.22386 9 2 9.22386 2 9.5V14.5C2 14.7761 2.22386 15 2.5 15H5.5C5.77614 15 6 14.7761 6 14.5V9.5C6 9.22386 5.77614 9 5.5 9Z"
                            stroke="currentColor"
                            strokeWidth="2"
                            fill="none"
                          />
                        </svg>
                        <span className="text-xs text-gray-600 dark:text-white mt-1">
                          {t("lineups") || "Lineups"}
                        </span>
                      </button>
                      <button
                        className="flex flex-col items-center cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          // Placeholder for statistics navigation
                        }}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          className="text-blue-500"
                        >
                          <path
                            d="M12 2C6.486 2 2 6.486 2 12C2 17.514 6.486 22 12 22C17.514 22 22 17.514 22 12C22 6.486 17.514 2 12 2ZM19.931 11H13V4.069C14.7598 4.29335 16.3953 5.09574 17.6498 6.3502C18.9043 7.60466 19.7066 9.24017 19.931 11ZM4 12C4 7.928 7.061 4.564 11 4.069V12C11.003 12.1526 11.0409 12.3024 11.111 12.438C11.126 12.468 11.133 12.501 11.152 12.531L15.354 19.254C14.3038 19.7442 13.159 19.9988 12 20C7.589 20 4 16.411 4 12ZM17.052 18.196L13.805 13H19.931C19.6746 15.0376 18.6436 16.8982 17.052 18.196Z"
                            fill="currentColor"
                          />
                        </svg>
                        <span className="text-xs text-gray-600 dark:text-white mt-1">
                          {t("statistics") || "Stats"}
                        </span>
                      </button>
                      <button
                        className="flex flex-col items-center cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          // Placeholder for groups navigation
                        }}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          className="text-blue-500"
                        >
                          <path
                            d="M4 6H6V8H4V6ZM4 11H6V13H4V11ZM4 16H6V18H4V16ZM20 8V6H8.023V8H18.8H20ZM8 11H20V13H8V11ZM8 16H20V18H8V16Z"
                            fill="currentColor"
                          />
                        </svg>
                        <span className="text-xs text-gray-600 dark:text-white mt-1">
                          {t("groups") || "Groups"}
                        </span>
                      </button>
                    </div>

                    {/* Slide indicators */}
                    {allMatches.length > 1 && (
                      <div className="flex justify-center mt-4 gap-1">
                        {allMatches.map((_, index) => (
                          <button
                            key={index}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCurrentMatchIndex(index);
                            }}
                            className={`w-1 h-1 rounded-sm transition-colors ${
                              index === currentMatchIndex
                                ? "bg-gray-500"
                                : "bg-gray-300"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
};

export default MyHomeFeaturedMatchNew;
