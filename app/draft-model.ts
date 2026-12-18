import { createSeededRandom } from "./schedule-model";
import type { DraftPick } from "./trade-model";

export const PROSPECT_ATTRIBUTES = [
  "speed",
  "strength",
  "throwPower",
  "throwAccuracy",
  "changeOfDirection",
  "ballHandling",
  "vision",
  "awareness",
  "throwOnRun",
  "playAction",
  "blocking",
  "catching",
  "routeRunning",
  "tackling",
  "coverage",
  "passRush",
  "jumping",
  "kicking",
  "punting",
] as const;

export type ProspectAttribute = (typeof PROSPECT_ATTRIBUTES)[number];
export type ProspectAttributes = Record<ProspectAttribute, number>;
export type DevelopmentAchievement =
  | "college-player-of-the-year"
  | "top-five-pick"
  | "championship-starter"
  | "league-mvp"
  | "highest-paid";

export type CollegeStats = {
  games: number;
  passYards: number;
  passTouchdowns: number;
  interceptions: number;
  rushYards: number;
  rushTouchdowns: number;
  receptions: number;
  receivingYards: number;
  receivingTouchdowns: number;
  tackles: number;
  sacks: number;
  defensiveInterceptions: number;
};

export type CollegeWeekStat = CollegeStats & { week: number };

export type CombineResults = {
  fortyYardDash: number;
  benchPress: number;
  verticalJump: number;
  broadJump: number;
  threeCone: number;
  shuttle: number;
  throwVelocity?: number;
  targetAccuracy?: number;
};

export type DraftProspect = {
  id: string;
  name: string;
  number?: number;
  position: string;
  college: string;
  classYear: number;
  age: number;
  overall: number;
  overallCeiling?: number;
  attributes: ProspectAttributes;
  ratingCaps: ProspectAttributes;
  potential: number;
  collegeStats: CollegeStats;
  weeklyStats: CollegeWeekStat[];
  combine: CombineResults | null;
  scoutingLevel: number;
  collegePlayerOfTheYear: boolean;
  lastScoutedWeek?: number;
  mockRank?: number;
  previousMockRank?: number;
  draftedByTeamId?: string;
  draftPickNumber?: number;
  ratingCapAwards: DevelopmentAchievement[];
};

export type MockDraftPick = {
  pickNumber: number;
  round?: number;
  pickId: string;
  teamId: string;
  prospectId: string;
};

export type DraftStoryline = {
  id: string;
  week: number;
  prospectId: string;
  category: "performance" | "stock" | "award" | "combine";
  headline: string;
  detail: string;
};

export type DraftClass = {
  year: number;
  weeksSimulated: number;
  status: "scouting" | "ready" | "drafting" | "complete";
  prospects: DraftProspect[];
  mockDraft: MockDraftPick[];
  lastMockWeek: number;
  storylines: DraftStoryline[];
  picksMade: Record<string, string>;
};

export type DraftTeam = {
  id: string;
  name: string;
  wins: number;
  losses: number;
  ties: number;
};

export type DraftRosterPlayer = {
  id: string;
  position: string;
  overall: number;
  age: number;
  years: number;
};

const COLLEGES = [
  "Alabama", "Arizona", "Arizona State", "Arkansas", "Auburn", "Baylor", "Boise State",
  "Boston College", "BYU", "California", "Cincinnati", "Clemson", "Colorado",
  "Colorado State", "Duke", "Florida", "Florida State", "Fresno State", "Georgia",
  "Georgia Tech", "Houston", "Illinois", "Indiana", "Iowa", "Iowa State", "Kansas",
  "Kansas State", "Kentucky", "Louisiana", "Louisville", "LSU", "Maryland", "Memphis",
  "Miami", "Michigan", "Michigan State", "Minnesota", "Mississippi State", "Missouri",
  "Navy", "Nebraska", "North Carolina", "NC State", "Northwestern", "Notre Dame",
  "Ohio State", "Oklahoma", "Oklahoma State", "Ole Miss", "Oregon", "Oregon State",
  "Penn State", "Pittsburgh", "Purdue", "Rice", "Rutgers", "SMU", "South Carolina",
  "South Florida", "Stanford", "Syracuse", "TCU", "Temple", "Tennessee", "Texas",
  "Texas A&M", "Texas Tech", "Toledo", "Tulane", "UCF", "UCLA", "USC", "Utah",
  "Utah State", "Vanderbilt", "Virginia", "Virginia Tech", "Wake Forest",
  "Washington", "Washington State", "West Virginia", "Wisconsin", "Wyoming",
  "Akron", "Appalachian State", "Army", "Buffalo", "Central Michigan", "East Carolina",
  "Eastern Michigan", "Georgia Southern", "James Madison", "Liberty", "Marshall",
  "Miami (Ohio)", "Northern Illinois", "San Diego State", "San Jose State",
  "Texas State", "Troy", "UNLV", "UTSA", "Western Kentucky",
];

