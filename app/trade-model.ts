import type { PlayerSeasonStat } from "./stats-model";

export type TradePlayer = {
  id: string;
  name: string;
  position: string;
  overall: number;
  age: number;
  years: number;
  yearsExp?: number;
};

export type DraftPick = {
  id: string;
  season: number;
  round: number;
  pickNumber: number;
  originalTeamId: string;
  ownerTeamId: string;
};

export type TradeTerms = {
  id: string;
  fromTeamId: string;
  toTeamId: string;
  fromPlayerIds: string[];
  toPlayerIds: string[];
  fromPickIds: string[];
  toPickIds: string[];
};

export type TradeOffer = TradeTerms & {
  season: number;
  week: number;
};

export type TradeHistoryEntry = {
  id: string;
  season: number;
  week: number;
  summary: string;
  forcedByRequest?: boolean;
};

const PICK_VALUES = [
  3000, 2600, 2200, 1800, 1700, 1600, 1500, 1400,
  1350, 1300, 1250, 1200, 1150, 1100, 1050, 1000,
  950, 900, 875, 850, 800, 780, 760, 740,
  720, 700, 680, 660, 640, 620, 600, 590,
  580, 560, 550, 540, 530, 520, 510, 500,
  490, 480, 470, 460, 450, 440, 430, 420,
  410, 400, 390, 380, 370, 360, 350, 340,
  330, 320, 310, 300, 292, 284, 276, 270,
  265, 260, 255, 250, 245, 240, 235, 230,
  225, 220, 215, 210, 205, 200, 195, 190,
  185, 180, 175, 170, 165, 160, 155, 150,
  145, 140, 136, 132, 128, 124, 120, 116,
  112, 108, 104, 100, 96, 92, 88, 86,
  84, 82, 80, 78, 76, 74, 72, 70,
  68, 66, 64, 62, 60, 58, 56, 54,
  52, 50, 49, 48, 47, 46, 45, 44,
  43, 42, 41, 40, 39.5, 39, 38.5, 38,
  37.5, 37, 36.5, 36, 35.5, 35, 34.5, 34,
  33.5, 33, 32.6, 32.2, 31.8, 31.4, 31,
  31.6, 31.2, 30.8, 30.4, 30, 29.6, 29.2, 28.8, 28.4,
  28, 27.6, 27.2, 26.8, 26.4, 26, 25.6, 25.2,
  24.8, 24.4, 24, 23.6, 23.2, 22.8, 22.4, 22,
  21.6, 21.2, 20.8, 20.4, 20, 19.6, 19.2, 18.8,
  18.4, 18, 17.6, 17.2, 16.8, 16.4, 16, 15.6,
  15.2, 14.8, 14.4, 14, 13.6, 13.2, 12.8, 12.4,
  12, 11.6, 11.2, 10.8, 10.4, 10, 9.6, 9.2,
  8.8, 8.4, 8, 7.6, 7.2, 6.8, 6.4, 6,
  5.6, 5.2, 4.8, 4.4, 4, 3.6, 3.3, 3,
];

export function getDraftPickValue(pickNumber: number) {
  if (!Number.isFinite(pickNumber) || pickNumber < 1) return 0;
  if (pickNumber <= PICK_VALUES.length) return PICK_VALUES[Math.floor(pickNumber) - 1];
  if (pickNumber <= 244) return Math.round(Math.max(0, 2.9 - (pickNumber - 225) * 0.1) * 100) / 100;
  if (pickNumber <= 256) return Math.round(Math.max(0.4, 1 - (pickNumber - 244) * 0.05) * 100) / 100;
  return 0.1;
}

export function createDraftPicks(
  teams: { id: string; name: string; wins: number; losses: number; ties: number; previousFinishPosition?: number }[],
  season: number,
  options: { rounds?: number; snake?: boolean } = {},
): DraftPick[] {
  const draftOrder = getDraftOrder(teams);
  const rounds = Math.max(1, Math.min(20, Math.trunc(options.rounds ?? 7)));
  return Array.from({ length: rounds }, (_, roundIndex) => {
    const roundOrder =
      options.snake && roundIndex % 2 === 1
        ? [...draftOrder].reverse()
        : draftOrder;
    return roundOrder.map((team, teamIndex) => {
      const round = roundIndex + 1;
      const pickNumber = roundIndex * draftOrder.length + teamIndex + 1;
      return {
        id: `${season}-${round}-${team.id}`,
        season,
        round,
        pickNumber,
        originalTeamId: team.id,
        ownerTeamId: team.id,
      };
    });
  }).flat();
}

function getDraftOrder(
  teams: { id: string; name: string; wins: number; losses: number; ties: number; previousFinishPosition?: number }[],
) {
  return [...teams].sort((first, second) => {
    const firstGames = first.wins + first.losses + first.ties;
    const secondGames = second.wins + second.losses + second.ties;
    const firstPercentage = firstGames ? (first.wins + first.ties / 2) / firstGames : 0;
    const secondPercentage = secondGames ? (second.wins + second.ties / 2) / secondGames : 0;
    return firstPercentage - secondPercentage ||
      (second.previousFinishPosition ?? 0) - (first.previousFinishPosition ?? 0) ||
      first.name.localeCompare(second.name);
  });
}

