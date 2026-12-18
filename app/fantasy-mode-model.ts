import { parseCsvRecords } from './league-csv';
import { simulateGameScore } from './game-simulation-model';
import {
  generateProspectName,
  PROSPECT_ATTRIBUTES,
  type ProspectAttributes,
} from './draft-model';
import { createSeededRandom } from './schedule-model';
import {
  recordGameStats,
  type LeagueStats,
  type PlayerGameStat,
  type StatLine,
  type StatPlayer,
  type StatTeam,
} from './stats-model';

export type FantasyStartingSlots = {
  QB: number;
  RB: number;
  WR: number;
  TE: number;
  FLEX: number;
  K: number;
  DEF: number;
};

export type FantasyRealTeam = StatTeam & {
  shortName?: string;
};

export type FantasyScoringSettings = {
  passYard: number;
  passTouchdown: number;
  interceptionThrown: number;
  rushYard: number;
  rushTouchdown: number;
  reception: number;
  receivingYard: number;
  receivingTouchdown: number;
  fumbleLost: number;
  offensiveFumbleTouchdown: number;
  returnTouchdown: number;
  twoPointConversion: number;
  fieldGoal0To39: number;
  fieldGoal40To49: number;
  fieldGoal50Plus: number;
  extraPoint: number;
  missedExtraPoint: number;
  defensiveSack: number;
  defensiveInterception: number;
  forcedFumble: number;
  fumbleRecovery: number;
  safety: number;
  blockedKick: number;
  defensiveTouchdown: number;
  pointsAllowed0: number;
  pointsAllowed1To6: number;
  pointsAllowed7To13: number;
  pointsAllowed14To20: number;
  pointsAllowed21To27: number;
  pointsAllowed28To34: number;
  pointsAllowed35Plus: number;
};

export type FantasySettings = {
  cpuTeamCount: number;
  startingSlots: FantasyStartingSlots;
  benchSlots: number;
  irSlots: number;
  draftOrder: 'snake' | 'normal';
  topBracketTeams: number;
  thirdPlaceGame: boolean;
  fifthPlaceGame: boolean;
  bottomBracketTeams: number;
  championshipBracketName: string;
  bottomBracketName: string;
  scoring: FantasyScoringSettings;
};

export type FantasyPlayer = StatPlayer & {
  overall: number;
  teamId: string;
  teamName: string;
  age: number;
  injuryRisk: number;
  isRookie: boolean;
};

export type FantasyAsset =
  | { id: string; kind: 'player'; playerId: string }
  | { id: string; kind: 'defense'; teamId: string };

export type FantasyTeam = {
  id: string;
  name: string;
  isUser: boolean;
  rosterIds: string[];
  starterIds: string[];
  lineupIsCustom: boolean;
  irIds: string[];
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
};

export type FantasyPlayerGameLog = {
  season: number;
  week: number;
  position?: string;
  stats: StatLine;
  fantasyPoints: number;
};

export type FantasyPlayerOwnership = {
  playerId: string;
  season: number;
  teamId: string;
  teamName: string;
  acquiredWeek: number;
  releasedWeek?: number;
};

export type FantasyMatchup = {
  id: string;
  week: number;
  homeTeamId: string;
  awayTeamId: string;
  bracket: 'regular' | 'top' | 'bottom' | 'third' | 'fifth' | 'seventh';
  label: string;
  homePoints?: number;
  awayPoints?: number;
  homeRosterIds?: string[];
  awayRosterIds?: string[];
  homeStarterIds?: string[];
  awayStarterIds?: string[];
  homeIrIds?: string[];
  awayIrIds?: string[];
  winnerTeamId?: string;
  loserTeamId?: string;
};

export type FantasySeasonHistory = {
  season: number;
  championTeamId?: string;
  teams: Array<{ id: string; name: string }>;
  standings: Array<{
    teamId: string;
    teamName: string;
    wins: number;
    losses: number;
    ties: number;
    pointsFor: number;
    pointsAgainst: number;
  }>;
  playoffSchedule: FantasyMatchup[];
  positionLeaders: Array<{
    position: string;
    name: string;
    teamName: string;
    points: number;
  }>;
};

export type FantasySave = {
  version: 1;
  mode: 'fantasy';
  phase: 'setup' | 'draft' | 'regular' | 'playoffs' | 'offseason';
  season: number;
  week: number;
  settings: FantasySettings;
  userTeamId: string;
  realTeams: FantasyRealTeam[];
  players: FantasyPlayer[];
  assets: FantasyAsset[];
  fantasyTeams: FantasyTeam[];
  draftPickNumber: number;
  draftOrder: string[];
  regularSchedule: FantasyMatchup[];
  playoffSchedule: FantasyMatchup[];
  playerWeekStats: Record<string, Record<string, StatLine>>;
  defenseWeekPoints: Record<string, Record<string, number>>;
  playerGameLogs: Record<string, FantasyPlayerGameLog[]>;
  playerOwnershipHistory: FantasyPlayerOwnership[];
  seasonHistory: FantasySeasonHistory[];
  waiverOrder: string[];
  lastWaiverClaimTeamId?: string;
};

export const DEFAULT_FANTASY_SETTINGS: FantasySettings = {
  cpuTeamCount: 9,
  startingSlots: {
    QB: 1,
    RB: 2,
    WR: 2,
    TE: 1,
    FLEX: 1,
    K: 1,
    DEF: 1,
  },
  benchSlots: 6,
  irSlots: 1,
  draftOrder: 'snake',
  topBracketTeams: 4,
  thirdPlaceGame: true,
  fifthPlaceGame: true,
  bottomBracketTeams: 4,
  championshipBracketName: 'Championship Bracket',
  bottomBracketName: 'The Basement Bracket',
  scoring: {
    passYard: 0.04,
    passTouchdown: 4,
    interceptionThrown: -2,
    rushYard: 0.1,
    rushTouchdown: 6,
    reception: 1,
    receivingYard: 0.1,
    receivingTouchdown: 6,
    fumbleLost: -2,
    offensiveFumbleTouchdown: 6,
    returnTouchdown: 6,
    twoPointConversion: 2,
    fieldGoal0To39: 3,
    fieldGoal40To49: 4,
    fieldGoal50Plus: 5,
    extraPoint: 1,
    missedExtraPoint: -1,
    defensiveSack: 1,
    defensiveInterception: 2,
    forcedFumble: 1,
    fumbleRecovery: 2,
    safety: 2,
    blockedKick: 2,
    defensiveTouchdown: 6,
    pointsAllowed0: 10,
    pointsAllowed1To6: 7,
    pointsAllowed7To13: 4,
    pointsAllowed14To20: 1,
    pointsAllowed21To27: 0,
    pointsAllowed28To34: -1,
    pointsAllowed35Plus: -4,
  },
};

function rookieNameSeed(id: string) {
  let seed = 2166136261;
  for (const character of id) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  }
  return seed >>> 0;
}

export function normalizeFantasySave(value: unknown): FantasySave {
  if (!isFantasySave(value)) {
    throw new Error('Fantasy save data is invalid.');
  }
  const savedSettings = value.settings as Partial<FantasySettings>;
  const savedScoring = (savedSettings.scoring ?? {}) as Partial<FantasyScoringSettings>;
  const scoring = { ...DEFAULT_FANTASY_SETTINGS.scoring };
  for (const key of Object.keys(scoring) as Array<keyof FantasyScoringSettings>) {
    const savedValue = savedScoring[key];
    if (savedValue === undefined) continue;
    if (!Number.isFinite(savedValue)) {
      throw new Error(`Fantasy scoring setting "${key}" is invalid.`);
    }
    scoring[key] = savedValue;
  }
  const players = value.players.map((player, index) =>
    player.isRookie &&
    player.id.startsWith('rookie-') &&
    /^.+ Rookie \d{4}-\d+$/.test(player.name)
      ? {
          ...player,
          name: generateProspectName(
            index,
            createSeededRandom(rookieNameSeed(player.id)),
          ),
        }
      : player,
  );
  const normalized: FantasySave = {
    ...value,
    players,
    fantasyTeams: value.fantasyTeams.map((team) => ({
      ...team,
      starterIds: Array.isArray(team.starterIds) ? team.starterIds : [],
      lineupIsCustom:
        typeof team.lineupIsCustom === 'boolean' ? team.lineupIsCustom : false,
    })),
    settings: {
      ...DEFAULT_FANTASY_SETTINGS,
      ...savedSettings,
      startingSlots: {
        ...DEFAULT_FANTASY_SETTINGS.startingSlots,
        ...savedSettings.startingSlots,
      },
      scoring,
    },
    playerWeekStats: value.playerWeekStats ?? {},
    defenseWeekPoints: value.defenseWeekPoints ?? {},
    playerGameLogs: value.playerGameLogs ?? {},
    playerOwnershipHistory: value.playerOwnershipHistory ?? [],
    seasonHistory: value.seasonHistory ?? [],
  };
  const fantasyTeams = normalized.fantasyTeams.map((team, index) => {
    const savedTeam = value.fantasyTeams[index];
    const starterIds = Array.isArray(savedTeam.starterIds)
      ? getFantasyTeamStarterIds(normalized, team)
      : getDefaultFantasyStartingIds(normalized, team);
    const defaultStarterIds = getDefaultFantasyStartingIds(normalized, team);
    const legacyCustomLineup =
      team.isUser &&
      value.phase !== 'setup' &&
      value.phase !== 'draft' &&
      Array.isArray(savedTeam.starterIds) &&
      (starterIds.length === 0 ||
        starterIds.length !== defaultStarterIds.length ||
        starterIds.some((id) => !defaultStarterIds.includes(id)));
    return {
      ...team,
      starterIds,
      lineupIsCustom:
        typeof savedTeam.lineupIsCustom === 'boolean'
          ? savedTeam.lineupIsCustom
          : legacyCustomLineup,
    };
  });
  const withLineups = { ...normalized, fantasyTeams };
  return addMissingFantasyPlayerHistory(repairFantasyHistory(withLineups));
}