const FIRST_NAMES = [
  "Aiden", "Amari", "Anthony", "Brandon", "Cameron", "Carter", "Chase", "Chris",
  "DeAndre", "Derek", "Dylan", "Elijah", "Ethan", "Isaiah", "Jalen", "Javon",
  "Jayden", "Jordan", "Josiah", "Kaden", "Kai", "Keon", "Landon", "Logan",
  "Malik", "Marcus", "Micah", "Nate", "Noah", "Quinn", "Rashad", "Roman",
  "Tanner", "Trey", "Tyler", "Xavier",
];

const LAST_NAMES = [
  "Adams", "Alexander", "Anderson", "Baker", "Bennett", "Brooks", "Brown", "Campbell",
  "Carter", "Coleman", "Collins", "Cooper", "Davis", "Edwards", "Evans", "Foster",
  "Garcia", "Green", "Hall", "Harris", "Hayes", "Henderson", "Hill", "Hughes",
  "Jackson", "Johnson", "Jones", "Lewis", "Martin", "Mitchell", "Moore", "Morgan",
  "Nelson", "Parker", "Patterson", "Perry", "Price", "Reed", "Richardson", "Robinson",
  "Rogers", "Ross", "Russell", "Sanders", "Scott", "Stewart", "Taylor", "Thomas",
  "Thompson", "Turner", "Walker", "Washington", "White", "Williams", "Wilson", "Woods",
];

const POSITION_WEIGHTS: Record<string, Partial<Record<ProspectAttribute, number>>> = {
  QB: { throwPower: 1.15, throwAccuracy: 1.3, vision: 0.9, awareness: 1, throwOnRun: 0.75, playAction: 0.65, ballHandling: 0.5, speed: 0.3 },
  RB: { speed: 1.15, strength: 0.55, changeOfDirection: 1.1, ballHandling: 1.2, vision: 1.1, awareness: 0.7, catching: 0.4 },
  FB: { strength: 1.1, blocking: 1.2, ballHandling: 0.6, awareness: 0.8, speed: 0.45 },
  WR: { speed: 1.15, changeOfDirection: 1, catching: 1.25, routeRunning: 1.2, awareness: 0.75, jumping: 0.7, ballHandling: 0.35 },
  TE: { strength: 0.85, blocking: 1, catching: 1.15, routeRunning: 0.9, awareness: 0.75, speed: 0.65, jumping: 0.55 },
  T: { strength: 1.15, blocking: 1.45, awareness: 0.85, changeOfDirection: 0.2 },
  G: { strength: 1.25, blocking: 1.45, awareness: 0.8 },
  C: { strength: 1.05, blocking: 1.25, awareness: 1.2 },
  DE: { strength: 0.9, tackling: 1.05, passRush: 1.35, speed: 0.55, awareness: 0.7 },
  DT: { strength: 1.3, tackling: 1.1, passRush: 1.05, awareness: 0.65 },
  NT: { strength: 1.45, tackling: 1.1, passRush: 0.8, awareness: 0.6 },
  LB: { speed: 0.8, strength: 0.7, tackling: 1.2, coverage: 0.8, passRush: 0.8, awareness: 0.95 },
  CB: { speed: 1.2, changeOfDirection: 1.2, coverage: 1.35, awareness: 0.9, jumping: 0.65, tackling: 0.35 },
  FS: { speed: 1, changeOfDirection: 0.7, coverage: 1.15, tackling: 0.85, awareness: 1, ballHandling: 0.45, jumping: 0.45 },
  SS: { speed: 0.85, strength: 0.45, coverage: 0.8, tackling: 1.15, awareness: 0.95, ballHandling: 0.45, jumping: 0.35 },
  K: { kicking: 1.5, awareness: 0.8, strength: 0.25 },
  P: { punting: 1.5, awareness: 0.8, strength: 0.25 },
};

const POSITION_DISTRIBUTION = [
  "QB", "QB", "RB", "RB", "RB", "FB", "WR", "WR", "WR", "WR", "WR",
  "TE", "TE", "T", "T", "T", "G", "G", "C", "DE", "DE", "DE", "DT", "DT",
  "LB", "LB", "LB", "CB", "CB", "FS", "SS", "K", "P",
];

