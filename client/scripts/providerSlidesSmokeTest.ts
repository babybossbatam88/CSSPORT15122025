import { buildStrictSlidesFromProvider } from "@/lib/providerSlides";

type Status = { short: string; elapsed?: number };
type Team = { id: number; name: string };
type League = { id: number; name: string; country: string };
type Fixture = { id: number; date: string; status: Status };
type Match = {
  fixture: Fixture;
  league: League;
  teams: { home: Team; away: Team };
  goals?: { home?: number; away?: number };
};

const mk = (id: number, date: string, status: string): Match => ({
  fixture: { id, date, status: { short: status } },
  league: { id: 1, name: "Test League", country: "Testland" },
  teams: { home: { id: 10, name: "A" }, away: { id: 20, name: "B" } },
});

const today = [
  mk(1, new Date().toISOString(), "LIVE"),
  mk(2, new Date().toISOString(), "1H"),
  mk(3, new Date().toISOString(), "FT"),
  mk(4, new Date().toISOString(), "NS"),
  mk(5, new Date().toISOString(), "FT"),
  mk(6, new Date().toISOString(), "NS"),
];
const tomorrow = [
  mk(7, new Date(Date.now() + 24 * 3600 * 1000).toISOString(), "NS"),
  mk(8, new Date(Date.now() + 24 * 3600 * 1000).toISOString(), "NS"),
  mk(9, new Date(Date.now() + 24 * 3600 * 1000).toISOString(), "NS"),
];
const in2: Match[] = [];
const in3: Match[] = [];
const in4 = [
  mk(12, new Date(Date.now() + 4 * 24 * 3600 * 1000).toISOString(), "NS"),
  mk(13, new Date(Date.now() + 4 * 24 * 3600 * 1000).toISOString(), "NS"),
];
const in5 = [
  mk(14, new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(), "NS"),
  mk(15, new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(), "NS"),
];

const res = buildStrictSlidesFromProvider(today as any, tomorrow as any, in2 as any, in3 as any, [
  in4 as any,
  in5 as any,
]);
if (!(Array.isArray(res) && res.length <= 15 && res.length >= 12)) {
  throw new Error("providerSlidesSmokeTest failed");
}
console.log("providerSlidesSmokeTest ok:", res.length);
