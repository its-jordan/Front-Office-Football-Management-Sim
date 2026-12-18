import type { ProspectAttributes } from "./draft-model";

export type StatPhase = "regular" | "playoffs";

export const STAT_KEYS = [
  "passCompletions",
  "passAttempts",
  "passYards",
  "passTouchdowns",
  "interceptionsThrown",
  "sacksTaken",
  "rushAttempts",
  "rushYards",
  "rushTouchdowns",
  "targets",
  "receptions",
  "receivingYards",
  "receivingTouchdowns",
  "fumbles",
  "fumblesLost",
  "passingTwoPointConversions",
  "rushingTwoPointConversions",
  "receivingTwoPointConversions",
  "offensiveFumbleRecoveryTouchdowns",
  "tackles",
  "soloTackles",
  "assistedTackles",
  "tacklesForLoss",
  "defensiveSacks",
  "interceptions",
  "passDeflections",
  "forcedFumbles",
  "fumbleRecoveries",
  "defensiveTouchdowns",
  "safeties",
  "blockedKicks",
  "fieldGoalsMade",
  "fieldGoalsMade0To39",
  "fieldGoalsMade40To49",
  "fieldGoalsMade50Plus",
  "fieldGoalsAttempted",
  "longestFieldGoal",
  "extraPointsMade",
  "extraPointsAttempted",
  "punts",
  "puntYards",
  "puntsInside20",
  "puntTouchbacks",
  "longestPunt",
  "kickReturns",
  "kickReturnYards",
  "kickReturnTouchdowns",
  "puntReturns",
  "puntReturnYards",
  "puntReturnTouchdowns",
  "fantasyPoints",
] as const;

export type StatKey = (typeof STAT_KEYS)[number];
export type StatLine = Partial<Record<StatKey, number>>;

export type TeamStatTotals = {
  pointsFor: number;
  pointsAgainst: number;
  passingYards: number;
  rushingYards: number;
  totalYards: number;
  turnovers: number;
  sacks: number;
  firstDowns: number;
};

export type StatTeam = {
  id: string;
  name: string;
  conference: string;
  division: string;
  wins: number;
  losses: number;
  ties: number;
  headCoachName: string;
};

export type StatPlayer = {
  id: string;
  name: string;
  position: string;
  overall?: number;
  depthRole?: "starter" | "backup";
  depthChartOrder?: number;
  attributes?: Partial<ProspectAttributes>;
};

export type PlayerSeasonStat = {
  playerId: string;
  playerName: string;
  position: string;
  teamId: string;
  teamName: string;
  season: number;
  phase: StatPhase;
  games: number;
  stats: StatLine;
  bestGame: StatLine;
};

export type PlayerGameStat = {
  id: string;
  playerId: string;
  playerName: string;
  position: string;
  teamId: string;
  teamName: string;
  opponentId: string;
  season: number;
  week: number;
  phase: StatPhase;
  stats: StatLine;
};

export type TeamSeasonRecord = {
  teamId: string;
  teamName: string;
  conference: string;
  division: string;
  season: number;
  regular: { wins: number; losses: number; ties: number; games: number; stats: TeamStatTotals };
  playoffs: { wins: number; losses: number; ties: number; games: number; stats: TeamStatTotals };
  playoffAppearance: boolean;
  champion: boolean;
};

export type TeamGameStat = {
  id: string;
  teamId: string;
  teamName: string;
  opponentId: string;
  opponentName: string;
  season: number;
  week: number;
  phase: StatPhase;
  stats: TeamStatTotals;
  fantasyPoints?: number;
};

export type CoachSeasonRecord = {
  coachId: string;
  coachName: string;
  teamId: string;
  teamName: string;
  season: number;
  regularWins: number;
  regularLosses: number;
  regularTies: number;
  playoffWins: number;
  playoffLosses: number;
  playoffAppearances: number;
  championships: number;
};

export type LeagueStats = {
  version: 1;
  currentSeason: number;
  playerSeasons: PlayerSeasonStat[];
  playerGames: PlayerGameStat[];
  teamSeasons: TeamSeasonRecord[];
  teamGames: TeamGameStat[];
  coachSeasons: CoachSeasonRecord[];
};

export type GameInput = {
  homeTeam: StatTeam;
  awayTeam: StatTeam;
  homeRoster: StatPlayer[];
  awayRoster: StatPlayer[];
  season: number;
  week: number;
  phase: StatPhase;
  homeScore: number;
  awayScore: number;
  gameDurationMultiplier?: number;
};

export type StatMetric =
  | "games"
  | "passCompletions"
  | "passAttempts"
  | "completionPct"
  | "passYards"
  | "passingYards"
  | "rushingYards"
  | "firstDowns"
  | "passTouchdowns"
  | "interceptionsThrown"
  | "sacksTaken"
  | "passerRating"
  | "rushAttempts"
  | "rushYards"
  | "rushAverage"
  | "rushTouchdowns"
  | "targets"
  | "receptions"
  | "receivingYards"
  | "receivingAverage"
  | "receivingTouchdowns"
  | "fumbles"
  | "fumblesLost"
  | "tackles"
  | "soloTackles"
  | "assistedTackles"
  | "defensiveSacks"
  | "tacklesForLoss"
  | "interceptions"
  | "passDeflections"
  | "forcedFumbles"
  | "fumbleRecoveries"
  | "defensiveTouchdowns"
  | "fieldGoalsMade"
  | "fieldGoalsAttempted"
  | "fieldGoalPct"
  | "longestFieldGoal"
  | "extraPointsMade"
  | "extraPointsAttempted"
  | "punts"
  | "puntYards"
  | "puntAverage"
  | "puntsInside20"
  | "puntTouchbacks"
  | "longestPunt"
  | "kickReturns"
  | "kickReturnYards"
  | "kickReturnAverage"
  | "kickReturnTouchdowns"
  | "puntReturns"
  | "puntReturnYards"
  | "puntReturnTouchdowns"
  | "totalYards"
  | "pointsFor"
  | "pointsAgainst"
  | "turnovers"
  | "sacks"
  | "wins"
  | "losses"
  | "championships"
  | "playoffAppearances"
  | "fantasyPoints";

export type StatColumn = { key: StatMetric; label: string };

export const STAT_GROUPS: Record<string, { label: string; positions?: string[]; columns: StatColumn[] }> = {
  all: {
    label: "All players",
    columns: [
      { key: "games", label: "G" },
      { key: "passYards", label: "PASS YDS" },
      { key: "rushYards", label: "RUSH YDS" },
      { key: "receivingYards", label: "REC YDS" },
      { key: "tackles", label: "TACKLES" },
      { key: "defensiveSacks", label: "SACKS" },
      { key: "interceptions", label: "INT" },
      { key: "fumbles", label: "FUMBLES" },
      { key: "fieldGoalsMade", label: "FG" },
    ],
  },
  passing: {
    label: "Passing",
    positions: ["QB"],
    columns: [
      { key: "games", label: "G" },
      { key: "passCompletions", label: "CMP" },
      { key: "passAttempts", label: "ATT" },
      { key: "completionPct", label: "CMP%" },
      { key: "passYards", label: "PASS YDS" },
      { key: "passTouchdowns", label: "PASS TDs" },
      { key: "interceptionsThrown", label: "INT THROWN" },
      { key: "sacksTaken", label: "SACKS TAKEN" },
      { key: "fumbles", label: "FUM" },
      { key: "passerRating", label: "RTG" },
    ],
  },
  rushing: {
    label: "Rushing",
    positions: ["QB", "RB"],
    columns: [
      { key: "games", label: "G" },
      { key: "rushAttempts", label: "ATT" },
      { key: "rushYards", label: "RUSH YDS" },
      { key: "rushAverage", label: "YDS/ATT" },
      { key: "rushTouchdowns", label: "RUSH TDs" },
      { key: "fumbles", label: "FUM" },
      { key: "fumblesLost", label: "LOST" },
    ],
  },
  receiving: {
    label: "Receiving",
    positions: ["RB", "WR", "TE"],
    columns: [
      { key: "games", label: "G" },
      { key: "targets", label: "TGT" },
      { key: "receptions", label: "REC" },
      { key: "receivingYards", label: "REC YDS" },
      { key: "receivingAverage", label: "YDS/REC" },
      { key: "receivingTouchdowns", label: "REC TDs" },
      { key: "fumbles", label: "FUM" },
      { key: "fumblesLost", label: "LOST" },
    ],
  },
  defense: {
    label: "Defense",
    positions: ["DE", "DT", "LB", "CB", "S"],
    columns: [
      { key: "games", label: "G" },
      { key: "tackles", label: "TOT TKL" },
      { key: "soloTackles", label: "SOLO TKL" },
      { key: "assistedTackles", label: "AST TKL" },
      { key: "defensiveSacks", label: "SACKS" },
      { key: "tacklesForLoss", label: "TFL" },
      { key: "interceptions", label: "INT" },
      { key: "passDeflections", label: "PD" },
      { key: "forcedFumbles", label: "FF" },
      { key: "fumbleRecoveries", label: "FR" },
      { key: "defensiveTouchdowns", label: "DEF TDs" },
    ],
  },
  kicking: {
    label: "Kicking",
    positions: ["K"],
    columns: [
      { key: "games", label: "G" },
      { key: "fieldGoalsMade", label: "FGM" },
      { key: "fieldGoalsAttempted", label: "FGA" },
      { key: "fieldGoalPct", label: "FG%" },
      { key: "longestFieldGoal", label: "LONG" },
      { key: "extraPointsMade", label: "XPM" },
      { key: "extraPointsAttempted", label: "XPA" },
    ],
  },
  fantasy: {
    label: "Fantasy",
    columns: [
      { key: "games", label: "G" },
      { key: "fantasyPoints", label: "FPTS" },
    ],
  },
  punting: {
    label: "Punting",
    positions: ["P"],
    columns: [
      { key: "games", label: "G" },
      { key: "punts", label: "PUNTS" },
      { key: "puntYards", label: "YDS" },
      { key: "puntAverage", label: "AVG" },
      { key: "puntsInside20", label: "IN 20" },
      { key: "puntTouchbacks", label: "TB" },
      { key: "longestPunt", label: "LONG" },
    ],
  },
  returns: {
    label: "Returns",
    positions: ["RB", "WR", "CB", "S"],
    columns: [
      { key: "games", label: "G" },
      { key: "kickReturns", label: "KR" },
      { key: "kickReturnYards", label: "KR YDS" },
      { key: "kickReturnAverage", label: "KR AVG" },
      { key: "kickReturnTouchdowns", label: "KR TD" },
      { key: "puntReturns", label: "PR" },
      { key: "puntReturnYards", label: "PR YDS" },
      { key: "puntReturnTouchdowns", label: "PR TD" },
    ],
  },
};

