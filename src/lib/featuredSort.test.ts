import { buildSlides, classifyByStatus, pickTopLeagueIdsByCount } from './featuredSort';

function makeMatch(id: number, date: string, status: string, leagueId: number): any {
  return {
    fixture: { id, date, status: { short: status } },
    league: { id: leagueId, name: `L${leagueId}`, country: 'World' },
    teams: { home: { id: id * 10, name: 'H' }, away: { id: id * 10 + 1, name: 'A' } },
  };
}

export function runFeaturedSortTests() {
  const todayLive = [makeMatch(1, '2025-11-27', 'LIVE', 2), makeMatch(2, '2025-11-27', '1H', 3)];
  const todayEnded = [makeMatch(3, '2025-11-27', 'FT', 39), makeMatch(4, '2025-11-27', 'FT', 2)];
  const todayUpcoming = [makeMatch(5, '2025-11-27', 'NS', 3), makeMatch(6, '2025-11-27', 'NS', 39)];
  const tomorrow = [makeMatch(7, '2025-11-28', 'NS', 39)];
  const in2days = [makeMatch(8, '2025-11-29', 'NS', 3)];
  const in3days = [makeMatch(9, '2025-11-30', 'NS', 2)];
  const later = [makeMatch(10, '2025-12-01', 'NS', 39)];

  const slides = buildSlides([...todayLive], [...todayEnded], [...todayUpcoming], [...tomorrow], [...in2days], [...in3days], [...later]);
  console.assert(slides.length >= 6, 'Slides length should be >= 6');
  console.assert(slides[0].fixture.status.short !== 'NS', 'First slides should be live/ended');

  const top = pickTopLeagueIdsByCount([ ...todayLive, ...todayEnded, ...todayUpcoming ], [2,3]);
  console.assert(top.includes(2) && top.includes(3), 'Top leagues should include priority 2 and 3');

  const classified = classifyByStatus([makeMatch(11, '2025-11-27', 'LIVE', 2), makeMatch(12, '2025-11-27', 'FT', 3), makeMatch(13, '2025-11-27', 'NS', 39)]);
  console.assert(classified.live.length === 1 && classified.ended.length === 1 && classified.upcoming.length === 1, 'Status classification should split correctly');
}