const ZERO_COLLEGE_STATS: CollegeStats = {
  games: 0,
  passYards: 0,
  passTouchdowns: 0,
  interceptions: 0,
  rushYards: 0,
  rushTouchdowns: 0,
  receptions: 0,
  receivingYards: 0,
  receivingTouchdowns: 0,
  tackles: 0,
  sacks: 0,
  defensiveInterceptions: 0,
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function positionGroup(position: string) {
  if (["T", "OT"].includes(position)) return "T";
  if (["G", "OG"].includes(position)) return "G";
  if (["DT", "NT"].includes(position)) return "DT";
  if (["LB", "OLB", "ILB", "MLB"].includes(position)) return "LB";
  if (["FS", "SS", "S"].includes(position)) return "S";
  return position;
}

export function calculatePositionOverall(position: string, attributes: ProspectAttributes) {
  const weights = POSITION_WEIGHTS[position] ?? POSITION_WEIGHTS[positionGroup(position)] ?? POSITION_WEIGHTS.LB;
  const weighted = Object.entries(weights) as [ProspectAttribute, number][];
  const totalWeight = weighted.reduce((sum, [, weight]) => sum + weight, 0);
  return clamp(Math.round(weighted.reduce((sum, [attribute, weight]) =>
    sum + attributes[attribute] * weight, 0) / totalWeight), 40, 99);
}

export function relevantPositionAttributes(position: string): ProspectAttribute[] {
  const weights = POSITION_WEIGHTS[position] ?? POSITION_WEIGHTS[positionGroup(position)] ?? POSITION_WEIGHTS.LB;
  return Object.keys(weights) as ProspectAttribute[];
}

function createAttributes(quality: number, random: () => number): ProspectAttributes {
  return Object.fromEntries(PROSPECT_ATTRIBUTES.map((attribute) => [
    attribute,
    clamp(Math.round(quality + (random() - 0.5) * 34), 40, 94),
  ])) as ProspectAttributes;
}

function capAttributesAtOverall(
  position: string,
  attributes: ProspectAttributes,
  ceiling: number,
) {
  const capped = { ...attributes };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const excess = calculatePositionOverall(position, capped) - ceiling;
    if (excess <= 0) break;
    for (const attribute of relevantPositionAttributes(position)) {
      capped[attribute] = Math.max(40, capped[attribute] - excess);
    }
  }
  return capped;
}

export function generateProspectName(index: number, random: () => number) {
  const firstName =
    FIRST_NAMES[
      (index + Math.floor(random() * FIRST_NAMES.length)) % FIRST_NAMES.length
    ];
  const lastName =
    LAST_NAMES[
      (index * 7 + Math.floor(random() * LAST_NAMES.length)) % LAST_NAMES.length
    ];
  return `${firstName} ${lastName}`;
}

function createProspect(
  index: number,
  year: number,
  random: () => number,
  overallCeiling: number,
): DraftProspect {
  const name = generateProspectName(index, random);
  const position = POSITION_DISTRIBUTION[Math.floor(random() * POSITION_DISTRIBUTION.length)];
  const quality = 64 + ((random() + random() + random()) / 3) * 18;
  const attributes = capAttributesAtOverall(
    position,
    createAttributes(quality, random),
    overallCeiling,
  );
  const generationalCeiling = random() < 0.015;
  const relevant = new Set(relevantPositionAttributes(position));
  const ratingCaps = Object.fromEntries(PROSPECT_ATTRIBUTES.map((attribute) => [
    attribute,
    generationalCeiling && relevant.has(attribute)
      ? 99
      : clamp(attributes[attribute] + 4 + Math.round(random() * 18), attributes[attribute], 99),
  ])) as ProspectAttributes;

  return {
    id: `prospect-${year}-${index + 1}`,
    name,
    number: (index * 7 + Math.floor(random() * 100)) % 100,
    position,
    college: COLLEGES[Math.floor(random() * COLLEGES.length)],
    classYear: year,
    age: 20 + Math.floor(random() * 4),
    overall: calculatePositionOverall(position, attributes),
    overallCeiling,
    attributes,
    ratingCaps,
    potential: calculatePositionOverall(position, ratingCaps),
    collegeStats: { ...ZERO_COLLEGE_STATS },
    weeklyStats: [],
    combine: null,
    scoutingLevel: 0,
    collegePlayerOfTheYear: false,
    ratingCapAwards: [],
  };
}

export function createDraftClass(
  year: number,
  teamCount: number,
  draftRounds = 7,
): DraftClass {
  const random = createSeededRandom(year * 7919 + teamCount * 977);
  const pickCount = Math.max(32, teamCount * draftRounds);
  const count = pickCount + 40;
  return {
    year,
    weeksSimulated: 0,
    status: "scouting",
    prospects: Array.from({ length: count }, (_, index) => {
      const lateRoundSleeper = index >= pickCount && random() < 0.03;
      return createProspect(index, year, random, lateRoundSleeper ? 82 : 80);
    }),
    mockDraft: [],
    lastMockWeek: 0,
    storylines: [],
    picksMade: {},
  };
}