const HISTORY_SEASONS = 3;
const DEFAULT_BYE_WEEKS = [6, 12];

function hash(value: string) {
  return [...value].reduce((result, character) => (result * 31 + character.charCodeAt(0)) >>> 0, 7);
}

function roll(seed: number, maximum: number) {
  if (maximum <= 0) return 0;
  let value = seed >>> 0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return (value >>> 0) % maximum;
}

function newLine(): StatLine {
  return {};
}

function put(line: StatLine, key: StatKey, value: number) {
  const rounded =
    key === "fantasyPoints"
      ? Math.round(value * 100) / 100
      : key === "defensiveSacks"
        ? Math.round(value * 2) / 2
        : Math.round(value);
  if (rounded) line[key] = rounded;
}

export function normalizeStatLine(line: StatLine): StatLine {
  const normalized = newLine();
  for (const key of STAT_KEYS) {
    const value = line[key];
    if (value !== undefined) put(normalized, key, value);
  }
  return normalized;
}

function eventCount(trials: number, probability: number, seed: number) {
  const wholeTrials = Math.floor(Math.max(0, trials));
  const partialTrial = Math.max(0, trials - wholeTrials);
  let count = 0;
  for (let trial = 0; trial < wholeTrials; trial += 1) {
    if (roll(seed + trial * 31, 1000) < probability * 1000) count += 1;
  }
  if (partialTrial && roll(seed + wholeTrials * 31, 1000) < probability * partialTrial * 1000) {
    count += partialTrial;
  }
  return count;
}

function statPosition(position: string) {
  return ({
    FS: "S",
    SS: "S",
    OLB: "LB",
    ILB: "LB",
    MLB: "LB",
    NT: "DT",
  } as Record<string, string>)[position] ?? position;
}

function playerUsageFactor(player: StatPlayer, roster: StatPlayer[]) {
  const position = statPosition(player.position);
  const peers = roster
    .filter((entry) => statPosition(entry.position) === position)
    .sort((first, second) => {
      if (first.depthChartOrder !== undefined || second.depthChartOrder !== undefined) {
        const orderDifference =
          (first.depthChartOrder ?? Number.MAX_SAFE_INTEGER) -
          (second.depthChartOrder ?? Number.MAX_SAFE_INTEGER);
        if (orderDifference !== 0) return orderDifference;
      }
      if (first.depthRole !== second.depthRole) {
        return first.depthRole === "starter" ? -1 : 1;
      }
      return (second.overall ?? 70) - (first.overall ?? 70);
    });
  const rank = Math.max(0, peers.findIndex((entry) => entry.id === player.id));
  const shares: Record<string, number[]> = {
    QB: [1, 0.035, 0.005],
    RB: [0.65, 0.22, 0.07, 0.02],
    WR: [0.62, 0.42, 0.28, 0.1, 0.03],
    TE: [0.8, 0.18, 0.04],
    DE: [0.82, 0.64, 0.22, 0.06],
    DT: [0.75, 0.6, 0.18, 0.05],
    LB: [0.8, 0.66, 0.48, 0.16, 0.05],
    CB: [0.78, 0.58, 0.16, 0.04],
    S: [0.78, 0.58, 0.16, 0.04],
    K: [1, 0.05],
    P: [1, 0.05],
  };
  const positionShares = shares[position];
  if (!positionShares) return 1;
  return positionShares[rank] ?? positionShares[positionShares.length - 1] * 0.5 ** (rank - positionShares.length + 1);
}

function playerTalentFactor(player: StatPlayer) {
  return Math.max(0.8, Math.min(1.13, 0.85 + ((player.overall ?? 70) - 60) * 0.007));
}

function playerSeasonFactor(player: StatPlayer, season: number, phase: StatPhase) {
  const careerFactor = 0.94 + roll(hash(`${player.id}-career-form`), 13) / 100;
  const seasonSeed = hash(`${player.id}-${season}-${phase}-form`);
  const yearlyForm = 0.9 + roll(seasonSeed, 21) / 100;
  const multiSeasonTrend =
    0.96 +
    roll(hash(`${player.id}-${Math.floor(season / 3)}-three-year-trend`), 9) /
      100;
  const slump = roll(hash(`${player.id}-${season}-slump`), 100) < 4 ? 0.8 : 1;
  const breakoutMultipliers: Record<string, number> = {
    QB: 1.5,
    RB: 2.2,
    WR: 1.9,
    TE: 1.75,
    DE: 1.45,
    DT: 1.45,
    LB: 1.45,
    CB: 1.5,
    S: 1.5,
    K: 1.6,
    P: 1.3,
  };
  const position = statPosition(player.position);
  const breakoutFrequency =
    ["DE", "DT", "LB", "CB", "S"].includes(position) ? 500 : 100;
  const breakout =
    roll(hash(`${player.id}-${season}-breakout`), breakoutFrequency) === 0
      ? (breakoutMultipliers[position] ?? 1.3)
      : 1;
  return careerFactor * yearlyForm * multiSeasonTrend * slump * breakout;
}

function teamSeasonFactor(teamId: string, season: number, phase: StatPhase) {
  return 0.95 + roll(hash(`${teamId}-${season}-${phase}-form`), 11) / 100;
}

function leagueSeasonFactor(season: number, phase: StatPhase) {
  return 0.96 + roll(hash(`${season}-${phase}-league-form`), 9) / 100;
}

function scaleStatLine(line: StatLine, factor: number): StatLine {
  const scaled = Object.fromEntries(
    Object.entries(line).map(([key, value]) => [
      key,
      key === "longestFieldGoal" || key === "longestPunt"
        ? Math.round(value ?? 0)
        : key === "defensiveSacks"
          ? Math.round((value ?? 0) * factor * 2) / 2
          : Math.round((value ?? 0) * factor),
    ]),
  ) as StatLine;
  reconcileFieldGoalBuckets(scaled, line);
  return scaled;
}

function scaleGameStatLine(line: StatLine, factor: number): StatLine {
  const scaled = Object.fromEntries(
    Object.entries(line).map(([key, value]) => [
      key,
      key === "longestFieldGoal" || key === "longestPunt"
        ? Math.round(value ?? 0)
        : key === "defensiveSacks"
          ? Math.round((value ?? 0) * factor * 2) / 2
          : Math.round((value ?? 0) * factor),
    ]),
  ) as StatLine;
  reconcileFieldGoalBuckets(scaled, line);
  return scaled;
}

function reconcileFieldGoalBuckets(scaled: StatLine, source: StatLine) {
  const made = scaled.fieldGoalsMade ?? 0;
  const short = source.fieldGoalsMade0To39 ?? 0;
  const medium = source.fieldGoalsMade40To49 ?? 0;
  const long = source.fieldGoalsMade50Plus ?? 0;
  const sourceTotal = short + medium + long;
  if (!made || !sourceTotal) return;

  const scaledShort = Math.min(made, Math.round((made * short) / sourceTotal));
  const scaledMedium = Math.min(
    made - scaledShort,
    Math.round((made * medium) / sourceTotal),
  );
  put(scaled, "fieldGoalsMade0To39", scaledShort);
  put(scaled, "fieldGoalsMade40To49", scaledMedium);
  put(scaled, "fieldGoalsMade50Plus", made - scaledShort - scaledMedium);
}