export function reorderDraftPicks(
  picks: DraftPick[],
  teams: { id: string; name: string; wins: number; losses: number; ties: number; previousFinishPosition?: number }[],
  snake = false,
) {
  const draftOrder = getDraftOrder(teams);
  const slotByTeam = new Map(draftOrder.map((team, index) => [team.id, index]));
  return picks.map((pick) => {
    const slot = slotByTeam.get(pick.originalTeamId);
    if (slot === undefined) return pick;
    const roundSlot =
      snake && pick.round % 2 === 0
        ? draftOrder.length - 1 - slot
        : slot;
    return {
      ...pick,
      pickNumber: (pick.round - 1) * draftOrder.length + roundSlot + 1,
    };
  });
}

function productionFactor(stats: PlayerSeasonStat[]) {
  const currentSeason = Math.max(0, ...stats.map((season) => season.season));
  const recent = stats
    .filter((season) => season.phase === "regular" && season.season <= currentSeason)
    .sort((first, second) => second.season - first.season)
    .slice(0, 3);
  if (recent.length === 0) return 1;

  const weights = [0.6, 0.28, 0.12];
  const production = recent.reduce((total, season, index) => {
    const line = season.stats;
    const yards = (line.passYards ?? 0) + (line.rushYards ?? 0) + (line.receivingYards ?? 0);
    const touchdowns =
      (line.passTouchdowns ?? 0) + (line.rushTouchdowns ?? 0) + (line.receivingTouchdowns ?? 0);
    const impact =
      Math.min(1, yards / 5000) * 0.45 +
      Math.min(1, touchdowns / 40) * 0.3 +
      Math.min(1, (line.defensiveSacks ?? 0) / 20) * 0.1 +
      Math.min(1, (line.interceptions ?? 0) / 8) * 0.08 +
      Math.min(1, (line.tackles ?? 0) / 150) * 0.07;
    return total + impact * (weights[index] ?? 0);
  }, 0);
  return 1 + Math.min(0.9, production);
}

export function getPlayerTradeValue(player: TradePlayer, stats: PlayerSeasonStat[]) {
  const overall = Math.max(60, Math.min(99, player.overall));
  const ratingValue = ((overall - 60) / 39) ** 2 * 3000;
  const ageFactor = Math.max(0.08, 1.35 - Math.max(0, player.age - 22) * 0.055);
  const rookieFactor = player.yearsExp === 0 ? 1.15 : 1;
  return Math.round(ratingValue * ageFactor * rookieFactor * productionFactor(stats));
}

export function getCpuTradeWillingness(player: TradePlayer) {
  let willingness = 0.08;
  if (player.overall < 70) willingness += 0.3;
  else if (player.overall < 78) willingness += 0.2;
  else if (player.overall < 86) willingness += 0.08;
  else if (player.overall >= 95) willingness -= 0.15;
  if (player.age >= 34) willingness += 0.25;
  else if (player.age >= 30) willingness += 0.15;
  if (player.years <= 1) willingness += 0.18;
  if (player.yearsExp === 0) willingness -= 0.15;
  return Math.max(0.01, Math.min(0.85, willingness));
}

export function findPickPackage(
  picks: DraftPick[],
  ownerTeamId: string,
  targetValue: number,
  maxPicks = 3,
) {
  const available = picks
    .filter((pick) => pick.ownerTeamId === ownerTeamId)
    .sort((first, second) => getDraftPickValue(first.pickNumber) - getDraftPickValue(second.pickNumber));
  let best: DraftPick[] = [];
  let bestDifference = Number.POSITIVE_INFINITY;
  const consider = (packagePicks: DraftPick[]) => {
    const total = packagePicks.reduce((sum, pick) => sum + getDraftPickValue(pick.pickNumber), 0);
    const difference = Math.abs(total - targetValue);
    if (difference < bestDifference) {
      best = packagePicks;
      bestDifference = difference;
    }
  };
  const search = (start: number, packagePicks: DraftPick[]) => {
    if (packagePicks.length > 0) consider(packagePicks);
    if (packagePicks.length === maxPicks) return;
    for (let index = start; index < available.length; index += 1) {
      search(index + 1, [...packagePicks, available[index]]);
    }
  };
  search(0, []);
  return best;
}

export function playerValueForOffer(
  playerIds: string[],
  rosters: Record<string, TradePlayer[]>,
  stats: PlayerSeasonStat[],
) {
  const players = Object.values(rosters).flat();
  return playerIds.reduce((total, id) => {
    const player = players.find((entry) => entry.id === id);
    return total + (player ? getPlayerTradeValue(player, stats.filter((entry) => entry.playerId === id)) : 0);
  }, 0);
}