export function growRatingCaps<T extends {
  position: string;
  attributes: ProspectAttributes;
  ratingCaps: ProspectAttributes;
  potential: number;
  ratingCapAwards: DevelopmentAchievement[];
}>(player: T, achievement: DevelopmentAchievement): T {
  if (player.ratingCapAwards.includes(achievement)) return player;
  const relevant = Object.keys(
    POSITION_WEIGHTS[player.position] ??
      POSITION_WEIGHTS[positionGroup(player.position)] ??
      POSITION_WEIGHTS.LB,
  ) as ProspectAttribute[];
  const capGain = achievement === "league-mvp" ? 3
    : achievement === "college-player-of-the-year" ? 3
      : achievement === "highest-paid" ? 1 : 2;
  const ratingCaps = {
    ...player.ratingCaps,
    ...Object.fromEntries(relevant.map((attribute) => [
      attribute,
      clamp(player.ratingCaps[attribute] + capGain, player.ratingCaps[attribute], 99),
    ])),
  };
  return {
    ...player,
    ratingCaps,
    potential: calculatePositionOverall(player.position, ratingCaps),
    ratingCapAwards: [...player.ratingCapAwards, achievement],
  };
}

function randomWeekStats(prospect: DraftProspect, week: number, random: () => number): CollegeWeekStat {
  const overallFactor = Math.max(0.55, (prospect.overall - 50) / 42);
  const result = { ...ZERO_COLLEGE_STATS, games: 1, week };
  if (prospect.position === "QB") {
    result.passYards = Math.round((145 + random() * 170) * overallFactor);
    result.passTouchdowns = Math.floor(random() * 5);
    result.interceptions = Math.floor(random() * 3);
    result.rushYards = Math.round(random() * 55);
    result.rushTouchdowns = random() < 0.13 ? 1 : 0;
  } else if (["RB", "FB"].includes(prospect.position)) {
    result.rushYards = Math.round((25 + random() * 115) * overallFactor);
    result.rushTouchdowns = Math.floor(random() * 3);
    result.receptions = Math.floor(random() * 5);
    result.receivingYards = Math.round(random() * 50);
    result.receivingTouchdowns = random() < 0.12 ? 1 : 0;
  } else if (["WR", "TE"].includes(prospect.position)) {
    result.receptions = Math.floor(random() * 9);
    result.receivingYards = Math.round((15 + random() * 130) * overallFactor);
    result.receivingTouchdowns = Math.floor(random() * 3);
  } else if (["DE", "DT", "NT", "LB", "CB", "FS", "SS"].includes(prospect.position)) {
    result.tackles = Math.floor(2 + random() * 11);
    result.sacks = random() < 0.24 ? Number((random() * 1.5).toFixed(1)) : 0;
    result.defensiveInterceptions = ["CB", "FS", "SS", "LB"].includes(prospect.position) && random() < 0.12 ? 1 : 0;
  }
  return result;
}

function addCollegeStats(first: CollegeStats, second: CollegeStats): CollegeStats {
  return {
    games: first.games + second.games,
    passYards: first.passYards + second.passYards,
    passTouchdowns: first.passTouchdowns + second.passTouchdowns,
    interceptions: first.interceptions + second.interceptions,
    rushYards: first.rushYards + second.rushYards,
    rushTouchdowns: first.rushTouchdowns + second.rushTouchdowns,
    receptions: first.receptions + second.receptions,
    receivingYards: first.receivingYards + second.receivingYards,
    receivingTouchdowns: first.receivingTouchdowns + second.receivingTouchdowns,
    tackles: first.tackles + second.tackles,
    sacks: first.sacks + second.sacks,
    defensiveInterceptions: first.defensiveInterceptions + second.defensiveInterceptions,
  };
}

function performanceScore(prospect: DraftProspect, weekStats: CollegeWeekStat) {
  return weekStats.passYards + weekStats.rushYards + weekStats.receivingYards +
    (weekStats.passTouchdowns + weekStats.rushTouchdowns + weekStats.receivingTouchdowns) * 55 +
    weekStats.sacks * 45 + weekStats.tackles * 4 + weekStats.defensiveInterceptions * 35 +
    prospect.overall * 0.2;
}

function generateCombine(prospect: DraftProspect, random: () => number): CombineResults {
  const metrics: CombineResults = {
    fortyYardDash: Number(clamp(5.2 - (prospect.attributes.speed - 50) * 0.012 + (random() - 0.5) * 0.12, 4.22, 5.35).toFixed(2)),
    benchPress: clamp(Math.round(8 + prospect.attributes.strength * 0.25 + (random() - 0.5) * 6), 8, 45),
    verticalJump: clamp(Math.round(19 + prospect.attributes.jumping * 0.22 + (random() - 0.5) * 5), 20, 46),
    broadJump: clamp(Math.round(88 + prospect.attributes.jumping * 0.55 + (random() - 0.5) * 9), 90, 150),
    threeCone: Number(clamp(8.7 - prospect.attributes.changeOfDirection * 0.014 + (random() - 0.5) * 0.16, 6.55, 8.8).toFixed(2)),
    shuttle: Number(clamp(5.25 - prospect.attributes.changeOfDirection * 0.012 + (random() - 0.5) * 0.12, 3.75, 5.35).toFixed(2)),
  };
  if (prospect.position === "QB") {
    metrics.throwVelocity = clamp(Math.round(38 + prospect.attributes.throwPower * 0.27 + random() * 4), 40, 66);
    metrics.targetAccuracy = clamp(Math.round(58 + prospect.attributes.throwAccuracy * 0.35 + random() * 8), 60, 99);
  }
  return metrics;
}