function putOffensiveFumbles(line: StatLine, seed: number, frequency: number, games: number) {
  const fumbles = eventCount(games, 1 / frequency, seed);
  put(line, "fumbles", fumbles);
  put(line, "fumblesLost", eventCount(fumbles, 0.5, seed + 1));
}

type AttributeWeights = Partial<Record<keyof ProspectAttributes, number>>;

function attributeScore(
  attributes: StatPlayer["attributes"],
  weights: AttributeWeights,
) {
  const entries = Object.entries(weights) as [
    keyof ProspectAttributes,
    number,
  ][];
  const totalWeight = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (!totalWeight) return 70;
  return entries.reduce(
    (sum, [attribute, weight]) =>
      sum + (attributes?.[attribute] ?? 70) * weight,
    0,
  ) / totalWeight;
}

function attributeMultiplier(
  attributes: StatPlayer["attributes"],
  weights: AttributeWeights,
  spread = 0.15,
) {
  const normalizedScore = (attributeScore(attributes, weights) - 70) / 30;
  const limit = Math.abs(spread);
  return Math.max(
    1 - limit,
    Math.min(1 + limit, 1 + normalizedScore * spread),
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function roundFantasyPoints(points: number) {
  return Math.round(points * 100) / 100;
}

export type FantasyBreakdownLine = {
  label: string;
  detail: string;
  points: number;
};

const DEFENSIVE_FANTASY_POSITIONS = new Set([
  "DE",
  "DT",
  "DL",
  "NT",
  "EDGE",
  "LB",
  "OLB",
  "ILB",
  "MLB",
  "CB",
  "DB",
  "S",
  "FS",
  "SS",
]);

export function isDefensiveFantasyPosition(position: string) {
  return DEFENSIVE_FANTASY_POSITIONS.has(position.toUpperCase());
}

export function getPlayerFantasyBreakdown(
  stats: StatLine,
  position: string,
): FantasyBreakdownLine[] {
  const normalizedPosition = position.toUpperCase();
  if (isDefensiveFantasyPosition(position) || normalizedPosition === "P") {
    return [];
  }
  const stat = (key: StatKey) => stats[key] ?? 0;
  const lines: FantasyBreakdownLine[] = [];
  const addCountedStat = (
    label: string,
    count: number,
    pointsEach: number,
    statName: string,
  ) => {
    if (!count) return;
    lines.push({
      label,
      detail: `${count} × ${pointsEach > 0 ? "+" : ""}${pointsEach} points per ${statName}`,
      points: roundFantasyPoints(count * pointsEach),
    });
  };
  const addYardage = (
    label: string,
    yards: number,
    yardsPerPoint: number,
  ) => {
    if (!yards) return;
    const points = roundFantasyPoints(yards / yardsPerPoint);
    lines.push({
      label,
      detail: `${yards} yards ÷ ${yardsPerPoint}`,
      points,
    });
  };

  addCountedStat("Passing touchdowns", stat("passTouchdowns"), 4, "TD");
  addYardage("Passing yards", stat("passYards"), 25);
  addCountedStat(
    "Passing 2-point conversions",
    stat("passingTwoPointConversions"),
    2,
    "conversion",
  );
  addCountedStat("Interceptions thrown", stat("interceptionsThrown"), -2, "INT");
  addCountedStat("Rushing touchdowns", stat("rushTouchdowns"), 6, "TD");
  addYardage("Rushing yards", stat("rushYards"), 10);
  addCountedStat(
    "Rushing 2-point conversions",
    stat("rushingTwoPointConversions"),
    2,
    "conversion",
  );
  addCountedStat("Receptions (PPR)", stat("receptions"), 1, "reception");
  addCountedStat("Receiving touchdowns", stat("receivingTouchdowns"), 6, "TD");
  addYardage("Receiving yards", stat("receivingYards"), 10);
  addCountedStat(
    "Receiving 2-point conversions",
    stat("receivingTwoPointConversions"),
    2,
    "conversion",
  );
  addCountedStat("Fumbles lost", stat("fumblesLost"), -2, "fumble");
  addCountedStat(
    "Offensive fumble recovery touchdowns",
    stat("offensiveFumbleRecoveryTouchdowns"),
    6,
    "TD",
  );
  addCountedStat(
    "Return touchdowns",
    stat("kickReturnTouchdowns") + stat("puntReturnTouchdowns"),
    6,
    "TD",
  );
  if (normalizedPosition === "K") {
    addCountedStat(
      "Field goals made (0–39 yards)",
      stat("fieldGoalsMade0To39"),
      3,
      "FG",
    );
    addCountedStat(
      "Field goals made (40–49 yards)",
      stat("fieldGoalsMade40To49"),
      4,
      "FG",
    );
    addCountedStat(
      "Field goals made (50+ yards)",
      stat("fieldGoalsMade50Plus"),
      5,
      "FG",
    );
    addCountedStat("Extra points made", stat("extraPointsMade"), 1, "PAT");
    const missedExtraPoints = Math.max(
      0,
      stat("extraPointsAttempted") - stat("extraPointsMade"),
    );
    addCountedStat("Extra points missed", missedExtraPoints, -1, "PAT");
  }
  return lines;
}

export function calculatePlayerFantasyPoints(
  stats: StatLine,
  position: string,
) {
  return roundFantasyPoints(
    getPlayerFantasyBreakdown(stats, position).reduce(
      (total, line) => total + line.points,
      0,
    ),
  );
}

export function getTeamDefenseFantasyBreakdown(
  players: PlayerGameStat[],
  pointsAllowed: number,
): FantasyBreakdownLine[] {
  const sum = (key: StatKey) =>
    players.reduce((total, player) => total + (player.stats[key] ?? 0), 0);
  const lines: FantasyBreakdownLine[] = [];
  const addCountedStat = (
    label: string,
    count: number,
    pointsEach: number,
    statName: string,
  ) => {
    if (!count) return;
    lines.push({
      label,
      detail: `${count} × +${pointsEach} points per ${statName}`,
      points: roundFantasyPoints(count * pointsEach),
    });
  };

  addCountedStat("Sacks", sum("defensiveSacks"), 1, "sack");
  addCountedStat("Safeties", sum("safeties"), 2, "safety");
  addCountedStat("Blocked kicks", sum("blockedKicks"), 2, "block");
  addCountedStat("Interceptions", sum("interceptions"), 2, "INT");
  addCountedStat("Fumble recoveries", sum("fumbleRecoveries"), 2, "recovery");
  addCountedStat(
    "Defensive / return touchdowns",
    sum("defensiveTouchdowns") +
      sum("kickReturnTouchdowns") +
      sum("puntReturnTouchdowns"),
    6,
    "TD",
  );

  let pointsAllowedScore = -5;
  let pointsAllowedBracket = "46+";
  if (pointsAllowed === 0) {
    pointsAllowedScore = 10;
    pointsAllowedBracket = "shutout";
  } else if (pointsAllowed <= 6) {
    pointsAllowedScore = 4;
    pointsAllowedBracket = "1–6";
  } else if (pointsAllowed <= 13) {
    pointsAllowedScore = 3;
    pointsAllowedBracket = "7–13";
  } else if (pointsAllowed <= 17) {
    pointsAllowedScore = 1;
    pointsAllowedBracket = "14–17";
  } else if (pointsAllowed <= 27) {
    pointsAllowedScore = 0;
    pointsAllowedBracket = "18–27";
  } else if (pointsAllowed <= 34) {
    pointsAllowedScore = -1;
    pointsAllowedBracket = "28–34";
  } else if (pointsAllowed <= 45) {
    pointsAllowedScore = -3;
    pointsAllowedBracket = "35–45";
  }
  lines.push({
    label: "Points allowed",
    detail: `${pointsAllowed} points allowed · ${pointsAllowedBracket} bracket`,
    points: pointsAllowedScore,
  });
  return lines;
}

export function calculateTeamDefenseFantasyPoints(
  players: PlayerGameStat[],
  pointsAllowed: number,
) {
  return roundFantasyPoints(
    getTeamDefenseFantasyBreakdown(players, pointsAllowed).reduce(
      (total, line) => total + line.points,
      0,
    ),
  );
}

export function addStatLines(...lines: StatLine[]): StatLine {
  const result = newLine();
  for (const key of STAT_KEYS) {
    const total = lines.reduce((sum, line) => sum + (line[key] ?? 0), 0);
    if (total) put(result, key, total);
  }
  return result;
}

export function readStatMetric(line: StatLine, games: number, key: StatMetric): number {
  const number = (stat: StatKey) => line[stat] ?? 0;
  const ratio = (value: number, attempts: number) => attempts ? value / attempts : 0;

  switch (key) {
    case "games": return games;
    case "completionPct": return ratio(number("passCompletions"), number("passAttempts")) * 100;
    case "passerRating": {
      const attempts = number("passAttempts");
      if (!attempts) return 0;
      const completion = Math.max(0, Math.min(2.375, ((number("passCompletions") / attempts) - 0.3) * 5));
      const yards = Math.max(0, Math.min(2.375, ((number("passYards") / attempts) - 3) * 0.25));
      const touchdowns = Math.max(0, Math.min(2.375, (number("passTouchdowns") / attempts) * 20));
      const interceptions = Math.max(0, Math.min(2.375, 2.375 - (number("interceptionsThrown") / attempts) * 25));
      return ((completion + yards + touchdowns + interceptions) / 6) * 100;
    }
    case "rushAverage": return ratio(number("rushYards"), number("rushAttempts"));
    case "receivingAverage": return ratio(number("receivingYards"), number("receptions"));
    case "fieldGoalPct": return ratio(number("fieldGoalsMade"), number("fieldGoalsAttempted")) * 100;
    case "puntAverage": return ratio(number("puntYards"), number("punts"));
    case "kickReturnAverage": return ratio(number("kickReturnYards"), number("kickReturns"));
    case "totalYards": return number("passYards") + number("rushYards");
    case "passingYards": return number("passYards");
    case "rushingYards": return number("rushYards");
    case "firstDowns": return 0;
    default: return line[key as StatKey] ?? 0;
  }
}

function generatedLine(
  position: string,
  games: number,
  seed: number,
  attributes?: StatPlayer["attributes"],
): StatLine {
  const line = newLine();
  const n = Math.max(0, games);
  const generatedPosition = statPosition(position);

  if (generatedPosition === "QB") {
    const attempts = n * (26 + roll(seed, 8));
    const accuracy = attributes?.throwAccuracy ?? 70;
    const awareness = attributes?.awareness ?? 70;
    const completions = Math.round(
      attempts *
        clamp(
          0.61 +
            roll(seed + 13, 11) / 100 +
            (accuracy - 70) * 0.001 +
            (awareness - 70) * 0.0003,
          0.5,
          0.79,
        ),
    );
    put(line, "passAttempts", attempts);
    put(line, "passCompletions", completions);
    put(
      line,
      "passYards",
      completions *
        clamp(
          9.5 +
            roll(seed + 5, 20) / 10 +
            ((attributes?.throwPower ?? 70) - 70) * 0.025 +
            ((attributes?.vision ?? 70) - 70) * 0.008,
          8.5,
          13,
        ),
    );
    const touchdownRate = clamp(
      0.038 +
        roll(seed + 27, 15) / 1000 +
        (accuracy - 70) * 0.00012 +
        ((attributes?.playAction ?? 70) - 70) * 0.00008,
      0.02,
      0.07,
    );
    put(line, "passTouchdowns", eventCount(attempts, touchdownRate, seed + 27));
    const interceptionRate = clamp(
      0.2 +
        roll(seed + 43, 41) / 100 -
        (awareness - 70) * 0.001 -
        (accuracy - 70) * 0.0004,
      0.12,
      0.65,
    );
    put(line, "interceptionsThrown", eventCount(n, interceptionRate, seed + 42));
    put(
      line,
      "sacksTaken",
      n *
        (1 + roll(seed + 17, 3)) *
        attributeMultiplier(
          attributes,
          { awareness: 0.65, throwOnRun: 0.35 },
          -0.16,
        ),
    );
    const mobility = Math.max(
      0,
      Math.min(
        1,
        ((attributes?.speed ?? 70) * 0.55 +
          (attributes?.changeOfDirection ?? 70) * 0.3 +
          (attributes?.ballHandling ?? 70) * 0.15 -
          70) /
          25,
      ),
    );
    const rushAttempts =
      n * (1 + roll(seed + 7, 4) + Math.round(mobility * 3));
    put(line, "rushAttempts", rushAttempts);
    put(
      line,
      "rushYards",
      rushAttempts * (2.5 + roll(seed + 8, 26) / 10 + mobility * 1.1),
    );
    put(line, "rushTouchdowns", eventCount(n, 0.1 + mobility * 0.12, seed + 12));
    putOffensiveFumbles(
      line,
      seed + 34,
      10 * attributeMultiplier(attributes, { ballHandling: 1 }, 0.22),
      n,
    );
  } else if (generatedPosition === "RB") {
    const carryOpportunity = attributeMultiplier(
      attributes,
      { vision: 0.45, awareness: 0.25, strength: 0.3 },
      0.1,
    );
    const rushingEfficiency = attributeMultiplier(
      attributes,
      { speed: 0.35, changeOfDirection: 0.25, vision: 0.25, strength: 0.15 },
      0.16,
    );
    const attempts = n * (12 + roll(seed, 11)) * carryOpportunity;
    const receptions =
      n *
      (1 + roll(seed + 4, 5)) *
      attributeMultiplier(
        attributes,
        { catching: 0.55, routeRunning: 0.3, awareness: 0.15 },
        0.12,
      );
    put(line, "rushAttempts", attempts);
    put(
      line,
      "rushYards",
      attempts * (3.8 + roll(seed + 3, 16) / 10) * rushingEfficiency,
    );
    const rushingTouchdownRate = Math.max(
      0,
      Math.min(
        1,
        (n ? attempts / n : 0) *
          0.055 *
          attributeMultiplier(
            attributes,
            { strength: 0.35, vision: 0.4, awareness: 0.25 },
            0.16,
          ),
      ),
    );
    put(line, "rushTouchdowns", eventCount(n, rushingTouchdownRate, seed + 8));
    put(line, "targets", Math.round(receptions * 1.55));
    put(line, "receptions", receptions);
    put(
      line,
      "receivingYards",
      receptions *
        (6 + roll(seed + 6, 8)) *
        attributeMultiplier(
          attributes,
          { catching: 0.55, speed: 0.3, routeRunning: 0.15 },
          0.12,
        ),
    );
    put(line, "receivingTouchdowns", eventCount(n, 0.12, seed + 9));
    const kickReturns = eventCount(
      n,
      0.12 *
        attributeMultiplier(
          attributes,
          { speed: 0.5, changeOfDirection: 0.3, ballHandling: 0.2 },
          0.15,
        ),
      seed + 21,
    );
    put(line, "kickReturns", kickReturns);
    put(
      line,
      "kickReturnYards",
      kickReturns *
        (18 + roll(seed + 23, 12)) *
        attributeMultiplier(
          attributes,
          { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
          0.15,
        ),
    );
    put(
      line,
      "kickReturnTouchdowns",
      eventCount(
        kickReturns,
        0.01 *
          attributeMultiplier(
            attributes,
            { speed: 0.5, changeOfDirection: 0.3, ballHandling: 0.2 },
            0.18,
          ),
        seed + 24,
      ),
    );
    const puntReturns = eventCount(
      n,
      0.08 *
        attributeMultiplier(
          attributes,
          { speed: 0.5, changeOfDirection: 0.3, ballHandling: 0.2 },
          0.15,
        ),
      seed + 25,
    );
    put(line, "puntReturns", puntReturns);
    put(
      line,
      "puntReturnYards",
      puntReturns *
        (7 + roll(seed + 27, 9)) *
        attributeMultiplier(
          attributes,
          { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
          0.15,
        ),
    );
    put(
      line,
      "puntReturnTouchdowns",
      eventCount(
        puntReturns,
        0.015 *
          attributeMultiplier(
            attributes,
            { speed: 0.5, changeOfDirection: 0.3, ballHandling: 0.2 },
            0.18,
          ),
        seed + 28,
      ),
    );
    putOffensiveFumbles(
      line,
      seed + 37,
      15 * attributeMultiplier(attributes, { ballHandling: 1 }, 0.22),
      n,
    );
  } else if (generatedPosition === "WR" || generatedPosition === "TE") {
    const receptionBase =
      n *
      (generatedPosition === "WR"
        ? 5 + roll(seed, 7)
        : 3 + roll(seed, 6));
    const receivingSkill = attributeMultiplier(
      attributes,
      { catching: 0.4, routeRunning: 0.35, awareness: 0.15, speed: 0.1 },
      0.14,
    );
    const receptions = receptionBase * receivingSkill;
    put(line, "targets", Math.round(receptions * 1.45));
    put(line, "receptions", receptions);
    put(
      line,
      "receivingYards",
      receptions *
        (generatedPosition === "WR"
          ? 11 + roll(seed + 2, 23) / 10
          : 8 + roll(seed + 2, 17) / 10) *
        attributeMultiplier(
          attributes,
          { speed: 0.45, routeRunning: 0.35, jumping: 0.2 },
          0.14,
        ),
    );
    put(
      line,
      "receivingTouchdowns",
      eventCount(
        receptions,
        0.06 *
          attributeMultiplier(
            attributes,
            { catching: 0.4, routeRunning: 0.35, jumping: 0.25 },
            0.16,
          ),
        seed + 6,
      ),
    );
    if (roll(seed + 17, 4) === 0) {
      const carries = n * roll(seed + 11, 3);
      put(line, "rushAttempts", carries);
      put(line, "rushYards", carries * (3 + roll(seed + 12, 5)));
    }
    put(line, "kickReturns", n * (roll(seed + 21, 5) === 0 ? 1 + roll(seed + 22, 3) : 0));
    put(
      line,
      "kickReturnYards",
      (line.kickReturns ?? 0) *
        (18 + roll(seed + 23, 12)) *
        attributeMultiplier(
          attributes,
          { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
          0.15,
        ),
    );
    put(
      line,
      "kickReturnTouchdowns",
      (line.kickReturns ?? 0) > 0 && roll(seed + 24, 80) === 0 ? 1 : 0,
    );
    put(line, "puntReturns", n * (roll(seed + 25, 4) === 0 ? 1 + roll(seed + 26, 2) : 0));
    put(
      line,
      "puntReturnYards",
      (line.puntReturns ?? 0) *
        (7 + roll(seed + 27, 9)) *
        attributeMultiplier(
          attributes,
          { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
          0.15,
        ),
    );
    put(
      line,
      "puntReturnTouchdowns",
      (line.puntReturns ?? 0) > 0 && roll(seed + 28, 70) === 0 ? 1 : 0,
    );
    putOffensiveFumbles(
      line,
      seed + 29,
      18 * attributeMultiplier(attributes, { ballHandling: 1 }, 0.22),
      n,
    );
  } else if (["DE", "DT", "LB", "CB", "S"].includes(generatedPosition)) {
    const tackles =
      n *
      (generatedPosition === "LB" ? 5 + roll(seed, 6) : 2 + roll(seed, 5)) *
      attributeMultiplier(
        attributes,
        { tackling: 0.55, awareness: 0.3, speed: 0.15 },
        0.14,
      );
    put(line, "tackles", tackles);
    put(line, "soloTackles", Math.round(tackles * (0.55 + roll(seed + 3, 15) / 100)));
    put(line, "assistedTackles", tackles - (line.soloTackles ?? 0));
    put(
      line,
      "tacklesForLoss",
      generatedPosition === "DE" || generatedPosition === "DT"
        ? n *
          (0.2 + roll(seed + 4, 8) / 10) *
          attributeMultiplier(
            attributes,
            { tackling: 0.35, strength: 0.3, passRush: 0.25, awareness: 0.1 },
            0.18,
          )
        : generatedPosition === "LB"
          ? (n * roll(seed + 4, 4) / 10) *
            attributeMultiplier(
              attributes,
              { tackling: 0.45, awareness: 0.3, speed: 0.25 },
              0.16,
            )
          : 0,
    );
    put(
      line,
      "defensiveSacks",
      generatedPosition === "DE"
        ? n *
          (0.35 + roll(seed + 7, 9) / 10) *
          attributeMultiplier(
            attributes,
            { passRush: 0.5, strength: 0.3, speed: 0.2 },
            0.2,
          )
        : generatedPosition === "DT" || generatedPosition === "LB"
          ? (n * roll(seed + 7, 5) / 10) *
            attributeMultiplier(
              attributes,
              { passRush: 0.5, strength: 0.3, awareness: 0.2 },
              0.2,
            )
          : 0,
    );
    put(
      line,
      "interceptions",
      eventCount(
        n,
        (generatedPosition === "CB" || generatedPosition === "S"
          ? 0.22
          : generatedPosition === "LB"
            ? 0.025
            : 0) *
          attributeMultiplier(
            attributes,
            { coverage: 0.45, awareness: 0.3, jumping: 0.15, ballHandling: 0.1 },
            0.24,
          ),
        seed + 9,
      ),
    );
    put(
      line,
      "passDeflections",
      (generatedPosition === "CB" || generatedPosition === "S"
        ? n * (0.5 + roll(seed + 10, 11) / 10)
        : generatedPosition === "LB"
          ? n * roll(seed + 10, 4) / 10
          : 0) *
        attributeMultiplier(
          attributes,
          { coverage: 0.5, awareness: 0.3, speed: 0.2 },
          0.16,
        ),
    );
    put(
      line,
      "forcedFumbles",
      eventCount(
        n,
        (generatedPosition === "DE" || generatedPosition === "DT" || generatedPosition === "LB"
          ? 0.1
          : 0.02) *
          attributeMultiplier(
            attributes,
            { strength: 0.45, tackling: 0.35, awareness: 0.2 },
            0.18,
          ),
        seed + 11,
      ),
    );
    const recoveries = eventCount(
      n,
      0.05 *
        attributeMultiplier(
          attributes,
          { awareness: 0.6, ballHandling: 0.4 },
          0.14,
        ),
      seed + 12,
    );
    put(line, "fumbleRecoveries", recoveries);
    put(
      line,
      "defensiveTouchdowns",
      eventCount(
        (line.interceptions ?? 0) + recoveries,
        0.025,
        seed + 15,
      ),
    );
    put(line, "safeties", eventCount(n, 0.001, seed + 30));
    put(line, "blockedKicks", eventCount(n, 0.003, seed + 31));
    put(
      line,
      "kickReturns",
      generatedPosition === "CB" || generatedPosition === "S"
        ? eventCount(
            n,
            0.15 *
              attributeMultiplier(
                attributes,
                { speed: 0.6, changeOfDirection: 0.25, ballHandling: 0.15 },
                0.12,
              ),
            seed + 21,
          )
        : 0,
    );
    put(
      line,
      "kickReturnYards",
      (line.kickReturns ?? 0) *
        (18 + roll(seed + 23, 12)) *
        attributeMultiplier(
          attributes,
          { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
          0.15,
        ),
    );
    put(
      line,
      "kickReturnTouchdowns",
      eventCount(
        line.kickReturns ?? 0,
        0.01 *
          attributeMultiplier(
            attributes,
            { speed: 0.5, changeOfDirection: 0.3, ballHandling: 0.2 },
            0.18,
          ),
        seed + 24,
      ),
    );
    put(
      line,
      "puntReturns",
      generatedPosition === "CB"
        ? eventCount(
            n,
            0.08 *
              attributeMultiplier(
                attributes,
                { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
                0.12,
              ),
            seed + 25,
          )
        : 0,
    );
    put(
      line,
      "puntReturnYards",
      (line.puntReturns ?? 0) *
        (7 + roll(seed + 27, 9)) *
        attributeMultiplier(
          attributes,
          { speed: 0.55, changeOfDirection: 0.3, ballHandling: 0.15 },
          0.15,
        ),
    );
    put(
      line,
      "puntReturnTouchdowns",
      eventCount(
        line.puntReturns ?? 0,
        0.015 *
          attributeMultiplier(
            attributes,
            { speed: 0.5, changeOfDirection: 0.3, ballHandling: 0.2 },
            0.18,
          ),
        seed + 28,
      ),
    );
  } else if (position === "K") {
    const attempts = n * (0.9 + roll(seed, 15) / 10);
    put(line, "fieldGoalsAttempted", attempts);
    const made = Math.round(
      eventCount(
        attempts,
        clamp(
          0.86 *
            attributeMultiplier(attributes, { kicking: 1 }, 0.12),
          0.7,
          0.99,
        ),
        seed + 4,
      ),
    );
    put(
      line,
      "fieldGoalsMade",
      made,
    );
    const shortMakes = Math.round(eventCount(made, 0.62, seed + 5));
    const mediumMakes = Math.round(
      eventCount(made - shortMakes, 0.78, seed + 6),
    );
    const longMakes = Math.max(0, made - shortMakes - mediumMakes);
    put(line, "fieldGoalsMade0To39", shortMakes);
    put(line, "fieldGoalsMade40To49", mediumMakes);
    put(line, "fieldGoalsMade50Plus", longMakes);
    put(
      line,
      "longestFieldGoal",
      longMakes
        ? clamp(
            50 + roll(seed + 7, 21) + ((attributes?.kicking ?? 70) - 70) * 0.07,
            50,
            70,
          )
        : mediumMakes
          ? 40 + roll(seed + 8, 10)
          : shortMakes
            ? 20 + roll(seed + 9, 20)
            : 0,
    );
    const extraPoints = n * (1.8 + roll(seed + 15, 14) / 10);
    put(line, "extraPointsAttempted", extraPoints);
    put(
      line,
      "extraPointsMade",
      eventCount(
        extraPoints,
        clamp(
          0.94 *
            attributeMultiplier(attributes, { kicking: 1 }, 0.05),
          0.82,
          0.995,
        ),
        seed + 16,
      ),
    );
  } else if (position === "P") {
    const punts = n * (2 + roll(seed, 3));
    put(line, "punts", punts);
    const puntSkill = attributeMultiplier(attributes, { punting: 1 }, 0.12);
    put(
      line,
      "puntYards",
      punts * (40 + roll(seed + 3, 11)) * puntSkill,
    );
    put(
      line,
      "longestPunt",
      punts
        ? clamp(
            (43 + roll(seed + 5, 22)) * puntSkill,
            35,
            75,
          )
        : 0,
    );
    put(
      line,
      "puntsInside20",
      Math.round(
        punts *
          clamp(
            0.35 + ((attributes?.punting ?? 70) - 70) * 0.003,
            0.15,
            0.55,
          ),
      ),
    );
    put(line, "puntTouchbacks", roll(seed + 9, 4) === 0 ? Math.max(1, Math.round(n / 8)) : 0);
  }

  if (generatedPosition === "QB") {
    put(line, "passingTwoPointConversions", eventCount(n, 0.02, seed + 41));
    put(line, "rushingTwoPointConversions", eventCount(n, 0.008, seed + 42));
  } else if (generatedPosition === "RB") {
    put(line, "rushingTwoPointConversions", eventCount(n, 0.02, seed + 42));
    put(line, "receivingTwoPointConversions", eventCount(n, 0.004, seed + 43));
  } else if (generatedPosition === "WR" || generatedPosition === "TE") {
    put(line, "receivingTwoPointConversions", eventCount(n, 0.012, seed + 43));
    put(line, "rushingTwoPointConversions", eventCount(n, 0.002, seed + 42));
  }
  if (["QB", "RB", "WR", "TE"].includes(generatedPosition)) {
    put(
      line,
      "offensiveFumbleRecoveryTouchdowns",
      eventCount(n, 0.001, seed + 44),
    );
  }

  return line;
}

function emptyTeamTotals(): TeamStatTotals {
  return {
    pointsFor: 0,
    pointsAgainst: 0,
    passingYards: 0,
    rushingYards: 0,
    totalYards: 0,
    turnovers: 0,
    sacks: 0,
    firstDowns: 0,
  };
}

function addTeamTotals(left: TeamStatTotals, right: TeamStatTotals): TeamStatTotals {
  return {
    pointsFor: left.pointsFor + right.pointsFor,
    pointsAgainst: left.pointsAgainst + right.pointsAgainst,
    passingYards: left.passingYards + right.passingYards,
    rushingYards: left.rushingYards + right.rushingYards,
    totalYards: left.totalYards + right.totalYards,
    turnovers: left.turnovers + right.turnovers,
    sacks: left.sacks + right.sacks,
    firstDowns: left.firstDowns + right.firstDowns,
  };
}

function aggregateTeamGame(
  players: PlayerGameStat[],
  pointsFor: number,
  pointsAgainst: number,
  seed: number,
): TeamStatTotals {
  const stats = players.map((player) => player.stats);
  const passingYards = stats.reduce((sum, line) => sum + (line.passYards ?? 0), 0);
  const rushingYards = stats.reduce((sum, line) => sum + (line.rushYards ?? 0), 0);
  const turnovers = stats.reduce((sum, line) => sum + (line.interceptionsThrown ?? 0) + (line.fumblesLost ?? 0), 0);
  const sacks = stats.reduce((sum, line) => sum + (line.defensiveSacks ?? 0), 0);

  return {
    pointsFor,
    pointsAgainst,
    passingYards,
    rushingYards,
    totalYards: passingYards + rushingYards,
    turnovers,
    sacks,
    firstDowns: 10 + roll(seed, 9) + Math.round((passingYards + rushingYards) / 70),
  };
}

function emptyTeamSeason(team: StatTeam, season: number): TeamSeasonRecord {
  return {
    teamId: team.id,
    teamName: team.name,
    conference: team.conference,
    division: team.division,
    season,
    regular: { wins: 0, losses: 0, ties: 0, games: 0, stats: emptyTeamTotals() },
    playoffs: { wins: 0, losses: 0, ties: 0, games: 0, stats: emptyTeamTotals() },
    playoffAppearance: false,
    champion: false,
  };
}

function emptyCoachSeason(team: StatTeam, season: number): CoachSeasonRecord {
  return {
    coachId: `${team.id}-coach`,
    coachName: team.headCoachName,
    teamId: team.id,
    teamName: team.name,
    season,
    regularWins: 0,
    regularLosses: 0,
    regularTies: 0,
    playoffWins: 0,
    playoffLosses: 0,
    playoffAppearances: 0,
    championships: 0,
  };
}

function historicalPlayerLine(
  player: StatPlayer,
  team: StatTeam,
  season: number,
  phase: StatPhase,
  games: number,
  roster: StatPlayer[] = [player],
  gameDurationMultiplier = 1,
): PlayerSeasonStat {
  const seed = hash(`${player.id}-${season}-${phase}`);
  const volumeFactor =
    playerUsageFactor(player, roster) *
    playerTalentFactor(player) *
    playerSeasonFactor(player, season, phase) *
    teamSeasonFactor(team.id, season, phase) *
    leagueSeasonFactor(season, phase) *
    gameDurationMultiplier;
  const stats = scaleStatLine(
    generatedLine(player.position, games, seed, player.attributes),
    volumeFactor,
  );
  const bestGame =
    games > 0
      ? scaleStatLine(
          generatedLine(player.position, 1, seed + 101, player.attributes),
          volumeFactor,
        )
      : newLine();
  stats.fantasyPoints = calculatePlayerFantasyPoints(stats, player.position);
  bestGame.fantasyPoints = calculatePlayerFantasyPoints(
    bestGame,
    player.position,
  );
  return {
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    teamId: team.id,
    teamName: team.name,
    season,
    phase,
    games,
    stats,
    bestGame,
  };
}

function weeksForSeason(seasonLength: number, byeWeeks: number[]) {
  const weeks: number[] = [];
  for (let week = 1; week <= seasonLength; week++) {
    if (!byeWeeks.includes(week)) weeks.push(week);
  }
  return weeks;
}

function makeHistoricalGame(
  season: number,
  week: number,
  phase: StatPhase,
  home: StatTeam,
  away: StatTeam,
  homeScore: number,
  awayScore: number,
): TeamGameStat[] {
  const seed = hash(`${season}-${week}-${home.id}-${away.id}-${phase}`);
  const homePassing = 145 + roll(seed, 210);
  const awayPassing = 145 + roll(seed + 1, 210);
  const homeRushing = 58 + roll(seed + 2, 140);
  const awayRushing = 58 + roll(seed + 3, 140);
  const makeStats = (forScore: number, against: number, passing: number, rushing: number, offset: number): TeamStatTotals => ({
    pointsFor: forScore,
    pointsAgainst: against,
    passingYards: passing,
    rushingYards: rushing,
    totalYards: passing + rushing,
    turnovers: roll(seed + offset, 4),
    sacks: roll(seed + offset + 1, 5),
    firstDowns: 11 + roll(seed + offset + 2, 9),
  });

  return [
    { id: `${season}-${phase}-${week}-${home.id}`, teamId: home.id, teamName: home.name, opponentId: away.id, opponentName: away.name, season, week, phase, stats: makeStats(homeScore, awayScore, homePassing, homeRushing, 4) },
    { id: `${season}-${phase}-${week}-${away.id}`, teamId: away.id, teamName: away.name, opponentId: home.id, opponentName: home.name, season, week, phase, stats: makeStats(awayScore, homeScore, awayPassing, awayRushing, 11) },
  ];
}

function applyHistoricalGame(record: TeamSeasonRecord, game: TeamGameStat) {
  const target = game.phase === "regular" ? record.regular : record.playoffs;
  target.games += 1;
  target.stats = addTeamTotals(target.stats, game.stats);
  if (game.stats.pointsFor > game.stats.pointsAgainst) target.wins += 1;
  else if (game.stats.pointsFor < game.stats.pointsAgainst) target.losses += 1;
  else target.ties += 1;
}

function createHistoricalTeamGames(
  teams: StatTeam[],
  season: number,
  weeks: number[],
  records: TeamSeasonRecord[],
): TeamGameStat[] {
  if (teams.length < 2) return [];
  const rotation: (StatTeam | undefined)[] = [...teams];
  if (rotation.length % 2) rotation.push(undefined);
  const games: TeamGameStat[] = [];

  weeks.forEach((week) => {
    const currentRotation = [...rotation];
    for (let pair = 0; pair < currentRotation.length / 2; pair++) {
      const first = currentRotation[pair];
      const second = currentRotation[currentRotation.length - 1 - pair];
      if (!first || !second) continue;
      const seed = hash(`${season}-${week}-${first.id}-${second.id}`);
      const firstScore = 14 + roll(seed, 25);
      const secondScore = 14 + roll(seed + 1, 25);
      const homeScore = firstScore === secondScore ? firstScore + 3 : firstScore;
      const awayScore = firstScore === secondScore ? secondScore : secondScore;
      const made = makeHistoricalGame(season, week, "regular", first, second, homeScore, awayScore);
      games.push(...made);
      for (const game of made) {
        const record = records.find((entry) => entry.teamId === game.teamId);
        if (record) applyHistoricalGame(record, game);
      }
    }
    if (rotation.length > 2) {
      const last = rotation.pop();
      rotation.splice(1, 0, last);
    }
  });

  return games;
}

function createHistoricalPlayoffs(
  teams: StatTeam[],
  season: number,
  playoffTeams: number,
  records: TeamSeasonRecord[],
  teamGames: TeamGameStat[],
): Map<string, { wins: number; losses: number }> {
  const qualifiers: TeamSeasonRecord[] = [];
  const perConference = Math.max(1, Math.ceil(playoffTeams / 2));
  for (const conference of ["AFC", "NFC"]) {
    qualifiers.push(
      ...records
        .filter((record) => record.conference === conference)
        .sort((a, b) => b.regular.wins - a.regular.wins || a.regular.losses - b.regular.losses)
        .slice(0, perConference),
    );
  }
  const field = qualifiers.slice(0, Math.min(playoffTeams, teams.length));
  const recordLines = new Map(field.map((record) => [record.teamId, { wins: 0, losses: 0 }]));
  for (const record of field) record.playoffAppearance = true;
  let round = 1;
  let participants = field;

  while (participants.length > 1) {
    const winners: TeamSeasonRecord[] = [];
    for (let index = 0; index < participants.length; index += 2) {
      const first = participants[index];
      const second = participants[index + 1];
      if (!second) {
        winners.push(first);
        continue;
      }
      const seed = hash(`${season}-playoff-${round}-${first.teamId}-${second.teamId}`);
      const firstScore = 17 + roll(seed, 22);
      const secondScore = firstScore === 17 + roll(seed + 1, 22) ? 16 + roll(seed + 1, 22) : 17 + roll(seed + 1, 22);
      const winner = firstScore > secondScore ? first : second;
      const loser = winner.teamId === first.teamId ? second : first;
      recordLines.get(winner.teamId)!.wins += 1;
      recordLines.get(loser.teamId)!.losses += 1;
      const firstTeam = teams.find((team) => team.id === first.teamId);
      const secondTeam = teams.find((team) => team.id === second.teamId);
      if (firstTeam && secondTeam) {
        const made = makeHistoricalGame(season, 18 + round, "playoffs", firstTeam, secondTeam, firstScore, secondScore);
        teamGames.push(...made);
        for (const game of made) {
          const record = records.find((entry) => entry.teamId === game.teamId);
          if (record) applyHistoricalGame(record, game);
        }
      }
      winners.push(winner);
    }
    participants = winners;
    round += 1;
  }

  const champion = participants[0];
  if (champion) champion.champion = true;
  return recordLines;
}

export function createHistoricalStats(
  teams: StatTeam[],
  rosters: Record<string, StatPlayer[]>,
  currentSeason: number,
  seasonLength: number,
  configuredByeWeeks: number[],
  playoffTeams: number,
  gameDurationMultiplier = 1,
): LeagueStats {
  const playerSeasons: PlayerSeasonStat[] = [];
  const teamSeasons: TeamSeasonRecord[] = [];
  const teamGames: TeamGameStat[] = [];
  const coachSeasons: CoachSeasonRecord[] = [];
  const previousSeasons = Array.from({ length: HISTORY_SEASONS }, (_, index) => currentSeason - HISTORY_SEASONS + index);
  const seasonYears = [...previousSeasons, currentSeason];
  const weeks = weeksForSeason(seasonLength, configuredByeWeeks.length ? configuredByeWeeks : DEFAULT_BYE_WEEKS);

  for (const season of seasonYears) {
    const isCurrent = season === currentSeason;
    const seasonTeams = teams.map((team) => emptyTeamSeason(team, season));
    const currentRecords = new Map(teams.map((team) => [team.id, team]));

    if (isCurrent) {
      for (const record of seasonTeams) {
        const team = currentRecords.get(record.teamId)!;
        const games = team.wins + team.losses + team.ties;
        record.regular = {
          wins: team.wins,
          losses: team.losses,
          ties: team.ties,
          games,
          stats: {
            pointsFor: games * (18 + roll(hash(team.id + season), 12)),
            pointsAgainst: games * (17 + roll(hash(team.id + season + "a"), 13)),
            passingYards: games * (180 + roll(hash(team.id + season + "p"), 120)),
            rushingYards: games * (75 + roll(hash(team.id + season + "r"), 90)),
            totalYards: 0,
            turnovers: Math.floor(games * 1.2),
            sacks: games * 2,
            firstDowns: games * 17,
          },
        };
        record.regular.stats.totalYards = record.regular.stats.passingYards + record.regular.stats.rushingYards;
      }
    } else {
      teamGames.push(...createHistoricalTeamGames(teams, season, weeks, seasonTeams));
      const playoffRecords = createHistoricalPlayoffs(teams, season, playoffTeams, seasonTeams, teamGames);

      for (const record of seasonTeams) {
        const line = playoffRecords.get(record.teamId);
        if (line) {
          record.playoffs.wins = line.wins;
          record.playoffs.losses = line.losses;
          record.playoffs.games = line.wins + line.losses;
        }
      }
    }

    teamSeasons.push(...seasonTeams);
    coachSeasons.push(...teams.map((team) => {
      const record = seasonTeams.find((entry) => entry.teamId === team.id)!;
      return {
        ...emptyCoachSeason(team, season),
        regularWins: record.regular.wins,
        regularLosses: record.regular.losses,
        regularTies: record.regular.ties,
        playoffWins: record.playoffs.wins,
        playoffLosses: record.playoffs.losses,
        playoffAppearances: Number(record.playoffAppearance),
        championships: Number(record.champion),
      };
    }));

    for (const team of teams) {
      const roster = rosters[team.id] ?? [];
      const teamRecord = seasonTeams.find((record) => record.teamId === team.id)!;
      const currentGames = isCurrent
        ? teamRecord.regular.games
        : weeks.length;
      const postseasonGames = teamRecord.playoffs.games;
      for (const player of roster) {
        playerSeasons.push(
          historicalPlayerLine(
            player,
            team,
            season,
            "regular",
            currentGames,
            roster,
            gameDurationMultiplier,
          ),
        );
        playerSeasons.push(
          historicalPlayerLine(
            player,
            team,
            season,
            "playoffs",
            postseasonGames,
            roster,
            gameDurationMultiplier,
          ),
        );
      }
    }
  }

  return { version: 1, currentSeason, playerSeasons, playerGames: [], teamSeasons, teamGames, coachSeasons };
}

function createPlayerGameStats(input: GameInput): PlayerGameStat[] {
  const gameId = `${input.season}-${input.phase}-${input.week}-${input.homeTeam.id}-${input.awayTeam.id}`;
  const makeTeamRows = (team: StatTeam, opponent: StatTeam, roster: StatPlayer[]) =>
    roster.map((player) => {
      const baseLine = generatedLine(
        player.position,
        1,
        hash(`${gameId}-${player.id}`),
        player.attributes,
      );
      const volumeFactor =
        playerUsageFactor(player, roster) *
        playerTalentFactor(player) *
        playerSeasonFactor(player, input.season, input.phase) *
        teamSeasonFactor(team.id, input.season, input.phase) *
        leagueSeasonFactor(input.season, input.phase);
      const stats = scaleGameStatLine(
        baseLine,
        volumeFactor * (input.gameDurationMultiplier ?? 1),
      );
      stats.fantasyPoints = calculatePlayerFantasyPoints(
        stats,
        player.position,
      );
      return {
        id: `${gameId}-${player.id}`,
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        teamId: team.id,
        teamName: team.name,
        opponentId: opponent.id,
        season: input.season,
        week: input.week,
        phase: input.phase,
        stats,
      };
    });
  return [
    ...makeTeamRows(input.homeTeam, input.awayTeam, input.homeRoster),
    ...makeTeamRows(input.awayTeam, input.homeTeam, input.awayRoster),
  ];
}

function updatePlayerSeason(
  records: PlayerSeasonStat[],
  game: PlayerGameStat,
): PlayerSeasonStat[] {
  const index = records.findIndex(
    (record) =>
      record.playerId === game.playerId &&
      record.season === game.season &&
      record.phase === game.phase,
  );
  if (index < 0) {
    return [
      ...records,
      {
        playerId: game.playerId,
        playerName: game.playerName,
        position: game.position,
        teamId: game.teamId,
        teamName: game.teamName,
        season: game.season,
        phase: game.phase,
        games: 1,
        stats: game.stats,
        bestGame: game.stats,
      },
    ];
  }
  return records.map((record, row) =>
    row === index
      ? {
          ...record,
          playerName: game.playerName,
          position: game.position,
          teamName: game.teamName,
          games: record.games + 1,
          stats: addStatLines(record.stats, game.stats),
          bestGame: record.bestGame,
        }
      : record,
  );
}

function updateTeamGameRecord(
  records: TeamSeasonRecord[],
  team: StatTeam,
  season: number,
  phase: StatPhase,
  gameStats: TeamStatTotals,
): TeamSeasonRecord[] {
  const index = records.findIndex((record) => record.teamId === team.id && record.season === season);
  const current = index < 0 ? emptyTeamSeason(team, season) : records[index];
  const target = phase === "regular" ? current.regular : current.playoffs;
  const updatedTarget = {
    ...target,
    games: target.games + 1,
    stats: addTeamTotals(target.stats, gameStats),
  };
  if (gameStats.pointsFor > gameStats.pointsAgainst) updatedTarget.wins += 1;
  else if (gameStats.pointsFor < gameStats.pointsAgainst) updatedTarget.losses += 1;
  else updatedTarget.ties += 1;

  const updated: TeamSeasonRecord = {
    ...current,
    teamName: team.name,
    conference: team.conference,
    division: team.division,
    regular: phase === "regular" ? updatedTarget : current.regular,
    playoffs: phase === "playoffs" ? updatedTarget : current.playoffs,
    playoffAppearance: current.playoffAppearance || phase === "playoffs",
  };
  return index < 0
    ? [...records, updated]
    : records.map((record, row) => row === index ? updated : record);
}

function updateCoachRecord(
  records: CoachSeasonRecord[],
  team: StatTeam,
  season: number,
  phase: StatPhase,
  won: boolean,
  tied: boolean,
): CoachSeasonRecord[] {
  const index = records.findIndex((record) => record.teamId === team.id && record.season === season);
  const coach = index < 0 ? emptyCoachSeason(team, season) : records[index];
  const updated = {
    ...coach,
    coachName: team.headCoachName,
    teamName: team.name,
    regularWins: coach.regularWins + Number(phase === "regular" && won),
    regularLosses: coach.regularLosses + Number(phase === "regular" && !won && !tied),
    regularTies: coach.regularTies + Number(phase === "regular" && tied),
    playoffWins: coach.playoffWins + Number(phase === "playoffs" && won),
    playoffLosses: coach.playoffLosses + Number(phase === "playoffs" && !won && !tied),
    playoffAppearances: coach.playoffAppearances || Number(phase === "playoffs"),
  };
  return index < 0
    ? [...records, updated]
    : records.map((record, row) => row === index ? updated : record);
}

export function recordGameStats(history: LeagueStats, input: GameInput): LeagueStats {
  const playerGames = createPlayerGameStats(input);
  const homePlayerGames = playerGames.filter((game) => game.teamId === input.homeTeam.id);
  const awayPlayerGames = playerGames.filter((game) => game.teamId === input.awayTeam.id);
  const homeTotals = aggregateTeamGame(homePlayerGames, input.homeScore, input.awayScore, hash(`${input.week}-${input.homeTeam.id}`));
  const awayTotals = aggregateTeamGame(awayPlayerGames, input.awayScore, input.homeScore, hash(`${input.week}-${input.awayTeam.id}`));
  const homeResult: TeamGameStat = {
    id: `${input.season}-${input.phase}-${input.week}-${input.homeTeam.id}`,
    teamId: input.homeTeam.id,
    teamName: input.homeTeam.name,
    opponentId: input.awayTeam.id,
    opponentName: input.awayTeam.name,
    season: input.season,
    week: input.week,
    phase: input.phase,
    stats: homeTotals,
    fantasyPoints: calculateTeamDefenseFantasyPoints(
      homePlayerGames,
      input.awayScore,
    ),
  };
  const awayResult: TeamGameStat = {
    id: `${input.season}-${input.phase}-${input.week}-${input.awayTeam.id}`,
    teamId: input.awayTeam.id,
    teamName: input.awayTeam.name,
    opponentId: input.homeTeam.id,
    opponentName: input.homeTeam.name,
    season: input.season,
    week: input.week,
    phase: input.phase,
    stats: awayTotals,
    fantasyPoints: calculateTeamDefenseFantasyPoints(
      awayPlayerGames,
      input.homeScore,
    ),
  };
  const homeWon = input.homeScore > input.awayScore;
  const awayWon = input.awayScore > input.homeScore;
  const tied = input.homeScore === input.awayScore;
  let playerSeasons = history.playerSeasons;
  for (const game of playerGames) playerSeasons = updatePlayerSeason(playerSeasons, game);

  let teamSeasons = updateTeamGameRecord(history.teamSeasons, input.homeTeam, input.season, input.phase, homeTotals);
  teamSeasons = updateTeamGameRecord(teamSeasons, input.awayTeam, input.season, input.phase, awayTotals);
  let coachSeasons = updateCoachRecord(history.coachSeasons, input.homeTeam, input.season, input.phase, homeWon, tied);
  coachSeasons = updateCoachRecord(coachSeasons, input.awayTeam, input.season, input.phase, awayWon, tied);

  return {
    ...history,
    version: 1,
    playerSeasons,
    playerGames: [...history.playerGames, ...playerGames],
    teamSeasons,
    teamGames: [...history.teamGames, homeResult, awayResult],
    coachSeasons,
  };
}

export function finishPlayoffSeason(history: LeagueStats, championTeamId: string): LeagueStats {
  return {
    ...history,
    version: 1,
    teamSeasons: history.teamSeasons.map((record) =>
      record.teamId === championTeamId && record.season === history.currentSeason
        ? { ...record, champion: true }
        : record,
    ),
    coachSeasons: history.coachSeasons.map((record) =>
      record.teamId === championTeamId && record.season === history.currentSeason
        ? { ...record, championships: record.championships + 1 }
        : record,
    ),
  };
}

export function createSeasonStats(
  history: LeagueStats,
  teams: StatTeam[],
  rosters: Record<string, StatPlayer[]>,
  season: number,
): LeagueStats {
  const playerSeasons = teams.flatMap((team) =>
    (rosters[team.id] ?? []).flatMap((player) => [
      {
        playerId: player.id, playerName: player.name, position: player.position, teamId: team.id,
        teamName: team.name, season, phase: "regular" as const, games: 0, stats: newLine(), bestGame: newLine(),
      },
      {
        playerId: player.id, playerName: player.name, position: player.position, teamId: team.id,
        teamName: team.name, season, phase: "playoffs" as const, games: 0, stats: newLine(), bestGame: newLine(),
      },
    ]),
  );
  return {
    ...history,
    version: 1,
    currentSeason: season,
    playerSeasons: [...history.playerSeasons, ...playerSeasons],
    teamSeasons: [...history.teamSeasons, ...teams.map((team) => emptyTeamSeason(team, season))],
    coachSeasons: [...history.coachSeasons, ...teams.map((team) => emptyCoachSeason(team, season))],
  };
}

export function addPlayerHistory(
  history: LeagueStats,
  player: StatPlayer,
  team: StatTeam,
  regularGames: number,
): LeagueStats {
  const records = Array.from({ length: HISTORY_SEASONS }, (_, index) => history.currentSeason - HISTORY_SEASONS + index)
    .flatMap((season) => [
      historicalPlayerLine(player, team, season, "regular", regularGames),
      historicalPlayerLine(player, team, season, "playoffs", Math.max(0, 1 + roll(hash(`${player.id}-${season}-post`), 3))),
    ]);
  return {
    ...history,
    version: 1,
    playerSeasons: [
      ...history.playerSeasons,
      ...records,
      {
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        teamId: team.id,
        teamName: team.name,
        season: history.currentSeason,
        phase: "regular",
        games: 0,
        stats: newLine(),
        bestGame: newLine(),
      },
      {
        playerId: player.id,
        playerName: player.name,
        position: player.position,
        teamId: team.id,
        teamName: team.name,
        season: history.currentSeason,
        phase: "playoffs",
        games: 0,
        stats: newLine(),
        bestGame: newLine(),
      },
    ],
  };
}

export function mergeFranchiseHistory(history: LeagueStats, generated: LeagueStats, teamId: string): LeagueStats {
  return {
    ...history,
    version: 1,
    playerSeasons: [...history.playerSeasons, ...generated.playerSeasons.filter((record) => record.teamId === teamId)],
    teamSeasons: [...history.teamSeasons, ...generated.teamSeasons.filter((record) => record.teamId === teamId)],
    teamGames: [...history.teamGames, ...generated.teamGames.filter((record) => record.teamId === teamId)],
    coachSeasons: [...history.coachSeasons, ...generated.coachSeasons.filter((record) => record.teamId === teamId)],
  };
}

export function isLeagueStats(value: unknown): value is LeagueStats {
  if (!value || typeof value !== "object") return false;
  const stats = value as Record<string, unknown>;
  return (
    stats.version === 1 &&
    typeof stats.currentSeason === "number" &&
    Array.isArray(stats.playerSeasons) &&
    Array.isArray(stats.playerGames) &&
    Array.isArray(stats.teamSeasons) &&
    Array.isArray(stats.teamGames) &&
    Array.isArray(stats.coachSeasons)
  );
}
