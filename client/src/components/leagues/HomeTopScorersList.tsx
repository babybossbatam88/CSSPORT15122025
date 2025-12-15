import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCachedQuery } from "@/lib/cachingHelper";
import { useLocation } from "wouter";
import MyAvatarInfo from "../matches/MyAvatarInfo";
import { Button } from "@/components/ui/button";
import { TrendingUp, ChevronLeft, ChevronRight } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { smartLeagueCountryTranslation } from "@/lib/smartLeagueCountryTranslation";
import { useLanguage } from "@/contexts/LanguageContext";
// Import the player translation learning function and smart translation system
import { learnFromPlayerData, smartPlayerTranslation } from "@/lib/smartPlayerTranslation";
import { smartTeamTranslation } from "@/lib/smartTeamTranslation";

// Add CSS to hide scrollbars
const scrollbarHideStyle = `
  .scrollbar-hide::-webkit-scrollbar {
    display: none;
  }
  .scrollbar-hide {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
`;

// Import the popular leagues list from PopularLeaguesList component
import { CURRENT_POPULAR_LEAGUES } from "./PopularLeaguesList";

// Reorder leagues to put Saudi Pro League next to FIFA Club World Cup
const POPULAR_LEAGUES = [
  {
    id: 39,
    name: "Premier League",
    logo: "https://media.api-sports.io/football/leagues/39.png",
    priority: 1, // Highest priority for default selection
  },
  {
    id: 140,
    name: "La Liga",
    logo: "https://media.api-sports.io/football/leagues/140.png",
    priority: 2,
  },
  {
    id: 135,
    name: "Serie A",
    logo: "https://media.api-sports.io/football/leagues/135.png",
  },
  {
    id: 78,
    name: "Bundesliga",
    logo: "https://media.api-sports.io/football/leagues/78.png",
  },
  {
    id: 61,
    name: "Ligue 1",
    logo: "https://media.api-sports.io/football/leagues/61.png",
  },
  {
    id: 34,
    name: "World Cup Qualification South America",
    logo: "https://media.api-sports.io/football/leagues/34.png",
  },
  {
    id: 2,
    name: "UEFA Champions League",
    logo: "https://media.api-sports.io/football/leagues/2.png",
  },
  {
    id: 3,
    name: "UEFA Europa League",
    logo: "https://media.api-sports.io/football/leagues/3.png",
  },
  {
    id: 848,
    name: "UEFA Conference League",
    logo: "https://media.api-sports.io/football/leagues/848.png",
  },
  {
    id: 5,
    name: "UEFA Nations League",
    logo: "https://media.api-sports.io/football/leagues/5.png",
  },
  {
    id: 1,
    name: "World Cup",
    logo: "https://media.api-sports.io/football/leagues/1.png",
  },
  {
    id: 4,
    name: "Euro Championship",
    logo: "https://media.api-sports.io/football/leagues/4.png",
  },
  {
    id: 15,
    name: "FIFA Club World Cup",
    logo: "https://media.api-sports.io/football/leagues/15.png",
  },
  {
    id: 307,
    name: "Saudi Pro League",
    logo: "https://media.api-sports.io/football/leagues/307.png",
  },
  {
    id: 38,
    name: "UEFA U21 Championship",
    logo: "https://media.api-sports.io/football/leagues/38.png",
  },
  {
    id: 9,
    name: "Copa America",
    logo: "https://media.api-sports.io/football/leagues/9.png",
  },
  {
    id: 22,
    name: "CONCACAF Gold Cup",
    logo: "https://media.api-sports.io/football/leagues/22.png",
  },
  {
    id: 6,
    name: "Africa Cup of Nations",
    logo: "https://media.api-sports.io/football/leagues/6.png",
  },
  {
    id: 16,
    name: "Asian Cup",
    logo: "https://media.api-sports.io/football/leagues/16.png",
  },
  {
    id: 137,
    name: "Coppa Italia",
    logo: "https://media.api-sports.io/football/leagues/137.png",
  },
  {
    id: 45,
    name: "FA Cup",
    logo: "https://media.api-sports.io/football/leagues/45.png",
  },
  {
    id: 143,
    name: "Copa del Rey",
    logo: "https://media.api-sports.io/football/leagues/143.png",
  },
  {
    id: 81,
    name: "DFB Pokal",
    logo: "https://media.api-sports.io/football/leagues/81.png",
  },
  {
    id: 233,
    name: "Egyptian Premier League",
    logo: "https://media.api-sports.io/football/leagues/233.png",
  },
];

interface Player {
  id: number;
  name: string;
  photo: string;
  position?: string | null; // Added optional position
}