function applyCombine(prospect: DraftProspect, combine: CombineResults): DraftProspect {
  const attributes = {
    ...prospect.attributes,
    speed: clamp(Math.round(100 - (combine.fortyYardDash - 4.25) * 32), 40, 99),
    strength: clamp(Math.round(45 + combine.benchPress * 1.35), 40, 99),
    jumping: clamp(Math.round(45 + (combine.verticalJump - 20) * 1.7), 40, 99),
    changeOfDirection: clamp(Math.round(100 - (combine.shuttle - 3.75) * 24), 40, 99),
  };
  if (combine.throwVelocity !== undefined) {
    attributes.throwPower = clamp(Math.round(combine.throwVelocity * 1.5), 40, 99);
  }
  if (combine.targetAccuracy !== undefined) {
    attributes.throwAccuracy = clamp(combine.targetAccuracy, 40, 99);
  }
  const cappedAttributes = capAttributesAtOverall(
    prospect.position,
    attributes,
    prospect.overallCeiling ?? 80,
  );
  const ratingCaps = Object.fromEntries(PROSPECT_ATTRIBUTES.map((attribute) => [
    attribute,
    Math.max(prospect.ratingCaps[attribute], cappedAttributes[attribute]),
  ])) as ProspectAttributes;
  return {
    ...prospect,
    combine,
    attributes: cappedAttributes,
    ratingCaps,
    overall: calculatePositionOverall(prospect.position, cappedAttributes),
    potential: calculatePositionOverall(prospect.position, ratingCaps),
  };
}

export function teamPositionNeeds(
  roster: DraftRosterPlayer[],
): Record<string, number> {
  const groups = new Map<string, DraftRosterPlayer[]>();
  for (const player of roster) {
    const group = positionGroup(player.position);
    groups.set(group, [...(groups.get(group) ?? []), player]);
  }
  const expectedDepth: Record<string, number> = {
    QB: 2, RB: 3, FB: 1, WR: 5, TE: 2, T: 4, G: 4, C: 2, DE: 3, DT: 3,
    LB: 4, CB: 4, S: 3, K: 1, P: 1,
  };
  return Object.fromEntries(Object.entries(expectedDepth).map(([group, target]) => {
    const players = (groups.get(group) ?? []).sort((first, second) => second.overall - first.overall);
    const starters = players.slice(0, Math.min(2, players.length));
    const average = starters.length
      ? starters.reduce((total, player) => total + player.overall, 0) / starters.length
      : 42;
    const expiringVeterans = players.filter((player) => player.age >= 31 && player.years <= 1).length;
    const need = clamp((target - players.length) * 3 + (76 - average) * 0.42 + expiringVeterans * 3, 0, 18);
    return [group, Math.round(need * 10) / 10];
  }));
}

function prospectDraftScore(prospect: DraftProspect, needs: Record<string, number>, random: () => number) {
  const need = needs[positionGroup(prospect.position)] ?? 0;
  return prospect.overall + prospect.potential * 0.06 + need * 0.62 + random() * 2.4;
}

function isGenerationalProspect(prospect: DraftProspect) {
  return prospect.overall >= 78 && prospect.potential >= 96;
}

function isEligibleForDraftRound(prospect: DraftProspect, round: number) {
  if (["FB", "K", "P"].includes(prospect.position)) return round >= 6;
  return true;
}

function rankForTeam(
  prospects: DraftProspect[],
  needs: Record<string, number>,
  random: () => number,
  round: number,
) {
  return prospects
    .filter((prospect) => isEligibleForDraftRound(prospect, round))
    .map((prospect) => {
      const base = prospectDraftScore(prospect, needs, random);
      const generational = isGenerationalProspect(prospect);
      const quarterbackPriority = prospect.position === "QB" && generational && round === 1 ? 80 : 0;
      const specialistPriority = ["K", "P"].includes(prospect.position) && generational && round < 7 ? 14 : 0;
      return { prospect, score: base + quarterbackPriority + specialistPriority };
    })
    .sort((first, second) =>
      second.score - first.score || first.prospect.id.localeCompare(second.prospect.id),
    )
    .map((entry) => entry.prospect);
}