function addMissingFantasyPlayerHistory(save: FantasySave): FantasySave {
  const playerGameLogs = Object.fromEntries(
    Object.entries(save.playerGameLogs).map(([playerId, logs]) => [
      playerId,
      logs.map((log) => ({
        ...log,
        position:
          log.position ??
          save.players.find((player) => player.id === playerId)?.position,
      })),
    ]),
  ) as Record<string, FantasyPlayerGameLog[]>;
  for (const [weekText, players] of Object.entries(save.playerWeekStats)) {
    const week = Number(weekText);
    if (!Number.isInteger(week)) continue;
    for (const [playerId, stats] of Object.entries(players)) {
      const player = save.players.find((entry) => entry.id === playerId);
      if (!player) continue;
      const logs = playerGameLogs[playerId] ?? [];
      if (
        logs.some(
          (log) => log.season === save.season && log.week === week,
        )
      ) {
        continue;
      }
      playerGameLogs[playerId] = [
        ...logs,
        {
          season: save.season,
          week,
          position: player.position,
          stats,
          fantasyPoints: isDraftEligiblePlayer(player)
            ? calculateConfiguredPlayerPoints(stats, save.settings.scoring)
            : 0,
        },
      ];
    }
  }

  const playerOwnershipHistory = [...save.playerOwnershipHistory];
  for (const team of save.fantasyTeams) {
    for (const assetId of team.rosterIds) {
      const asset = save.assets.find((entry) => entry.id === assetId);
      if (!asset || asset.kind !== 'player') continue;
      if (
        playerOwnershipHistory.some(
          (entry) =>
            entry.playerId === asset.playerId &&
            entry.season === save.season &&
            entry.teamId === team.id &&
            entry.releasedWeek === undefined,
        )
      ) {
        continue;
      }
      playerOwnershipHistory.push({
        playerId: asset.playerId,
        season: save.season,
        teamId: team.id,
        teamName: team.name,
        acquiredWeek: 0,
      });
    }
  }
  return { ...save, playerGameLogs, playerOwnershipHistory };
}

const CPU_NAME_STARTS = [
  'Fourth &',
  'Gridiron',
  'Sunday',
  'Red Zone',
  'Blitz',
  'No Punt',
  'Fantasy',
  'Hail Mary',
  'Goal Line',
  'End Zone',
  'Pocket',
  'Two Minute',
  'Iron',
  'Prime Time',
  'Touchdown',
];

const CPU_NAME_ENDS = [
  'Legends',
  'Renegades',
  'Bandits',
  'Titans',
  'Wolves',
  'Express',
  'Rivals',
  'Machines',
  'Outlaws',
  'Dynasty',
  'Collective',
  'Revolution',
  'Kings',
  'Squad',
  'Empire',
];

function fantasyTeamName(index: number) {
  return `${CPU_NAME_STARTS[index % CPU_NAME_STARTS.length]} ${CPU_NAME_ENDS[(index * 7) % CPU_NAME_ENDS.length]}`;
}

export function getFantasyRosterSize(settings: FantasySettings) {
  return (
    Object.values(settings.startingSlots).reduce(
      (total, count) => total + count,
      0,
    ) + settings.benchSlots
  );
}

export function createFantasySave(
  realTeams: FantasyRealTeam[],
  players: FantasyPlayer[],
  season: number,
  userTeamName = 'My Fantasy Team',
): FantasySave {
  const teams: FantasyTeam[] = [
    {
      id: 'fantasy-user',
      name: userTeamName,
      isUser: true,
      rosterIds: [],
      starterIds: [],
      lineupIsCustom: false,
      irIds: [],
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    },
    ...Array.from({ length: DEFAULT_FANTASY_SETTINGS.cpuTeamCount }, (_, index) => ({
      id: `fantasy-cpu-${index + 1}`,
      name: fantasyTeamName(index),
      isUser: false,
      rosterIds: [],
      starterIds: [],
      lineupIsCustom: false,
      irIds: [],
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    })),
  ];
  return {
    version: 1,
    mode: 'fantasy',
    phase: 'setup',
    season,
    week: 1,
    settings: structuredClone(DEFAULT_FANTASY_SETTINGS),
    userTeamId: teams[0].id,
    realTeams,
    players,
    assets: [
      ...players.map((player) => ({
        id: `player:${player.id}`,
        kind: 'player' as const,
        playerId: player.id,
      })),
      ...realTeams.map((team) => ({
        id: `defense:${team.id}`,
        kind: 'defense' as const,
        teamId: team.id,
      })),
    ],
    fantasyTeams: teams,
    draftPickNumber: 0,
    draftOrder: [],
    regularSchedule: createRoundRobinSchedule(teams, 14),
    playoffSchedule: [],
    playerWeekStats: {},
    defenseWeekPoints: {},
    playerGameLogs: {},
    playerOwnershipHistory: [],
    seasonHistory: [],
    waiverOrder: [...teams].reverse().map((team) => team.id),
  };
}

function createRoundRobinSchedule(
  teams: FantasyTeam[],
  weeks: number,
): FantasyMatchup[] {
  const ring = teams.map((team) => team.id);
  if (ring.length % 2 === 1) ring.push('bye');
  const schedule: FantasyMatchup[] = [];
  for (let week = 1; week <= weeks; week += 1) {
    for (let index = 0; index < ring.length / 2; index += 1) {
      const homeTeamId = ring[index];
      const awayTeamId = ring[ring.length - 1 - index];
      if (homeTeamId === 'bye' || awayTeamId === 'bye') continue;
      schedule.push({
        id: `regular-${week}-${homeTeamId}-${awayTeamId}`,
        week,
        homeTeamId,
        awayTeamId,
        bracket: 'regular',
        label: 'Regular season',
      });
    }
    const last = ring.pop();
    if (last) ring.splice(1, 0, last);
  }
  return schedule;
}

export function getFantasyAssets(save: FantasySave) {
  const players = new Map(save.players.map((player) => [player.id, player]));
  const teams = new Map(save.realTeams.map((team) => [team.id, team]));
  return save.assets.map((asset) =>
    asset.kind === 'player'
      ? { ...asset, player: players.get(asset.playerId) }
      : { ...asset, team: teams.get(asset.teamId) },
  );
}

export function getFantasyAssetName(save: FantasySave, assetId: string) {
  const asset = save.assets.find((entry) => entry.id === assetId);
  if (!asset) return 'Unknown player';
  if (asset.kind === 'defense') {
    return `${save.realTeams.find((team) => team.id === asset.teamId)?.name ?? asset.teamId} D/ST`;
  }
  return save.players.find((player) => player.id === asset.playerId)?.name ?? 'Unknown player';
}

export function isDraftEligiblePlayer(player: FantasyPlayer) {
  return ['QB', 'RB', 'WR', 'TE', 'K'].includes(player.position.toUpperCase());
}

export function updateFantasySettings(
  save: FantasySave,
  settings: FantasySettings,
): FantasySave {
  if (save.phase !== 'setup') {
    throw new Error('Fantasy settings are locked after the draft begins.');
  }
  if (
    !Number.isInteger(settings.cpuTeamCount) ||
    settings.cpuTeamCount < 1 ||
    settings.cpuTeamCount > 15
  ) {
    throw new Error('Choose between 1 and 15 CPU fantasy teams.');
  }
  if (
    !Object.values(settings.startingSlots).every(
      (count) => Number.isInteger(count) && count >= 0 && count <= 8,
    ) ||
    !Number.isInteger(settings.benchSlots) ||
    settings.benchSlots < 0 ||
    settings.benchSlots > 20 ||
    !Number.isInteger(settings.irSlots) ||
    settings.irSlots < 0 ||
    settings.irSlots > 5
  ) {
    throw new Error('Roster and injured-reserve slots are outside the allowed range.');
  }
  if (
    ![4, 8].includes(settings.topBracketTeams) ||
    !Number.isInteger(settings.bottomBracketTeams) ||
    settings.bottomBracketTeams < 0 ||
    settings.bottomBracketTeams > 15
  ) {
    throw new Error('Review the number of fantasy playoff teams.');
  }
  if (getFantasyRosterSize(settings) < 3) {
    throw new Error(
      'Each fantasy team needs at least three roster spots for the CPU minimum roster.',
    );
  }
  const cpuTeamCount = settings.cpuTeamCount;
  const userTeam =
    save.fantasyTeams.find((team) => team.id === save.userTeamId) ??
    save.fantasyTeams[0];
  if (!userTeam) throw new Error('Fantasy league has no user team.');
  const cpuTeams = save.fantasyTeams.filter((team) => !team.isUser);
  while (cpuTeams.length < cpuTeamCount) {
    const index = cpuTeams.length;
    cpuTeams.push({
      id: `fantasy-cpu-${index + 1}`,
      name: fantasyTeamName(index),
      isUser: false,
      rosterIds: [],
      starterIds: [],
      lineupIsCustom: false,
      irIds: [],
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    });
  }
  const fantasyTeams = [userTeam, ...cpuTeams.slice(0, cpuTeamCount)];
  return {
    ...save,
    settings: { ...settings, cpuTeamCount },
    fantasyTeams,
    regularSchedule: createRoundRobinSchedule(fantasyTeams, 14),
  };
}

export function renameFantasyTeam(
  save: FantasySave,
  teamId: string,
  name: string,
): FantasySave {
  const cleanName = name.trim().slice(0, 40);
  if (!cleanName) throw new Error('Fantasy team names cannot be empty.');
  return {
    ...save,
    fantasyTeams: save.fantasyTeams.map((team) =>
      team.id === teamId ? { ...team, name: cleanName } : team,
    ),
  };
}

export function replaceFantasyRealTeams(
  save: FantasySave,
  realTeams: FantasyRealTeam[],
): FantasySave {
  const validTeamIds = new Set(realTeams.map((team) => team.id));
  const players = save.players.filter((player) => validTeamIds.has(player.teamId));
  return {
    ...save,
    realTeams,
    players,
    assets: [
      ...players.map((player) => ({
        id: `player:${player.id}`,
        kind: 'player' as const,
        playerId: player.id,
      })),
      ...realTeams.map((team) => ({
        id: `defense:${team.id}`,
        kind: 'defense' as const,
        teamId: team.id,
      })),
    ],
  };
}

export function replaceFantasyPlayers(
  save: FantasySave,
  players: FantasyPlayer[],
): FantasySave {
  const validTeamIds = new Set(save.realTeams.map((team) => team.id));
  if (players.some((player) => !validTeamIds.has(player.teamId))) {
    throw new Error('Every imported player must match a fantasy league team.');
  }
  return {
    ...save,
    players,
    assets: [
      ...players.map((player) => ({
        id: `player:${player.id}`,
        kind: 'player' as const,
        playerId: player.id,
      })),
      ...save.realTeams.map((team) => ({
        id: `defense:${team.id}`,
        kind: 'defense' as const,
        teamId: team.id,
      })),
    ],
  };
}

export function getFantasyProjection(
  save: FantasySave,
  asset: FantasyAsset,
): number {
  if (asset.kind === 'defense') {
    const team = save.realTeams.find((entry) => entry.id === asset.teamId);
    if (!team) return 0;
    const defense = save.players.filter(
      (player) =>
        player.teamId === team.id &&
        ['DE', 'DT', 'NT', 'LB', 'CB', 'S'].includes(player.position),
    );
    const rating = defense.length
      ? defense.reduce((total, player) => total + player.overall, 0) /
        defense.length
      : 70;
    return Math.max(0, 7 + (rating - 70) * 0.22);
  }
  const player = save.players.find((entry) => entry.id === asset.playerId);
  if (!player || !isDraftEligiblePlayer(player)) return 0;
  const baseByPosition: Record<string, number> = {
    QB: 11.5,
    RB: 15.5,
    WR: 13.5,
    TE: 8,
    K: 7,
  };
  const roleFactor =
    player.depthRole === 'starter'
      ? 1.15
      : player.depthChartOrder && player.depthChartOrder <= 2
        ? 0.82
        : 0.62;
  const injuryFactor = 1 - Math.min(0.7, player.injuryRisk * 0.35);
  const rookieFactor = player.isRookie ? 0.9 : 1;
  const mobileQbBonus =
    player.position.toUpperCase() === 'QB'
      ? Math.max(0, (player.attributes?.speed ?? 50) - 70) * 0.14 +
        Math.max(0, (player.attributes?.ballHandling ?? 50) - 70) * 0.06
      : 0;
  return Math.max(
    0,
    ((baseByPosition[player.position.toUpperCase()] ?? 0) *
      (player.overall / 78) +
      mobileQbBonus) *
      roleFactor *
      injuryFactor *
      rookieFactor,
  );
}