export function pickValueForOffer(pickIds: string[], picks: DraftPick[]) {
  return pickIds.reduce((total, id) => {
    const pick = picks.find((entry) => entry.id === id);
    return total + (pick ? getDraftPickValue(pick.pickNumber) : 0);
  }, 0);
}

type SuggestionAsset = {
  id: string;
  type: "player" | "pick";
  value: number;
};

function findClosestAssetPackage(
  assets: SuggestionAsset[],
  targetValue: number,
  maxAssets = 3,
) {
  let best: SuggestionAsset[] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  const search = (
    start: number,
    selected: SuggestionAsset[],
    value: number,
  ) => {
    if (selected.length > 0) {
      const score =
        Math.abs(value - targetValue) +
        Math.max(0, selected.length - 1) * targetValue * 0.012;
      if (score < bestScore) {
        best = selected;
        bestScore = score;
      }
    }
    if (selected.length >= maxAssets) return;
    for (let index = start; index < assets.length; index += 1) {
      search(
        index + 1,
        [...selected, assets[index]],
        value + assets[index].value,
      );
    }
  };
  search(0, [], 0);
  return best;
}

export function generateTradeSuggestions({
  teams,
  userTeamId,
  offeredPlayerIds,
  offeredPickIds,
  rosters,
  picks,
  stats,
  season,
  week,
  random = Math.random,
  maxOffers = 5,
}: {
  teams: { id: string }[];
  userTeamId: string;
  offeredPlayerIds: string[];
  offeredPickIds: string[];
  rosters: Record<string, TradePlayer[]>;
  picks: DraftPick[];
  stats: PlayerSeasonStat[];
  season: number;
  week: number;
  random?: () => number;
  maxOffers?: number;
}): TradeOffer[] {
  const playerStats = new Map<string, PlayerSeasonStat[]>();
  for (const stat of stats) {
    playerStats.set(stat.playerId, [
      ...(playerStats.get(stat.playerId) ?? []),
      stat,
    ]);
  }
  const offeredValue =
    playerValueForOffer(offeredPlayerIds, rosters, stats) +
    pickValueForOffer(offeredPickIds, picks);
  if (offeredValue <= 0) return [];

  const suggestions: {
    offer: TradeOffer;
    closeness: number;
  }[] = [];
  for (const team of teams) {
    if (team.id === userTeamId) continue;
    const targetRatio =
      random() < 0.08
        ? 0.78 + random() * 0.1
        : random() < 0.09
          ? 1.16 + random() * 0.12
          : 0.92 + random() * 0.14;
    const targetValue = offeredValue * targetRatio;
    const playerAssets = (rosters[team.id] ?? [])
      .filter((player) => random() < getCpuTradeWillingness(player))
      .map((player) => ({
        id: player.id,
        type: "player" as const,
        value: getPlayerTradeValue(
          player,
          playerStats.get(player.id) ?? [],
        ),
      }))
      .filter((asset) => asset.value > 0)
      .sort((first, second) => second.value - first.value)
      .slice(0, 20);
    const pickAssets = picks
      .filter(
        (pick) =>
          pick.ownerTeamId === team.id && pick.season <= season + 2,
      )
      .map((pick) => ({
        id: pick.id,
        type: "pick" as const,
        value: getDraftPickValue(pick.pickNumber),
      }))
      .filter((asset) => asset.value > 0)
      .sort(
        (first, second) =>
          Math.abs(first.value - targetValue) -
            Math.abs(second.value - targetValue) ||
          second.value - first.value,
      )
      .slice(0, 12);
    const assets = [...playerAssets, ...pickAssets];
    const packageAssets = findClosestAssetPackage(assets, targetValue);
    const returnValue = packageAssets.reduce(
      (total, asset) => total + asset.value,
      0,
    );
    const ratio = returnValue / offeredValue;
    if (
      packageAssets.length === 0 ||
      ratio < 0.65 ||
      ratio > 1.35
    ) {
      continue;
    }
    suggestions.push({
      offer: {
        id: `suggested-${season}-${week}-${team.id}-${Math.floor(random() * 1_000_000_000)}`,
        season,
        week,
        fromTeamId: team.id,
        toTeamId: userTeamId,
        fromPlayerIds: packageAssets
          .filter((asset) => asset.type === "player")
          .map((asset) => asset.id),
        toPlayerIds: [...offeredPlayerIds],
        fromPickIds: packageAssets
          .filter((asset) => asset.type === "pick")
          .map((asset) => asset.id),
        toPickIds: [...offeredPickIds],
      },
      closeness: Math.abs(1 - ratio),
    });
  }

  return suggestions
    .sort(
      (first, second) =>
        first.closeness - second.closeness ||
        random() - 0.5,
    )
    .slice(0, Math.max(1, Math.trunc(maxOffers)))
    .map(({ offer }) => offer);
}
