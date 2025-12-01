export type TeamInfo = { id: number; name: string; logo?: string };
export type FixtureMatch = {
  fixture: { id: number; date: string; status: { short: string; long?: string; elapsed?: number } };
  league: { id: number; name: string; country: string; logo?: string; round?: string };
  teams: { home: TeamInfo; away: TeamInfo };
  goals?: { home: number | null; away: number | null };
};

const LIVE_STATUSES = ["LIVE", "LIV", "1H", "HT", "2H", "ET", "BT", "P", "INT"];
const ENDED_STATUSES = ["FT", "AET", "PEN", "AWD", "WO", "ABD", "CANC", "SUSP"];
const UPCOMING_STATUSES = ["NS", "TBD", "PST"];

const isLive = (m: FixtureMatch) => LIVE_STATUSES.includes(m.fixture.status.short);
const isEnded = (m: FixtureMatch) => ENDED_STATUSES.includes(m.fixture.status.short);
const isUpcoming = (m: FixtureMatch) => UPCOMING_STATUSES.includes(m.fixture.status.short);

export function pickTopLeagueIdsByCount(matches: FixtureMatch[], priority: number[] = []): number[] {
  const counts = new Map<number, number>();
  for (const m of matches) counts.set(m.league.id, (counts.get(m.league.id) || 0) + 1);
  const entries = Array.from(counts.entries());
  entries.sort((a, b) => {
    const ap = priority.indexOf(a[0]) >= 0 ? -1 : 0;
    const bp = priority.indexOf(b[0]) >= 0 ? -1 : 0;
    if (ap !== bp) return ap - bp;
    return b[1] - a[1];
  });
  return entries.slice(0, 3).map(([id]) => id);
}

export function buildSlides(
  todayLive: FixtureMatch[],
  todayEnded: FixtureMatch[],
  todayUpcoming: FixtureMatch[],
  tomorrow: FixtureMatch[],
  in2days: FixtureMatch[],
  in3days: FixtureMatch[],
  later: FixtureMatch[],
): FixtureMatch[] {
  const take = (src: FixtureMatch[], n: number) => src.splice(0, Math.max(0, Math.min(n, src.length)));
  const slides: FixtureMatch[] = [];
  slides.push(...take(todayLive, 3));
  slides.push(...take(todayEnded, 3));
  slides.push(...take(todayUpcoming, 3));
  slides.push(...take(tomorrow, 2));
  slides.push(...take(in2days, 2));
  slides.push(...take(in3days, 2));
  slides.push(...later);

  return slides;
}

export function classifyByStatus(matches: FixtureMatch[]): { live: FixtureMatch[]; ended: FixtureMatch[]; upcoming: FixtureMatch[] } {
  const live: FixtureMatch[] = [];
  const ended: FixtureMatch[] = [];
  const upcoming: FixtureMatch[] = [];
  for (const m of matches) {
    if (isLive(m)) live.push(m);
    else if (isEnded(m)) ended.push(m);
    else if (isUpcoming(m)) upcoming.push(m);
  }
  return { live, ended, upcoming };
}
