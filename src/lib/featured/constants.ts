export const POPULAR_TEAMS_DATA = [
  { id: 33, name: "Manchester United", country: "England" },
  { id: 40, name: "Liverpool", country: "England" },
  { id: 50, name: "Manchester City", country: "England" },
  { id: 42, name: "Arsenal", country: "England" },
  { id: 49, name: "Chelsea", country: "England" },
  { id: 541, name: "Real Madrid", country: "Spain" },
  { id: 529, name: "FC Barcelona", country: "Spain" },
  { id: 47, name: "Tottenham", country: "England" },
  { id: 157, name: "Bayern Munich", country: "Germany" },
  { id: 489, name: "AC Milan", country: "Italy" },
  { id: 492, name: "Inter", country: "Italy" },
  { id: 496, name: "Juventus", country: "Italy" },
  { id: 165, name: "Borussia Dortmund", country: "Germany" },
  { id: 168, name: "Bayer Leverkusen", country: "Germany" },
  { id: 81, name: "PSG", country: "France" },
  { id: 85, name: "Lyon", country: "France" },
  { id: 212, name: "Marseille", country: "France" },
  { id: 548, name: "Atletico Madrid", country: "Spain" },
  { id: 530, name: "Sevilla", country: "Spain" },
  { id: 532, name: "Valencia", country: "Spain" },
  { id: 533, name: "Villarreal", country: "Spain" },
  { id: 610, name: "Ajax", country: "Netherlands" },
  { id: 194, name: "PSV", country: "Netherlands" },
  { id: 120, name: "Feyenoord", country: "Netherlands" },
  { id: 211, name: "Porto", country: "Portugal" },
  { id: 212, name: "Benfica", country: "Portugal" },
  { id: 228, name: "Sporting CP", country: "Portugal" },
  { id: 502, name: "Napoli", country: "Italy" },
  { id: 500, name: "AS Roma", country: "Italy" },
  { id: 505, name: "Lazio", country: "Italy" },
  { id: 1859, name: "Bayern München II", country: "Germany" },
  { id: 1860, name: "Borussia Dortmund II", country: "Germany" },
  { id: 8572, name: "Jong PSV", country: "Netherlands" },
  { id: 8564, name: "Jong Ajax", country: "Netherlands" },
];

export const CHAMPIONS_LEAGUE_ELITE_TEAMS = [
  33, 40, 50, 42, 49, 541, 529, 548, 157, 165, 168, 489, 492, 496, 502, 81, 610, 194, 211, 212, 228,
];

export const POPULAR_TEAM_IDS = POPULAR_TEAMS_DATA.map((team) => team.id);
export const POPULAR_TEAM_NAMES = POPULAR_TEAMS_DATA.map((team) => team.name.toLowerCase());

export const POPULAR_TEAM_KEYWORDS = [
  "realmadrid",
  "barcelona",
  "manchestercity",
  "manchesterunited",
  "manchester",
  "bayernmunich",
  "bayern",
  "juventus",
  "psg",
  "paris saint-germain",
  "paris saint germain",
  "liverpool",
  "arsenal",
  "chelsea",
  "atleticomadrid",
  "atletico",
  "tottenham",
  "ac milan",
  "inter milan",
  "inter",
  "napoli",
  "roma",
  "as roma",
  "borussiadortmund",
  "borussia",
  "dortmund",
];

export const POPULAR_LEAGUES = [
  { id: 39, name: "Premier League", country: "England" },
  { id: 140, name: "La Liga", country: "Spain" },
  { id: 135, name: "Serie A", country: "Italy" },
  { id: 78, name: "Bundesliga", country: "Germany" },
  { id: 61, name: "Ligue 1", country: "France" },
  { id: 15, name: "FIFA Club World Cup", country: "World" },
  { id: 3, name: "UEFA Europa League", country: "Europe" },
  { id: 2, name: "UEFA Champions League", country: "Europe" },
];

export const FEATURED_MATCH_LEAGUE_IDS = [
  39, 140, 135, 78, 61, 2, 3, 5, 1, 4, 15, 38, 32, 850, 9, 16, 45, 550, 531,
];

export const EXPLICITLY_EXCLUDED_LEAGUE_IDS = [
  848, 169, 940, 85, 80, 84, 87, 86, 41, 772, 62, 931, 59, 60, 869, 180, 67, 68, 69,
];

export const PRIORITY_LEAGUE_IDS = [39, 3, 140, 78, 2, 15, 38, 32, 29, 850, 22, 45, 550, 531];