export function generateMockDraft(
  prospects: DraftProspect[],
  teams: DraftTeam[],
  rosters: Record<string, DraftRosterPlayer[]>,
  picks: DraftPick[],
  random: () => number,
  maxRound = 1,
): MockDraftPick[] {
  const projectedPicks = picks
    .filter((pick) => pick.round <= maxRound)
    .sort((first, second) =>
      first.round - second.round || first.pickNumber - second.pickNumber,
    );
  const available = new Map(prospects.filter((prospect) => !prospect.draftedByTeamId).map((prospect) => [prospect.id, prospect]));
  const projectedRosters = new Map(teams.map((team) => [team.id, [...(rosters[team.id] ?? [])]]));
  const result: MockDraftPick[] = [];

  for (const pick of projectedPicks) {
    const team = teams.find((entry) => entry.id === pick.ownerTeamId);
    if (!team || available.size === 0) continue;
    const needs = teamPositionNeeds(projectedRosters.get(team.id) ?? []);
    const choice = rankForTeam([...available.values()], needs, random, pick.round)[0];
    if (!choice) continue;
    available.delete(choice.id);
    result.push({
      pickNumber: pick.pickNumber,
      round: pick.round,
      pickId: pick.id,
      teamId: team.id,
      prospectId: choice.id,
    });
    projectedRosters.get(team.id)!.push({
      id: choice.id,
      position: choice.position,
      overall: choice.overall,
      age: choice.age,
      years: 4,
    });
  }
  return result;
}

export function chooseCpuProspect(
  prospects: DraftProspect[],
  team: DraftTeam,
  roster: DraftRosterPlayer[],
  round: number,
  random: () => number,
) {
  const needs = teamPositionNeeds(roster);
  return rankForTeam(
    prospects.filter((prospect) => !prospect.draftedByTeamId),
    needs,
    random,
    round,
  )[0];
}

export function tradeFirstOverallForQuarterbackNeed(
  prospects: DraftProspect[],
  teams: DraftTeam[],
  rosters: Record<string, DraftRosterPlayer[]>,
  picks: DraftPick[],
  managedTeamIds: string[],
  random: () => number = Math.random,
): { picks: DraftPick[]; summary?: string } {
  const firstOverall = picks.find((pick) => pick.round === 1 && pick.pickNumber === 1);
  const quarterback = prospects
    .filter((prospect) =>
      prospect.position === "QB" &&
      (isGenerationalProspect(prospect) ||
        prospect.overall >= 75 ||
        prospect.potential >= 90),
    )
    .sort((first, second) => second.overall - first.overall || second.potential - first.potential)[0];
  if (!firstOverall || !quarterback) return { picks };

  const seller = teams.find((team) => team.id === firstOverall.ownerTeamId);
  if (!seller || managedTeamIds.includes(seller.id) ||
    (teamPositionNeeds(rosters[seller.id] ?? []).QB ?? 0) > 3) {
    return { picks };
  }

  const buyer = teams
    .filter((team) => team.id !== seller.id && !managedTeamIds.includes(team.id))
    .map((team) => ({
      team,
      need: teamPositionNeeds(rosters[team.id] ?? []).QB ?? 0,
      package: [1, 2, 3, 4].map((round) =>
        picks.find((pick) => pick.season === firstOverall.season &&
          pick.ownerTeamId === team.id && pick.round === round),
      ),
    }))
    .filter((entry) =>
      entry.need >= 6 &&
      entry.package.slice(0, 3).every(Boolean),
    )
    .sort((first, second) => second.need - first.need || first.team.name.localeCompare(second.team.name))[0];
  if (!buyer) return { picks };

  const qbNeedChance = 0.3 + buyer.need / 18 * 0.45;
  const prospectPremium = isGenerationalProspect(quarterback) ? 0.15 : 0;
  if (random() >= Math.min(0.9, qbNeedChance + prospectPremium)) {
    return { picks };
  }
  const buyerPicks = buyer.package.filter(
    (pick): pick is DraftPick => Boolean(pick),
  );
  const buyerPickIds = new Set(buyerPicks.map((pick) => pick.id));
  const updatedPicks = picks.map((pick) => {
    if (pick.id === firstOverall.id) return { ...pick, ownerTeamId: buyer.team.id };
    if (buyerPickIds.has(pick.id)) return { ...pick, ownerTeamId: seller.id };
    return pick;
  });
  return {
    picks: updatedPicks,
    summary: `${seller.name} traded the first overall pick to ${buyer.team.name} for ${buyerPicks.length} picks, including first-, second-, and third-round selections, to target a top quarterback prospect.`,
  };
}