function getFantasyAssetPosition(save: FantasySave, asset: FantasyAsset) {
  if (asset.kind === 'defense') return 'DEF';
  return (
    save.players
      .find((player) => player.id === asset.playerId)
      ?.position.toUpperCase() ?? ''
  );
}

export function getFantasyTeamStarterIds(
  save: FantasySave,
  team: FantasyTeam,
) {
  const rosterIds = new Set(
    team.rosterIds.filter((id) => !team.irIds.includes(id)),
  );
  const selected = new Set<string>();
  return (Array.isArray(team.starterIds) ? team.starterIds : []).filter(
    (id) => {
      if (!rosterIds.has(id) || selected.has(id)) return false;
      selected.add(id);
      return true;
    },
  );
}

function getDefaultFantasyStartingIds(
  save: FantasySave,
  team: FantasyTeam,
) {
  const rosterIds = team.rosterIds.filter(
    (id) => !team.irIds.includes(id),
  );
  const selected = new Set<string>();
  const starters: string[] = [];
  const selectPosition = (position: string, count: number) => {
    const candidates = rosterIds
      .filter((id) => !selected.has(id))
      .map((id) => save.assets.find((asset) => asset.id === id))
      .filter((asset): asset is FantasyAsset => Boolean(asset))
      .filter((asset) => getFantasyAssetPosition(save, asset) === position)
      .sort(
        (first, second) =>
          getFantasyProjection(save, second) -
            getFantasyProjection(save, first) ||
          first.id.localeCompare(second.id),
      )
      .slice(0, count);
    for (const asset of candidates) {
      selected.add(asset.id);
      starters.push(asset.id);
    }
  };
  const slots = save.settings.startingSlots;
  selectPosition('QB', slots.QB);
  selectPosition('RB', slots.RB);
  selectPosition('WR', slots.WR);
  selectPosition('TE', slots.TE);
  selectPosition('K', slots.K);
  selectPosition('DEF', slots.DEF);
  const flexCandidates = rosterIds
    .filter((id) => !selected.has(id))
    .map((id) => save.assets.find((asset) => asset.id === id))
    .filter((asset): asset is FantasyAsset => Boolean(asset))
    .filter((asset) =>
      ['RB', 'WR', 'TE'].includes(getFantasyAssetPosition(save, asset)),
    )
    .sort(
      (first, second) =>
        getFantasyProjection(save, second) -
          getFantasyProjection(save, first) ||
        first.id.localeCompare(second.id),
    )
    .slice(0, slots.FLEX);
  for (const asset of flexCandidates) starters.push(asset.id);
  return starters;
}

export function setFantasyTeamStarterIds(
  save: FantasySave,
  teamId: string,
  starterIds: string[],
): FantasySave {
  const team = save.fantasyTeams.find((entry) => entry.id === teamId);
  if (!team) throw new Error('Fantasy team was not found.');
  if (new Set(starterIds).size !== starterIds.length) {
    throw new Error('A player can only fill one starting slot.');
  }
  const availableIds = new Set(
    team.rosterIds.filter((id) => !team.irIds.includes(id)),
  );
  const counts: Record<string, number> = {};
  for (const id of starterIds) {
    const asset = save.assets.find((entry) => entry.id === id);
    if (!availableIds.has(id) || !asset) {
      throw new Error('Only healthy rostered players can be starters.');
    }
    const position = getFantasyAssetPosition(save, asset);
    if (!position) throw new Error('The selected starter has no position.');
    counts[position] = (counts[position] ?? 0) + 1;
  }
  const slots = save.settings.startingSlots;
  if (
    (counts.QB ?? 0) > slots.QB ||
    (counts.RB ?? 0) > slots.RB + slots.FLEX ||
    (counts.WR ?? 0) > slots.WR + slots.FLEX ||
    (counts.TE ?? 0) > slots.TE + slots.FLEX ||
    (counts.K ?? 0) > slots.K ||
    (counts.DEF ?? 0) > slots.DEF ||
    Math.max(0, (counts.RB ?? 0) - slots.RB) +
      Math.max(0, (counts.WR ?? 0) - slots.WR) +
      Math.max(0, (counts.TE ?? 0) - slots.TE) >
      slots.FLEX ||
    starterIds.length >
      Object.values(slots).reduce((total, count) => total + count, 0)
  ) {
    throw new Error('That lineup exceeds the configured starting slots.');
  }
  return {
    ...save,
    fantasyTeams: save.fantasyTeams.map((entry) =>
      entry.id === teamId
        ? { ...entry, starterIds: [...starterIds], lineupIsCustom: true }
        : entry,
    ),
  };
}

export function getFantasyRating(save: FantasySave, asset: FantasyAsset) {
  if (asset.kind === 'defense') {
    return Math.max(1, Math.min(99, Math.round(50 + getFantasyProjection(save, asset) * 3)));
  }
  const player = save.players.find((entry) => entry.id === asset.playerId);
  if (!player) return 0;
  const roleAdjustment =
    player.depthRole === 'starter'
      ? 5
      : player.depthChartOrder && player.depthChartOrder <= 2
        ? -2
        : -8;
  const injuryAdjustment = Math.round(player.injuryRisk * 16);
  return Math.max(
    1,
    Math.min(
      99,
      Math.round(player.overall + roleAdjustment - injuryAdjustment),
    ),
  );
}

function pickTeamIndex(
  pickNumber: number,
  teamCount: number,
  order: FantasySettings['draftOrder'],
) {
  const round = Math.floor(pickNumber / teamCount);
  const offset = pickNumber % teamCount;
  return order === 'snake' && round % 2 === 1
    ? teamCount - offset - 1
    : offset;
}

function draftRosterNeeds(save: FantasySave, team: FantasyTeam) {
  const counts: Record<string, number> = {
    QB: 0,
    RB: 0,
    WR: 0,
    TE: 0,
    K: 0,
    DEF: 0,
  };
  for (const id of team.rosterIds) {
    const asset = save.assets.find((entry) => entry.id === id);
    if (!asset) continue;
    if (asset.kind === 'defense') counts.DEF += 1;
    else {
      const player = save.players.find((entry) => entry.id === asset.playerId);
      if (player) counts[player.position.toUpperCase()] = (counts[player.position.toUpperCase()] ?? 0) + 1;
    }
  }
  return counts;
}

const CPU_REQUIRED_DRAFT_POSITIONS = ['K', 'DEF', 'TE'] as const;

function getCpuTeamsNeedingPosition(save: FantasySave, position: string) {
  return save.fantasyTeams.filter(
    (team) =>
      !team.isUser && (draftRosterNeeds(save, team)[position] ?? 0) < 1,
  ).length;
}

function getAvailableAssetsAtPosition(
  save: FantasySave,
  position: string,
) {
  return getAvailableFantasyAssets(save).filter(
    (asset) => getFantasyAssetPosition(save, asset) === position,
  ).length;
}

function chooseCpuDraftAsset(save: FantasySave, team: FantasyTeam) {
  const owned = new Set(save.fantasyTeams.flatMap((entry) => entry.rosterIds));
  const needs = draftRosterNeeds(save, team);
  const available = save.assets.filter((asset) => {
    if (owned.has(asset.id)) return false;
    if (asset.kind === 'player') {
      const player = save.players.find((entry) => entry.id === asset.playerId);
      return player ? isDraftEligiblePlayer(player) : false;
    }
    return true;
  });
  const availableByPosition = new Map(
    CPU_REQUIRED_DRAFT_POSITIONS.map((position) => [
      position,
      available.filter(
        (asset) => getFantasyAssetPosition(save, asset) === position,
      ).length,
    ]),
  );
  const cpuTeamsNeedingPosition = new Map(
    CPU_REQUIRED_DRAFT_POSITIONS.map((position) => [
      position,
      getCpuTeamsNeedingPosition(save, position),
    ]),
  );
  const eligibleAvailable = available.filter((asset) => {
    const position = getFantasyAssetPosition(save, asset);
    const requiredPosition = CPU_REQUIRED_DRAFT_POSITIONS.find(
      (candidate) => candidate === position,
    );
    if (!requiredPosition) return true;
    if ((needs[position] ?? 0) < 1) return true;
    return (
      (availableByPosition.get(requiredPosition) ?? 0) >
      (cpuTeamsNeedingPosition.get(requiredPosition) ?? 0)
    );
  });
  const requiredPositions = CPU_REQUIRED_DRAFT_POSITIONS.filter(
    (position) => (needs[position] ?? 0) < 1,
  );
  const rosterSpotsRemaining =
    getFantasyRosterSize(save.settings) - team.rosterIds.length;
  if (rosterSpotsRemaining <= requiredPositions.length) {
    const requiredAsset = eligibleAvailable
      .filter((asset) =>
        requiredPositions.some(
          (position) => position === getFantasyAssetPosition(save, asset),
        ),
      )
      .sort(
        (first, second) =>
          getFantasyProjection(save, second) -
            getFantasyProjection(save, first) ||
          first.id.localeCompare(second.id),
      )[0];
    if (requiredAsset) return requiredAsset;
  }
  const positionDraftPremium: Record<string, number> = {
    QB: 0.85,
    RB: 1.2,
    WR: 1.12,
    TE: 0.95,
    K: 0.7,
    DEF: 0.7,
  };
  return eligibleAvailable
    .map((asset) => {
      const projection = getFantasyProjection(save, asset);
      const position =
        asset.kind === 'defense'
          ? 'DEF'
          : save.players.find((player) => player.id === asset.playerId)
              ?.position.toUpperCase() ?? '';
      const startersNeeded =
        (save.settings.startingSlots as unknown as Record<string, number>)[position] ?? 0;
      const needFactor =
        (needs[position] ?? 0) < startersNeeded
          ? 1.45
          : (needs[position] ?? 0) < startersNeeded + 1
            ? 1.1
            : 0.75;
      return {
        asset,
        value:
          projection *
          needFactor *
          (positionDraftPremium[position] ?? 1),
      };
    })
    .sort((first, second) => second.value - first.value)[0]?.asset;
}

