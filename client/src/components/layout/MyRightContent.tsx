import React, { useState, Suspense } from "react";
import { lazyWithRetry, preload } from "@/lib/lazyWithRetry";
import { useSelector } from "react-redux";
import { RootState } from "@/lib/store";
import { useDeviceInfo } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import PopularLeaguesList from "@/components/leagues/PopularLeaguesList";
import PopularTeamsList from "@/components/teams/PopularTeamsList";
import ErrorBoundary from "@/components/common/ErrorBoundary";

// Lazy load components to reduce initial bundle size
const MyHomeFeaturedMatchNew = lazyWithRetry(
  () => import("@/components/matches/MyHomeFeaturedMatchNew"),
);
const HomeTopScorersList = lazyWithRetry(
  () => import("@/components/leagues/HomeTopScorersList"),
);
const LeagueStandingsFilter = lazyWithRetry(
  () => import("@/components/leagues/LeagueStandingsFilter"),
);
const MyAllLeague = lazyWithRetry(() => import("@/components/matches/MyAllLeague"));
const MyMainLayoutRight = lazyWithRetry(
  () => import("@/components/layout/MyMainLayoutRight"),
);
const MyInfo = lazyWithRetry(() => import("@/components/info/MyInfo"));

const MyRightContent: React.FC = () => {
  const selectedDate = useSelector((state: RootState) => state.ui.selectedDate);
  const [selectedFixture, setSelectedFixture] = useState<any>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const { isMobile } = useDeviceInfo();

  if (typeof window !== "undefined") {
    preload(() => import("@/components/matches/MyHomeFeaturedMatchNew"));
  }

  const handleMatchCardClick = (fixture: any) => {
    console.log("🎯 [MyRightContent] Match selected:", {
      fixtureId: fixture?.fixture?.id,
      teams: `${fixture?.teams?.home?.name} vs ${fixture?.teams?.away?.name}`,
      league: fixture?.league?.name,
    });
    setSelectedFixture(fixture);
    setIsDetailsOpen(true);
  };

  const handleCloseDetails = () => {
    console.log(
      "🎯 [MyRightContent] Closing match details - triggering slide animation only",
    );
    setIsDetailsOpen(false);
    try {
      window.dispatchEvent(new CustomEvent('rightContent:closeDetails'));
    } catch {}
  };

  return (
    <div
      className="h-full min-h-0 relative "
      style={{ maxHeight: "calc(200vh - 300px)" }}
    >
      {/* Main content - always rendered, keeps state active */}
      <div
        className={cn(
          "h-full min-h-0 space-y-2 pb-4 absolute inset-0 transition-transform duration-300 ease-in-out ",
          isDetailsOpen
            ? "z-0 transform translate-x-full pointer-events-none"
            : "z-10 transform translate-x-0",
        )}
        style={{ height: "auto", minHeight: "100%" }}
      >
        {/* Featured Match Section - Hidden on mobile */}
        {!isMobile && (
          <ErrorBoundary>
            <Suspense fallback={<div />}>
              <MyHomeFeaturedMatchNew
                selectedDate={selectedDate}
                maxMatches={12}
                onMatchCardClick={handleMatchCardClick}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        <ErrorBoundary>
          <Suspense fallback={<div />}>
            <HomeTopScorersList />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary>
          <Suspense fallback={<div />}>
            <LeagueStandingsFilter />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary>
          <Suspense fallback={<div />}>
            <MyInfo />
          </Suspense>
        </ErrorBoundary>

        {/* Popular Leagues & Teams - Show immediately (dynamic data) */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-4">
            <PopularLeaguesList />
            <PopularTeamsList />
          </div>

          <ErrorBoundary>
            <Suspense fallback={<div />}>
              <MyAllLeague onMatchCardClick={handleMatchCardClick} />
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>

      {/* Match details overlay - kept mounted to avoid refetch on reopen */}
      {selectedFixture && (
        <div
          className={cn(
            "absolute inset-0 bg-white dark:bg-gray-900 transition-transform duration-300 ease-in-out",
            isDetailsOpen
              ? "z-10 transform translate-x-0"
              : "z-0 transform translate-x-full pointer-events-none",
          )}
        >
          <ErrorBoundary>
            <Suspense fallback={<div />}> 
              <MyMainLayoutRight
                selectedFixture={selectedFixture}
                onClose={handleCloseDetails}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}
    </div>
  );
};

export default MyRightContent;