function weeklyHeadline(prospect: DraftProspect, stat: CollegeWeekStat) {
  if (prospect.position === "QB") return `${stat.passYards} passing yards, ${stat.passTouchdowns} touchdowns`;
  if (["RB", "FB"].includes(prospect.position)) return `${stat.rushYards} rushing yards and ${stat.rushTouchdowns} scores`;
  if (["WR", "TE"].includes(prospect.position)) return `${stat.receptions} catches for ${stat.receivingYards} yards`;
  return `${stat.tackles} tackles${stat.sacks ? ` and ${stat.sacks} sacks` : ""}`;
}

export function advanceDraftWeek(
  draft: DraftClass,
  seasonLength: number,
  teams: DraftTeam[],
  rosters: Record<string, DraftRosterPlayer[]>,
  picks: DraftPick[],
): DraftClass {
  if (draft.status === "complete" || draft.weeksSimulated >= seasonLength) return draft;
  const week = draft.weeksSimulated + 1;
  const random = createSeededRandom(draft.year * 10007 + week * 7919);
  const weekly = draft.prospects.map((prospect) => {
    const stat = randomWeekStats(prospect, week, random);
    return {
      ...prospect,
      weeklyStats: [...prospect.weeklyStats, stat],
      collegeStats: addCollegeStats(prospect.collegeStats, stat),
    };
  });

  const rankedPerformers = [...weekly].sort((first, second) => {
    const firstStats = first.weeklyStats[first.weeklyStats.length - 1];
    const secondStats = second.weeklyStats[second.weeklyStats.length - 1];
    return performanceScore(second, secondStats) - performanceScore(first, firstStats);
  }).slice(0, 3);
  const storylines: DraftStoryline[] = rankedPerformers.map((prospect) => ({
    id: `${draft.year}-week-${week}-performance-${prospect.id}`,
    week,
    prospectId: prospect.id,
    category: "performance",
    headline: `${prospect.name} delivers at ${prospect.college}`,
    detail: `${prospect.position} · ${weeklyHeadline(prospect, prospect.weeklyStats[prospect.weeklyStats.length - 1])}.`,
  }));

  let prospects = weekly;
  let mockDraft = draft.mockDraft;
  let lastMockWeek = draft.lastMockWeek;
  const halfSeason = Math.ceil(seasonLength / 2);
  if (week >= halfSeason) {
    const projectedRounds = week >= Math.ceil(seasonLength * 0.9)
      ? 3
      : week >= Math.ceil(seasonLength * 0.75)
        ? 2
        : 1;
    const previousRanks = new Map(prospects.map((prospect) => [prospect.id, prospect.mockRank]));
    mockDraft = generateMockDraft(
      prospects,
      teams,
      rosters,
      picks,
      createSeededRandom(draft.year * 2131 + week * 1543),
      projectedRounds,
    );
    const rankByProspect = new Map(mockDraft.map((pick) => [pick.prospectId, pick.pickNumber]));
    prospects = prospects.map((prospect) => ({
      ...prospect,
      previousMockRank: previousRanks.get(prospect.id),
      mockRank: rankByProspect.get(prospect.id),
    }));
    const movedProspects = prospects
      .filter((prospect) => prospect.mockRank !== undefined && prospect.previousMockRank !== undefined)
      .sort((first, second) =>
        Math.abs((second.previousMockRank ?? 0) - (second.mockRank ?? 0)) -
        Math.abs((first.previousMockRank ?? 0) - (first.mockRank ?? 0)),
      );
    const mover = movedProspects[0];
    if (mover && mover.previousMockRank !== mover.mockRank) {
      const movement = (mover.previousMockRank ?? 0) - (mover.mockRank ?? 0);
      storylines.push({
        id: `${draft.year}-week-${week}-stock-${mover.id}`,
        week,
        prospectId: mover.id,
        category: "stock",
        headline: `${mover.name} ${movement > 0 ? "climbs" : "slips"} in mock drafts`,
        detail: `Moves from projected pick ${mover.previousMockRank} to ${mover.mockRank} as team needs and the draft order shift.`,
      });
    }
    lastMockWeek = week;
  }

  let next: DraftClass = {
    ...draft,
    weeksSimulated: week,
    prospects,
    mockDraft,
    lastMockWeek,
    storylines: [...draft.storylines, ...storylines].slice(-60),
  };

  if (week === seasonLength) {
    const randomCombine = createSeededRandom(draft.year * 1009 + 17);
    next = {
      ...next,
      status: "ready",
      prospects: next.prospects.map((prospect) => applyCombine(
        prospect,
        generateCombine(prospect, randomCombine),
      )),
    };
    const combineStandout = [...next.prospects].sort((first, second) =>
      (first.combine?.fortyYardDash ?? Number.POSITIVE_INFINITY) -
        (second.combine?.fortyYardDash ?? Number.POSITIVE_INFINITY) ||
      second.attributes.jumping - first.attributes.jumping,
    )[0];
    if (combineStandout?.combine) {
      next = {
        ...next,
        storylines: [...next.storylines, {
          id: `${draft.year}-combine-standout`,
          week,
          prospectId: combineStandout.id,
          category: "combine" as const,
          headline: `${combineStandout.name} posts a standout combine`,
          detail: `${combineStandout.combine.fortyYardDash.toFixed(2)}s 40-yard dash · ${combineStandout.combine.verticalJump}" vertical · ${combineStandout.combine.benchPress} bench reps.`,
        }].slice(-60),
      };
    }
    const awardWinner = [...next.prospects].sort((first, second) => {
      const score = (prospect: DraftProspect) => {
        const stats = prospect.collegeStats;
        const production = stats.passYards + stats.rushYards + stats.receivingYards +
          (stats.passTouchdowns + stats.rushTouchdowns + stats.receivingTouchdowns) * 45 +
          stats.sacks * 35 + stats.tackles * 2;
        return prospect.overall * 3 + production / Math.max(1, stats.games);
      };
      return score(second) - score(first);
    })[0];
    if (awardWinner) {
      next = {
        ...next,
        prospects: next.prospects.map((prospect) => {
          if (prospect.id !== awardWinner.id) return prospect;
          const winner = growRatingCaps(prospect, "college-player-of-the-year");
          return { ...winner, collegePlayerOfTheYear: true };
        }),
        storylines: [...next.storylines, {
          id: `${draft.year}-college-player-of-the-year`,
          week,
          prospectId: awardWinner.id,
          category: "award" as const,
          headline: `${awardWinner.name} earns College Player of the Year`,
          detail: `${awardWinner.college} ${awardWinner.position} closes the season as the nation's top prospect.`,
        }].slice(-60),
      };
    }
  }
  return next;
}