function createDraftOrder(save: FantasySave) {
  const teamCount = save.fantasyTeams.length;
  const pickCount = teamCount * getFantasyRosterSize(save.settings);
  const teamsInDraftOrder = [...save.fantasyTeams];
  for (let index = teamCount - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [teamsInDraftOrder[index], teamsInDraftOrder[swapIndex]] = [
      teamsInDraftOrder[swapIndex],
      teamsInDraftOrder[index],
    ];
  }
  return Array.from({ length: pickCount }, (_, pick) => {
    const teamIndex = pickTeamIndex(
      pick,
      teamCount,
      save.settings.draftOrder,
    );
    return teamsInDraftOrder[teamIndex].id;
  });
}

function finishDraftIfComplete(save: FantasySave): FantasySave {
  if (save.draftPickNumber < save.draftOrder.length) return save;
  const completed: FantasySave = {
    ...save,
    phase: 'regular',
    week: 1,
    draftOrder: [],
    draftPickNumber: 0,
    waiverOrder: orderFantasyStandings(save).reverse().map((team) => team.id),
  };
  return {
    ...completed,
    fantasyTeams: completed.fantasyTeams.map((team) => ({
      ...team,
      starterIds: getDefaultFantasyStartingIds(completed, team),
      lineupIsCustom: false,
    })),
  };
}

export function startFantasyDraft(save: FantasySave): FantasySave {
  if (getFantasyRosterSize(save.settings) < 3) {
    throw new Error(
      'Each fantasy team needs at least three roster spots for the CPU minimum roster.',
    );
  }
  const availableAssets = getAvailableFantasyAssets(save);
  const unavailableMinimum = CPU_REQUIRED_DRAFT_POSITIONS.find((position) => {
    const availableCount = availableAssets.filter(
      (asset) => getFantasyAssetPosition(save, asset) === position,
    ).length;
    return availableCount < save.settings.cpuTeamCount;
  });
  if (unavailableMinimum) {
    const positionName =
      unavailableMinimum === 'K'
        ? 'kickers'
        : unavailableMinimum === 'DEF'
          ? 'team defenses'
          : 'tight ends';
    throw new Error(
      `The player pool needs at least ${save.settings.cpuTeamCount} available ${positionName} for CPU draft minimums.`,
    );
  }
  const needed = save.fantasyTeams.length * getFantasyRosterSize(save.settings);
  if (getAvailableFantasyAssets(save).length < needed) {
    throw new Error(
      `The player pool has fewer than ${needed} draftable assets. Import more players or reduce roster sizes.`,
    );
  }
  const withSettings = {
    ...save,
    phase: 'draft' as const,
    fantasyTeams: save.fantasyTeams.map((team, index) => ({
      ...team,
      name: team.name.trim() || (index === 0 ? 'My Fantasy Team' : fantasyTeamName(index - 1)),
      rosterIds: [],
      starterIds: [],
      lineupIsCustom: false,
      irIds: [],
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    })),
  };
  const draftOrder = createDraftOrder(withSettings);
  return autoDraftUntilUserTurn({
    ...withSettings,
    draftOrder,
    draftPickNumber: 0,
  });
}

function addFantasyPlayerOwner(
  save: FantasySave,
  asset: FantasyAsset,
  teamId: string,
): FantasySave {
  if (asset.kind !== 'player') return save;
  const team = save.fantasyTeams.find((entry) => entry.id === teamId);
  if (!team) return save;
  const acquiredWeek = save.phase === 'draft' ? 0 : save.week;
  const history = save.playerOwnershipHistory.map((entry) =>
    entry.playerId === asset.playerId &&
    entry.season === save.season &&
    entry.releasedWeek === undefined &&
    entry.teamId !== teamId
      ? { ...entry, releasedWeek: Math.max(0, acquiredWeek - 1) }
      : entry,
  );
  if (
    history.some(
      (entry) =>
        entry.playerId === asset.playerId &&
        entry.season === save.season &&
        entry.teamId === teamId &&
        entry.releasedWeek === undefined,
    )
  ) {
    return { ...save, playerOwnershipHistory: history };
  }
  return {
    ...save,
    playerOwnershipHistory: [
      ...history,
      {
        playerId: asset.playerId,
        season: save.season,
        teamId,
        teamName: team.name,
        acquiredWeek,
      },
    ],
  };
}

function releaseFantasyPlayerOwner(
  save: FantasySave,
  assetId: string,
  teamId: string,
  releasedWeek = save.phase === 'draft' ? 0 : Math.max(0, save.week - 1),
): FantasySave {
  const asset = save.assets.find((entry) => entry.id === assetId);
  if (asset?.kind !== 'player') return save;
  return {
    ...save,
    playerOwnershipHistory: save.playerOwnershipHistory.map((entry) =>
      entry.playerId === asset.playerId &&
      entry.season === save.season &&
      entry.teamId === teamId &&
      entry.releasedWeek === undefined
        ? { ...entry, releasedWeek }
        : entry,
    ),
  };
}

function closeSeasonPlayerOwnership(save: FantasySave): FantasyPlayerOwnership[] {
  const owned = new Set(
    save.fantasyTeams.flatMap((team) =>
      team.rosterIds.flatMap((assetId) => {
        const asset = save.assets.find((entry) => entry.id === assetId);
        return asset?.kind === 'player'
          ? [`${team.id}:${asset.playerId}`]
          : [];
      }),
    ),
  );
  return save.playerOwnershipHistory.map((entry) =>
    entry.season === save.season &&
    entry.releasedWeek === undefined &&
    owned.has(`${entry.teamId}:${entry.playerId}`)
      ? { ...entry, releasedWeek: 17 }
      : entry,
  );
}

function autoDraftUntilUserTurn(save: FantasySave): FantasySave {
  let next = save;
  const maxIterations = next.draftOrder.length;
  let iterations = 0;
  while (
    next.phase === 'draft' &&
    next.draftPickNumber < next.draftOrder.length &&
    next.draftOrder[next.draftPickNumber] !== next.userTeamId &&
    iterations < maxIterations
  ) {
    const teamId = next.draftOrder[next.draftPickNumber];
    const team = next.fantasyTeams.find((entry) => entry.id === teamId);
    if (!team) {
      throw new Error('The CPU draft order references an unknown team.');
    }
    const asset = chooseCpuDraftAsset(next, team);
    if (!asset) {
      throw new Error(
        `${team.name} could not find an available asset for its draft pick.`,
      );
    }
    next = addFantasyPlayerOwner({
      ...next,
      fantasyTeams: next.fantasyTeams.map((entry) =>
        entry.id === team.id
          ? { ...entry, rosterIds: [...entry.rosterIds, asset.id] }
          : entry,
      ),
      draftPickNumber: next.draftPickNumber + 1,
    }, asset, team.id);
    iterations += 1;
  }
  return finishDraftIfComplete(next);
}

export function makeFantasyDraftPick(
  save: FantasySave,
  assetId: string,
): FantasySave {
  if (
    save.phase !== 'draft' ||
    save.draftOrder[save.draftPickNumber] !== save.userTeamId
  ) {
    throw new Error('It is not your turn to draft.');
  }
  const asset = save.assets.find((entry) => entry.id === assetId);
  const team = save.fantasyTeams.find((entry) => entry.id === save.userTeamId);
  if (!asset || !team) throw new Error('The selected draft pick is unavailable.');
  if (save.fantasyTeams.some((entry) => entry.rosterIds.includes(assetId))) {
    throw new Error('Another fantasy team has already drafted that player.');
  }
  if (asset.kind === 'player') {
    const player = save.players.find((entry) => entry.id === asset.playerId);
    if (!player || !isDraftEligiblePlayer(player)) {
      throw new Error('That position is not eligible for fantasy drafts.');
    }
  }
  const position = getFantasyAssetPosition(save, asset);
  if (
    CPU_REQUIRED_DRAFT_POSITIONS.some(
      (requiredPosition) => requiredPosition === position,
    )
  ) {
    const cpuTeamsNeedingPosition = getCpuTeamsNeedingPosition(save, position);
    const availableAtPosition = getAvailableAssetsAtPosition(save, position);
    if (availableAtPosition <= cpuTeamsNeedingPosition) {
      const positionName =
        position === 'K'
          ? 'kicker'
          : position === 'DEF'
            ? 'team defense'
            : 'tight end';
      throw new Error(
        `That ${positionName} is needed to fill the CPU teams’ draft minimums.`,
      );
    }
  }
  const next = addFantasyPlayerOwner({
    ...save,
    fantasyTeams: save.fantasyTeams.map((entry) =>
      entry.id === team.id
        ? { ...entry, rosterIds: [...entry.rosterIds, assetId] }
        : entry,
    ),
    draftPickNumber: save.draftPickNumber + 1,
  }, asset, team.id);
  return autoDraftUntilUserTurn(next);
}

export function orderFantasyStandings(save: FantasySave) {
  return [...save.fantasyTeams].sort(
    (first, second) =>
      second.wins - first.wins ||
      first.losses - second.losses ||
      second.pointsFor - first.pointsFor ||
      first.name.localeCompare(second.name),
  );
}

export function calculateConfiguredPlayerPoints(
  stats: StatLine,
  settings: FantasyScoringSettings,
) {
  const scoring = { ...DEFAULT_FANTASY_SETTINGS.scoring, ...settings };
  for (const [key, value] of Object.entries(scoring)) {
    if (!Number.isFinite(value)) {
      throw new Error(`Fantasy scoring setting "${key}" is invalid.`);
    }
  }
  const count = (key: keyof StatLine) => stats[key] ?? 0;
  return (
    count('passYards') * scoring.passYard +
    count('passTouchdowns') * scoring.passTouchdown +
    count('interceptionsThrown') * scoring.interceptionThrown +
    count('rushYards') * scoring.rushYard +
    count('rushTouchdowns') * scoring.rushTouchdown +
    count('receptions') * scoring.reception +
    count('receivingYards') * scoring.receivingYard +
    count('receivingTouchdowns') * scoring.receivingTouchdown +
    count('fumblesLost') * scoring.fumbleLost +
    count('offensiveFumbleRecoveryTouchdowns') *
      scoring.offensiveFumbleTouchdown +
    (count('kickReturnTouchdowns') + count('puntReturnTouchdowns')) *
      scoring.returnTouchdown +
    (count('passingTwoPointConversions') +
      count('rushingTwoPointConversions') +
      count('receivingTwoPointConversions')) *
      scoring.twoPointConversion +
    count('fieldGoalsMade0To39') * scoring.fieldGoal0To39 +
    count('fieldGoalsMade40To49') * scoring.fieldGoal40To49 +
    count('fieldGoalsMade50Plus') * scoring.fieldGoal50Plus +
    count('extraPointsMade') * scoring.extraPoint +
    Math.max(
      0,
      count('extraPointsAttempted') - count('extraPointsMade'),
    ) *
      scoring.missedExtraPoint
  );
}

