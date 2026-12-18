import { createSeededRandom } from "./schedule-model";
import {
  calculatePositionOverall,
  positionGroup,
  PROSPECT_ATTRIBUTES,
  relevantPositionAttributes,
  type ProspectAttributes,
} from "./draft-model";
import type { InjurySeverity } from "./injury-model";
import type { StatLine } from "./stats-model";

export type PlayerDepthRole = "starter" | "backup";

export type DevelopablePlayer = {
  id: string;
  position: string;
  age: number;
  overall: number;
  yearsExp?: number;
  attributes?: ProspectAttributes;
  ratingCaps?: ProspectAttributes;
  potential?: number;
  speedPeak?: number;
  speedInjuryLoss?: number;
  ratingCapAwards?: string[];
  depthRole?: PlayerDepthRole;
  depthChartOrder?: number;
  recentPerformance?: number[];
  lastSeasonPerformance?: number;
  overallChange?: number;
};

export type PotentialAffectingInjury = {
  severity: InjurySeverity;
  bodyPart: string;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function createPlayerRatings(
  position: string,
  overall: number,
  seed: number,
  regenerateOverall = false,
) {
  const random = createSeededRandom(seed);
  const relevant = new Set(relevantPositionAttributes(position));
  const baselineOverall = regenerateOverall
    ? clamp(Math.round(overall + (random() - 0.5) * 16), 40, 99)
    : overall;
  const attributes = Object.fromEntries(
    PROSPECT_ATTRIBUTES.map((attribute) => [
      attribute,
      relevant.has(attribute)
        ? clamp(Math.round(baselineOverall + (random() - 0.5) * 10), 40, 99)
        : clamp(Math.round(42 + random() * 20), 40, 75),
    ]),
  ) as ProspectAttributes;
  const ratingCaps = Object.fromEntries(
    Object.keys(attributes).map((attribute) => {
      const key = attribute as keyof ProspectAttributes;
      return [
        key,
        relevant.has(key)
          ? clamp(attributes[key] + 5 + Math.floor(random() * 15), attributes[key], 99)
          : attributes[key],
      ];
    }),
  ) as ProspectAttributes;
  const generatedOverall = calculatePositionOverall(position, attributes);
  return {
    attributes,
    ratingCaps,
    speedPeak: attributes.speed,
    overall: generatedOverall,
    potential: calculatePositionOverall(position, ratingCaps),
  };
}

export function playerSeasonPerformance(
  position: string,
  stats: StatLine,
  games: number,
  depthRole: PlayerDepthRole = "starter",
) {
  const roleFactor = depthRole === "backup" ? 2.6 : 1;
  const playedGames = Math.max(1, games);
  const perGame = (value: number | undefined) => (value ?? 0) / playedGames * roleFactor;
  const ratio = (numerator: number | undefined, denominator: number | undefined) =>
    denominator ? (numerator ?? 0) / denominator : 0;
  const group = positionGroup(position);

  if (group === "QB") {
    const attempts = stats.passAttempts ?? 0;
    const completion = ratio(stats.passCompletions, attempts);
    const interceptionRate = ratio(stats.interceptionsThrown, attempts);
    return clamp(
      clamp(perGame(stats.passYards) / 250, 0, 1.5) * 0.35 +
      clamp(perGame(stats.passTouchdowns) / 1.5, 0, 1.5) * 0.28 +
      clamp(completion / 0.64, 0, 1.5) * 0.2 +
      clamp((0.055 - interceptionRate) / 0.035, 0, 1.5) * 0.17,
      0.15,
      1.5,
    );
  }
  if (group === "RB" || group === "FB") {
    return clamp(
      clamp(ratio(stats.rushYards, stats.rushAttempts) / 4.2, 0, 1.5) * 0.38 +
      clamp(perGame(stats.rushYards) / 70, 0, 1.5) * 0.27 +
      clamp(perGame(stats.rushTouchdowns) / 0.55, 0, 1.5) * 0.2 +
      clamp((0.12 - perGame(stats.fumblesLost)) / 0.1, 0, 1.5) * 0.15,
      0.15,
      1.5,
    );
  }
  if (group === "WR" || group === "TE") {
    return clamp(
      clamp(perGame(stats.receivingYards) / (group === "WR" ? 75 : 55), 0, 1.5) * 0.42 +
      clamp(ratio(stats.receptions, stats.targets) / 0.65, 0, 1.5) * 0.22 +
      clamp(perGame(stats.receivingTouchdowns) / 0.45, 0, 1.5) * 0.2 +
      clamp(ratio(stats.receivingYards, stats.targets) / 9, 0, 1.5) * 0.16,
      0.15,
      1.5,
    );
  }
  if (["DE", "DT", "NT", "LB", "OLB", "ILB", "MLB"].includes(position)) {
    return clamp(
      clamp(perGame(stats.tackles) / 5, 0, 1.5) * 0.32 +
      clamp(perGame(stats.defensiveSacks) / 0.35, 0, 1.5) * 0.3 +
      clamp(perGame(stats.tacklesForLoss) / 0.7, 0, 1.5) * 0.2 +
      clamp(perGame(stats.forcedFumbles) / 0.08, 0, 1.5) * 0.1 +
      clamp(perGame(stats.interceptions) / 0.08, 0, 1.5) * 0.08,
      0.15,
      1.5,
    );
  }
  if (["CB", "FS", "SS", "S"].includes(position)) {
    return clamp(
      clamp(perGame(stats.interceptions) / 0.1, 0, 1.5) * 0.35 +
      clamp(perGame(stats.passDeflections) / 0.8, 0, 1.5) * 0.28 +
      clamp(perGame(stats.tackles) / 4, 0, 1.5) * 0.22 +
      clamp(perGame(stats.forcedFumbles) / 0.06, 0, 1.5) * 0.15,
      0.15,
      1.5,
    );
  }
  if (position === "K") {
    return clamp(ratio(stats.fieldGoalsMade, stats.fieldGoalsAttempted) / 0.84, 0.15, 1.5);
  }
  if (position === "P") {
    return clamp(ratio(stats.puntYards, stats.punts) / 44, 0.15, 1.5);
  }
  return 0.72;
}

function ageAdjustment(position: string, age: number) {
  const group = positionGroup(position);
  const peak = group === "QB" ? 29
    : group === "RB" || group === "FB" ? 25
      : group === "WR" || group === "TE" ? 27
        : ["T", "G", "C", "DE", "DT", "NT"].includes(group) ? 28
          : ["K", "P"].includes(group) ? 34
            : 27;
  const youngGrowth = age <= 23 ? 1.5 : age <= 26 ? 0.9 : age <= peak ? 0.3 : 0;
  const decline = Math.max(0, age - peak) * (group === "RB" || group === "FB" ? 0.9 : group === "QB" ? 0.35 : 0.55);
  return youngGrowth - decline;
}

const INJURY_AFFECTED_ATTRIBUTES: Record<
  string,
  (keyof ProspectAttributes)[]
> = {
  ankle: ["speed", "changeOfDirection", "jumping", "strength"],
  back: ["strength", "speed", "blocking", "tackling"],
  calf: ["speed", "changeOfDirection", "jumping", "strength"],
  chest: ["strength", "blocking", "passRush", "tackling", "throwPower"],
  groin: ["speed", "changeOfDirection", "jumping", "strength"],
  hamstring: ["speed", "changeOfDirection", "jumping", "strength"],
  hand: ["ballHandling", "catching", "throwAccuracy", "blocking", "tackling"],
  head: ["awareness", "throwAccuracy", "coverage", "ballHandling"],
  knee: ["speed", "changeOfDirection", "jumping", "strength"],
  quadriceps: ["speed", "changeOfDirection", "jumping", "strength"],
  shoulder: [
    "throwPower",
    "throwAccuracy",
    "strength",
    "catching",
    "tackling",
    "blocking",
    "passRush",
  ],
  foot: ["speed", "changeOfDirection", "jumping", "strength"],
  achilles: ["speed", "changeOfDirection", "jumping", "strength"],
};
const LEG_INJURY_BODY_PARTS = new Set([
  "ankle",
  "calf",
  "foot",
  "groin",
  "hamstring",
  "knee",
  "quadriceps",
  "achilles",
]);

export function applyInjuryPotentialImpact<T extends DevelopablePlayer>(
  player: T,
  injuries: readonly PotentialAffectingInjury[],
): T {
  if (!player.attributes || !player.ratingCaps || injuries.length === 0) {
    return player;
  }
  const relevant = new Set(relevantPositionAttributes(player.position));
  const ratingCaps = { ...player.ratingCaps };
  const attributes = { ...player.attributes };
  let speedInjuryLoss = player.speedInjuryLoss ?? 0;
  for (const injury of injuries) {
    if (injury.severity !== "severe" && injury.severity !== "critical") {
      continue;
    }
    const bodyPart = injury.bodyPart.toLowerCase();
    const affectedAttributes =
      INJURY_AFFECTED_ATTRIBUTES[bodyPart] ?? relevantPositionAttributes(player.position);
    const reduction = injury.severity === "critical" ? 5 : 2;
    for (const attribute of affectedAttributes) {
      if (!relevant.has(attribute)) continue;
      ratingCaps[attribute] = Math.max(
        attributes[attribute],
        ratingCaps[attribute] - reduction,
      );
    }
    if (
      LEG_INJURY_BODY_PARTS.has(bodyPart) &&
      affectedAttributes.includes("speed") &&
      relevant.has("speed")
    ) {
      attributes.speed = Math.max(40, attributes.speed - reduction);
      speedInjuryLoss += reduction;
    }
  }
  const overall = calculatePositionOverall(player.position, attributes);
  return {
    ...player,
    attributes,
    ratingCaps,
    overall,
    speedInjuryLoss,
    potential: calculatePositionOverall(player.position, ratingCaps),
  };
}

export function developPlayerForSeason<T extends DevelopablePlayer>(
  player: T,
  stats: StatLine,
  games: number,
  peerPerformance: number[],
  season: number,
): T {
  if (!player.attributes || !player.ratingCaps) {
    return {
      ...player,
      age: player.age + 1,
      yearsExp: (player.yearsExp ?? Math.max(0, player.age - 22)) + 1,
      overallChange: 0,
    };
  }
  const rawPerformance = playerSeasonPerformance(player.position, stats, games, player.depthRole);
  const sortedPeers = [...peerPerformance].sort((first, second) => first - second);
  const rank = sortedPeers.findIndex((score) => score >= rawPerformance);
  const percentile = sortedPeers.length > 1
    ? Math.max(0, rank) / (sortedPeers.length - 1)
    : 0.5;
  const performance = clamp(rawPerformance * 0.78 + (0.55 + percentile * 0.8) * 0.22, 0.2, 1.5);
  const random = createSeededRandom(
    [...player.id].reduce((sum, character) => sum + character.charCodeAt(0), season * 97),
  );
  const delta = clamp(
    Math.round((performance - 0.68) * 20 + ageAdjustment(player.position, player.age) + (random() - 0.5) * 2),
    -9,
    12,
  );
  const attributes = { ...player.attributes };
  const ratingCaps = { ...player.ratingCaps };
  const relevant = relevantPositionAttributes(player.position);
  for (const [index, attribute] of relevant.entries()) {
    if (attribute === "speed") continue;
    const variation = (index % 3) - 1;
    const growth = delta + variation;
    if (performance >= 1.2 && growth > 0) {
      ratingCaps[attribute] = clamp(ratingCaps[attribute] + 1, ratingCaps[attribute], 99);
    }
    attributes[attribute] = clamp(
      attributes[attribute] + growth,
      40,
      ratingCaps[attribute],
    );
  }
  let speedPeak = Math.max(player.speedPeak ?? player.attributes.speed, player.attributes.speed);
  if (relevant.includes("speed")) {
    const group = positionGroup(player.position);
    const speedPeakAge = group === "RB" || group === "FB" ? 28
      : group === "QB" ? 33
        : group === "K" || group === "P" ? 40
          : 31;
    let speedDelta = 0;
    if (player.age <= speedPeakAge && performance >= 1.4 && random() < 0.015) {
      speedDelta = 2;
    } else if (player.age <= speedPeakAge && performance >= 1.15 && random() < 0.12) {
      speedDelta = 1;
    } else if (player.age > speedPeakAge) {
      speedDelta = -Math.min(2, Math.floor((player.age - speedPeakAge + 1) / 2));
    }
    if (speedDelta > 0) {
      attributes.speed = clamp(
        attributes.speed + speedDelta,
        40,
        ratingCaps.speed,
      );
      speedPeak = Math.max(speedPeak, attributes.speed);
    } else if (speedDelta < 0) {
      const speedFloor = Math.max(40, speedPeak - 9 - (player.speedInjuryLoss ?? 0));
      attributes.speed = Math.max(speedFloor, attributes.speed + speedDelta);
    }
  }
  const overall = calculatePositionOverall(player.position, attributes);
  const recentPerformance = [...(player.recentPerformance ?? []), performance].slice(-3);
  return {
    ...player,
    attributes,
    ratingCaps,
    speedPeak,
    overall,
    potential: calculatePositionOverall(player.position, ratingCaps),
    age: player.age + 1,
    yearsExp: (player.yearsExp ?? Math.max(0, player.age - 22)) + 1,
    recentPerformance,
    lastSeasonPerformance: performance,
    overallChange: overall - player.overall,
  };
}

export type PreseasonDevelopmentResult<T extends DevelopablePlayer> = {
  player: T;
  overallChange: number;
  exceptional: boolean;
};

export function developPlayerForPreseason<T extends DevelopablePlayer>(
  player: T,
  random: () => number,
  participationShare: number,
): PreseasonDevelopmentResult<T> {
  if (!player.attributes || !player.ratingCaps) {
    return { player, overallChange: 0, exceptional: false };
  }
  const share = clamp(participationShare, 0, 1);
  const young = player.age <= 25 || (player.yearsExp ?? 0) === 0;
  const performance = random() + clamp((player.overall - 70) / 1000, -0.03, 0.02);
  const exceptional = young && share >= 0.65 && performance >= 0.9985;
  const strong = performance >= 0.76;
  const poor = performance <= 0.08;
  const change = exceptional
    ? 2
    : strong && random() < (young ? 0.34 : 0.12) * share
      ? 1
      : poor && random() < (young ? 0.12 : 0.24) * share
        ? -1
        : 0;
  if (!change) return { player, overallChange: 0, exceptional: false };

  const attributes = { ...player.attributes };
  const ratingCaps = { ...player.ratingCaps };
  for (const attribute of relevantPositionAttributes(player.position)) {
    if (attribute === "speed") continue;
    if (change > 0 && exceptional) {
      ratingCaps[attribute] = Math.min(99, ratingCaps[attribute] + 1);
    }
    attributes[attribute] = clamp(
      attributes[attribute] + change,
      40,
      ratingCaps[attribute],
    );
  }
  const overall = calculatePositionOverall(player.position, attributes);
  return {
    player: {
      ...player,
      attributes,
      ratingCaps,
      overall,
      potential: calculatePositionOverall(player.position, ratingCaps),
      overallChange: overall - player.overall,
    },
    overallChange: overall - player.overall,
    exceptional: exceptional && overall > player.overall,
  };
}

export function shouldRetireAfterInjury(
  player: Pick<DevelopablePlayer, "id" | "position" | "age" | "overall" | "lastSeasonPerformance">,
  season: number,
) {
  const group = positionGroup(player.position);
  const threshold = group === "QB" ? 39
    : group === "RB" || group === "FB" ? 30
      : group === "WR" || group === "TE" ? 32
        : ["T", "G", "C", "DE", "DT", "NT"].includes(group) ? 33
          : ["K", "P"].includes(group) ? 39
            : 32;
  const annualRisk = 0.0015 + Math.max(0, player.age - threshold) *
    (group === "RB" || group === "FB" ? 0.014 : group === "QB" ? 0.008 : 0.01);
  const performanceProtection = player.lastSeasonPerformance && player.lastSeasonPerformance >= 1.1 ? 0.55 : 1;
  const chance = clamp(annualRisk * performanceProtection, 0, 0.45);
  const random = createSeededRandom(
    [...player.id].reduce((sum, character) => sum + character.charCodeAt(0), season * 193),
  );
  return random() < chance;
}

const STARTER_COUNTS: Record<string, number> = {
  QB: 1, RB: 1, FB: 1, WR: 3, TE: 1, T: 2, G: 2, C: 1, DE: 2,
  DT: 2, LB: 3, CB: 2, S: 2, K: 1, P: 1,
};

export function assignDepthRoles<T extends DevelopablePlayer & { depthRole?: PlayerDepthRole }>(
  roster: T[],
): T[] {
  const grouped = new Map<string, T[]>();
  for (const player of roster) {
    const group = positionGroup(player.position);
    grouped.set(group, [...(grouped.get(group) ?? []), player]);
  }
  const roles = new Map<string, PlayerDepthRole>();
  for (const [group, players] of grouped) {
    const hasManualOrder = players.some(
      (player) => player.depthChartOrder !== undefined,
    );
    const sorted = [...players].sort((first, second) => {
      if (hasManualOrder) {
        const orderDifference =
          (first.depthChartOrder ?? Number.MAX_SAFE_INTEGER) -
          (second.depthChartOrder ?? Number.MAX_SAFE_INTEGER);
        if (orderDifference !== 0) return orderDifference;
      }
      const firstScore = first.overall + ((first.lastSeasonPerformance ?? 0.7) - 0.7) * 15;
      const secondScore = second.overall + ((second.lastSeasonPerformance ?? 0.7) - 0.7) * 15;
      return secondScore - firstScore;
    });
    sorted.forEach((player, index) => {
      roles.set(player.id, index < (STARTER_COUNTS[group] ?? 1) ? "starter" : "backup");
    });
  }
  return roster.map((player) => ({ ...player, depthRole: roles.get(player.id) ?? "backup" }));
}