export function scoutProspect(
  draft: DraftClass,
  prospectId: string,
  week = draft.weeksSimulated,
) {
  return {
    ...draft,
    prospects: draft.prospects.map((prospect) =>
      prospect.id === prospectId && prospect.lastScoutedWeek !== week
        ? {
            ...prospect,
            scoutingLevel: Math.min(3, prospect.scoutingLevel + 1),
            lastScoutedWeek: week,
          }
        : prospect,
    ),
  };
}

export function growDraftProspectForPick(prospect: DraftProspect, pickNumber: number) {
  return pickNumber <= 5 ? growRatingCaps(prospect, "top-five-pick") : prospect;
}

export function capDraftProspectForPick(
  prospect: DraftProspect,
  round: number,
): DraftProspect {
  const ceiling = round === 1 ? 80 : round <= 3 ? 78 : round <= 5 ? 77 : 82;
  const attributes = capAttributesAtOverall(
    prospect.position,
    prospect.attributes,
    ceiling,
  );
  return {
    ...prospect,
    attributes,
    overall: calculatePositionOverall(prospect.position, attributes),
  };
}

export function isDraftClass(value: unknown): value is DraftClass {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return typeof draft.year === "number" &&
    typeof draft.weeksSimulated === "number" &&
    ["scouting", "ready", "drafting", "complete"].includes(String(draft.status)) &&
    Array.isArray(draft.prospects) &&
    draft.prospects.every((prospect) => {
      if (!prospect || typeof prospect !== "object") return false;
      const entry = prospect as Record<string, unknown>;
      return typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        (entry.number === undefined || (typeof entry.number === "number" && Number.isInteger(entry.number) && entry.number >= 0 && entry.number <= 99)) &&
        typeof entry.position === "string" &&
        typeof entry.college === "string" &&
        typeof entry.classYear === "number" &&
        typeof entry.overall === "number" &&
        (entry.overallCeiling === undefined ||
          (typeof entry.overallCeiling === "number" &&
            entry.overallCeiling >= 40 &&
            entry.overallCeiling <= 99)) &&
        typeof entry.potential === "number" &&
        (entry.lastScoutedWeek === undefined ||
          (typeof entry.lastScoutedWeek === "number" &&
            Number.isInteger(entry.lastScoutedWeek) &&
            entry.lastScoutedWeek >= 0)) &&
        !!entry.attributes && typeof entry.attributes === "object" &&
        PROSPECT_ATTRIBUTES.every((attribute) =>
          typeof (entry.attributes as Record<string, unknown>)[attribute] === "number",
        ) &&
        !!entry.ratingCaps && typeof entry.ratingCaps === "object" &&
        PROSPECT_ATTRIBUTES.every((attribute) =>
          typeof (entry.ratingCaps as Record<string, unknown>)[attribute] === "number",
        ) &&
        Array.isArray(entry.weeklyStats) &&
        Array.isArray(entry.ratingCapAwards);
    }) &&
    Array.isArray(draft.mockDraft) &&
    typeof draft.lastMockWeek === "number" &&
    Array.isArray(draft.storylines) &&
    !!draft.picksMade &&
    typeof draft.picksMade === "object";
}
