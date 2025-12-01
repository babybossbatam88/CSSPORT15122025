import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import MyWorldTeamLogo from "@/components/common/MyWorldTeamLogo";
import MyKeyPlayer from "./MyKeyPlayer";
import { useTranslation, useLanguage } from "@/contexts/LanguageContext";

interface MyH2HNewProps {
  homeTeamId?: number;
  awayTeamId?: number;
  match?: any;
}

interface H2HMatch {
  fixture: {
    id: number;
    date: string;
    status: {
      short: string;
    };
  };
  teams: {
    home: {
      id: number;
      name: string;
      logo: string;
    };
    away: {
      id: number;
      name: string;
      logo: string;
    };
  };
  goals: {
    home: number;
    away: number;
  };
  league: {
    name: string;
    logo: string;
  };
}

const MyH2HNew: React.FC<MyH2HNewProps> = ({
  homeTeamId,
  awayTeamId,
  match,
}) => {
  const { t, currentLanguage } = useTranslation();
  const { translateTeamName, translateLeagueName } = useLanguage();
  const localeMap: Record<string, string> = {
    'en': 'en-GB',
    'en-us': 'en-US',
    'es': 'es-ES',
    'zh-hk': 'zh-HK',
    'zh': 'zh-CN',
    'zh-tw': 'zh-TW',
    'de': 'de-DE',
    'it': 'it-IT',
    'pt': 'pt-PT'
  };
  const dateLocale = localeMap[currentLanguage] || 'en-GB';
  const [h2hData, setH2hData] = useState<H2HMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{homeWins: number; awayWins: number; draws: number; totalMatches: number; finishedMatches: number} | null>(null);

  const actualHomeTeamId = homeTeamId || match?.teams?.home?.id;
  const actualAwayTeamId = awayTeamId || match?.teams?.away?.id;

  useEffect(() => {
    if (!actualHomeTeamId || !actualAwayTeamId) {
      console.log(
        `⚠️ [H2H] Missing team IDs: home=${actualHomeTeamId}, away=${actualAwayTeamId}`,
      );
      console.log(`⚠️ [H2H] Match object:`, match);
      return;
    }

    // Validate team IDs are numbers
    if (isNaN(Number(actualHomeTeamId)) || isNaN(Number(actualAwayTeamId))) {
      console.log(
        `❌ [H2H] Invalid team IDs: home=${actualHomeTeamId}, away=${actualAwayTeamId}`,
      );
      console.log(
        `❌ [H2H] Team ID types: home=${typeof actualHomeTeamId}, away=${typeof actualAwayTeamId}`,
      );
      setError("Invalid team IDs provided");
      return;
    }

    // Additional validation - check if teams are the same
    if (Number(actualHomeTeamId) === Number(actualAwayTeamId)) {
      console.log(`❌ [H2H] Same team IDs provided: ${actualHomeTeamId}`);
      setError("Cannot get head-to-head data for the same team");
      return;
    }

    const fetchH2HData = async () => {
      let url = "";
      try {
        setLoading(true);
        setError(null);

        console.log(
          `🔍 [H2H] Fetching head-to-head data for teams: ${actualHomeTeamId} vs ${actualAwayTeamId}`,
        );

        const h2hParam = `${actualHomeTeamId}-${actualAwayTeamId}`;
        const params = new URLSearchParams({
          h2h: h2hParam,
          last: "10",
        });
        url = `/api/fixtures/headtohead?${params.toString()}`;
        console.log(`🔍 [H2H] Fetching from: ${url}`);
        console.log(
          `🔍 [H2H] Raw team IDs: home=${actualHomeTeamId} (${typeof actualHomeTeamId}), away=${actualAwayTeamId} (${typeof actualAwayTeamId})`,
        );
        console.log(`🔍 [H2H] H2H parameter: "${h2hParam}"`);

        const response = await fetch(url);

        console.log(`📡 [H2H] Response status: ${response.status}`);

        if (!response.ok) {
          const errorData = await response
            .json()
            .catch(() => ({ error: "Unknown error" }));
          console.error(`❌ [H2H] API Error:`, errorData);
          console.error(`❌ [H2H] Full error details:`, {
            status: response.status,
            url: url,
            teams: `${actualHomeTeamId} vs ${actualAwayTeamId}`,
            errorData,
          });

          // Handle specific error cases more gracefully
          if (
            response.status === 400 ||
            response.status === 404 ||
            (errorData.message &&
              (errorData.message.includes("Invalid fixture ID") ||
                errorData.message.includes("Invalid team combination") ||
                errorData.message.includes("No head-to-head data"))) ||
            (errorData.error &&
              (errorData.error.includes("Invalid fixture ID") ||
                errorData.error.includes("Invalid team combination") ||
                errorData.error.includes("No head-to-head data")))
          ) {
            // Set empty data instead of throwing error for invalid fixture IDs or team combinations
            console.log(
              `ℹ️ [H2H] No head-to-head data available for teams ${actualHomeTeamId} vs ${actualAwayTeamId}: ${errorData.message || errorData.error}`,
            );
            setH2hData([]);
            setError(null); // Don't show error, just show "no data"
            return;
          }

          throw new Error(
            errorData.error || errorData.message || `HTTP ${response.status}`,
          );
        }

        const data = await response.json();
        console.log(`📊 [H2H] Raw API Response:`, data);

        const fixtures = data?.response || [];
        console.log(`✅ [H2H] Found ${fixtures.length} head-to-head matches`);

        // If no fixtures found, let's verify the teams exist
        if (fixtures.length === 0) {
          console.log(`🔍 [H2H] No fixtures found, checking if teams exist...`);
          try {
            const testResponse = await fetch(
              `/api/fixtures/test-teams/${actualHomeTeamId}/${actualAwayTeamId}`,
            );
            const testData = await testResponse.json();
            console.log(`🧪 [H2H] Team verification:`, testData);
          } catch (testError) {
            console.log(`❌ [H2H] Team verification failed:`, testError);
          }
        }

        // Handle case where API returns success but with message about no data
        if (data?.message && fixtures.length === 0) {
          console.log(`ℹ️ [H2H] API message: ${data.message}`);
        }

        setH2hData(fixtures);

        // Fetch aggregated summary in parallel
        try {
          const summaryResp = await fetch(`/api/fixtures/headtohead/summary?h2h=${h2hParam}&last=50`);
          if (summaryResp.ok) {
            const sdata = await summaryResp.json();
            setSummary(sdata);
            console.log('📊 [H2H] Summary:', sdata);
          }
        } catch (e) {
          console.log('⚠️ [H2H] Summary fetch failed:', e);
        }
      } catch (err) {
        console.error("❌ [H2H] Error:", err);
        const errorMessage = `Failed to load head-to-head data: ${err.message}`;
        console.error("❌ [H2H] Detailed error context:", {
          homeTeam: actualHomeTeamId,
          awayTeam: actualAwayTeamId,
          url: url,
          error: err,
        });
        setError(errorMessage);
      } finally {
        setLoading(false);
      }
    };

    fetchH2HData();
  }, [actualHomeTeamId, actualAwayTeamId]);

  if (loading) {
    return (
      <Card className="mystats-container">
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('head_to_head')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="text-center text-gray-500">
            <div className="text-2xl mb-2">⏳</div>
            <p className="text-sm">{t('loading_match_statistics')}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="mystats-container">
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('head_to_head')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="text-center text-gray-500">
            <div className="text-2xl mb-2">📊</div>
            <p className="text-sm text-red-600">
              {error.includes("no head-to-head data") ||
              error.includes("Invalid team combination")
                ? "No previous meetings found between these teams"
                : error}
            </p>
            <div className="mt-2 text-xs text-gray-400">
              {t('h2h_team_ids').replace('{{home}}', String(actualHomeTeamId)).replace('{{away}}', String(actualAwayTeamId))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Only show "No Previous Meetings" if we have no data AND no error (meaning successful fetch with empty result)
  if (!h2hData.length && !error) {
    return (
      <Card className="mobile-card mystats-container">
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('head_to_head')}</CardTitle>
        </CardHeader>
        <CardContent className="mobile-p-2 md:p-4">
          {/* Mobile-optimized No Data Layout - Horizontal */}
          <div className="flex items-center justify-between space-x-2 md:space-x-4">
            {/* Home Team Section */}
            <div className="flex flex-col items-center flex-1 touch-target">
              <div className="w-18 h-18 md:w-18 md:h-18 flex items-center justify-center mb-1 md:mb-2">
                <MyWorldTeamLogo
                  teamName={match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')}
                  teamLogo={match?.teams?.home?.logo}
                  teamId={match?.teams?.home?.id}
                  alt={match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')}
                  size="82px"
                  className="w-12 h-12 md:w-8 md:h-8"
                />
              </div>
              <div
                className="mobile-text-xs md:text-sm font-bold text-gray-600 text-center max-w-24 md:max-w-32 truncate px-1 w-full flex justify-center"
                title={match?.teams?.home?.name}
              >
                <span className="text-center">
                  {match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')}
                </span>
              </div>
            </div>

            {/* No Data Message - Mobile Horizontal */}
            <div className="flex items-center justify-center space-x-1 md:space-x-3 flex-shrink-0">
              <div className="text-center min-w-6 md:min-w-10">
                <div className="mobile-text-sm md:text-lg font-bold text-gray-400">-</div>
                <div className="mobile-text-xs text-gray-500">Wins</div>
              </div>
              <div className="w-px h-6 md:h-8 bg-gray-300"></div>
              <div className="text-center min-w-6 md:min-w-10">
                <div className="mobile-text-sm md:text-lg font-bold text-gray-400">-</div>
                <div className="mobile-text-xs text-gray-500">Draws</div>
              </div>
              <div className="w-px h-6 md:h-8 bg-gray-300"></div>
              <div className="text-center min-w-6 md:min-w-10">
                <div className="mobile-text-sm md:text-lg font-bold text-gray-400">-</div>
                <div className="mobile-text-xs text-gray-500">Wins</div>
              </div>
            </div>

            {/* Away Team Section */}
            <div className="flex flex-col items-center flex-1 touch-target">
              <div className="w-18 h-18 md:w-18 md:h-18 flex items-center justify-center mb-1 md:mb-2">
                <MyWorldTeamLogo
                  teamName={match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')}
                  teamLogo={match?.teams?.away?.logo}
                  teamId={match?.teams?.away?.id}
                  alt={match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')}
                  size="82px"
                  className="w-8 h-8 md:w-12 md:h-12"
                />
              </div>
              <div
                className="mobile-text-xs md:text-sm font-bold text-gray-600 text-center max-w-24 md:max-w-32 truncate px-1 w-full flex justify-center"
                title={match?.teams?.away?.name}
              >
                <span className="text-center">
                  {match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')}
                </span>
              </div>
            </div>
          </div>

          <div className="text-center text-gray-500">
            <div className="text-2xl mb-2"></div>
            <p className="text-sm font-medium">{t('h2h_no_previous_meetings')}</p>

            {match?.teams?.home?.name && match?.teams?.away?.name ? (
              <div className="mt-2 space-y-2">
                {/* Analysis based on team names */}
                {match.teams.home.name.toLowerCase().includes("alkmaar") &&
                  match.teams.away.name.toLowerCase().includes("ilves") && (
                    <div className="mt-3 p-2 bg-blue-50  border border-blue-100">
                      <p className="text-xs text-blue-700 font-medium mb-1">
                        Analysis
                      </p>
                      <p className="text-xs text-blue-600">
                        AZ Alkmaar (Netherlands) and Ilves (Finland) compete in
                        different domestic leagues. They would only meet in UEFA
                        competitions or international friendlies.
                      </p>
                    </div>
                  )}
              </div>
            ) : (
              <p className="text-xs text-gray-400 mt-1">
                {t('h2h_no_previous_meetings')}
              </p>
            )}

            <div className="mt-3 text-xs text-gray-400 opacity-75">
              {t('h2h_team_ids').replace('{{home}}', String(actualHomeTeamId)).replace('{{away}}', String(actualAwayTeamId))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Get recent 5 matches
  const recentMatches = h2hData.slice(0, 5);

  // Calculate statistics only from finished matches
  const finishedMatches = h2hData.filter(
    (match) =>
      match.fixture?.status?.short === "FT" ||
      match.fixture?.status?.short === "AET" ||
      match.fixture?.status?.short === "PEN",
  );

  // Check if we have any finished matches for statistics
  const hasFinishedMatches = finishedMatches.length > 0;

  const homeWins = summary?.homeWins ?? finishedMatches.filter(
    (match) =>
      (match.teams.home.id === actualHomeTeamId &&
        match.goals.home > match.goals.away) ||
      (match.teams.away.id === actualHomeTeamId &&
        match.goals.away > match.goals.home),
  ).length;

  const awayWins = summary?.awayWins ?? finishedMatches.filter(
    (match) =>
      (match.teams.home.id === actualAwayTeamId &&
        match.goals.home > match.goals.away) ||
      (match.teams.away.id === actualAwayTeamId &&
        match.goals.away > match.goals.home),
  ).length;

  const draws = summary?.draws ?? finishedMatches.filter(
    (match) =>
      match.goals.home === match.goals.away &&
      match.goals.home !== null &&
      match.goals.away !== null,
  ).length;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('head_to_head')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {/* Mobile-optimized H2H Header */}
          {finishedMatches.length > 0 && (
            <div className="flex flex-col md:flex-row items-center justify-between mb-4 md:mb-6 bg-gray-50  mobile-p-3 md:p-4 space-y-3 md:space-y-0">
              {/* Mobile: Teams Row */}
              <div className="flex items-center justify-between w-full md:flex-1 space-x-4">
                {/* Home Team Section */}
                <div className="flex flex-col items-center touch-target">
                  <div className="w-10 h-10 md:w-12 md:h-12 mb-1 md:mb-2 bg-white  flex items-center justify-center shadow-sm">
                    <MyWorldTeamLogo
                      teamName={match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')}
                      teamLogo={match?.teams?.home?.logo}
                      teamId={actualHomeTeamId}
                      alt={match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')}
                      size="24px"
                      className="w-6 h-6 md:w-8 md:h-8 "
                    />
                  </div>
                  <div className="mobile-text-xs text-gray-600 text-center max-w-20 md:max-w-24 truncate w-full flex justify-center">
                    <span className="text-center">
                      {match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')}
                    </span>
                  </div>
                </div>

                {/* VS indicator on mobile */}
                <div className="flex md:hidden text-gray-400 mobile-text-xs font-medium">
                  {t('vs')}
                </div>

                {/* Away Team Section */}
                <div className="flex flex-col items-center touch-target">
                  <div className="w-10 h-10 md:w-12 md:h-12 mb-1 md:mb-2 bg-white  flex items-center justify-center shadow-sm">
                    <MyWorldTeamLogo
                      teamName={match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')}
                      teamLogo={match?.teams?.away?.logo}
                      teamId={actualAwayTeamId}
                      alt={match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')}
                      size="24px"
                      className="w-6 h-6 md:w-8 md:h-8 "
                    />
                  </div>
                  <div className="mobile-text-xs text-gray-600 text-center max-w-20 md:max-w-24 truncate w-full flex justify-center">
                    <span className="text-center">
                      {match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Score Summary - Mobile optimized */}
              <div className="flex items-center justify-center space-x-3 md:space-x-4 w-full md:flex-2 mobile-p-2">
                <div className="text-center touch-target">
                  <div className="mobile-text-base md:text-lg font-bold text-blue-600">
                    {homeWins}
                  </div>
                  <div className="mobile-text-xs text-gray-500">{t('h2h_wins')}</div>
                </div>
                <div className="w-px h-6 md:h-8 bg-gray-300"></div>
                <div className="text-center touch-target">
                  <div className="mobile-text-base md:text-lg font-bold text-gray-600">{draws}</div>
                  <div className="mobile-text-xs text-gray-500">{t('h2h_draws')}</div>
                </div>
                <div className="w-px h-6 md:h-8 bg-gray-300"></div>
                <div className="text-center touch-target">
                  <div className="mobile-text-base md:text-lg font-bold text-red-600">
                    {awayWins}
                  </div>
                  <div className="mobile-text-xs text-gray-500">{t('h2h_wins')}</div>
                </div>
              </div>
            </div>
          )}

          {!hasFinishedMatches && h2hData.length > 0 && (
            <div className="text-center text-gray-500 mb-4">
              <div className="text-sm">{t('h2h_no_completed_found')}</div>
              <div className="text-xs">{t('h2h_showing_upcoming_fixtures')}</div>
              <div className="text-xs text-blue-600 mt-1">
                {t('h2h_teams_meet_soon')}
              </div>
            </div>
          )}

          {/* Historical Meetings - Mobile optimized */}
          <div className="mobile-space-y-2 md:space-y-3">
            <h4 className="mobile-text-sm font-medium text-gray-800 mobile-p-2 md:mb-3">
              {t('previous_meetings')}
            </h4>

            {/* Mobile-optimized Historical List */}
            <div className="bg-white  overflow-hidden mobile-card">
              {recentMatches.map((match, index) => {
                const isScheduled =
                  match.goals.home === null || match.goals.away === null;

                // Determine which team is home/away in this historical match
                const isCurrentHomeTeamPlayingHome =
                  match.teams.home.id === actualHomeTeamId;
                const homeTeamInMatch = isCurrentHomeTeamPlayingHome
                  ? match.teams.home
                  : match.teams.away;
                const awayTeamInMatch = isCurrentHomeTeamPlayingHome
                  ? match.teams.away
                  : match.teams.home;
                const homeScoreInMatch = isCurrentHomeTeamPlayingHome
                  ? match.goals.home
                  : match.goals.away;
                const awayScoreInMatch = isCurrentHomeTeamPlayingHome
                  ? match.goals.away
                  : match.goals.home;

                return (
                  <div
                    key={match.fixture.id}
                    className="mobile-p-3 md:py-3 md:px-4 hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-b-0 touch-target"
                  >
                    {/* Date and Competition - Mobile optimized */}
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-2 space-y-1 md:space-y-0">
                      <div className="mobile-text-xs text-gray-500">
                        {new Date(match.fixture.date).toLocaleDateString(
                          dateLocale,
                          {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                          },
                        )}
                      </div>
                      <div className="mobile-text-xs text-gray-600 font-medium truncate max-w-40 md:max-w-none">
                        {match.league?.name ? translateLeagueName(match.league.name) : t('unknown_competition')}
                      </div>
                    </div>

                    {/* Teams and Score - Mobile responsive */}
                    <div className="flex items-center justify-between space-x-2">
                      {/* Home Team */}
                      <div className="flex items-center flex-1 min-w-0">
                        <span className="mobile-text-xs md:text-sm text-gray-800 font-medium truncate">
                          {translateTeamName(homeTeamInMatch.name)}
                        </span>
                      </div>

                      {/* Score */}
                      <div className="mx-2 md:mx-6 min-w-12 md:min-w-16 text-center touch-target">
                        {isScheduled ? (
                          <div className="mobile-text-xs md:text-sm font-medium text-gray-700">
                            {new Date(match.fixture.date).toLocaleTimeString(
                              dateLocale,
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                              },
                            )}
                          </div>
                        ) : (
                          <div className="mobile-text-sm md:text-lg font-bold text-gray-900">
                            {homeScoreInMatch} - {awayScoreInMatch}
                          </div>
                        )}
                      </div>

                      {/* Away Team */}
                      <div className="flex items-center justify-end flex-1 min-w-0">
                        <span className="mobile-text-xs md:text-sm text-gray-800 font-medium truncate">
                          {translateTeamName(awayTeamInMatch.name)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* See All Link - Mobile optimized */}
            {h2hData.length > 5 && (
              <div className="text-center mt-3 md:mt-4 mobile-p-3 bg-gray-50 ">
                <button className="mobile-text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center justify-center space-x-2 mx-auto transition-colors touch-target min-h-11">
                  <span>{t('h2h_see_all_matches_count').replace('{{count}}', String(h2hData.length))}</span>
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>
                <div className="mobile-text-xs text-gray-500 mt-1">
                  {t('h2h_showing_recent_meetings').replace('{{count}}', String(recentMatches.length))}
                </div>
              </div>
            )}

            {/* Historical Statistics Summary - Mobile responsive */}
            {hasFinishedMatches && (
              <div className="mt-3 md:mt-4 mobile-p-3 md:p-4 bg-gray-50 ">
                <h5 className="mobile-text-sm font-medium text-gray-800 mb-2">
                  {t('all_time_record')}
                </h5>
                <div className="grid grid-cols-3 gap-2 md:gap-4 text-center">
                  <div className="touch-target">
                    <div className="mobile-text-base md:text-lg font-bold text-blue-600">
                      {homeWins}
                    </div>
                    <div className="mobile-text-xs text-gray-600 truncate">
                      {(match?.teams?.home?.name ? translateTeamName(match.teams.home.name) : t('home_team')) + ' ' + t('h2h_wins')}
                    </div>
                  </div>
                  <div className="touch-target">
                    <div className="mobile-text-base md:text-lg font-bold text-gray-600">
                      {draws}
                    </div>
                    <div className="mobile-text-xs text-gray-600">{t('h2h_draws')}</div>
                  </div>
                  <div className="touch-target">
                    <div className="mobile-text-base md:text-lg font-bold text-red-600">
                      {awayWins}
                    </div>
                    <div className="mobile-text-xs text-gray-600 truncate">
                      {(match?.teams?.away?.name ? translateTeamName(match.teams.away.name) : t('away_team')) + ' ' + t('h2h_wins')}
                    </div>
                  </div>
                </div>
                <div className="text-center mt-2 mobile-text-xs text-gray-500">
                  {t('total_matches')}: {finishedMatches.length}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <TopTrendsCard
        homeTeamId={actualHomeTeamId}
        awayTeamId={actualAwayTeamId}
      />
    </>
  );
};

// Top Trends Card Component
const TopTrendsCard: React.FC<{ homeTeamId?: number; awayTeamId?: number }> = ({
  homeTeamId,
  awayTeamId,
}) => {
  const [homeStats, setHomeStats] = useState<any>(null);
  const [awayStats, setAwayStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!homeTeamId || !awayTeamId) return;

    const fetchTeamStats = async () => {
      setLoading(true);
      try {
        const [homeResponse, awayResponse] = await Promise.all([
          fetch(`/api/teams/${homeTeamId}/statistics`),
          fetch(`/api/teams/${awayTeamId}/statistics`),
        ]);

        if (homeResponse.ok && awayResponse.ok) {
          const homeData = await homeResponse.json();
          const awayData = await awayResponse.json();
          setHomeStats(homeData);
          setAwayStats(awayData);
        }
      } catch (error) {
        console.error("Error fetching team statistics:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchTeamStats();
  }, [homeTeamId, awayTeamId]);

  // Calculate trends from actual stats
  const calculateTrends = () => {
    if (!homeStats || !awayStats) return [];

    const homeGoalsPerGame = homeStats.fixtures?.played?.total
      ? (homeStats.goals?.for?.total / homeStats.fixtures.played.total).toFixed(
          1,
        )
      : "0.0";

    const awayGoalsPerGame = awayStats.fixtures?.played?.total
      ? (awayStats.goals?.for?.total / awayStats.fixtures.played.total).toFixed(
          1,
        )
      : "0.0";

    const homeCleanSheets = homeStats.fixtures?.played?.total
      ? Math.round(
          ((homeStats.clean_sheet?.total || 0) /
            homeStats.fixtures.played.total) *
            100,
        )
      : 0;

    const awayCleanSheets = awayStats.fixtures?.played?.total
      ? Math.round(
          ((awayStats.clean_sheet?.total || 0) /
            awayStats.fixtures.played.total) *
            100,
        )
      : 0;

    const homeBothTeamsScore = homeStats.fixtures?.played?.total
      ? Math.round(
          ((homeStats.fixtures.played.total -
            (homeStats.failed_to_score?.total || 0)) /
            homeStats.fixtures.played.total) *
            100,
        )
      : 0;

    const awayBothTeamsScore = awayStats.fixtures?.played?.total
      ? Math.round(
          ((awayStats.fixtures.played.total -
            (awayStats.failed_to_score?.total || 0)) /
            awayStats.fixtures.played.total) *
            100,
        )
      : 0;

    return [
      {
        label: "Goals per game",
        home: homeGoalsPerGame,
        away: awayGoalsPerGame,
      },
      {
        label: "Clean sheets",
        home: `${homeCleanSheets}%`,
        away: `${awayCleanSheets}%`,
      },
      {
        label: "Both teams score",
        home: `${homeBothTeamsScore}%`,
        away: `${awayBothTeamsScore}%`,
      },
      {
        label: "Wins",
        home: homeStats.fixtures?.wins?.total || 0,
        away: awayStats.fixtures?.wins?.total || 0,
      },
    ];
  };

  const { t } = useTranslation();
  const trends = calculateTrends().map((trend) => ({
    ...trend,
    label:
      trend.label === 'Goals per game' ? t('goals_per_game') :
      trend.label === 'Clean sheets' ? t('clean_sheets') :
      trend.label === 'Both teams score' ? t('both_teams_score') :
      trend.label === 'Wins' ? t('h2h_wins') : trend.label,
  }));

  if (loading) {
    return (
      <Card className="mt-4 mystats-container">
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('top_trends')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="text-center text-gray-500">
            <div className="text-sm">{t('loading_team_statistics')}</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!homeStats || !awayStats || trends.length === 0) {
    return (
      <Card className="mt-4 mystats-container">
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('top_trends')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="text-center text-gray-500">
            <div className="text-sm">{t('no_team_statistics_available')}</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mt-3 md:mt-4 mobile-card mystats-container">
      <CardHeader>
        <CardTitle className="mobile-text-sm font-medium">{t('top_trends')}</CardTitle>
      </CardHeader>
      <CardContent className="mobile-p-3 md:p-4">
        <div className="mobile-space-y-2 md:space-y-3">
          {trends.map((trend, index) => (
            <div key={index} className="flex items-center justify-between touch-target mobile-p-2  hover:bg-gray-50">
              <span className="mobile-text-xs text-gray-600 flex-1 pr-2">{trend.label}</span>
              <div className="flex items-center space-x-2 md:space-x-4 flex-shrink-0">
                <span className="mobile-text-xs font-medium text-blue-600 min-w-8 text-center">
                  {trend.home}
                </span>
                <span className="mobile-text-xs text-gray-400">{t('vs')}</span>
                <span className="mobile-text-xs font-medium text-red-600 min-w-8 text-center">
                  {trend.away}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default MyH2HNew;