function calculateDefensePoints(
  players: PlayerGameStat[],
  pointsAllowed: number,
  settings: FantasyScoringSettings,
) {
  const scoring = { ...DEFAULT_FANTASY_SETTINGS.scoring, ...settings };
  for (const [key, value] of Object.entries(scoring)) {
    if (!Number.isFinite(value)) {
      throw new Error(`Fantasy scoring setting "${key}" is invalid.`);
    }
  }
  const total = (key: keyof StatLine) =>
    players.reduce((sum, player) => sum + (player.stats[key] ?? 0), 0);
  const allowed =
    pointsAllowed === 0
      ? scoring.pointsAllowed0
      : pointsAllowed <= 6
        ? scoring.pointsAllowed1To6
        : pointsAllowed <= 13
          ? scoring.pointsAllowed7To13
          : pointsAllowed <= 20
            ? scoring.pointsAllowed14To20
            : pointsAllowed <= 27
              ? scoring.pointsAllowed21To27
              : pointsAllowed <= 34
                ? scoring.pointsAllowed28To34
                : scoring.pointsAllowed35Plus;
  return (
    total('defensiveSacks') * scoring.defensiveSack +
    total('interceptions') * scoring.defensiveInterception +
    total('forcedFumbles') * scoring.forcedFumble +
    total('fumbleRecoveries') * scoring.fumbleRecovery +
    total('safeties') * scoring.safety +
    total('blockedKicks') * scoring.blockedKick +
    total('defensiveTouchdowns') * scoring.defensiveTouchdown +
    (total('kickReturnTouchdowns') + total('puntReturnTouchdowns')) *
      scoring.returnTouchdown +
    allowed
  );
}

function statPlayer(player: FantasyPlayer): StatPlayer {
  return {
    id: player.id,
    name: player.name,
    position: player.position,
    overall: player.overall,
    depthRole: player.depthRole,
    depthChartOrder: player.depthChartOrder,
    attributes: player.attributes,
  };
}

function getCurrentFantasyScores(save: FantasySave, week: number) {
  const playerWeekStats = save.playerWeekStats[String(week)] ?? {};
  const playerPoints: Record<string, number> = Object.fromEntries(
    Object.entries(playerWeekStats).map(([playerId, stats]) => {
      const player = save.players.find((entry) => entry.id === playerId);
      return [
        playerId,
        player
          ? calculateConfiguredPlayerPoints(stats, save.settings.scoring)
          : 0,
      ];
    }),
  );
  const defensePoints = save.defenseWeekPoints[String(week)] ?? {};
  return save.fantasyTeams.map((team) => {
    const points = getFantasyTeamStarterIds(save, team).reduce((sum, id) => {
      const asset = save.assets.find((entry) => entry.id === id);
      if (!asset) return sum;
      return (
        sum +
        (asset.kind === 'defense'
          ? (defensePoints[asset.teamId] ?? 0)
          : (playerPoints[asset.playerId] ?? 0))
      );
    }, 0);
    return { teamId: team.id, points };
  });
}

function hasInvalidFantasyHistory(save: FantasySave) {
  const hasInvalidStat = Object.values(save.playerWeekStats ?? {}).some(
    (week) =>
      Object.values(week).some((stats) =>
        Object.values(stats).some(
          (value) => value !== undefined && !Number.isFinite(value),
        ),
      ),
  );
  const hasInvalidDefenseScore = Object.values(
    save.defenseWeekPoints ?? {},
  ).some((week) =>
    Object.values(week).some((value) => !Number.isFinite(value)),
  );
  const hasInvalidMatchupScore = [
    ...save.regularSchedule,
    ...save.playoffSchedule,
  ].some(
    (matchup) =>
      (matchup.homePoints !== undefined &&
        !Number.isFinite(matchup.homePoints)) ||
      (matchup.awayPoints !== undefined &&
        !Number.isFinite(matchup.awayPoints)),
  );
  const hasInvalidStanding = save.fantasyTeams.some((team) =>
    [
      team.wins,
      team.losses,
      team.ties,
      team.pointsFor,
      team.pointsAgainst,
    ].some((value) => !Number.isFinite(value)),
  );
  return (
    hasInvalidStat ||
    hasInvalidDefenseScore ||
    hasInvalidMatchupScore ||
    hasInvalidStanding
  );
}

function repairFantasyHistory(save: FantasySave): FantasySave {
  if (!hasInvalidFantasyHistory(save)) return save;
  const lastCompletedWeek = Math.min(17, Math.floor(save.week) - 1);
  if (lastCompletedWeek < 1) return save;

  let replay: FantasySave = {
    ...save,
    realTeams: save.realTeams.map((team) => ({
      ...team,
      wins: 0,
      losses: 0,
      ties: 0,
    })),
    playerWeekStats: {},
    defenseWeekPoints: {},
  };
  for (let week = 1; week <= lastCompletedWeek; week += 1) {
    const real = simulateRealGames(replay, week);
    replay = {
      ...replay,
      realTeams: real.realTeams,
      playerWeekStats: {
        ...replay.playerWeekStats,
        [String(week)]: real.playerWeekStats,
      },
      defenseWeekPoints: {
        ...replay.defenseWeekPoints,
        [String(week)]: real.defenseWeekPoints,
      },
    };
  }

  const scoreByWeek = new Map<number, Map<string, number>>();
  const getScore = (teamId: string, week: number) => {
    let scores = scoreByWeek.get(week);
    if (!scores) {
      scores = new Map(
        getCurrentFantasyScores(replay, week).map((score) => [
          score.teamId,
          score.points,
        ]),
      );
      scoreByWeek.set(week, scores);
    }
    return scores.get(teamId) ?? 0;
  };
  const repairSchedule = (schedule: FantasyMatchup[]) =>
    schedule.map((matchup) => {
      if (matchup.week > lastCompletedWeek) return matchup;
      const homePoints = getScore(matchup.homeTeamId, matchup.week);
      const awayPoints = getScore(matchup.awayTeamId, matchup.week);
      const winnerTeamId =
        homePoints === awayPoints
          ? undefined
          : homePoints > awayPoints
            ? matchup.homeTeamId
            : matchup.awayTeamId;
      return {
        ...matchup,
        homePoints,
        awayPoints,
        winnerTeamId,
        loserTeamId: winnerTeamId
          ? winnerTeamId === matchup.homeTeamId
            ? matchup.awayTeamId
            : matchup.homeTeamId
          : undefined,
      };
    });
  const regularSchedule = repairSchedule(save.regularSchedule);
  const playoffSchedule = repairSchedule(save.playoffSchedule);
  const fantasyTeams = save.fantasyTeams.map((team) => ({
    ...team,
    wins: 0,
    losses: 0,
    ties: 0,
    pointsFor: 0,
    pointsAgainst: 0,
  }));
  for (const matchup of [...regularSchedule, ...playoffSchedule]) {
    if (matchup.week > lastCompletedWeek || matchup.homePoints === undefined || matchup.awayPoints === undefined) {
      continue;
    }
    for (const team of fantasyTeams) {
      if (team.id !== matchup.homeTeamId && team.id !== matchup.awayTeamId) {
        continue;
      }
      const pointsFor =
        team.id === matchup.homeTeamId
          ? matchup.homePoints
          : matchup.awayPoints;
      const pointsAgainst =
        team.id === matchup.homeTeamId
          ? matchup.awayPoints
          : matchup.homePoints;
      team.pointsFor += pointsFor;
      team.pointsAgainst += pointsAgainst;
      if (pointsFor > pointsAgainst) team.wins += 1;
      else if (pointsFor < pointsAgainst) team.losses += 1;
      else team.ties += 1;
    }
  }
  return {
    ...replay,
    regularSchedule,
    playoffSchedule,
    fantasyTeams,
  };
}

function currentPlayoffMatchups(save: FantasySave) {
  return save.playoffSchedule.filter((matchup) => matchup.week === save.week);
}

function getFantasyRealMatchups(
  realTeams: FantasyRealTeam[],
  season: number,
  week: number,
) {
  const round = (season + week) % (realTeams.length - 1);
  const rotated = [...realTeams];
  for (let index = 0; index < round; index += 1) {
    const first = rotated.shift();
    if (first) rotated.push(first);
  }
  const matchups: Array<{ home: FantasyRealTeam; away: FantasyRealTeam }> = [];
  for (let index = 0; index < rotated.length / 2; index += 1) {
    matchups.push({
      home: rotated[index],
      away: rotated[rotated.length - 1 - index],
    });
  }
  return matchups;
}

export function getFantasyRealOpponent(
  save: FantasySave,
  teamId: string,
  week: number,
) {
  const matchup = getFantasyRealMatchups(
    save.realTeams,
    save.season,
    week,
  ).find(
    (game) => game.home.id === teamId || game.away.id === teamId,
  );
  if (!matchup) return undefined;
  return {
    team: matchup.home.id === teamId ? matchup.away : matchup.home,
    isHome: matchup.home.id === teamId,
  };
}

function simulateRealGames(save: FantasySave, week: number) {
  if (
    save.realTeams.length < 2 ||
    save.players.some((player) => !Number.isFinite(player.overall))
  ) {
    throw new Error('Fantasy league data contains invalid team or player ratings.');
  }
  const rosters = new Map<string, FantasyPlayer[]>();
  for (const player of save.players) {
    rosters.set(player.teamId, [...(rosters.get(player.teamId) ?? []), player]);
  }
  let history: LeagueStats = {
    version: 1,
    currentSeason: save.season,
    playerSeasons: [],
    playerGames: [],
    teamSeasons: [],
    teamGames: [],
    coachSeasons: [],
  };
  for (const { home, away } of getFantasyRealMatchups(
    save.realTeams,
    save.season,
    week,
  )) {
    const homePlayers = rosters.get(home.id) ?? [];
    const awayPlayers = rosters.get(away.id) ?? [];
    const score = simulateGameScore(
      {
        id: home.id,
        roster: homePlayers.map((player) => ({
          overall: player.overall,
          position: player.position,
          depthRole: player.depthRole,
        })),
        wins: home.wins,
        losses: home.losses,
        ties: home.ties,
      },
      {
        id: away.id,
        roster: awayPlayers.map((player) => ({
          overall: player.overall,
          position: player.position,
          depthRole: player.depthRole,
        })),
        wins: away.wins,
        losses: away.losses,
        ties: away.ties,
      },
      save.season,
      week,
    );
    history = recordGameStats(history, {
      homeTeam: home,
      awayTeam: away,
      homeRoster: homePlayers.map(statPlayer),
      awayRoster: awayPlayers.map(statPlayer),
      season: save.season,
      week,
      phase: 'regular',
      homeScore: score.homeScore,
      awayScore: score.awayScore,
    });
  }
  const playerWeekStats: Record<string, StatLine> = {};
  for (const game of history.playerGames) {
    playerWeekStats[game.playerId] = {
      ...(playerWeekStats[game.playerId] ?? {}),
      ...game.stats,
    };
  }
  const defenseWeekPoints: Record<string, number> = {};
  for (const teamGame of history.teamGames) {
    const defensivePlayers = history.playerGames.filter(
      (game) => game.teamId === teamGame.teamId,
    );
    defenseWeekPoints[teamGame.teamId] = calculateDefensePoints(
      defensivePlayers,
      teamGame.stats.pointsAgainst,
      save.settings.scoring,
    );
  }
  return {
    playerWeekStats,
    defenseWeekPoints,
    realTeams: save.realTeams.map((team) => {
      const game = history.teamGames.find((entry) => entry.teamId === team.id);
      if (!game) return team;
      return {
        ...team,
        wins: team.wins + (game.stats.pointsFor > game.stats.pointsAgainst ? 1 : 0),
        losses: team.losses + (game.stats.pointsFor < game.stats.pointsAgainst ? 1 : 0),
        ties: team.ties + (game.stats.pointsFor === game.stats.pointsAgainst ? 1 : 0),
      };
    }),
  };
}