interface PlayerStatistics {
  player: Player;
  statistics: {
    team: {
      id: number;
      name: string;
      logo: string;
    };
    league: {
      id: number;
      name: string;
      country: string;
      logo: string;
      flag: string;
      season: number;
    };
    games: {
      appearences: number;
      position: string; // This might be more specific
    };
    goals: {
      total: number;
    };
  }[];
}

const HomeTopScorersList = () => {
  const [, navigate] = useLocation();
  const { currentLanguage } = useLanguage();
  const [availableLeagues, setAvailableLeagues] = useState<
    typeof POPULAR_LEAGUES
  >([]);
  const [selectedLeague, setSelectedLeague] = useState<number | null>(null);
  const [scrollPosition, setScrollPosition] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Simplified - no need to check which leagues have data, just show all
  const isLoadingLeagues = false;

  // Use a more efficient approach - start with known leagues and lazy-load data
  useEffect(() => {
    const initializeLeagues = () => {
      // Start with all popular leagues immediately - no need to pre-check data availability
      setAvailableLeagues(POPULAR_LEAGUES);

      // Auto-learn from available leagues list
      POPULAR_LEAGUES.forEach(league => {
        smartLeagueCountryTranslation.autoLearnFromAnyLeagueName(league.name, {
          leagueId: league.id
        });
      });

      // Set initial selected league from session storage or use priority order
      const storedLeague = sessionStorage.getItem("homeTopScorers_selectedLeague");
      
      if (storedLeague) {
        const leagueId = parseInt(storedLeague, 10);
        const foundLeague = POPULAR_LEAGUES.find((l) => l.id === leagueId);
        if (foundLeague) {
          setSelectedLeague(leagueId);
          return;
        }
      }

      // Priority order for default league selection
      const leaguePriority = [39, 34, 140, 135, 78, 61]; // Premier League, WC Qualification SA, La Liga, Serie A, Bundesliga, Ligue 1
      
      let initialLeague = null;
      
      // Try to find leagues in priority order
      for (const priorityLeagueId of leaguePriority) {
        const foundLeague = POPULAR_LEAGUES.find((l) => l.id === priorityLeagueId);
        if (foundLeague) {
          initialLeague = foundLeague.id;
          break;
        }
      }
      
      // If no priority league found, use first available
      if (!initialLeague) {
        initialLeague = POPULAR_LEAGUES[0].id;
      }

      console.log(`🎯 [HomeTopScorers] Setting initial league:`, {
        initialLeagueId: initialLeague,
        initialLeagueName: POPULAR_LEAGUES.find((l) => l.id === initialLeague)?.name,
        availableLeaguesCount: POPULAR_LEAGUES.length,
        priorityUsed: leaguePriority.includes(initialLeague),
      });

      setSelectedLeague(initialLeague);

      // Store in sessionStorage to persist across refreshes
      sessionStorage.setItem("homeTopScorers_selectedLeague", initialLeague.toString());
    };

    initializeLeagues();
  }, []);

  // Restore selected league from sessionStorage on mount
  useEffect(() => {
    const storedLeague = sessionStorage.getItem(
      "homeTopScorers_selectedLeague",
    );
    console.log(`💾 [HomeTopScorers] Checking sessionStorage:`, {
      storedLeague,
      currentSelectedLeague: selectedLeague,
      hasStoredLeague: !!storedLeague,
      availableLeaguesCount: availableLeagues.length,
    });

    if (storedLeague && !selectedLeague && availableLeagues.length > 0) {
      const leagueId = parseInt(storedLeague, 10);
      const foundLeague = availableLeagues.find(
        (league) => league.id === leagueId,
      );

      console.log(`🔍 [HomeTopScorers] Restoring from storage:`, {
        leagueId,
        foundLeague: foundLeague?.name,
        isValid: !!foundLeague,
        isInAvailableList: !!foundLeague,
      });

      // Verify the league exists in our filtered available list
      if (foundLeague) {
        setSelectedLeague(leagueId);
      } else if (availableLeagues.length > 0) {
        // If stored league not in available list, use first available
        const fallbackLeague =
          availableLeagues.find((l) => l.id === 34) || availableLeagues[0];
        setSelectedLeague(fallbackLeague.id);
      }
    }
  }, [availableLeagues]);

  // Store selected league in sessionStorage when it changes
  useEffect(() => {
    if (selectedLeague) {
      sessionStorage.setItem(
        "homeTopScorers_selectedLeague",
        selectedLeague.toString(),
      );
    }
  }, [selectedLeague]);

  const {
    data: topScorers,
    isLoading,
    error,
  } = useCachedQuery(
    [`top-scorers-league-${selectedLeague}`],
    async () => {
      if (!selectedLeague) return [];

      console.log(
        `🎯 [HomeTopScorers] Fetching top scorers for selected league ${selectedLeague}`,
      );

      const response = await fetch(
        `/api/leagues/${selectedLeague}/topscorers`,
        {
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "Cache-Control": "max-age=7200", // 2 hours cache - top scorers change slowly
          },
        },
      );

      if (!response.ok) {
        console.warn(
          `Failed to fetch top scorers for league ${selectedLeague}: ${response.status}`,
        );
        // Don't return empty array immediately - let the component handle the error gracefully
        throw new Error(`Failed to fetch top scorers: ${response.status}`);
      }

      const data: PlayerStatistics[] = await response.json();

      // Auto-learn from fetched data
      const playersForLearning: any[] = [];
      data.forEach((scorer: any) => {
        if (scorer.player?.name) {
          const playerStats = scorer.statistics[0];
          const leagueCountry = playerStats?.league?.country;
          const teamName = playerStats?.team?.name;
          const leagueName = playerStats?.league?.name;

          // Intelligent country extraction based on team/league
          const extractPlayerCountry = (teamName: string, leagueCountry: string, leagueName: string) => {
            if (leagueName?.toLowerCase().includes('world cup') || 
                leagueName?.toLowerCase().includes('nations league') ||
                leagueName?.toLowerCase().includes('euro') ||
                leagueName?.toLowerCase().includes('copa america')) {
              return teamName; // Team name is likely the country
            }
            if (leagueCountry && leagueCountry !== 'World') {
              return leagueCountry;
            }
            return null;
          };

          const playerCountry = extractPlayerCountry(teamName, leagueCountry, leagueName);

          playersForLearning.push({
            id: scorer.player.id,
            name: scorer.player.name,
            position: playerStats?.games?.position || scorer.player.position,
            team: teamName,
            league: leagueName,
            country: playerCountry,
            nationality: playerCountry
          });
        }
      });

      if (playersForLearning.length > 0) {
        learnFromPlayerData(playersForLearning);
        console.log(`🎯 [HomeTopScorers] Auto-learned ${playersForLearning.length} players for translation`);
      }

      // Filter for current/recent season data
      const freshData = data.filter((scorer) => {
        const playerStats = scorer.statistics[0];
        const seasonYear = playerStats?.league?.season;
        const playerLeagueId = playerStats?.league?.id;

        if (!seasonYear || !playerLeagueId) return false;
        if (playerLeagueId !== selectedLeague) return false;

        const currentYear = new Date().getFullYear();

        // For World Cup Qualification cycles
        if (selectedLeague === 34) {
          return seasonYear >= 2024 && seasonYear <= 2026;
        }

        // For other competitions, use standard season logic
        const currentMonth = new Date().getMonth() + 1;
        let currentSeason;
        if (currentMonth >= 8) {
          currentSeason = currentYear;
        } else {
          currentSeason = currentYear - 1;
        }

        return seasonYear >= currentSeason && seasonYear <= currentYear + 1;
      });

      return freshData.sort((a, b) => {
        const goalsA = a.statistics[0]?.goals?.total || 0;
        const goalsB = b.statistics[0]?.goals?.total || 0;
        return goalsB - goalsA;
      });
    },
    {
      enabled: !!selectedLeague,
      maxAge: 12 * 60 * 60 * 1000, // 12 hours cache - top scorers don't change often
      backgroundRefresh: false, // Disable background refresh to reduce API calls
      retry: 2, // Increased retry for better reliability
      staleTime: 6 * 60 * 60 * 1000, // 6 hour stale time - top scorers are quite stable
      refetchOnWindowFocus: false, // Prevent unnecessary refetches
      refetchOnMount: false, // Use cached data on mount
    },
  );

  const getCurrentLeagueIndex = () => {
    return availableLeagues.findIndex((league) => league.id === selectedLeague);
  };

  const getCurrentLeague = () => {
    return availableLeagues.find((league) => league.id === selectedLeague);
  };

  const goToPreviousLeague = () => {
    const currentIndex = getCurrentLeagueIndex();
    if (currentIndex > 0) {
      setSelectedLeague(availableLeagues[currentIndex - 1].id);
    } else {
      // If at first league, go to last league
      setSelectedLeague(availableLeagues[availableLeagues.length - 1].id);
    }
  };

  const goToNextLeague = () => {
    const currentIndex = getCurrentLeagueIndex();
    if (currentIndex < availableLeagues.length - 1) {
      setSelectedLeague(availableLeagues[currentIndex + 1].id);
    } else {
      // If at last league, go to first league
      setSelectedLeague(availableLeagues[0].id);
    }
  };

  const getLeagueDisplayName = (leagueId: number) => {
    const league = availableLeagues.find((l) => l.id === leagueId);
    const originalName = league?.name || "League";

    // Ensure this league is learned by the system
    if (originalName !== "League") {
      smartLeagueCountryTranslation.autoLearnFromAnyLeagueName(originalName, {
        leagueId: leagueId
      });
    }

    // First translate the league name using the smart translation system
    const translatedName = smartLeagueCountryTranslation.translateLeagueName(originalName, currentLanguage);

    // Smart shortening based on language and translated content
    const getSmartShortening = (name: string, language: string) => {
      const lowerName = name.toLowerCase();

      // Language-specific shortening patterns
      switch (language) {
        case 'zh':
        case 'zh-hk':
        case 'zh-tw':
          // Chinese shortenings
          if (lowerName.includes('欧洲冠军联赛') || lowerName.includes('歐洲冠軍聯賽')) return '欧冠';
          if (lowerName.includes('欧洲联赛') || lowerName.includes('歐洲聯賽')) return '欧霸';
          if (lowerName.includes('欧洲协会联赛') || lowerName.includes('歐洲協會聯賽')) return '欧协';
          if (lowerName.includes('世界杯') || lowerName.includes('世界盃')) {
            if (lowerName.includes('南美')) return 'WC SA';
            if (lowerName.includes('欧洲') || lowerName.includes('歐洲')) return 'WC EU';
            if (lowerName.includes('非洲')) return 'WC AF';
            if (lowerName.includes('亚洲') || lowerName.includes('亞洲')) return 'WC AS';
          }
          if (lowerName.includes('u21') || lowerName.includes('青年')) return 'U21锦标赛';
          break;

        case 'es':
          // Spanish shortenings
          if (lowerName.includes('liga de campeones')) return 'Champions';
          if (lowerName.includes('liga europa')) return 'Europa';
          if (lowerName.includes('liga de la conferencia')) return 'Conference';
          if (lowerName.includes('copa del mundo')) {
            if (lowerName.includes('sudamérica')) return 'WC SA';
            if (lowerName.includes('europa')) return 'WC EU';
            if (lowerName.includes('áfrica')) return 'WC AF';
          }
          if (lowerName.includes('u21')) return 'Campeonato U21';
          break;

        case 'de':
          // German shortenings
          if (lowerName.includes('champions league')) return 'Champions League';
          if (lowerName.includes('europa league')) return 'Europa League';
          if (lowerName.includes('conference league')) return 'Conference League';
          if (lowerName.includes('u21')) return 'U21-EM';
          break;

        default:
          // English shortenings
          if (lowerName.includes('world cup qualification')) {
            if (lowerName.includes('south america')) return 'WC SA';
            if (lowerName.includes('europe')) return 'WC EU';
            if (lowerName.includes('africa')) return 'WC AF';
            if (lowerName.includes('asia')) return 'WC AS';
            if (lowerName.includes('north america')) return 'WC NA';
          }
          if (lowerName.includes('uefa champions league')) return 'Champions League';
          if (lowerName.includes('uefa europa league')) return 'Europa League';
          if (lowerName.includes('uefa conference league')) return 'Conference League';
          if (lowerName.includes('uefa nations league')) return 'Nations League';
          if (lowerName.includes('uefa u21 championship')) return 'U21 Championship';
          if (lowerName.includes('fifa club world cup')) return 'Club World Cup';
          if (lowerName.includes('egyptian premier league')) return 'Egyptian PL';
          if (lowerName.includes('saudi pro league')) return 'Saudi League';
          if (lowerName.includes('concacaf gold cup')) return 'Gold Cup';
          if (lowerName.includes('africa cup of nations')) return 'AFCON';
          if (lowerName.includes('asian cup')) return 'Asian Cup';
          break;
      }

      return name; // Return original if no shortening pattern matches
    };

    // Apply smart shortening to the translated name
    const smartShortened = getSmartShortening(translatedName, currentLanguage);

    // If smart shortening didn't change the name, try shortening the original English name
    if (smartShortened === translatedName && currentLanguage !== 'en') {
      const englishShortened = getSmartShortening(originalName, 'en');
      if (englishShortened !== originalName) {
        // Re-translate the shortened English name
        return smartLeagueCountryTranslation.translateLeagueName(englishShortened, currentLanguage);
      }
    }

    return smartShortened;
  };

  // 365scores-style navigation with positioning
  const [contentPosition, setContentPosition] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);

  // Calculate dimensions on mount and resize with better timing
  useEffect(() => {
    const updateDimensions = () => {
      if (scrollContainerRef.current && availableLeagues.length > 0) {
        const container = scrollContainerRef.current;
        const content = container.querySelector(
          "[data-content]",
        ) as HTMLElement;
        if (content) {
          // Use requestAnimationFrame to ensure accurate measurements
          requestAnimationFrame(() => {
            setContainerWidth(container.clientWidth);
            setContentWidth(content.scrollWidth);
          });
        }
      }
    };

    // Initial dimension calculation with multiple attempts for better reliability
    const initialTimer = setTimeout(updateDimensions, 100);
    const fallbackTimer = setTimeout(updateDimensions, 300);

    window.addEventListener("resize", updateDimensions);

    return () => {
      clearTimeout(initialTimer);
      clearTimeout(fallbackTimer);
      window.removeEventListener("resize", updateDimensions);
    };
  }, [availableLeagues.length]);

  // Update dimensions when selected league changes
  useEffect(() => {
    if (
      selectedLeague &&
      availableLeagues.length > 0 &&
      scrollContainerRef.current
    ) {
      const updateDimensions = () => {
        const container = scrollContainerRef.current;
        const content = container?.querySelector(
          "[data-content]",
        ) as HTMLElement;
        if (container && content) {
          requestAnimationFrame(() => {
            setContainerWidth(container.clientWidth);
            setContentWidth(content.scrollWidth);
          });
        }
      };

      // Multiple timing attempts to catch the DOM updates
      const timer1 = setTimeout(updateDimensions, 0);
      const timer2 = setTimeout(updateDimensions, 50);
      const timer3 = setTimeout(updateDimensions, 150);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);
      };
    }
  }, [selectedLeague, availableLeagues.length]);

  const scrollLeft = () => {
    if (availableLeagues.length === 0) return;

    const currentIndex = getCurrentLeagueIndex();
    let nextLeagueId;

    if (currentIndex > 0) {
      nextLeagueId = availableLeagues[currentIndex - 1].id;
    } else {
      // If at first league, go to last league
      nextLeagueId = availableLeagues[availableLeagues.length - 1].id;
    }

    console.log(
      `⬅️ [Navigation] Moving left from ${getCurrentLeague()?.name} to ${availableLeagues.find((l) => l.id === nextLeagueId)?.name}`,
    );
    setSelectedLeague(nextLeagueId);

    // Scroll content to the right when moving selection left
    const scrollAmount = 200; // Adjust scroll amount as needed
    setContentPosition((prev) => Math.max(0, prev - scrollAmount));
  };

  const scrollRight = () => {
    if (availableLeagues.length === 0) return;

    const currentIndex = getCurrentLeagueIndex();
    let nextLeagueId;

    if (currentIndex < availableLeagues.length - 1) {
      nextLeagueId = availableLeagues[currentIndex + 1].id;
    } else {
      // If at last league, go to first league
      nextLeagueId = availableLeagues[0].id;
    }

    console.log(
      `➡️ [Navigation] Moving right from ${getCurrentLeague()?.name} to ${availableLeagues.find((l) => l.id === nextLeagueId)?.name}`,
    );
    setSelectedLeague(nextLeagueId);

    // Scroll content to the left when moving selection right
    const scrollAmount = 200; // Adjust scroll amount as needed
    const maxScroll = Math.max(0, contentWidth - containerWidth);
    setContentPosition((prev) => Math.min(maxScroll, prev + scrollAmount));
  };

  const canScrollLeft = availableLeagues.length > 0;
  const canScrollRight = availableLeagues.length > 0;

  // Auto-center selected league in navigation - Enhanced version
  useEffect(() => {
    if (
      !scrollContainerRef.current ||
      !selectedLeague ||
      availableLeagues.length === 0
    ) {
      return;
    }

    const centerSelectedLeague = () => {
      const container = scrollContainerRef.current;
      if (!container) return false;

      const selectedButton = container.querySelector(
        `[data-league-id="${selectedLeague}"]`,
      ) as HTMLElement;

      if (selectedButton) {
        // Get fresh measurements each time
        const containerRect = container.getBoundingClientRect();
        const buttonRect = selectedButton.getBoundingClientRect();
        const contentContainer = container.querySelector('[data-content]') as HTMLElement;

        if (!contentContainer) return false;

        const currentContainerWidth = containerRect.width;
        const currentContentWidth = contentContainer.scrollWidth;
        const buttonRelativeLeft = selectedButton.offsetLeft;
        const buttonWidth = buttonRect.width;

        // Calculate center position
        const buttonCenter = buttonRelativeLeft + buttonWidth / 2;
        const viewportCenter = currentContainerWidth / 2;
        let targetPosition = buttonCenter - viewportCenter;

        // Ensure we don't scroll beyond boundaries
        const maxScroll = Math.max(0, currentContentWidth - currentContainerWidth);
        targetPosition = Math.max(0, Math.min(maxScroll, targetPosition));

        console.log(
          `🎯 [Enhanced Auto-Center] Centering league: ${getCurrentLeague()?.name}`,
          {
            selectedLeague,
            buttonRelativeLeft,
            buttonWidth,
            buttonCenter,
            viewportCenter,
            targetPosition,
            maxScroll,
            currentContainerWidth,
            currentContentWidth,
          },
        );

        setContentPosition(targetPosition);
        return true;
      }
      return false;
    };

    // Enhanced timing with multiple attempts and better delays
    let attempts = 0;
    const maxAttempts = 8;
    const delays = [0, 16, 50, 100, 200, 300, 500, 800]; // Progressive delays

    const attemptCentering = () => {
      const success = centerSelectedLeague();

      if (!success && attempts < maxAttempts) {
        const delay = delays[attempts] || 1000;
        setTimeout(() => {
          attempts++;
          attemptCentering();
        }, delay);
      }
    };

    // Start centering process
    attemptCentering();

    // Backup centering with intersection observer for better reliability
    if (window.IntersectionObserver) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target.getAttribute('data-league-id') === selectedLeague.toString()) {
            setTimeout(centerSelectedLeague, 50);
          }
        });
      });

      const selectedButton = scrollContainerRef.current.querySelector(
        `[data-league-id="${selectedLeague}"]`,
      );
      if (selectedButton) {
        observer.observe(selectedButton);
      }

      return () => {
        observer.disconnect();
      };
    }
  }, [selectedLeague, availableLeagues.length]);

  // Immediate centering for user interactions
  useEffect(() => {
    if (!selectedLeague || !scrollContainerRef.current) return;

    const centerImmediately = () => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const selectedButton = container.querySelector(
        `[data-league-id="${selectedLeague}"]`,
      ) as HTMLElement;

      if (selectedButton) {
        const containerRect = container.getBoundingClientRect();
        const contentContainer = container.querySelector('[data-content]') as HTMLElement;

        if (!contentContainer) return;

        const currentContainerWidth = containerRect.width;
        const currentContentWidth = contentContainer.scrollWidth;
        const buttonLeft = selectedButton.offsetLeft;
        const buttonWidth = selectedButton.offsetWidth;
        const buttonCenter = buttonLeft + buttonWidth / 2;
        const viewportCenter = currentContainerWidth / 2;
        let targetPosition = buttonCenter - viewportCenter;

        const maxScroll = Math.max(0, currentContentWidth - currentContainerWidth);
        targetPosition = Math.max(0, Math.min(maxScroll, targetPosition));

        console.log(
          `🎯 [Immediate Center] User interaction centering for: ${getCurrentLeague()?.name}`,
          {
            targetPosition,
            buttonLeft,
            buttonWidth,
            currentContainerWidth,
            currentContentWidth,
          },
        );

        setContentPosition(targetPosition);
      }
    };

    // Use multiple timing strategies for immediate response
    const rafId = requestAnimationFrame(centerImmediately);
    const timeoutId = setTimeout(centerImmediately, 0);
    const fallbackId = setTimeout(centerImmediately, 50);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      clearTimeout(fallbackId);
    };
  }, [selectedLeague]);

  if (isLoadingLeagues || !selectedLeague) {
    return (
      <div className="bg-white rounded-lg border border-gray-200">
        {/* Header skeleton */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <div className="h-4 w-4 bg-gray-200 animate-pulse rounded" />
          <div className="flex items-center gap-2">
            <div className="h-4 w-4 bg-gray-200 animate-pulse rounded" />
            <div className="h-4 w-32 bg-gray-200 animate-pulse rounded" />
          </div>
          <div className="h-4 w-4 bg-gray-200 animate-pulse rounded" />
        </div>

        {/* Title skeleton */}
        <div className="p-4 border-b border-gray-100">
          <div className="h-5 w-16 bg-gray-200 animate-pulse rounded" />
        </div>

        {/* Players skeleton */}
        <div className="p-4 space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-gray-200 animate-pulse" />
              <div className="flex-1 space-y-1">
                <div className="h-4 w-32 bg-gray-200 animate-pulse rounded" />
                <div className="h-3 w-24 bg-gray-200 animate-pulse rounded" />
              </div>
              <div className="text-right">
                <div className="h-6 w-6 bg-gray-200 animate-pulse rounded" />
                <div className="h-3 w-8 bg-gray-200 animate-pulse rounded mt-1" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isLoading && !topScorers) {
    return (
      <>
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-32 bg-gray-200 animate-pulse rounded"></div>
          <div className="h-8 w-8 bg-gray-200 animate-pulse rounded"></div>
        </div>
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded bg-gray-200 animate-pulse"></div>
                <div className="space-y-1">
                  <div className="h-4 w-24 bg-gray-200 animate-pulse rounded"></div>
                  <div className="h-3 w-16 bg-gray-200 animate-pulse rounded"></div>
                </div>
              </div>
              <div className="text-center">
                <div className="h-6 w-8 bg-gray-200 animate-pulse rounded"></div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 pt-3 border-t border-gray-100">
          <div className="h-5 w-32 bg-gray-200 animate-pulse rounded mx-auto"></div>
        </div>
      </>
    );
  }

  const currentLeague = getCurrentLeague();
  const currentIndex = getCurrentLeagueIndex();

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: scrollbarHideStyle }} />
      <div className="bg-white dark:bg-gray-800 rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden">
        {/* Goals title */}
        <div className="px-4 py-1 border-b border-gray-100 dark:border-gray-700 dark:bg-gray-800">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white text-center">
            {smartPlayerTranslation.translateGenericTerm('Goals', currentLanguage)}
          </h3>
        </div>
        {/* Horizontal scrollable league navigation with navigation buttons */}
        <div className="border-b border-gray-200 dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center">
            {/* Left navigation button - 365scores style */}
            <Button
              variant="ghost"
              size="sm"
              className={`h-10 w-8 p-0 ml-1 flex-shrink-0 transition-all ${
                canScrollLeft
                  ? "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                  : "text-gray-300 dark:text-gray-600 cursor-not-allowed"
              }`}
              onClick={scrollLeft}
              disabled={!canScrollLeft}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            {/* 365scores-style scrollable container */}
            <div
              ref={scrollContainerRef}
              className="relative overflow-hidden flex-1"
            >
              <div
                data-content
                className="flex items-center py-3 gap-6 transition-all duration-400 ease-in-out"
                style={{
                  transform: `translateX(-${contentPosition}px)`,
                  width: "max-content",
                }}
              >
                {availableLeagues.map((league) => (
                  <button
                    key={league.id}
                    data-league-id={league.id}
                    onClick={() => {
                      console.log(
                        `🎯 [League Selection] User selected league:`,
                        {
                          id: league.id,
                          name: league.name,
                          previousSelection: selectedLeague,
                        },
                      );
                      setSelectedLeague(league.id);
                    }}
                    className={`flex items-center gap-2 whitespace-nowrap transition-all duration-200 flex-shrink-0 px-3 py-2 min-w-max ${
                      selectedLeague === league.id
                        ? "text-gray-700 dark:text-white font-semibold"
                        : "text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-200"
                    }`}
                  >
                    <div className="w-5 h-5 flex-shrink-0">
                      <img
                        src={league.logo}
                        alt={league.name}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="text-sm font-medium">{getLeagueDisplayName(league.id)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Right navigation button - 365scores style */}
            <Button
              variant="ghost"
              size="sm"
              className={`h-10 w-8 p-0 mr-1 flex-shrink-0 transition-all ${
                canScrollRight
                  ? "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                  : "text-gray-700 dark:text-gray-300 cursor-not-allowed"
              }`}
              onClick={scrollRight}
              disabled={!canScrollRight}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Players list */}
        <div className="p-4 dark:bg-gray-800">
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-gray-200 animate-pulse" />
                  <div className="flex-1 space-y-1">
                    <div className="h-4 w-32 bg-gray-200 animate-pulse rounded" />
                    <div className="h-3 w-24 bg-gray-200 animate-pulse rounded" />
                  </div>
                  <div className="text-right">
                    <div className="h-6 w-6 bg-gray-200 animate-pulse rounded" />
                    <div className="h-3 w-8 bg-gray-200 animate-pulse rounded mt-1" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-6 text-gray-500 dark:text-gray-400">
              <p className="text-sm">Failed to load top scorers</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                for {getCurrentLeague()?.name || "Selected League"}
              </p>
              <button
                onClick={() => window.location.reload()}
                className="text-xs text-blue-600 hover:text-blue-800 mt-2 underline"
              >
                Retry
              </button>
            </div>
          ) : topScorers && topScorers.length > 0 ? (
            <div className="space-y-3">
              {topScorers.slice(0, 3).map((scorer, index) => {
                const playerStats = scorer.statistics[0];
                const goals = playerStats?.goals?.total || 0;

                // Get and translate position using the smart translation system
                const rawPosition = scorer.player.position || playerStats?.games?.position || "";

                // Auto-learn the position if we haven't seen it before
                if (rawPosition) {
                  smartPlayerTranslation.autoLearnFromAnyPositionName(rawPosition);
                }

                // Translate the position to the current language
                const translatedPosition = rawPosition ? 
                  smartPlayerTranslation.translatePositionName(rawPosition, currentLanguage) : "";

                // Get and translate team name
                const teamName = playerStats?.team?.name || "";
                
                // Auto-learn the team name if we haven't seen it before
                if (teamName) {
                  smartTeamTranslation.learnTeamsFromFixtures([{
                    teams: { home: { name: teamName }, away: { name: "" } },
                    league: playerStats?.league
                  }]);
                }

                // Translate the team name to the current language with enhanced fallback
                let translatedTeamName = "";
                if (teamName) {
                  translatedTeamName = smartTeamTranslation.translateTeamName(teamName, currentLanguage, playerStats?.league);
                  
                  // If translation returns the same name or empty, try country-based translation
                  if (!translatedTeamName || translatedTeamName === teamName) {
                    // For national teams, use smart country translation
                    const leagueCountry = playerStats?.league?.country;
                    if (leagueCountry && (
                      playerStats?.league?.name?.toLowerCase().includes('world cup') ||
                      playerStats?.league?.name?.toLowerCase().includes('nations league') ||
                      playerStats?.league?.name?.toLowerCase().includes('euro') ||
                      playerStats?.league?.name?.toLowerCase().includes('copa america') ||
                      playerStats?.league?.name?.toLowerCase().includes('qualification')
                    )) {
                      // This is likely a national team, use country name translation
                      translatedTeamName = smartLeagueCountryTranslation.translateCountryName(teamName, currentLanguage) || teamName;
                    } else {
                      translatedTeamName = teamName;
                    }
                  }
                }

                // Debug logging to see what position data is available
                if (index === 0) {
                  console.log("🔍 Player position data:", {
                    playerName: scorer.player.name,
                    playerPosition: scorer.player.position,
                    gamesPosition: playerStats?.games?.position,
                    finalPosition: translatedPosition,
                    fullPlayerData: scorer.player,
                    fullStatsData: playerStats,
                  });
                }

                // Debug logging for player photos
                console.log(`🖼️ [TopScorers] Player photo debug:`, {
                  playerName: scorer.player.name,
                  playerId: scorer.player.id,
                  originalPhoto: scorer.player.photo,
                  fallbackUrl: `https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Athletes:default.png,r_max,c_thumb,g_face,z_0.65/v41/Athletes/${scorer.player.id}`,
                  league: getCurrentLeague()?.name
                });

                return (
                  <div
                    key={scorer.player.id}
                    className="flex items-center gap-3"
                  >
                    <MyAvatarInfo
                      playerId={scorer.player.id}
                      playerName={scorer.player.name}
                      teamId={playerStats?.team?.id}
                      size="md"
                      className="border-gray-200"
                      sport="football"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm text-gray-900 dark:text-white truncate">
                          {scorer.player.name}
                        </h4>
                        {translatedPosition && (
                          <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                            {translatedPosition}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {translatedTeamName}
                      </p>
                    </div>

                    <div className="text-center flex-shrink-0">
                      <div className="text-lg font-bold text-gray-800 dark:text-white bg-gray-200 dark:bg-gray-700 rounded-full w-8 h-8 flex items-center justify-center shadow-md border border-gray-300 dark:border-gray-600">
                        {goals}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{smartPlayerTranslation.translateGenericTerm('Goals', currentLanguage)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-6 text-gray-500 dark:text-gray-400">
              <p className="text-sm">No top scorer data available</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                for {getCurrentLeague()?.name || "Selected League"}
              </p>
            </div>
          )}

          {/* Stats link - always use the currently selected league */}
          {selectedLeague && (
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
              <button
                className="w-full text-center text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium group"
                onClick={() => navigate(`/league/${selectedLeague}/stats`)}
              >
                <span className="hover:underline transition-all duration-200">
                  {smartLeagueCountryTranslation.translateLeagueName(getCurrentLeague()?.name || "Selected League", currentLanguage)} Stats
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default HomeTopScorersList;
