import React, { useState, useEffect } from 'react';
import MatchPredictionsCard from '@/components/matches/MatchPredictionsCard';
import MyLiveAction from '@/components/matches/MyLiveAction';
import MyHighlights from '@/components/matches/MyHighlights';
import MyMatchEventNew from '@/components/matches/MyMatchEventNew';
import ScoreDetailsCard from '@/components/matches/ScoreDetailsCard';
import MyMatchTabCard from '@/components/matches/MyMatchTabCard';
import MyStatsTabCard from '@/components/matches/MyStatsTabCard';
import MyLineupsTabsCard from '@/components/matches/MyLineupsTabsCard';
import MyTrendsTabsCard from '@/components/matches/MyTrendsTabsCard';
import MyHeadtoheadTabsCard from '@/components/matches/MyHeadtoheadTabsCard';
import { cn } from '@/lib/utils';
import { useDeviceInfo } from '@/hooks/use-mobile';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';



interface MyMainLayoutRightProps {
  selectedFixture: any;
  onClose: () => void;
}

const MyMainLayoutRight: React.FC<MyMainLayoutRightProps> = ({ selectedFixture, onClose }) => {
  const [activeTab, setActiveTab] = useState<string>("match");
  const { isMobile } = useDeviceInfo();
  const debugEnabled = !!import.meta.env.DEV && false;
  const debug = (...args: any[]) => { if (debugEnabled) console.debug(...args); };

  // Don't render anything if no fixture is selected
  if (!selectedFixture) {
    return null;
  }

  useEffect(() => {
    const fid = selectedFixture?.fixture?.id;
    const teams = `${selectedFixture?.teams?.home?.name} vs ${selectedFixture?.teams?.away?.name}`;
    const league = selectedFixture?.league?.name;
    const status = selectedFixture?.fixture?.status?.short;
    debug(`[MyMainLayoutRight]`, { fixtureId: fid, teams, league, status });
  }, [selectedFixture?.fixture?.id]);

  return (
    <div className={cn(
      "h-full min-h-0 max-h-full overflow-y-auto",
      isMobile 
        ? "w-full px-2 pb-20" // Mobile: proper scroll container
        : "pb-4" // Desktop: add bottom padding
    )}>
      <div className={cn(
        isMobile ? "mb-4" : "mb-6"
      )}>
        <ScoreDetailsCard
          currentFixture={selectedFixture}
          onClose={onClose}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      </div>

      {/* Tab Content */}
      <div className={cn(
        "space-y-4",
        isMobile ? "mobile-tab-content px-1" : ""
      )}>
        {activeTab === "match" && (
          <div className={cn(
            isMobile ? "space-y-3" : "space-y-4"
          )}>
            <MyMatchTabCard match={selectedFixture} onTabChange={setActiveTab} />
          </div>
        )}

        {activeTab === "stats" && (
          <div className={cn(
            isMobile ? "space-y-3" : "space-y-4"
          )}>
            <MyStatsTabCard 
              match={selectedFixture} 
              onTabChange={setActiveTab}
            />
          </div>
        )}

        {activeTab === "lineups" && (
          <div className={cn(
            isMobile ? "space-y-3" : "space-y-4"
          )}>
            <MyLineupsTabsCard match={selectedFixture} />
          </div>
        )}

        {activeTab === "trends" && (
          <div className={cn(
            isMobile ? "space-y-3" : "space-y-4"
          )}>
            <MyTrendsTabsCard match={selectedFixture} />
          </div>
        )}

        {activeTab === "h2h" && (
          <div className={cn(
            isMobile ? "space-y-3" : "space-y-4"
          )}>
            <MyHeadtoheadTabsCard match={selectedFixture} />
          </div>
        )}
      </div>




      {/* Conditional rendering based on match status */}
      {(() => {
        const matchStatus = selectedFixture?.fixture?.status?.short;
        const isLive = [
          "1H",
          "2H",
          "LIVE",
          "LIV",
          "HT",
          "ET",
          "P",
          "INT",
        ].includes(matchStatus);
        const isEnded = ["FT", "AET", "PEN", "AWD", "WO", "ABD", "PST", "CANC", "SUSP"].includes(matchStatus);
        const isUpcoming = ["NS", "TBD"].includes(matchStatus);

        debug(`[MyMainLayoutRight] status`, { id: selectedFixture?.fixture?.id, matchStatus, isLive, isEnded, isUpcoming });

        return (
          <>

            {/* For upcoming matches, neither component is shown */}
          </>
        );
      })()}


</div>
  );
};

export default MyMainLayoutRight;