function rankedPlayoffTeams(save: FantasySave) {
  return orderFantasyStandings(save);
}

function createPlayoffRound(
  teams: FantasyTeam[],
  week: number,
  bracket: FantasyMatchup['bracket'],
  label: string,
) {
  const matches: FantasyMatchup[] = [];
  for (let index = 0; index < Math.floor(teams.length / 2); index += 1) {
    const home = teams[index];
    const away = teams[teams.length - index - 1];
    matches.push({
      id: `${bracket}-${week}-${home.id}-${away.id}`,
      week,
      homeTeamId: home.id,
      awayTeamId: away.id,
      bracket,
      label,
    });
  }
  return matches;
}

function nextPlayoffRound(save: FantasySave, week: number): FantasyMatchup[] {
  const previous = save.playoffSchedule.filter(
    (matchup) => matchup.week === week - 1 && matchup.winnerTeamId,
  );
  const next: FantasyMatchup[] = [];
  const top = previous.filter((matchup) => matchup.bracket === 'top');
  const topWinners = top
    .map((matchup) =>
      save.fantasyTeams.find((team) => team.id === matchup.winnerTeamId),
    )
    .filter((team): team is FantasyTeam => Boolean(team));
  const topLosers = top
    .map((matchup) =>
      save.fantasyTeams.find((team) => team.id === matchup.loserTeamId),
    )
    .filter((team): team is FantasyTeam => Boolean(team));
  if (
    topWinners.length >= 2 &&
    (save.settings.topBracketTeams > 4 || week <= 16)
  ) {
    const label =
      week === 16 && save.settings.topBracketTeams <= 4
        ? 'Championship'
        : week === 17
          ? 'Championship'
          : 'Semifinal';
    next.push(
      ...createPlayoffRound(
        topWinners,
        week,
        'top',
        label === 'Championship'
          ? `${save.settings.championshipBracketName} · ${label}`
          : label,
      ),
    );
  }
  if (
    save.settings.thirdPlaceGame &&
    topLosers.length === 2 &&
    ((save.settings.topBracketTeams <= 4 && week === 16) ||
      (save.settings.topBracketTeams > 4 && week === 17))
  ) {
    next.push(
      ...createPlayoffRound(
        topLosers,
        week,
        'third',
        'Third-place game',
      ),
    );
  }

  const bottom = previous.filter((matchup) => matchup.bracket === 'bottom');
  const bottomLosers = bottom
    .map((matchup) =>
      save.fantasyTeams.find((team) => team.id === matchup.loserTeamId),
    )
    .filter((team): team is FantasyTeam => Boolean(team));
  if (bottomLosers.length >= 2) {
    next.push(
      ...createPlayoffRound(
        bottomLosers,
        week,
        'bottom',
        `${save.settings.bottomBracketName} · loser advances`,
      ),
    );
  }

  const fifth = previous.filter(
    (matchup) => matchup.bracket === 'fifth' || matchup.bracket === 'seventh',
  );
  const fifthWinners = fifth
    .map((matchup) =>
      save.fantasyTeams.find((team) => team.id === matchup.winnerTeamId),
    )
    .filter((team): team is FantasyTeam => Boolean(team));
  const fifthLosers = fifth
    .map((matchup) =>
      save.fantasyTeams.find((team) => team.id === matchup.loserTeamId),
    )
    .filter((team): team is FantasyTeam => Boolean(team));
  if (fifthWinners.length >= 2 && week === 16) {
    next.push(
      ...createPlayoffRound(fifthWinners, week, 'fifth', '5th–6th place'),
    );
  }
  if (fifthLosers.length >= 2 && week === 16) {
    next.push(
      ...createPlayoffRound(fifthLosers, week, 'seventh', '7th–8th place'),
    );
  }
  if (fifthWinners.length === 2 && week === 17) {
    next.push(
      ...createPlayoffRound(fifthWinners, week, 'fifth', 'Fifth-place game'),
    );
  }
  if (fifthLosers.length === 2 && week === 17) {
    next.push(
      ...createPlayoffRound(fifthLosers, week, 'seventh', 'Seventh-place game'),
    );
  }
  return next;
}

function openFantasyPlayoffs(save: FantasySave): FantasyMatchup[] {
  const ranked = rankedPlayoffTeams(save);
  const playoffCount = Math.min(save.settings.topBracketTeams, ranked.length);
  const topTeams = ranked.slice(0, playoffCount);
  const bottomCount = Math.min(
    save.settings.bottomBracketTeams,
    Math.max(0, ranked.length - playoffCount),
  );
  const bottomTeams = bottomCount
    ? ranked.slice(-bottomCount).reverse()
    : [];
  const matches = createPlayoffRound(
    topTeams,
    15,
    'top',
    `${save.settings.championshipBracketName} · opening round`,
  );
  if (bottomTeams.length >= 2) {
    matches.push(
      ...createPlayoffRound(
        bottomTeams,
        15,
        'bottom',
        `${save.settings.bottomBracketName} · opening round`,
      ),
    );
  }
  if (playoffCount >= 8 && save.settings.fifthPlaceGame) {
    matches.push(
      ...createPlayoffRound(ranked.slice(4, 8), 15, 'fifth', '5th–8th place'),
    );
  } else if (
    playoffCount <= 4 &&
    save.settings.fifthPlaceGame &&
    ranked.length >= 6
  ) {
    matches.push(
      ...createPlayoffRound(
        ranked.slice(4, 6),
        17,
        'fifth',
        'Fifth-place game',
      ),
    );
  }
  return matches;
}

function createFantasySeasonHistory(save: FantasySave): FantasySeasonHistory {
  const standings = save.fantasyTeams.map((team) => ({
    teamId: team.id,
    teamName: team.name,
    wins: 0,
    losses: 0,
    ties: 0,
    pointsFor: 0,
    pointsAgainst: 0,
  }));
  const standingsByTeam = new Map(
    standings.map((standing) => [standing.teamId, standing]),
  );
  for (const matchup of save.regularSchedule) {
    if (matchup.homePoints === undefined || matchup.awayPoints === undefined) {
      continue;
    }
    const home = standingsByTeam.get(matchup.homeTeamId);
    const away = standingsByTeam.get(matchup.awayTeamId);
    if (!home || !away) continue;
    home.pointsFor += matchup.homePoints;
    home.pointsAgainst += matchup.awayPoints;
    away.pointsFor += matchup.awayPoints;
    away.pointsAgainst += matchup.homePoints;
    if (matchup.homePoints === matchup.awayPoints) {
      home.ties += 1;
      away.ties += 1;
    } else if (matchup.homePoints > matchup.awayPoints) {
      home.wins += 1;
      away.losses += 1;
    } else {
      away.wins += 1;
      home.losses += 1;
    }
  }
  standings.sort(
    (first, second) =>
      second.wins - first.wins ||
      first.losses - second.losses ||
      second.pointsFor - first.pointsFor ||
      first.teamName.localeCompare(second.teamName),
  );

  const playoffSchedule = save.playoffSchedule.map((matchup) => ({
    id: matchup.id,
    week: matchup.week,
    homeTeamId: matchup.homeTeamId,
    awayTeamId: matchup.awayTeamId,
    bracket: matchup.bracket,
    label: matchup.label,
    homePoints: matchup.homePoints,
    awayPoints: matchup.awayPoints,
    winnerTeamId: matchup.winnerTeamId,
    loserTeamId: matchup.loserTeamId,
  }));
  const championshipGames = playoffSchedule
    .filter((matchup) => matchup.bracket === 'top')
    .sort((first, second) => first.week - second.week);
  const championshipFinal = championshipGames[championshipGames.length - 1];
  const positions = ['QB', 'RB', 'WR', 'TE', 'K', 'D/ST'];
  const candidates = new Map<
    string,
    Array<{ name: string; teamName: string; points: number }>
  >();

  for (const player of save.players) {
    if (!isDraftEligiblePlayer(player)) continue;
    const seasonLogs = (save.playerGameLogs[player.id] ?? []).filter(
      (log) => log.season === save.season,
    );
    if (!seasonLogs.length) continue;
    const position = (seasonLogs[0].position ?? player.position).toUpperCase();
    const playerPoints = seasonLogs.reduce(
      (total, log) => total + log.fantasyPoints,
      0,
    );
    const positionCandidates = candidates.get(position) ?? [];
    positionCandidates.push({
      name: player.name,
      teamName: player.teamName,
      points: playerPoints,
    });
    candidates.set(position, positionCandidates);
  }

  const defenseWeeks = Object.values(save.defenseWeekPoints);
  for (const team of save.realTeams) {
    if (!defenseWeeks.some((week) => week[team.id] !== undefined)) continue;
    const defensePoints = defenseWeeks.reduce(
      (total, week) => total + (week[team.id] ?? 0),
      0,
    );
    const defenseCandidates = candidates.get('D/ST') ?? [];
    defenseCandidates.push({
      name: `${team.name} D/ST`,
      teamName: team.name,
      points: defensePoints,
    });
    candidates.set('D/ST', defenseCandidates);
  }

  const positionLeaders = positions.flatMap((position) => {
    const leader = (candidates.get(position) ?? []).sort(
      (first, second) =>
        second.points - first.points || first.name.localeCompare(second.name),
    )[0];
    return leader ? [{ position, ...leader }] : [];
  });

  return {
    season: save.season,
    championTeamId: championshipFinal?.winnerTeamId,
    teams: save.fantasyTeams.map(({ id, name }) => ({ id, name })),
    standings,
    playoffSchedule,
    positionLeaders,
  };
}

