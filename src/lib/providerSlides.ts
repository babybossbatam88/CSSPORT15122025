import type { FixtureMatch as FeaturedMatch } from "@/lib/featuredSort";

export const buildStrictSlidesFromProvider = (
  todayList: FeaturedMatch[],
  tomorrowList: FeaturedMatch[],
  in2List: FeaturedMatch[],
  in3List: FeaturedMatch[],
  backfillLists: FeaturedMatch[][] = [],
  classifyByStatusFn?: (list: FeaturedMatch[]) => {
    live: FeaturedMatch[];
    upcoming: FeaturedMatch[];
    ended: FeaturedMatch[];
  },
): FeaturedMatch[] => {
  const sortByDateAsc = (src: FeaturedMatch[]) =>
    [...src].sort(
      (a, b) => new Date(a.fixture.date).getTime() - new Date(b.fixture.date).getTime(),
    );
  const uniqById = (src: FeaturedMatch[]) => {
    const seen = new Set<number>();
    return src.filter((m) => {
      const id = m?.fixture?.id;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  };
  const classifier = classifyByStatusFn
    ? classifyByStatusFn
    : ((list: FeaturedMatch[]) => ({
        live: list.filter((m) =>
          ["LIVE", "LIV", "1H", "HT", "2H", "ET", "BT", "P", "INT"].includes(
            String(m.fixture?.status?.short || ""),
          ),
        ),
        ended: list.filter((m) =>
          ["FT", "AET", "PEN", "AWD", "WO"].includes(
            String(m.fixture?.status?.short || ""),
          ),
        ),
        upcoming: list.filter(
          (m) =>
            ![
              "LIVE",
              "LIV",
              "1H",
              "HT",
              "2H",
              "ET",
              "BT",
              "P",
              "INT",
              "FT",
              "AET",
              "PEN",
              "AWD",
              "WO",
            ].includes(String(m.fixture?.status?.short || "")),
        ),
      }));
  const { live: tLive, upcoming: tUpcoming, ended: tEnded } = classifier(todayList);
  const todayLive = sortByDateAsc(tLive).slice(0, 3);
  const todayUpcoming = sortByDateAsc(tUpcoming).slice(0, 3);
  const todayEnded = sortByDateAsc(tEnded).slice(0, 3);
  const { upcoming: tmUpcoming } = classifier(tomorrowList);
  const { upcoming: in2Upcoming } = classifier(in2List);
  const { upcoming: in3Upcoming } = classifier(in3List);
  const tomorrow2 = sortByDateAsc(tmUpcoming).slice(0, 2);
  // Build backfill queue from day-4 then day-5 upcoming
  const backfillUpcomingQueue = sortByDateAsc(
    backfillLists
      .flatMap((l) => classifier(l).upcoming)
      .filter((m) => !!m?.fixture?.id),
  );
  let backfillIndex = 0;
  const takeBackfill = (need: number) => {
    const items: FeaturedMatch[] = [];
    while (items.length < need && backfillIndex < backfillUpcomingQueue.length) {
      items.push(backfillUpcomingQueue[backfillIndex++]);
    }
    return items;
  };
  const in2Base = sortByDateAsc(in2Upcoming).slice(0, 2);
  const in2days2 =
    in2Base.length < 2 ? [...in2Base, ...takeBackfill(2 - in2Base.length)].slice(0, 2) : in2Base;
  const in3Base = sortByDateAsc(in3Upcoming).slice(0, 2);
  const in3days2 =
    in3Base.length < 2 ? [...in3Base, ...takeBackfill(2 - in3Base.length)].slice(0, 2) : in3Base;
  return uniqById([
    ...todayLive,
    ...todayUpcoming,
    ...todayEnded,
    ...tomorrow2,
    ...in2days2,
    ...in3days2,
  ]).slice(0, 15);
};