export function simulateFantasyWeek(save: FantasySave): FantasySave {
  save = normalizeFantasySave(save);
  if (save.phase !== 'regular' && save.phase !== 'playoffs') {
    throw new Error('The fantasy season is not ready to simulate.');
  }
  save = {
    ...save,
    fantasyTeams: save.fantasyTeams.map((team) =>
      team.isUser && team.lineupIsCustom
        ? team
        : {
            ...team,
            starterIds: getDefaultFantasyStartingIds(save, team),
          },
    ),
  };
  const week = save.week;
  const real = simulateRealGames(save, week);
  const playerGameLogs = { ...save.playerGameLogs };
  for (const [playerId, stats] of Object.entries(real.playerWeekStats)) {
    const player = save.players.find((entry) => entry.id === playerId);
    if (!player) continue;
    playerGameLogs[playerId] = [
      ...(playerGameLogs[playerId] ?? []).filter(
        (log) => log.season !== save.season || log.week !== week,
      ),
      {
        season: save.season,
        week,
        position: player.position,
        stats,
        fantasyPoints: isDraftEligiblePlayer(player)
          ? calculateConfiguredPlayerPoints(stats, save.settings.scoring)
          : 0,
      },
    ];
  }
  const next = {
    ...save,
    realTeams: real.realTeams,
    playerGameLogs,
    playerWeekStats: {
      ...save.playerWeekStats,
      [String(week)]: real.playerWeekStats,
    },
    defenseWeekPoints: {
      ...save.defenseWeekPoints,
      [String(week)]: real.defenseWeekPoints,
    },
  };
  const scores = new Map(
    getCurrentFantasyScores(next, week).map((score) => [
      score.teamId,
      score.points,
    ]),
  );
  const weekMatches =
    next.phase === 'regular'
      ? next.regularSchedule.filter((matchup) => matchup.week === week)
      : currentPlayoffMatchups(next);
  const completed = weekMatches.map((matchup) => {
    const homePoints = scores.get(matchup.homeTeamId) ?? 0;
    const awayPoints = scores.get(matchup.awayTeamId) ?? 0;
    const homeTeam = next.fantasyTeams.find(
      (team) => team.id === matchup.homeTeamId,
    );
    const awayTeam = next.fantasyTeams.find(
      (team) => team.id === matchup.awayTeamId,
    );
    const winnerTeamId =
      homePoints === awayPoints
        ? undefined
        : homePoints > awayPoints
          ? matchup.homeTeamId
          : matchup.awayTeamId;
    const loserTeamId =
      homePoints === awayPoints
        ? undefined
        : homePoints > awayPoints
          ? matchup.awayTeamId
          : matchup.homeTeamId;
    return {
      ...matchup,
      homePoints,
      awayPoints,
      homeRosterIds: [...(homeTeam?.rosterIds ?? [])],
      awayRosterIds: [...(awayTeam?.rosterIds ?? [])],
      homeStarterIds: homeTeam
        ? getFantasyTeamStarterIds(next, homeTeam)
        : [],
      awayStarterIds: awayTeam
        ? getFantasyTeamStarterIds(next, awayTeam)
        : [],
      homeIrIds: [...(homeTeam?.irIds ?? [])],
      awayIrIds: [...(awayTeam?.irIds ?? [])],
      winnerTeamId,
      loserTeamId,
    };
  });
  const regularSchedule =
    next.phase === 'regular'
      ? next.regularSchedule.map(
          (matchup) =>
            completed.find((game) => game.id === matchup.id) ?? matchup,
        )
      : next.regularSchedule;
  let playoffSchedule =
    next.phase === 'playoffs'
      ? next.playoffSchedule.map(
          (matchup) =>
            completed.find((game) => game.id === matchup.id) ?? matchup,
        )
      : next.playoffSchedule;
  const fantasyTeams = next.fantasyTeams.map((team) => {
    const teamScore = scores.get(team.id) ?? 0;
    const opponents = completed.filter(
      (matchup) =>
        matchup.homeTeamId === team.id || matchup.awayTeamId === team.id,
    );
    const opponentScore = opponents.reduce(
      (total, matchup) =>
        total +
        (matchup.homeTeamId === team.id
          ? (matchup.awayPoints ?? 0)
          : (matchup.homePoints ?? 0)),
      0,
    );
    const result = opponents[0];
    const won = result?.winnerTeamId === team.id;
    const lost = result?.loserTeamId === team.id;
    return {
      ...team,
      wins: team.wins + (won ? 1 : 0),
      losses: team.losses + (lost ? 1 : 0),
      ties: team.ties + (result && !result.winnerTeamId ? 1 : 0),
      pointsFor: team.pointsFor + teamScore,
      pointsAgainst: team.pointsAgainst + opponentScore,
    };
  });

  let phase = next.phase;
  let nextWeek = week + 1;
  let waiverOrder = next.waiverOrder;
  if (phase === 'regular' && week >= 14) {
    phase = 'playoffs';
    nextWeek = 15;
    playoffSchedule = openFantasyPlayoffs({
      ...next,
      fantasyTeams,
      regularSchedule,
    });
  } else if (phase === 'playoffs' && week < 17) {
    const interim = {
      ...next,
      fantasyTeams,
      playoffSchedule,
      week,
    };
    playoffSchedule = [
      ...playoffSchedule,
      ...nextPlayoffRound(interim, week + 1),
    ];
  } else if (phase === 'playoffs' && week >= 17) {
    phase = 'offseason';
  }
  waiverOrder = orderFantasyStandings({
    ...next,
    fantasyTeams,
  })
    .reverse()
    .map((team) => team.id);
  const updated = runCpuWaiverClaims({
    ...next,
    phase,
    week: nextWeek,
    fantasyTeams,
    regularSchedule,
    playoffSchedule,
    waiverOrder,
  });
  if (
    updated.phase !== 'offseason' ||
    updated.seasonHistory.some((history) => history.season === updated.season)
  ) {
    return updated;
  }
  return {
    ...updated,
    seasonHistory: [
      ...updated.seasonHistory,
      createFantasySeasonHistory(updated),
    ],
  };
}

function runCpuWaiverClaims(save: FantasySave): FantasySave {
  let next = save;
  for (const teamId of [...next.waiverOrder]) {
    const team = next.fantasyTeams.find((entry) => entry.id === teamId);
    if (!team || team.isUser) continue;
    const available = getAvailableFantasyAssets(next).sort(
      (first, second) =>
        getFantasyProjection(next, second) - getFantasyProjection(next, first),
    );
    const candidate = available[0];
    if (!candidate) continue;
    let dropId: string | undefined;
    if (team.rosterIds.length >= getFantasyRosterSize(next.settings)) {
      const weakest = team.rosterIds
        .map((id) => ({
          id,
          asset: next.assets.find((entry) => entry.id === id),
        }))
        .filter(
          (
            entry,
          ): entry is { id: string; asset: FantasyAsset } =>
            Boolean(entry.asset) && !team.irIds.includes(entry.id),
        )
        .sort(
          (first, second) =>
            getFantasyProjection(next, first.asset) -
            getFantasyProjection(next, second.asset),
        )[0];
      if (!weakest) continue;
      const candidateValue = getFantasyProjection(next, candidate);
      const weakestValue = getFantasyProjection(next, weakest.asset);
      if (candidateValue < weakestValue * 1.15 + 1) continue;
      dropId = weakest.id;
    }
    const updatedOrder = next.waiverOrder.filter((id) => id !== team.id);
    updatedOrder.push(team.id);
    const afterDrop = dropId
      ? releaseFantasyPlayerOwner(next, dropId, team.id)
      : next;
    next = addFantasyPlayerOwner({
      ...afterDrop,
      fantasyTeams: afterDrop.fantasyTeams.map((entry) =>
        entry.id === team.id
          ? {
              ...entry,
              rosterIds: [
                ...entry.rosterIds.filter((id) => id !== dropId),
                candidate.id,
              ],
              irIds: entry.irIds.filter((id) => id !== dropId),
            }
          : entry,
      ),
      waiverOrder: updatedOrder,
      lastWaiverClaimTeamId: team.id,
    }, candidate, team.id);
  }
  return next;
}

export function claimFantasyWaiver(
  save: FantasySave,
  assetId: string,
  dropAssetId?: string,
): FantasySave {
  if (save.phase !== 'regular' && save.phase !== 'playoffs') {
    throw new Error('Waiver claims are only available during the season.');
  }
  const user = save.fantasyTeams.find((team) => team.id === save.userTeamId);
  const asset = save.assets.find((entry) => entry.id === assetId);
  if (!user || !asset) throw new Error('The waiver claim is not available.');
  const player =
    asset.kind === 'player'
      ? save.players.find((entry) => entry.id === asset.playerId)
      : undefined;
  if (
    save.fantasyTeams.some((team) => team.rosterIds.includes(assetId)) ||
    (asset.kind === 'player' &&
      (!player || !isDraftEligiblePlayer(player)))
  ) {
    throw new Error('That player is not available on waivers.');
  }
  const rosterIds = user.rosterIds.filter((id) => id !== dropAssetId);
  if (rosterIds.length >= getFantasyRosterSize(save.settings)) {
    throw new Error('Drop a rostered player before making a waiver claim.');
  }
  const waiverOrder = save.waiverOrder.filter((teamId) => teamId !== user.id);
  waiverOrder.push(user.id);
  const afterDrop = dropAssetId
    ? releaseFantasyPlayerOwner(save, dropAssetId, user.id)
    : save;
  return addFantasyPlayerOwner({
    ...afterDrop,
    fantasyTeams: afterDrop.fantasyTeams.map((team) =>
      team.id === user.id
        ? {
            ...team,
            rosterIds: [...rosterIds, assetId],
            irIds: team.irIds.filter((id) => id !== dropAssetId),
          }
        : team,
    ),
    waiverOrder,
    lastWaiverClaimTeamId: user.id,
  }, asset, user.id);
}

export function dropFantasyAsset(
  save: FantasySave,
  assetId: string,
): FantasySave {
  const dropped = releaseFantasyPlayerOwner(
    save,
    assetId,
    save.userTeamId,
  );
  return {
    ...dropped,
    fantasyTeams: dropped.fantasyTeams.map((team) =>
      team.id === save.userTeamId
        ? {
            ...team,
            rosterIds: team.rosterIds.filter((id) => id !== assetId),
            irIds: team.irIds.filter((id) => id !== assetId),
          }
        : team,
    ),
  };
}

export function toggleFantasyIR(
  save: FantasySave,
  assetId: string,
): FantasySave {
  const team = save.fantasyTeams.find((entry) => entry.id === save.userTeamId);
  if (!team || !team.rosterIds.includes(assetId)) {
    throw new Error('Only rostered players can be moved to injured reserve.');
  }
  const alreadyOnIR = team.irIds.includes(assetId);
  if (!alreadyOnIR && team.irIds.length >= save.settings.irSlots) {
    throw new Error('All injured-reserve slots are already in use.');
  }
  return {
    ...save,
    fantasyTeams: save.fantasyTeams.map((entry) =>
      entry.id === team.id
        ? {
            ...entry,
            irIds: alreadyOnIR
              ? entry.irIds.filter((id) => id !== assetId)
              : [...entry.irIds, assetId],
          }
        : entry,
    ),
  };
}

export function simulateFantasyOffseason(save: FantasySave): FantasySave {
  if (save.phase !== 'offseason') {
    throw new Error('Finish the fantasy playoffs before starting the offseason.');
  }
  const nextSeason = save.season + 1;
  const retained = save.players
    .filter((player) => !(player.age >= 38 || player.overall < 35))
    .map((player) => ({
      ...player,
      age: player.age + 1,
      overall: Math.max(
        40,
        Math.min(
          99,
          Math.round(player.overall + (player.age < 28 ? 1 : player.age > 31 ? -1 : 0)),
        ),
      ),
      isRookie: false,
    }));
  const rookiePositions = ['QB', 'RB', 'WR', 'TE', 'K', 'DE', 'LB', 'CB'];
  const rookies = save.realTeams.flatMap((team, teamIndex) =>
    Array.from({ length: 2 }, (_, index): FantasyPlayer => {
      const position = rookiePositions[(teamIndex * 2 + index) % rookiePositions.length];
      const overall = 62 + ((teamIndex * 13 + index * 7) % 18);
      const id = `rookie-${nextSeason}-${team.id}-${index + 1}`;
      return {
        id,
        name: generateProspectName(
          teamIndex * 2 + index,
          createSeededRandom(rookieNameSeed(id)),
        ),
        position,
        teamId: team.id,
        teamName: team.name,
        age: 21,
        overall,
        injuryRisk: 0.2,
        isRookie: true,
        depthRole: 'backup',
        attributes: {},
      };
    }),
  );
  const players = [...retained, ...rookies];
  const teams = save.fantasyTeams.map((team) => ({
    ...team,
    rosterIds: [],
    starterIds: [],
    lineupIsCustom: false,
    irIds: [],
    wins: 0,
    losses: 0,
    ties: 0,
    pointsFor: 0,
    pointsAgainst: 0,
  }));
  const reset = createFantasySave(
    save.realTeams.map((team) => ({
      ...team,
      wins: 0,
      losses: 0,
      ties: 0,
    })),
    players,
    nextSeason,
    teams.find((team) => team.isUser)?.name,
  );
  const seasonHistory = save.seasonHistory.some(
    (history) => history.season === save.season,
  )
    ? save.seasonHistory
    : [...save.seasonHistory, createFantasySeasonHistory(save)];
  return {
    ...reset,
    settings: save.settings,
    fantasyTeams: teams,
    userTeamId: save.userTeamId,
    regularSchedule: createRoundRobinSchedule(teams, 14),
    playerGameLogs: save.playerGameLogs,
    playerOwnershipHistory: closeSeasonPlayerOwnership(save),
    seasonHistory,
  };
}

function valueFor(record: Record<string, string>, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key.replace(/[^a-z0-9]/gi, '').toLowerCase()];
    if (value?.trim()) return value.trim();
  }
  return '';
}

export function importFantasyTeamsCsv(
  source: string,
  current: FantasyRealTeam[],
): FantasyRealTeam[] {
  const rows = parseCsvRecords(source);
  const imported = rows.map((row, index) => {
    const name = valueFor(row, 'name', 'teamName');
    const id = valueFor(row, 'teamId', 'id', 'shortName', 'teamShortName');
    if (!name || !id) {
      throw new Error(`Team CSV row ${index + 2} needs a team ID and name.`);
    }
    const existing = current.find(
      (team) => team.id.toLowerCase() === id.toLowerCase(),
    );
    return {
      id,
      shortName: valueFor(row, 'shortName', 'teamShortName') || existing?.shortName,
      name,
      conference: valueFor(row, 'conference') || existing?.conference || 'NFL',
      division: valueFor(row, 'division') || existing?.division || 'League',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: valueFor(row, 'headCoachName') || existing?.headCoachName || 'Head Coach',
    };
  });
  if (new Set(imported.map((team) => team.id.toLowerCase())).size !== imported.length) {
    throw new Error('Team CSV contains duplicate team IDs.');
  }
  if (imported.length < 2) {
    throw new Error('Import at least two teams for a fantasy league.');
  }
  return imported;
}

export function importFantasyPlayersCsv(
  source: string,
  teams: FantasyRealTeam[],
): FantasyPlayer[] {
  const rows = parseCsvRecords(source);
  const imported = rows.map((row, index) => {
    const playerDataSource = valueFor(row, 'playerData');
    let playerData: Record<string, unknown> = {};
    if (playerDataSource) {
      try {
        const parsed: unknown = JSON.parse(playerDataSource);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('must contain a JSON object');
        }
        playerData = parsed as Record<string, unknown>;
      } catch (error) {
        throw new Error(
          `Player CSV row ${index + 2} has invalid playerData JSON: ${error instanceof Error ? error.message : 'invalid JSON'}.`,
        );
      }
    }
    const id =
      valueFor(row, 'playerId', 'id') ||
      (typeof playerData.id === 'string' ? playerData.id : '') ||
      `imported-player-${index + 1}`;
    const name =
      valueFor(row, 'name', 'playerName') ||
      (typeof playerData.name === 'string' ? playerData.name : '');
    const position = (
      valueFor(row, 'position') ||
      (typeof playerData.position === 'string' ? playerData.position : '')
    ).toUpperCase();
    const teamRef = valueFor(row, 'teamId', 'teamShortName', 'teamName');
    const team = teams.find(
      (entry) =>
        entry.id.toLowerCase() === teamRef.toLowerCase() ||
          entry.shortName?.toLowerCase() === teamRef.toLowerCase() ||
        entry.name.toLowerCase() === teamRef.toLowerCase(),
    );
    const overallText =
      valueFor(row, 'overall', 'rating') ||
      (typeof playerData.overall === 'number'
        ? String(playerData.overall)
        : '');
    const overall = Number(overallText);
    if (
      !name ||
      !position ||
      !team ||
      !overallText ||
      !Number.isFinite(overall) ||
      overall < 0 ||
      overall > 99
    ) {
      throw new Error(
        `Player CSV row ${index + 2} needs a name, eligible rating, position, and matching team.`,
      );
    }
    const ageText =
      valueFor(row, 'age') ||
      (typeof playerData.age === 'number' ? String(playerData.age) : '');
    const age = ageText ? Number(ageText) : 25;
    const depthRole = (
      valueFor(row, 'depthRole') ||
      (typeof playerData.depthRole === 'string' ? playerData.depthRole : '')
    ).toLowerCase();
    const injuryRiskValue = valueFor(row, 'injuryRisk');
    const parsedRisk = injuryRiskValue ? Number(injuryRiskValue) : 0.2;
    const ratingRisk: Record<string, number> = {
      'injury-proof': 0,
      'injury-resistant': 0.1,
      normal: 0.2,
      low: 0.25,
      medium: 0.35,
      high: 0.5,
      extreme: 0.65,
    };
    const rawAttributes = valueFor(row, 'attributes');
    let parsedAttributes: unknown = playerData.attributes;
    if (rawAttributes) {
      try {
        parsedAttributes = JSON.parse(rawAttributes) as unknown;
      } catch {
        throw new Error(`Player CSV row ${index + 2} has invalid attributes JSON.`);
      }
    }
    const attributes: Partial<ProspectAttributes> = {};
    if (
      parsedAttributes &&
      typeof parsedAttributes === 'object' &&
      !Array.isArray(parsedAttributes)
    ) {
      const sourceAttributes = parsedAttributes as Record<string, unknown>;
      for (const attribute of PROSPECT_ATTRIBUTES) {
        const rating = sourceAttributes[attribute];
        if (
          typeof rating === 'number' &&
          Number.isFinite(rating) &&
          rating >= 0 &&
          rating <= 99
        ) {
          attributes[attribute] = rating;
        }
      }
    }
    const extraRisk =
      typeof playerData.injuryRating === 'string'
        ? (ratingRisk[playerData.injuryRating] ?? 0.2)
        : 0.2;
    return {
      id,
      name,
      position,
      teamId: team.id,
      teamName: team.name,
      overall,
      age: Number.isFinite(age) ? age : 25,
      injuryRisk: injuryRiskValue
        ? Number.isFinite(parsedRisk)
          ? Math.max(0, Math.min(1, parsedRisk > 1 ? parsedRisk / 100 : parsedRisk))
          : 0.2
        : extraRisk,
      isRookie:
        valueFor(row, 'isRookie').toLowerCase() === 'true' ||
        Number(valueFor(row, 'yearsExp') || playerData.yearsExp) === 0,
      depthRole: depthRole === 'starter' ? 'starter' : 'backup',
      depthChartOrder:
        Number(valueFor(row, 'depthChartOrder') || playerData.depthChartOrder) ||
        undefined,
      attributes,
    } satisfies FantasyPlayer;
  });
  if (new Set(imported.map((player) => player.id)).size !== imported.length) {
    throw new Error('Player CSV contains duplicate player IDs.');
  }
  return imported;
}

export function getCurrentWeekPlayerPoints(save: FantasySave) {
  const weekly = save.playerWeekStats[String(save.week)] ?? {};
  return save.players.map((player) => ({
    player,
    points: calculateConfiguredPlayerPoints(
      weekly[player.id] ?? {},
      save.settings.scoring,
    ),
  }));
}

export function getDefaultFantasyProjection(asset: FantasyAsset, save: FantasySave) {
  return getFantasyProjection(save, asset);
}

export function getFantasyTeamWeekPoints(save: FantasySave, teamId: string) {
  return (
    getCurrentFantasyScores(save, save.week).find((score) => score.teamId === teamId)
      ?.points ?? 0
  );
}

export function getAvailableFantasyAssets(save: FantasySave) {
  const owned = new Set(save.fantasyTeams.flatMap((team) => team.rosterIds));
  return save.assets.filter((asset) => {
    if (owned.has(asset.id)) return false;
    if (asset.kind === 'defense') return true;
    const player = save.players.find((entry) => entry.id === asset.playerId);
    return player ? isDraftEligiblePlayer(player) : false;
  });
}

export function getFantasyPlayerWeeklyPoints(
  save: FantasySave,
  playerId: string,
  week = save.week,
) {
  const stats = save.playerWeekStats[String(week)]?.[playerId] ?? {};
  const player = save.players.find((entry) => entry.id === playerId);
  return player
    ? calculateConfiguredPlayerPoints(stats, save.settings.scoring)
    : 0;
}

export function isFantasySave(value: unknown): value is FantasySave {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    record.version === 1 &&
    record.mode === 'fantasy' &&
    ['setup', 'draft', 'regular', 'playoffs', 'offseason'].includes(
      String(record.phase),
    ) &&
    typeof record.season === 'number' &&
    typeof record.week === 'number' &&
    typeof record.settings === 'object' &&
    record.settings !== null &&
    Array.isArray(record.realTeams) &&
    Array.isArray(record.players) &&
    Array.isArray(record.fantasyTeams) &&
    Array.isArray(record.assets)
  );
}
