'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { CSSProperties } from 'react';
import { BoxScoreView } from './box-score-view';
import {
  addPlayerHistory,
  createHistoricalStats,
  createSeasonStats,
  finishPlayoffSeason,
  isLeagueStats,
  mergeFranchiseHistory,
  normalizeStatLine,
  recordGameStats,
  STAT_KEYS,
  type LeagueStats,
  type PlayerGameStat,
  type PlayerSeasonStat,
  type StatLine,
  type StatPhase,
  type TeamGameStat,
  type TeamSeasonRecord,
  type TeamStatTotals,
  type CoachSeasonRecord,
} from './stats-model';
import {
  calculateSalarySchedule,
  createFreeAgentPreferences,
  earnedPerformanceBonus,
  evaluateFreeAgentOffer,
  freeAgentDemand,
  getPerformanceBonusTarget,
  type ContractOffer,
  type ContractStyle,
  type FreeAgentPreferences,
  type FreeAgentTeamProfile,
} from './free-agency-model';
import {
  assignPrimetimeGames,
  createSeededRandom,
  DEFAULT_SCHEDULE_SETTINGS,
  generatePreseasonSchedule,
  generateSchedule,
  type ScheduleSettings,
  type ScheduledGame,
} from './schedule-model';
import {
  calculateTeamRatings,
  simulateGameScore,
} from './game-simulation-model';
import {
  createDraftPicks,
  findPickPackage,
  generateTradeSuggestions,
  getCpuTradeWillingness,
  getDraftPickValue,
  getPlayerTradeValue,
  pickValueForOffer,
  playerValueForOffer,
  reorderDraftPicks,
  type DraftPick,
  type TradeHistoryEntry,
  type TradeOffer,
  type TradeTerms,
} from './trade-model';
import {
  advanceDraftWeek,
  capDraftProspectForPick,
  calculatePositionOverall,
  chooseCpuProspect,
  createDraftClass,
  generateMockDraft,
  growDraftProspectForPick,
  growRatingCaps,
  isDraftClass,
  positionGroup,
  PROSPECT_ATTRIBUTES,
  scoutProspect,
  teamPositionNeeds,
  tradeFirstOverallForQuarterbackNeed,
  type CollegeStats,
  type CollegeWeekStat,
  type DevelopmentAchievement,
  type DraftClass,
  type ProspectAttributes,
} from './draft-model';
import {
  applyInjuryPotentialImpact,
  assignDepthRoles,
  createPlayerRatings,
  developPlayerForPreseason,
  developPlayerForSeason,
  playerSeasonPerformance,
  shouldRetireAfterInjury,
  type PlayerDepthRole,
} from './player-development-model';
import weekOneActiveRosters from './data/nfl-2026-week1-active.json';
import StatsView, { type StatsCategory } from './stats-view';
import FantasyView from './fantasy-view';
import FantasyModeView from './fantasy-mode-view';
import {
  createFantasySave,
  normalizeFantasySave,
  type FantasyPlayer,
  type FantasySave,
} from './fantasy-mode-model';
import PlayerProfile from './player-profile';
import {
  getDefaultLikenessTone,
  LikenessPicker,
  PlayerLikeness,
} from './player-likeness';
import {
  deleteSaveSlot,
  readLeagueSave,
  readSaveSlots,
  writeLeagueSave,
  writeSaveSlot,
  type GameSaveMode,
  type StoredSaveSlot,
} from './league-storage';
import JSZip from 'jszip';
import { parseCsvRecords, stringifyCsv } from './league-csv';
import StandingsView from './standings-view';
import { calculateStandings, orderStandings } from './standings-model';
import {
  ensurePlayerInjuryRating,
  isAvailableWithInjury,
  isPlayerInjury,
  recoverDueInjuries,
  simulateWeekInjuries,
  INJURY_RETURN_DESIGNATIONS_PER_TEAM,
  type InjuryParticipant,
  type InjuryRating,
  type PlayerInjury,
} from './injury-model';
import InjuriesView from './injuries-view';

type View =
  | 'overview'
  | 'roster'
  | 'injuries'
  | 'depth-chart'
  | 'contracts'
  | 'stats'
  | 'standings'
  | 'team-ratings'
  | 'league'
  | 'scores'
  | 'fantasy'
  | 'schedule'
  | 'trades'
  | 'draft'
  | 'rookie-signing'
  | 'progression'
  | 'schedule-review'
  | 'preseason'
  | 'free-agency'
  | 'playoffs'
  | 'transactions';

type RosterSortKey =
  | 'name'
  | 'number'
  | 'position'
  | 'age'
  | 'overall'
  | 'salary'
  | 'years';

type RosterSort = {
  key: RosterSortKey;
  direction: 'asc' | 'desc';
};

function overallGrade(overall: number) {
  if (overall >= 90) return 'A';
  if (overall >= 80) return 'B';
  if (overall >= 70) return 'C';
  if (overall >= 60) return 'D';
  return 'F';
}

const DARK_SURFACE_COLOR = '#151821';
const MIN_TEXT_CONTRAST = 4.5;
const MIN_UI_CONTRAST = 3;

function parseHexColor(value: string | undefined) {
  const match = value?.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((character) => `${character}${character}`)
          .join('')
      : match[1];
  return {
    hex: `#${hex.toUpperCase()}`,
    channels: [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
    ],
  };
}

function relativeLuminance(color: string) {
  const parsed = parseHexColor(color);
  if (!parsed) return 0;
  const [red, green, blue] = parsed.channels.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(first: string, second: string) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  const brighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (brighter + 0.05) / (darker + 0.05);
}

function lightenForTextContrast(color: string) {
  if (contrastRatio(color, DARK_SURFACE_COLOR) >= MIN_TEXT_CONTRAST) {
    return color;
  }
  const parsed = parseHexColor(color);
  if (!parsed) return '#F3F4F6';
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 16; iteration += 1) {
    const amount = (low + high) / 2;
    const candidate = `#${parsed.channels
      .map((channel) =>
        Math.round(channel + (255 - channel) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
    if (contrastRatio(candidate, DARK_SURFACE_COLOR) >= MIN_TEXT_CONTRAST) {
      high = amount;
    } else {
      low = amount;
    }
  }
  return `#${parsed.channels
    .map((channel) =>
      Math.round(channel + (255 - channel) * high)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function getFranchiseAccent(primary?: string, secondary?: string) {
  const candidates = [primary, secondary]
    .map(parseHexColor)
    .filter((color): color is NonNullable<typeof color> => color !== null)
    .map((color) => ({
      color: color.hex,
      contrast: contrastRatio(color.hex, DARK_SURFACE_COLOR),
    }));
  const accent =
    candidates.find((candidate) => candidate.contrast >= MIN_TEXT_CONTRAST) ??
    candidates
      .filter((candidate) => candidate.contrast >= MIN_UI_CONTRAST)
      .sort((first, second) => second.contrast - first.contrast)[0];
  if (!accent) {
    return {
      color: '#F3F4F6',
      textColor: '#F3F4F6',
      foregroundColor: '#11141B',
    };
  }
  const whiteContrast = contrastRatio(accent.color, '#FFFFFF');
  const darkContrast = contrastRatio(accent.color, '#11141B');
  return {
    color: accent.color,
    textColor: lightenForTextContrast(accent.color),
    foregroundColor:
      whiteContrast >= MIN_TEXT_CONTRAST || whiteContrast >= darkContrast
        ? '#FFFFFF'
        : '#11141B',
  };
}

function RosterSortHeading({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string;
  sortKey: RosterSortKey;
  sort: RosterSort;
  onSort: (key: RosterSortKey) => void;
}) {
  const active = sort.key === sortKey;
  return (
    <th
      scope='col'
      aria-sort={
        active
          ? sort.direction === 'asc'
            ? 'ascending'
            : 'descending'
          : 'none'
      }>
      <button
        className='roster-sort-button'
        type='button'
        onClick={() => onSort(sortKey)}>
        {label}
        <span aria-hidden='true'>
          {active ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}
        </span>
      </button>
    </th>
  );
}

type Player = {
  id: string;
  name: string;
  likenessTone?: number;
  number: number;
  position: string;
  age: number;
  overall: number;
  salary: number;
  years: number;
  salarySchedule?: number[];
  signingBonus?: number;
  signingBonusCapHit?: number;
  signingBonusCapSchedule?: number[];
  contractStyle?: ContractStyle;
  performanceBonus?: number;
  performanceBonusEarned?: number;
  rookieContractSalary?: number;
  rookieContractSigned?: boolean;
  rookieCapExempt?: boolean;
  teamOptionYears?: number;
  playerOptionYears?: number;
  teamOptionSalary?: number;
  playerOptionSalary?: number;
  freeAgentPreferences?: FreeAgentPreferences;
  yearsExp?: number;
  college?: string;
  collegeStats?: CollegeStats;
  collegeWeeklyStats?: CollegeWeekStat[];
  collegePlayerOfTheYear?: boolean;
  draftYear?: number;
  potential?: number;
  attributes?: ProspectAttributes;
  ratingCaps?: ProspectAttributes;
  speedPeak?: number;
  speedInjuryLoss?: number;
  ratingCapAwards?: DevelopmentAchievement[];
  depthRole?: PlayerDepthRole;
  depthChartOrder?: number;
  recentPerformance?: number[];
  lastSeasonPerformance?: number;
  overallChange?: number;
  injuryRating?: InjuryRating;
};

type ContractOptionType = 'none' | 'team' | 'player' | 'both';

function syncPlayerRatings(player: Player): Player {
  const attributes = player.attributes;
  const existingCaps = player.ratingCaps;
  if (!attributes) {
    return existingCaps
      ? {
          ...player,
          potential: calculatePositionOverall(player.position, existingCaps),
        }
      : player;
  }
  const ratingCaps = existingCaps
    ? (Object.fromEntries(
        PROSPECT_ATTRIBUTES.map((attribute) => [
          attribute,
          Math.max(attributes[attribute], existingCaps[attribute]),
        ]),
      ) as ProspectAttributes)
    : undefined;
  return {
    ...player,
    speedPeak: Math.max(player.speedPeak ?? attributes.speed, attributes.speed),
    overall: calculatePositionOverall(player.position, attributes),
    ...(ratingCaps
      ? {
          ratingCaps,
          potential: calculatePositionOverall(player.position, ratingCaps),
        }
      : {}),
  };
}

function compareDepthChartPlayers(first: Player, second: Player) {
  if (
    first.depthChartOrder !== undefined &&
    second.depthChartOrder !== undefined &&
    first.depthChartOrder !== second.depthChartOrder
  ) {
    return first.depthChartOrder - second.depthChartOrder;
  }
  if (first.depthChartOrder !== undefined) return -1;
  if (second.depthChartOrder !== undefined) return 1;
  if (first.depthRole !== second.depthRole) {
    return first.depthRole === 'starter' ? -1 : 1;
  }
  const firstScore =
    first.overall + ((first.lastSeasonPerformance ?? 0.7) - 0.7) * 15;
  const secondScore =
    second.overall + ((second.lastSeasonPerformance ?? 0.7) - 0.7) * 15;
  return secondScore - firstScore || first.name.localeCompare(second.name);
}

type TeamColors = {
  primary: string;
  secondary: string;
};

type HistoricalTeamRecord = {
  wins: number;
  losses: number;
  ties: number;
  championships: number;
  playoffAppearances: number;
};

type PlayoffSettings = {
  wildcardTeamsPerConference: number;
  byesPerConference: number;
  reseedEveryRound: boolean;
  divisionWinnersQualify: boolean;
  conferenceBrackets?: boolean;
  seedingMode?: 'division-winners-first' | 'overall-record';
  roundNames?: string[];
};

type Team = {
  id: string;
  shortName?: string;
  logoDataUrl?: string;
  name: string;
  nickname?: string;
  locationName?: string;
  colors?: TeamColors;
  historicalRecord?: HistoricalTeamRecord;
  previousFinishPosition?: number;
  conference: string;
  division: string;
  wins: number;
  losses: number;
  ties: number;
  headCoachName: string;
};

function getTeamShortName(team: Pick<Team, 'id' | 'shortName'>) {
  return (
    team.shortName?.trim() ||
    team.id
      .replace(/[^a-z0-9]/gi, '')
      .toUpperCase()
      .slice(-5) ||
    'TEAM'
  );
}

function getTeamNickname(
  team: Pick<Team, 'name' | 'locationName' | 'nickname'>,
) {
  if (team.nickname !== undefined) return team.nickname.trim();
  const name = team.name.trim();
  const location = team.locationName?.trim();
  if (location && name.toLowerCase().startsWith(`${location.toLowerCase()} `)) {
    return name.slice(location.length).trim();
  }
  return name.split(/\s+/).slice(-1)[0] ?? name;
}

function getKickoffLabel(game: ScheduledGame | undefined) {
  if (!game) return 'Time unavailable';
  const primetimeLabels: Partial<
    Record<NonNullable<ScheduledGame['primetimeType']>, string>
  > = {
    'Thursday Night': '8:15 PM ET',
    'Sunday Night': '8:20 PM ET',
    'Monday Night': '8:15 PM ET',
    Thanksgiving: '12:30 PM ET',
    'Thanksgiving Eve': '8:15 PM ET',
    'Black Friday': '3:00 PM ET',
    Christmas: '1:00 PM ET',
  };
  if (game.primetimeType) {
    return primetimeLabels[game.primetimeType] ?? game.gameDay;
  }
  if (game.gameDay === 'Sunday') return '1:00 PM ET';
  if (game.gameDay === 'Saturday') return '4:30 PM ET';
  if (['Wednesday', 'Thursday', 'Friday', 'Monday'].includes(game.gameDay)) {
    return '8:15 PM ET';
  }
  return 'Time TBD';
}

function TeamMark({
  team,
  className,
}: {
  team: Pick<Team, 'id' | 'shortName' | 'logoDataUrl' | 'colors'>;
  className: string;
}) {
  const logo = team.logoDataUrl;
  return (
    <span
      className={`${className}${logo ? ' has-team-logo' : ''}`}
      style={{
        color: logo ? undefined : '#F3F4F6',
        ...(logo ? { backgroundImage: `url("${logo}")` } : {}),
      }}
      aria-hidden='true'>
      {logo ? null : getTeamShortName(team)}
    </span>
  );
}

const TEAM_CSV_HEADERS = [
  'teamId',
  'shortName',
  'name',
  'nickname',
  'locationName',
  'conference',
  'division',
  'primaryColor',
  'secondaryColor',
  'wins',
  'losses',
  'ties',
  'headCoachName',
  'historyWins',
  'historyLosses',
  'historyTies',
  'championships',
  'playoffAppearances',
  'previousFinishPosition',
  'teamSeasonHistory',
  'teamGameHistory',
  'coachHistory',
] as const;

const ROSTER_CSV_HEADERS = [
  'teamShortName',
  'playerId',
  'name',
  'number',
  'position',
  'age',
  'overall',
  'salary',
  'contractYears',
  'teamOptionYears',
  'playerOptionYears',
  'teamOptionSalary',
  'playerOptionSalary',
  'yearsExp',
  'college',
  'potential',
  'attributes',
  'ratingCaps',
  'likenessTone',
  'playerData',
  'seasonStats',
  'gameStats',
] as const;

function downloadCsv(filename: string, rows: readonly (readonly unknown[])[]) {
  const blob = new Blob(['\uFEFF', stringifyCsv(rows)], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function jsonCell(value: string, label: string): unknown {
  if (!value.trim()) return undefined;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new Error(`The ${label} field contains invalid JSON.`);
  }
}

function csvNumber(
  value: string,
  label: string,
  options: { min?: number; max?: number; integer?: boolean } = {},
) {
  const parsed = Number(value.trim());
  if (
    !value.trim() ||
    !Number.isFinite(parsed) ||
    (options.integer && !Number.isInteger(parsed)) ||
    (options.min !== undefined && parsed < options.min) ||
    (options.max !== undefined && parsed > options.max)
  ) {
    throw new Error(`The ${label} field must be a valid number.`);
  }
  return parsed;
}

function isProspectAttributeMap(value: unknown): value is ProspectAttributes {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const attributes = value as Record<string, unknown>;
  return PROSPECT_ATTRIBUTES.every((key) => {
    const rating = attributes[key];
    return (
      typeof rating === 'number' &&
      Number.isFinite(rating) &&
      rating >= 0 &&
      rating <= 99
    );
  });
}

function isStatLine(value: unknown): value is StatLine {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, amount]) =>
      (STAT_KEYS as readonly string[]).includes(key) &&
      typeof amount === 'number' &&
      Number.isFinite(amount),
  );
}

function isPlayerSeasonStat(value: unknown): value is PlayerSeasonStat {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.playerId === 'string' &&
    typeof record.playerName === 'string' &&
    typeof record.position === 'string' &&
    typeof record.teamId === 'string' &&
    typeof record.teamName === 'string' &&
    typeof record.season === 'number' &&
    (record.phase === 'regular' || record.phase === 'playoffs') &&
    typeof record.games === 'number' &&
    isStatLine(record.stats) &&
    isStatLine(record.bestGame)
  );
}

function isPlayerGameStat(value: unknown): value is PlayerGameStat {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.playerId === 'string' &&
    typeof record.playerName === 'string' &&
    typeof record.position === 'string' &&
    typeof record.teamId === 'string' &&
    typeof record.teamName === 'string' &&
    typeof record.opponentId === 'string' &&
    typeof record.season === 'number' &&
    typeof record.week === 'number' &&
    (record.phase === 'regular' || record.phase === 'playoffs') &&
    isStatLine(record.stats)
  );
}

function isTeamStatTotals(value: unknown): value is TeamStatTotals {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const totals = value as Record<string, unknown>;
  return [
    'pointsFor',
    'pointsAgainst',
    'passingYards',
    'rushingYards',
    'totalYards',
    'turnovers',
    'sacks',
    'firstDowns',
  ].every(
    (key) => typeof totals[key] === 'number' && Number.isFinite(totals[key]),
  );
}

function isTeamSeasonStat(value: unknown): value is TeamSeasonRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  const isPeriod = (period: unknown) => {
    if (!period || typeof period !== 'object') return false;
    const data = period as Record<string, unknown>;
    return (
      ['wins', 'losses', 'ties', 'games'].every(
        (key) => typeof data[key] === 'number' && Number.isFinite(data[key]),
      ) && isTeamStatTotals(data.stats)
    );
  };
  return (
    typeof record.teamId === 'string' &&
    typeof record.teamName === 'string' &&
    typeof record.conference === 'string' &&
    typeof record.division === 'string' &&
    typeof record.season === 'number' &&
    isPeriod(record.regular) &&
    isPeriod(record.playoffs) &&
    typeof record.playoffAppearance === 'boolean' &&
    typeof record.champion === 'boolean'
  );
}

function isTeamGameStat(value: unknown): value is TeamGameStat {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.teamId === 'string' &&
    typeof record.teamName === 'string' &&
    typeof record.opponentId === 'string' &&
    typeof record.opponentName === 'string' &&
    typeof record.season === 'number' &&
    typeof record.week === 'number' &&
    (record.phase === 'regular' || record.phase === 'playoffs') &&
    isTeamStatTotals(record.stats)
  );
}

function isCoachSeasonStat(value: unknown): value is CoachSeasonRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.coachId === 'string' &&
    typeof record.coachName === 'string' &&
    typeof record.teamId === 'string' &&
    typeof record.teamName === 'string' &&
    typeof record.season === 'number' &&
    [
      'regularWins',
      'regularLosses',
      'regularTies',
      'playoffWins',
      'playoffLosses',
      'playoffAppearances',
      'championships',
    ].every(
      (key) => typeof record[key] === 'number' && Number.isFinite(record[key]),
    )
  );
}

type GameResult = {
  week: number;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  homeQuarterScores?: number[];
  awayQuarterScores?: number[];
  season?: number;
  phase?: StatPhase;
  round?: number;
  overtime?: boolean;
};

type PreseasonGameResult = {
  id: string;
  week: number;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  overtime: boolean;
};

type PreseasonPlayerChange = {
  id: string;
  gameId: string;
  week: number;
  teamId: string;
  playerId: string;
  playerName: string;
  position: string;
  oldOverall: number;
  newOverall: number;
  exceptional: boolean;
};

type RetirementRecord = {
  id: string;
  season: number;
  teamName: string;
  playerName: string;
  position: string;
  age: number;
  overall: number;
};

type PendingPlayerDecision = {
  teamId: string;
  player: Player;
};

type PlayerRatingChange = {
  id: string;
  teamId: string;
  teamName: string;
  player: Player;
  oldOverall: number;
  oldPotential?: number;
  oldAttributes?: ProspectAttributes;
};

type TradeDraft = {
  fromPlayerIds: string[];
  toPlayerIds: string[];
  fromPickIds: string[];
  toPickIds: string[];
};

type League = {
  selectedTeamId: string;
  managedTeamIds: string[];
  saveStarted: boolean;
  godMode: boolean;
  offseasonStage:
    | 'setup'
    | 'regular-season'
    | 'playoffs'
    | 're-sign'
    | 'free-agency'
    | 'draft'
    | 'rookie-signing'
    | 'progression'
    | 'schedule-review'
    | 'preseason';
  teams: Team[];
  conferenceNames?: string[];
  divisionsByConference?: Record<string, string[]>;
  rosters: Record<string, Player[]>;
  freeAgents: Player[];
  injuries: PlayerInjury[];
  retirements: RetirementRecord[];
  draftPicks: DraftPick[];
  tradeHistory: TradeHistoryEntry[];
  pendingTradeOffers: TradeOffer[];
  pendingReSignings?: { teamId: string; player: Player }[];
  pendingContractOptions?: { teamId: string; player: Player }[];
  scoutingWeek: number;
  seasonLength: number;
  byeWeeks: string;
  scheduleSettings: ScheduleSettings;
  gameMode: GameMode;
  leagueRules: LeagueRules;
  schedule: ScheduledGame[];
  preseasonSchedule: ScheduledGame[];
  preseasonWeek: number;
  preseasonResults: PreseasonGameResult[];
  preseasonChanges: PreseasonPlayerChange[];
  teamByeWeeks: Record<string, number[]>;
  playoffTeams: number;
  playoffWeeks: number;
  playoffSettings: PlayoffSettings;
  salaryCap: number;
  rookieCap: number;
  maxContractYears: number;
  currentWeek: number;
  results: GameResult[];
  stats: LeagueStats;
  draftClass: DraftClass;
  ratingChanges?: PlayerRatingChange[];
  useGeneratedCurrentSeasonPlayers?: boolean;
  regenerateImportedPlayerData?: boolean;
};

type PlayoffField = { conference: string; teams: Team[] };
type PlayoffMatchup = {
  home: Team;
  away: Team;
  result?: GameResult;
};
type PlayoffBracketRound = {
  conference: string;
  round: number;
  matchups: PlayoffMatchup[];
  byes: Team[];
  slotOrder?: PlayoffAdvancementSlot[];
};
type PlayoffAdvancementSlot = { bye: Team } | { matchupIndex: number };

type LeagueSetupTab =
  | 'league'
  | 'financial'
  | 'rules'
  | 'schedule'
  | 'postseason'
  | 'team'
  | 'alignment';

type GameMode = 'advanced' | 'simple' | 'fantasy';
type GameScreen = 'main-menu' | 'mode-select' | 'franchise' | 'fantasy';

type LeagueRules = {
  tradeDeadlineWeek: number;
  minimumRosterSize: number;
  quarterLengthMinutes: number;
  quartersPerGame: number;
  timeoutsPerHalf: number;
  injuryReserveMinimumWeeks: number;
  draftRounds: number;
  snakeDraft: boolean;
  cpuPlayerTradeAggressiveness: number;
  cpuPickTradeAggressiveness: number;
  scoutsPerWeek: number;
};

const DEFAULT_LEAGUE_RULES: LeagueRules = {
  tradeDeadlineWeek: 10,
  minimumRosterSize: 48,
  quarterLengthMinutes: 15,
  quartersPerGame: 4,
  timeoutsPerHalf: 3,
  injuryReserveMinimumWeeks: 4,
  draftRounds: 7,
  snakeDraft: false,
  cpuPlayerTradeAggressiveness: 50,
  cpuPickTradeAggressiveness: 50,
  scoutsPerWeek: 5,
};

function contractOptionYears(optionType: ContractOptionType) {
  return {
    teamOptionYears: optionType === 'team' || optionType === 'both' ? 1 : 0,
    playerOptionYears: optionType === 'player' || optionType === 'both' ? 1 : 0,
  };
}

function gameDurationMultiplier(rules: LeagueRules) {
  return (rules.quarterLengthMinutes * rules.quartersPerGame) / 60;
}

function tradeDeadlineHasPassed(
  week: number,
  rules: LeagueRules,
  offseasonStage: League['offseasonStage'],
) {
  return (
    (offseasonStage === 'regular-season' || offseasonStage === 'playoffs') &&
    rules.tradeDeadlineWeek > 0 &&
    week > rules.tradeDeadlineWeek
  );
}

function createLeagueDraftPicks(
  teams: Team[],
  season: number,
  rules: LeagueRules,
) {
  return createDraftPicks(teams, season, {
    rounds: rules.draftRounds,
    snake: rules.snakeDraft,
  });
}

function preserveDraftPickOwners(
  generated: DraftPick[],
  existing: DraftPick[],
) {
  const ownersByPickId = new Map(
    existing.map((pick) => [pick.id, pick.ownerTeamId]),
  );
  return generated.map((pick) => ({
    ...pick,
    ownerTeamId: ownersByPickId.get(pick.id) ?? pick.ownerTeamId,
  }));
}

const LEAGUE_SETUP_TABS: {
  id: LeagueSetupTab;
  label: string;
  step: string;
}[] = [
  { id: 'league', label: 'League Settings', step: '01' },
  { id: 'financial', label: 'Financial Settings', step: '02' },
  { id: 'rules', label: 'League Rules', step: '03' },
  { id: 'team', label: 'Team Setup', step: '04' },
  { id: 'alignment', label: 'Conference & Division Setup', step: '05' },
  { id: 'schedule', label: 'Schedule Setup', step: '06' },
  { id: 'postseason', label: 'Postseason Setup', step: '07' },
];

function listConferenceNames(teams: Team[], storedNames: string[] = []) {
  return [...new Set([...storedNames, ...teams.map((team) => team.conference)])]
    .filter(Boolean)
    .sort((first, second) => first.localeCompare(second));
}

function listDivisionNames(
  teams: Team[],
  conference: string,
  storedDivisions: Record<string, string[]> = {},
) {
  return [
    ...new Set([
      ...(storedDivisions[conference] ?? []),
      ...teams
        .filter((team) => team.conference === conference)
        .map((team) => team.division),
    ]),
  ]
    .filter(Boolean)
    .sort((first, second) => first.localeCompare(second));
}

function createAlignmentMetadata(
  teams: Team[],
  storedConferences: string[] = [],
  storedDivisions: Record<string, string[]> = {},
) {
  const conferenceNames = listConferenceNames(teams, storedConferences);
  return {
    conferenceNames,
    divisionsByConference: Object.fromEntries(
      conferenceNames.map((conference) => [
        conference,
        listDivisionNames(teams, conference, storedDivisions),
      ]),
    ),
  };
}

function defaultPlayoffRoundName(
  round: number,
  totalRounds: number,
  conferenceBrackets: boolean,
) {
  if (round === totalRounds) return 'Championship';
  if (conferenceBrackets && round === totalRounds - 1) {
    return 'Conference Championship';
  }
  if (round === 1 && conferenceBrackets) return 'Wild Card';
  if (round === 1 && totalRounds > 1) return 'First Round';
  return `Round ${round}`;
}

function playoffRoundName(
  settings: PlayoffSettings,
  round: number,
  totalRounds: number,
) {
  return (
    settings.roundNames?.[round - 1]?.trim() ||
    defaultPlayoffRoundName(
      round,
      totalRounds,
      settings.conferenceBrackets !== false,
    )
  );
}

function getPlayoffByeCount(teamCount: number, requestedByes: number) {
  if (teamCount <= 2) return 0;
  let bracketSize = 2;
  while (bracketSize < teamCount) bracketSize *= 2;
  const maximumByes = teamCount - 2;
  let byeCount = Math.min(
    Math.max(bracketSize - teamCount, Math.max(0, Math.round(requestedByes))),
    maximumByes,
  );
  if ((teamCount - byeCount) % 2 !== 0) {
    byeCount = byeCount + 1 <= maximumByes ? byeCount + 1 : byeCount - 1;
  }
  return byeCount;
}

function getPlayoffConferenceRoundCount(
  teamCount: number,
  requestedByes: number,
) {
  let remaining = teamCount;
  let rounds = 0;
  if (remaining > 1) {
    const byeCount = getPlayoffByeCount(remaining, requestedByes);
    if (byeCount > 0) {
      remaining = byeCount + (remaining - byeCount) / 2;
      rounds += 1;
    }
  }
  while (remaining > 1) {
    remaining = Math.ceil(remaining / 2);
    rounds += 1;
  }
  return rounds;
}

function pairPlayoffRound(
  teams: Team[],
  reseed: boolean,
  seedOrder: Map<string, number>,
) {
  const ordered = [...teams];
  if (reseed) {
    ordered.sort(
      (first, second) =>
        (seedOrder.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
        (seedOrder.get(second.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }
  const byes: Team[] = [];
  if (ordered.length % 2 !== 0) {
    byes.push(reseed ? ordered.shift()! : ordered.pop()!);
  }
  const matchups: [Team, Team][] = [];
  if (reseed) {
    for (let index = 0; index < ordered.length / 2; index += 1) {
      matchups.push([ordered[index], ordered[ordered.length - 1 - index]]);
    }
  } else {
    for (let index = 0; index < ordered.length; index += 2) {
      matchups.push([ordered[index], ordered[index + 1]]);
    }
  }
  return { matchups, byes };
}

function createPlayoffOpeningRound(teams: Team[], requestedByes: number) {
  let bracketSize = 2;
  while (bracketSize < teams.length) bracketSize *= 2;
  const byeCount = getPlayoffByeCount(teams.length, requestedByes);
  const naturalByeCount = bracketSize - teams.length;
  const matchups: [Team, Team][] = [];
  const byes: Team[] = [];
  const advancementOrder: PlayoffAdvancementSlot[] = [];

  if (byeCount === naturalByeCount) {
    let seedSlots = [1, 2];
    for (let size = 4; size <= bracketSize; size *= 2) {
      seedSlots = seedSlots.flatMap((seed) => [seed, size + 1 - seed]);
    }
    const bracketSlots = seedSlots.map((seed) =>
      seed <= teams.length ? teams[seed - 1] : undefined,
    );
    for (let index = 0; index < bracketSlots.length; index += 2) {
      const first = bracketSlots[index];
      const second = bracketSlots[index + 1];
      if (first && second) {
        const matchupIndex = matchups.push([first, second]) - 1;
        advancementOrder.push({ matchupIndex });
      } else {
        const bye = first ?? second;
        if (bye) {
          byes.push(bye);
          advancementOrder.push({ bye });
        }
      }
    }
  } else {
    byes.push(...teams.slice(0, byeCount));
    const remaining = teams.slice(byeCount);
    for (let index = 0; index < remaining.length / 2; index += 1) {
      matchups.push([
        remaining[index],
        remaining[remaining.length - 1 - index],
      ]);
    }
    const gameOrder = matchups.map((_, index) => index);
    if (gameOrder.length > 1) {
      gameOrder.unshift(gameOrder.pop()!);
    }
    let nextGame = 0;
    for (const bye of byes) {
      advancementOrder.push({ bye });
      if (nextGame < gameOrder.length) {
        advancementOrder.push({ matchupIndex: gameOrder[nextGame] });
        nextGame += 1;
      }
    }
    while (nextGame < gameOrder.length) {
      advancementOrder.push({ matchupIndex: gameOrder[nextGame] });
      nextGame += 1;
    }
  }
  return { matchups, byes, advancementOrder };
}

function defaultWildcardCount(
  teams: Team[],
  playoffTeams: number,
  conferenceBrackets: boolean,
) {
  const divisionCounts = new Map<string, Set<string>>();
  for (const team of teams) {
    const divisions = divisionCounts.get(team.conference) ?? new Set<string>();
    divisions.add(team.division);
    divisionCounts.set(team.conference, divisions);
  }
  if (!conferenceBrackets) {
    const totalDivisionWinners = [...divisionCounts.values()].reduce(
      (total, divisions) => total + divisions.size,
      0,
    );
    return Math.max(
      0,
      playoffTeams - Math.min(playoffTeams, totalDivisionWinners),
    );
  }
  return Math.max(
    0,
    Math.ceil(playoffTeams / Math.max(1, divisionCounts.size)) -
      Math.max(
        0,
        ...[...divisionCounts.values()].map((divisions) => divisions.size),
      ),
  );
}

function createPlayoffFields(
  teams: Team[],
  sortedTeams: Team[],
  playoffTeams: number,
  playoffSettings: PlayoffSettings,
): PlayoffField[] {
  const conferenceBrackets = playoffSettings.conferenceBrackets !== false;
  const conferences = conferenceBrackets
    ? [...new Set(teams.map((team) => team.conference))].sort()
    : ['League'];
  const slotsPerConference = Math.ceil(
    playoffTeams / Math.max(1, conferences.length),
  );
  let remainingSlots = playoffTeams;
  return conferences.map((conference) => {
    const conferenceTeams = sortedTeams.filter(
      (team) => !conferenceBrackets || team.conference === conference,
    );
    const slots = Math.min(
      slotsPerConference,
      conferenceTeams.length,
      remainingSlots,
    );
    remainingSlots -= slots;
    if (!playoffSettings.divisionWinnersQualify) {
      return { conference, teams: conferenceTeams.slice(0, slots) };
    }
    const divisionWinners = [
      ...new Set(conferenceTeams.map((team) => team.division)),
    ]
      .map((division) =>
        conferenceTeams.find((team) => team.division === division),
      )
      .filter((team): team is Team => !!team)
      .sort(
        (first, second) =>
          second.wins - first.wins ||
          first.losses - second.losses ||
          first.name.localeCompare(second.name),
      );
    const qualifiers = divisionWinners.slice(0, slots);
    const wildcards = conferenceTeams
      .filter(
        (team) => !qualifiers.some((qualifier) => qualifier.id === team.id),
      )
      .slice(
        0,
        Math.min(
          playoffSettings.wildcardTeamsPerConference,
          slots - qualifiers.length,
        ),
      );
    const qualified = [...qualifiers, ...wildcards];
    if (playoffSettings.seedingMode === 'overall-record') {
      const seedOrder = new Map(
        conferenceTeams.map((team, index) => [team.id, index]),
      );
      qualified.sort(
        (first, second) =>
          (seedOrder.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
          (seedOrder.get(second.id) ?? Number.MAX_SAFE_INTEGER),
      );
    }
    return { conference, teams: qualified };
  });
}

function getPlayoffGameCounts(
  fields: PlayoffField[],
  playoffSettings: PlayoffSettings,
  playoffWeeks: number,
) {
  const counts = Array.from({ length: playoffWeeks }, () => 0);
  let conferenceRounds = 0;
  let champions = 0;
  for (const field of fields) {
    let advancingTeams = field.teams.length;
    if (advancingTeams < 2) {
      champions += Number(advancingTeams === 1);
      continue;
    }
    const openingRound = createPlayoffOpeningRound(
      field.teams,
      playoffSettings.byesPerConference,
    );
    counts[0] += openingRound.matchups.length;
    advancingTeams = openingRound.advancementOrder.length;
    let round = 2;
    while (advancingTeams > 1 && round <= playoffWeeks) {
      const games = Math.floor(advancingTeams / 2);
      counts[round - 1] += games;
      advancingTeams = games + (advancingTeams % 2);
      round += 1;
    }
    conferenceRounds = Math.max(conferenceRounds, round - 1);
    champions += Number(advancingTeams === 1);
  }
  if (playoffSettings.conferenceBrackets === false) return counts;
  let teamsRemaining = champions;
  let round = conferenceRounds + 1;
  while (teamsRemaining > 1 && round <= playoffWeeks) {
    const games = Math.floor(teamsRemaining / 2);
    counts[round - 1] += games;
    teamsRemaining = games + (teamsRemaining % 2);
    round += 1;
  }
  return counts;
}

function PlayoffRoundView({
  bracketRound,
  heading,
  baseSlotCount,
  slotCount,
  roundIndex,
  isFinalRound,
}: {
  bracketRound?: PlayoffBracketRound;
  heading: string;
  baseSlotCount: number;
  slotCount: number;
  roundIndex: number;
  isFinalRound: boolean;
}) {
  type BracketEntry =
    | { type: 'matchup'; key: string; matchup: PlayoffMatchup }
    | { type: 'bye'; key: string; team: Team }
    | { type: 'placeholder'; key: string };
  const matchupEntries: Extract<BracketEntry, { type: 'matchup' }>[] = [
    ...(bracketRound?.matchups ?? []).map((matchup) => ({
      type: 'matchup' as const,
      key: `${matchup.home.id}-${matchup.away.id}`,
      matchup,
    })),
  ];
  const byeEntries: Extract<BracketEntry, { type: 'bye' }>[] = (
    bracketRound?.byes ?? []
  ).map((team) => ({
    type: 'bye' as const,
    key: `${team.id}-bye`,
    team,
  }));
  const entries: BracketEntry[] = bracketRound?.slotOrder
    ? bracketRound.slotOrder.flatMap<BracketEntry>((slot): BracketEntry[] => {
        if ('bye' in slot) {
          return byeEntries.filter((entry) => entry.team.id === slot.bye.id);
        }
        const matchup = matchupEntries[slot.matchupIndex];
        return matchup ? [matchup] : [];
      })
    : [...matchupEntries, ...byeEntries];
  while (entries.length < slotCount) {
    entries.push({
      type: 'placeholder',
      key: `tbd-${entries.length}`,
    });
  }

  return (
    <div
      className={`bracket-round ${isFinalRound ? 'bracket-round-final' : ''}`}
      data-round-index={roundIndex}
      style={
        {
          '--bracket-slot-count': baseSlotCount,
        } as CSSProperties
      }>
      <div className='bracket-round-heading'>{heading}</div>
      {entries.slice(0, slotCount).map((entry, index) => {
        const start = Math.floor((index * baseSlotCount) / slotCount);
        const end = Math.floor(((index + 1) * baseSlotCount) / slotCount);
        const span = Math.max(1, end - start);
        return (
          <div
            className='bracket-slot'
            key={entry.key}
            style={{ gridRow: `${start + 2} / span ${span}` }}>
            {entry.type === 'matchup' ? (
              (() => {
                const { home, away, result } = entry.matchup;
                const winnerId = result
                  ? result.homeScore > result.awayScore
                    ? home.id
                    : away.id
                  : null;
                return (
                  <div className='bracket-matchup'>
                    <div
                      className={`bracket-team ${winnerId === home.id ? 'bracket-team-winner' : ''}`}>
                      <span>{home.name}</span>
                      <strong>{result ? result.homeScore : '—'}</strong>
                    </div>
                    <div
                      className={`bracket-team ${winnerId === away.id ? 'bracket-team-winner' : ''}`}>
                      <span>{away.name}</span>
                      <strong>{result ? result.awayScore : '—'}</strong>
                    </div>
                  </div>
                );
              })()
            ) : entry.type === 'bye' ? (
              <div className='bracket-bye'>
                <span>{entry.team.name}</span>
                <strong>BYE</strong>
              </div>
            ) : (
              <div className='bracket-matchup bracket-matchup-placeholder'>
                <div className='bracket-team'>
                  <span>TBD</span>
                  <strong>—</strong>
                </div>
                <div className='bracket-team'>
                  <span>TBD</span>
                  <strong>—</strong>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function gameEligibleRoster(
  roster: Player[],
  injuries: PlayerInjury[],
  season: number,
) {
  return assignDepthRoles(
    roster.filter((player) =>
      isAvailableWithInjury(injuries, player.id, season),
    ),
  );
}

const POSITIONS = [
  'QB',
  'RB',
  'FB',
  'WR',
  'TE',
  'T',
  'G',
  'C',
  'DE',
  'DT',
  'NT',
  'LB',
  'OLB',
  'ILB',
  'MLB',
  'CB',
  'FS',
  'SS',
  'K',
  'P',
  'LS',
];
const FIRST_NAMES = [
  'Caleb',
  'Marcus',
  'Jordan',
  'Eli',
  'Darius',
  'Noah',
  'Malik',
  'Theo',
  'Jalen',
  'Cameron',
  'Riley',
  'Andre',
  'Micah',
  'Trey',
  'Drew',
  'Xavier',
  'Devin',
  'Miles',
  'Isaiah',
  'Cole',
  'Jamal',
  'Tyler',
  'Grant',
  'Kendrick',
  'Nico',
  'Wyatt',
];
const LAST_NAMES = [
  'Bennett',
  'Carter',
  'Hayes',
  'Monroe',
  'Foster',
  'Brooks',
  'Mitchell',
  'Reed',
  'Sullivan',
  'Woods',
  'Ellis',
  'Parker',
  'Hughes',
  'Turner',
  'Bell',
  'Ward',
  'Cooper',
  'Price',
  'Jenkins',
  'Powell',
  'Morgan',
  'Ross',
  'Bailey',
  'Campbell',
  'Richardson',
  'Perry',
];
const ROSTER_POSITIONS = [
  'QB',
  'QB',
  'RB',
  'RB',
  'RB',
  'WR',
  'WR',
  'WR',
  'WR',
  'TE',
  'TE',
  'OT',
  'OT',
  'OG',
  'OG',
  'C',
  'DE',
  'DE',
  'DT',
  'DT',
  'LB',
  'LB',
  'CB',
  'CB',
  'S',
  'K',
];
const GENERATED_TEAM_NICKNAMES = [
  'Armada',
  'Aviators',
  'Bandits',
  'Barons',
  'Blackjacks',
  'Breakers',
  'Captains',
  'Comets',
  'Copperheads',
  'Cyclones',
  'Drifters',
  'Firebirds',
  'Forge',
  'Frost',
  'Gargoyles',
  'Guardians',
  'Hammerheads',
  'Highlanders',
  'Ironclads',
  'Marauders',
  'Mirage',
  'Navigators',
  'Nightwatch',
  'Outlaws',
  'Outriders',
  'Phantoms',
  'Pioneers',
  'Pistons',
  'Quakes',
  'Railers',
  'Rattlers',
  'Renegades',
  'Rivermen',
  'Sabercats',
  'Scorpions',
  'Sentinels',
  'Spitfires',
  'Stampede',
  'Stormbreakers',
  'Strikers',
  'Tempest',
  'Thunderbirds',
  'Tridents',
  'Vanguards',
  'Vipers',
  'Voyagers',
  'Wardens',
  'Watchmen',
  'Wildfire',
  'Windrunners',
  'Wolves',
  'Wranglers',
  'Wraiths',
  'Zephyrs',
  'Atlas',
  'Astrals',
  'Blizzard',
  'Cinder',
  'Foundry',
  'Orcas',
  'Sovereigns',
  'Tornadoes',
  'Vertex',
  'Volt',
];

function shuffledWithSeed<T>(values: readonly T[], seed: number): T[] {
  const shuffled = [...values];
  const random = createSeededRandom(seed);
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

const WEEK_ONE_ROSTERS: Record<
  string,
  {
    id: string;
    name: string;
    position: string;
    age: number;
    yearsExp: number;
  }[]
> = weekOneActiveRosters;

function createRoster(
  teamId: string,
  generationSeed = 0,
  positions: readonly string[] = ROSTER_POSITIONS,
): Player[] {
  const teamSeed = [...teamId].reduce(
    (sum, character) => sum + character.charCodeAt(0),
    generationSeed,
  );

  const roster = positions.map((position, index) => {
    const overall = 66 + ((index * 7 + teamSeed) % 27);
    const premiumPosition = ['QB', 'WR', 'OT', 'DE', 'CB'].includes(position)
      ? 2.7
      : 0;
    const salary = Math.max(
      0.8,
      1.05 + premiumPosition + (overall - 65) * 0.19 + (index % 3) * 0.4,
    );

    return {
      id: `${teamId}-player-${generationSeed ? `${generationSeed}-` : ''}${index}`,
      name: `${FIRST_NAMES[(index + teamSeed) % FIRST_NAMES.length]} ${LAST_NAMES[(index * 5 + Math.floor(index / FIRST_NAMES.length) * 7 + teamSeed) % LAST_NAMES.length]}`,
      position,
      age: 22 + ((index * 3 + teamSeed) % 13),
      overall,
      salary: Number(salary.toFixed(1)),
      years: 1 + ((index + teamSeed) % 5),
    };
  });
  return assignDepthRoles(
    assignRosterNumbers(roster, teamId).map((player, index) => ({
      ...player,
      ...createPlayerRatings(
        player.position,
        player.overall,
        teamSeed + index * 31,
      ),
    })),
  ).map(ensurePlayerInjuryRating);
}

function createCurrentSeasonGeneratedRoster(
  teamId: string,
  generationSeed: number,
): Player[] {
  const positions = Array.from(
    { length: 48 },
    (_, index) => ROSTER_POSITIONS[index % ROSTER_POSITIONS.length],
  );
  return createRoster(teamId, generationSeed, positions);
}

function jerseyNumberOptions(position: string) {
  const range = (start: number, end: number) =>
    Array.from({ length: end - start + 1 }, (_, index) => start + index);
  if (position === 'QB') return range(0, 19);
  if (['RB', 'FB', 'WR', 'TE'].includes(position))
    return [...range(0, 49), ...range(80, 89)];
  if (['T', 'G', 'C', 'OT', 'OG'].includes(position)) return range(50, 79);
  if (['DE', 'DT', 'NT'].includes(position))
    return [...range(50, 79), ...range(90, 99)];
  if (['LB', 'OLB', 'ILB', 'MLB'].includes(position))
    return [...range(0, 59), ...range(90, 99)];
  if (['CB', 'FS', 'SS', 'S', 'K', 'P'].includes(position)) return range(0, 49);
  if (position === 'LS') return [...range(40, 59), ...range(90, 99)];
  return range(0, 99);
}

function nextJerseyNumber(
  position: string,
  usedNumbers: Iterable<number>,
  seed: number,
) {
  const used = new Set(usedNumbers);
  const candidates = jerseyNumberOptions(position);
  const offset = Math.abs(seed) % candidates.length;
  for (let index = 0; index < candidates.length; index += 1) {
    const number = candidates[(offset + index) % candidates.length];
    if (!used.has(number)) return number;
  }
  for (let number = 0; number <= 99; number += 1) {
    if (!used.has(number)) return number;
  }
  return 0;
}

function assignRosterNumbers<
  T extends Omit<Player, 'number'> & { number?: number },
>(roster: T[], teamId: string): (T & { number: number })[] {
  const teamSeed = [...teamId].reduce(
    (sum, character) => sum + character.charCodeAt(0),
    0,
  );
  const used = new Set<number>();
  return roster.map((player, index) => {
    const existingNumber =
      typeof player.number === 'number' &&
      Number.isInteger(player.number) &&
      player.number >= 0 &&
      player.number <= 99
        ? player.number
        : undefined;
    const number =
      existingNumber !== undefined && !used.has(existingNumber)
        ? existingNumber
        : nextJerseyNumber(player.position, used, teamSeed + index);
    used.add(number);
    return { ...player, number };
  });
}

function createRosterForSeason(teamId: string, season: number): Player[] {
  const activePlayers = season === 2026 ? WEEK_ONE_ROSTERS[teamId] : undefined;
  if (!activePlayers) return createRoster(teamId);
  const teamSeed = [...teamId].reduce(
    (sum, character) => sum + character.charCodeAt(0),
    0,
  );

  const roster = activePlayers.map((player, index) => {
    const overall = 65 + ((index * 7 + teamSeed + player.yearsExp * 3) % 27);
    const premiumPosition = ['QB', 'WR', 'T', 'DE', 'CB'].includes(
      player.position,
    )
      ? 2.7
      : 0;
    const salary = Math.max(
      0.8,
      1.05 + premiumPosition + (overall - 65) * 0.19 + (index % 3) * 0.4,
    );
    return {
      id: `${teamId}-2026-${player.id}`,
      name: player.name,
      position: player.position,
      age: player.age,
      overall,
      salary: Number(salary.toFixed(1)),
      years: 1 + ((index + teamSeed) % 5),
      yearsExp: player.yearsExp,
    };
  });
  return assignDepthRoles(
    assignRosterNumbers(roster, teamId).map((player, index) => ({
      ...player,
      ...createPlayerRatings(
        player.position,
        player.overall,
        teamSeed + index * 31,
      ),
    })),
  ).map(ensurePlayerInjuryRating);
}

function fillRosterToMinimum(
  teamId: string,
  season: number,
  roster: Player[],
  minimumSize: number,
) {
  const missingCount = Math.max(0, minimumSize - roster.length);
  if (!missingCount) return roster;
  const generationSeed =
    season * 1009 +
    [...teamId].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const positions = Array.from(
    { length: missingCount },
    (_, index) =>
      ROSTER_POSITIONS[(roster.length + index) % ROSTER_POSITIONS.length],
  );
  const existingIds = new Set(roster.map((player) => player.id));
  const generated = createRoster(teamId, generationSeed, positions).map(
    (player, index) => {
      let id = `${teamId}-generated-${season}-${roster.length + index + 1}`;
      while (existingIds.has(id)) id = `${id}-new`;
      existingIds.add(id);
      return { ...player, id };
    },
  );
  return assignDepthRoles(
    assignRosterNumbers([...roster, ...generated], teamId),
  ).map(ensurePlayerInjuryRating);
}

function createFreeAgentPool(season: number, teamCount: number): Player[] {
  const random = createSeededRandom(season * 4099 + teamCount * 151);
  return Array.from({ length: Math.max(64, teamCount * 2) }, (_, index) => {
    const position =
      ROSTER_POSITIONS[Math.floor(random() * ROSTER_POSITIONS.length)];
    const tier = random();
    const overall =
      tier < 0.88
        ? 56 + Math.floor(random() * 18)
        : tier < 0.99
          ? 74 + Math.floor(random() * 4)
          : 78 + Math.floor(random() * 8);
    const age = 22 + Math.floor(random() * 14);
    const id = `free-agent-${season}-${index + 1}`;
    return {
      id,
      name: `${FIRST_NAMES[Math.floor(random() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(random() * LAST_NAMES.length)]}`,
      number: Math.floor(random() * 100),
      position,
      age,
      salary: Number(
        Math.max(0.75, (overall - 54) * 0.38 + random() * 2).toFixed(1),
      ),
      years: 0,
      yearsExp: Math.max(0, age - 22),
      freeAgentPreferences: createFreeAgentPreferences(
        season * 5003 + index * 97,
      ),
      ...createPlayerRatings(position, overall, season * 237 + index * 19),
    };
  }).map(ensurePlayerInjuryRating);
}

function freeAgentTeamProfile(team: Team): FreeAgentTeamProfile {
  const region = ['ne', 'buf', 'nyg', 'nyj', 'phi', 'was', 'bal'].includes(
    team.id,
  )
    ? 'Northeast'
    : ['chi', 'gb', 'det', 'min', 'cle', 'pit', 'cin', 'ind'].includes(team.id)
      ? 'Midwest'
      : ['atl', 'car', 'no', 'tb', 'mia', 'hou', 'ten', 'jax', 'dal'].includes(
            team.id,
          )
        ? 'South'
        : ['ari', 'den', 'kc', 'lv', 'lac', 'lar', 'sf', 'sea'].includes(
              team.id,
            )
          ? 'West'
          : 'Midwest';
  const weather = [
    'ne',
    'buf',
    'nyg',
    'nyj',
    'phi',
    'was',
    'bal',
    'gb',
    'chi',
    'det',
    'min',
    'cle',
    'pit',
    'cin',
    'ind',
    'den',
  ].includes(team.id)
    ? 'cold'
    : [
          'atl',
          'car',
          'no',
          'tb',
          'hou',
          'ten',
          'jax',
          'mia',
          'dal',
          'ari',
        ].includes(team.id)
      ? 'warm'
      : 'mild';
  const games = team.wins + team.losses + team.ties;
  const recentSuccess = games ? (team.wins + team.ties / 2) / games : 0.5;
  const historical = team.historicalRecord;
  const franchiseHistory = Math.min(
    1,
    (historical?.championships ?? 0) * 0.07 +
      (historical?.playoffAppearances ?? 0) * 0.012,
  );
  return { region, weather, recentSuccess, franchiseHistory };
}

function playerCapHit(player: Player) {
  return (
    (player.rookieCapExempt ? 0 : player.salary) +
    (player.signingBonusCapSchedule?.[0] ?? player.signingBonusCapHit ?? 0) +
    (player.performanceBonusEarned ?? 0)
  );
}

function clearContractTerms(player: Player): Player {
  return {
    ...player,
    years: 0,
    salarySchedule: undefined,
    signingBonus: undefined,
    signingBonusCapHit: undefined,
    signingBonusCapSchedule: undefined,
    contractStyle: undefined,
    performanceBonus: undefined,
    performanceBonusEarned: undefined,
    rookieContractSalary: undefined,
    rookieContractSigned: undefined,
    rookieCapExempt: undefined,
    teamOptionYears: undefined,
    playerOptionYears: undefined,
    teamOptionSalary: undefined,
    playerOptionSalary: undefined,
    freeAgentPreferences:
      player.freeAgentPreferences ??
      createFreeAgentPreferences(
        [...player.id].reduce(
          (sum, character) => sum + character.charCodeAt(0),
          0,
        ),
      ),
  };
}

function finishSeasonPlayerLifecycle(
  rosters: Record<string, Player[]>,
  stats: LeagueStats,
  season: number,
  teams: Team[],
  managedTeamIds: string[],
  salaryCap: number,
  maxContractYears: number,
  injuries: PlayerInjury[],
) {
  const updatedRosters: Record<string, Player[]> = {};
  const freeAgents: Player[] = [];
  const retirements: RetirementRecord[] = [];
  const pendingReSignings: PendingPlayerDecision[] = [];
  const pendingContractOptions: PendingPlayerDecision[] = [];
  const ratingChanges: PlayerRatingChange[] = [];
  const playerStats = new Map(
    stats.playerSeasons
      .filter((entry) => entry.season === season && entry.phase === 'regular')
      .map((entry) => [
        entry.playerId,
        { stats: entry.stats, games: entry.games },
      ]),
  );
  const seasonInjuriesByPlayer = new Map<string, PlayerInjury[]>();
  for (const injury of injuries) {
    if (
      injury.season !== season ||
      (injury.severity !== 'severe' && injury.severity !== 'critical')
    ) {
      continue;
    }
    seasonInjuriesByPlayer.set(injury.playerId, [
      ...(seasonInjuriesByPlayer.get(injury.playerId) ?? []),
      injury,
    ]);
  }
  const rawPerformance = new Map<string, number>();
  const peerScores = new Map<string, number[]>();
  for (const roster of Object.values(rosters)) {
    for (const player of roster) {
      const current = playerStats.get(player.id);
      const score = playerSeasonPerformance(
        player.position,
        current?.stats ?? {},
        current?.games ?? 0,
        player.depthRole,
      );
      rawPerformance.set(player.id, score);
      const group = positionGroup(player.position);
      peerScores.set(group, [...(peerScores.get(group) ?? []), score]);
    }
  }

  for (const [teamId, roster] of Object.entries(rosters)) {
    updatedRosters[teamId] = [];
    let capUsed = 0;
    const teamName = teams.find((team) => team.id === teamId)?.name ?? teamId;
    const sortedRoster = [...roster].sort(
      (first, second) =>
        (rawPerformance.get(second.id) ?? 0) -
        (rawPerformance.get(first.id) ?? 0),
    );
    for (const originalPlayer of sortedRoster) {
      const current = playerStats.get(originalPlayer.id);
      const currentStats = current?.stats ?? {};
      const developmentPlayer = applyInjuryPotentialImpact(
        originalPlayer,
        seasonInjuriesByPlayer.get(originalPlayer.id) ?? [],
      );
      let player = developPlayerForSeason(
        developmentPlayer,
        currentStats,
        current?.games ?? 0,
        peerScores.get(positionGroup(originalPlayer.position)) ?? [],
        season,
      );
      ratingChanges.push({
        id: `${season}-${originalPlayer.id}`,
        teamId,
        teamName,
        player,
        oldOverall: originalPlayer.overall,
        oldPotential: originalPlayer.potential,
        oldAttributes: originalPlayer.attributes,
      });
      if (shouldRetireAfterInjury(player, season)) {
        retirements.push({
          id: `${season}-${player.id}`,
          season,
          teamName,
          playerName: player.name,
          position: player.position,
          age: player.age,
          overall: player.overall,
        });
        continue;
      }

      const isCpuTeam = !managedTeamIds.includes(teamId);
      const hasTeamOption = (player.teamOptionYears ?? 0) > 0;
      const hasPlayerOption = (player.playerOptionYears ?? 0) > 0;
      if (player.years <= 1 && (hasTeamOption || hasPlayerOption)) {
        if (!isCpuTeam) {
          pendingContractOptions.push({
            teamId,
            player: { ...player, years: 0 },
          });
          continue;
        }
        const optionSalary = Math.max(
          hasTeamOption ? (player.teamOptionSalary ?? player.salary) : 0,
          hasPlayerOption ? (player.playerOptionSalary ?? player.salary) : 0,
        );
        const teamAccepts =
          !hasTeamOption ||
          (player.overall >= 70 && optionSalary + capUsed <= salaryCap);
        const playerAccepts =
          !hasPlayerOption ||
          optionSalary >=
            freeAgentDemand(player, current ? [current.stats] : []) * 0.9;
        if (
          teamAccepts &&
          playerAccepts &&
          optionSalary + capUsed <= salaryCap
        ) {
          player = {
            ...player,
            years: 2,
            salary: optionSalary,
            salarySchedule: [optionSalary, optionSalary],
            signingBonus: undefined,
            signingBonusCapHit: undefined,
            signingBonusCapSchedule: undefined,
            teamOptionYears: undefined,
            playerOptionYears: undefined,
            teamOptionSalary: undefined,
            playerOptionSalary: undefined,
          };
        } else {
          freeAgents.push(clearContractTerms(player));
          continue;
        }
      } else if (player.years <= 1 && !isCpuTeam) {
        pendingReSignings.push({
          teamId,
          player: clearContractTerms(player),
        });
        continue;
      }

      if (player.years <= 1 && isCpuTeam) {
        const form = player.lastSeasonPerformance ?? 0.72;
        const renewalYears = Math.min(
          maxContractYears,
          player.overall >= 90 ? 4 : player.overall >= 80 ? 3 : 2,
        );
        const renewalSalary = Number(
          Math.max(
            player.salary,
            player.salary + Math.max(0, player.overall - 75) * 0.24,
          ).toFixed(2),
        );
        if (
          ((player.overall >= 78 &&
            form >= 0.72 &&
            !(
              player.recentPerformance?.length &&
              player.recentPerformance.slice(-2).every((score) => score < 0.48)
            )) ||
            (player.overall >= 88 &&
              !(
                player.recentPerformance?.length &&
                player.recentPerformance
                  .slice(-2)
                  .every((score) => score < 0.48)
              ))) &&
          renewalSalary + capUsed <= salaryCap
        ) {
          player = {
            ...player,
            years: renewalYears,
            salary: renewalSalary,
            salarySchedule: Array.from(
              { length: renewalYears },
              () => renewalSalary,
            ),
            signingBonus: undefined,
            signingBonusCapHit: undefined,
            signingBonusCapSchedule: undefined,
            contractStyle: undefined,
            performanceBonus: undefined,
            performanceBonusEarned: 0,
          };
        } else {
          freeAgents.push(clearContractTerms(player));
          continue;
        }
      } else if (player.years <= 1) {
        freeAgents.push(clearContractTerms(player));
        continue;
      } else {
        const salarySchedule = player.salarySchedule?.length
          ? player.salarySchedule
          : Array.from({ length: player.years }, () => player.salary);
        const bonusCapSchedule = player.signingBonusCapSchedule?.length
          ? player.signingBonusCapSchedule
          : Array.from(
              { length: player.years },
              () => player.signingBonusCapHit ?? 0,
            );
        const remainingSalarySchedule = salarySchedule.slice(1);
        const remainingBonusSchedule = bonusCapSchedule.slice(1);
        player = {
          ...player,
          years: player.years - 1,
          salary: remainingSalarySchedule[0] ?? player.salary,
          salarySchedule: remainingSalarySchedule,
          signingBonusCapSchedule: remainingBonusSchedule,
          signingBonusCapHit: remainingBonusSchedule[0] ?? 0,
          performanceBonusEarned: 0,
        };
      }
      updatedRosters[teamId].push(player);
      capUsed += playerCapHit(player);
    }

    if (!managedTeamIds.includes(teamId)) {
      const groupCounts = new Map<string, number>();
      for (const player of updatedRosters[teamId]) {
        const group = positionGroup(player.position);
        groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
      }
      const cutCandidates = updatedRosters[teamId]
        .filter(
          (player) =>
            player.depthRole === 'backup' &&
            (player.recentPerformance?.length ?? 0) >= 2 &&
            (player.recentPerformance ?? [])
              .slice(-2)
              .every((score) => score < 0.48) &&
            player.salary >= salaryCap * 0.025 &&
            (groupCounts.get(positionGroup(player.position)) ?? 0) > 3,
        )
        .sort(
          (first, second) =>
            (first.lastSeasonPerformance ?? 0) -
            (second.lastSeasonPerformance ?? 0),
        );
      const cutIds = new Set(cutCandidates.map((player) => player.id));
      for (const player of cutCandidates) {
        freeAgents.push(clearContractTerms(player));
      }
      updatedRosters[teamId] = assignDepthRoles(
        updatedRosters[teamId].filter((player) => !cutIds.has(player.id)),
      );
    } else {
      updatedRosters[teamId] = assignDepthRoles(updatedRosters[teamId]);
    }
  }
  return {
    rosters: updatedRosters,
    freeAgents,
    retirements,
    pendingReSignings,
    pendingContractOptions,
    ratingChanges,
  };
}

function updateEarnedPerformanceBonuses(
  rosters: Record<string, Player[]>,
  stats: LeagueStats,
  season: number,
) {
  const seasonStats = new Map(
    stats.playerSeasons
      .filter((entry) => entry.season === season && entry.phase === 'regular')
      .map((entry) => [entry.playerId, entry.stats]),
  );
  return Object.fromEntries(
    Object.entries(rosters).map(([teamId, roster]) => [
      teamId,
      roster.map((player) => ({
        ...player,
        performanceBonusEarned:
          (player.performanceBonus ?? 0) > 0 &&
          earnedPerformanceBonus(
            player.position,
            seasonStats.get(player.id) ?? {},
          )
            ? (player.performanceBonus ?? 0)
            : 0,
      })),
    ]),
  );
}

function updateCurrentSeasonForm(
  rosters: Record<string, Player[]>,
  stats: LeagueStats,
  season: number,
) {
  const seasonStats = new Map(
    stats.playerSeasons
      .filter((entry) => entry.season === season && entry.phase === 'regular')
      .map((entry) => [
        entry.playerId,
        { stats: entry.stats, games: entry.games },
      ]),
  );
  return Object.fromEntries(
    Object.entries(rosters).map(([teamId, roster]) => [
      teamId,
      assignDepthRoles(
        roster.map((player) => {
          const current = seasonStats.get(player.id);
          const currentPerformance = current
            ? playerSeasonPerformance(
                player.position,
                current.stats,
                current.games,
                player.depthRole,
              )
            : (player.lastSeasonPerformance ?? 0.72);
          return {
            ...player,
            lastSeasonPerformance:
              current &&
              current.games < 4 &&
              player.lastSeasonPerformance !== undefined
                ? player.lastSeasonPerformance * 0.6 + currentPerformance * 0.4
                : currentPerformance,
          };
        }),
      ),
    ]),
  );
}

const INITIAL_2025_DIVISION_FINISH: Record<string, number> = {
  ne: 1,
  buf: 2,
  mia: 3,
  nyj: 4,
  pit: 1,
  bal: 2,
  cin: 3,
  cle: 4,
  jax: 1,
  hou: 2,
  ind: 3,
  ten: 4,
  den: 1,
  lac: 2,
  kc: 3,
  lv: 4,
  phi: 1,
  dal: 2,
  was: 3,
  nyg: 4,
  chi: 1,
  gb: 2,
  min: 3,
  det: 4,
  car: 1,
  tb: 2,
  atl: 3,
  no: 4,
  sea: 1,
  lar: 2,
  sf: 3,
  ari: 4,
};

function createInitialLeague(generateFranchiseDefaults = false): League {
  const teams: Team[] = [
    {
      id: 'ari',
      name: 'Arizona Cardinals',
      locationName: 'Arizona',
      colors: { primary: '#97233F', secondary: '#000000' },
      conference: 'NFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 600,
        losses: 835,
        ties: 41,
        championships: 2,
        playoffAppearances: 11,
      },
    },
    {
      id: 'atl',
      name: 'Atlanta Falcons',
      locationName: 'Atlanta',
      colors: { primary: '#A71930', secondary: '#000000' },
      conference: 'NFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 409,
        losses: 531,
        ties: 6,
        championships: 0,
        playoffAppearances: 14,
      },
    },
    {
      id: 'bal',
      name: 'Baltimore Ravens',
      locationName: 'Baltimore',
      colors: { primary: '#241773', secondary: '#9E7C0C' },
      conference: 'AFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 280,
        losses: 217,
        ties: 1,
        championships: 2,
        playoffAppearances: 16,
      },
    },
    {
      id: 'buf',
      name: 'Buffalo Bills',
      locationName: 'Buffalo',
      colors: { primary: '#00338D', secondary: '#C60C30' },
      conference: 'AFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 509,
        losses: 512,
        ties: 8,
        championships: 2,
        playoffAppearances: 25,
      },
    },
    {
      id: 'car',
      name: 'Carolina Panthers',
      locationName: 'Carolina',
      colors: { primary: '#0085CA', secondary: '#101820' },
      conference: 'NFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 234,
        losses: 279,
        ties: 1,
        championships: 0,
        playoffAppearances: 9,
      },
    },
    {
      id: 'chi',
      name: 'Chicago Bears',
      locationName: 'Chicago',
      colors: { primary: '#0B162A', secondary: '#C83803' },
      conference: 'NFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 820,
        losses: 654,
        ties: 42,
        championships: 9,
        playoffAppearances: 28,
      },
    },
    {
      id: 'cin',
      name: 'Cincinnati Bengals',
      locationName: 'Cincinnati',
      colors: { primary: '#FB4F14', secondary: '#000000' },
      conference: 'AFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 417,
        losses: 495,
        ties: 5,
        championships: 0,
        playoffAppearances: 16,
      },
    },
    {
      id: 'cle',
      name: 'Cleveland Browns',
      locationName: 'Cleveland',
      colors: { primary: '#311D00', secondary: '#FF3C00' },
      conference: 'AFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 575,
        losses: 565,
        ties: 14,
        championships: 8,
        playoffAppearances: 30,
      },
    },
    {
      id: 'dal',
      name: 'Dallas Cowboys',
      locationName: 'Dallas',
      colors: { primary: '#003594', secondary: '#869397' },
      conference: 'NFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 581,
        losses: 440,
        ties: 7,
        championships: 5,
        playoffAppearances: 36,
      },
    },
    {
      id: 'den',
      name: 'Denver Broncos',
      locationName: 'Denver',
      colors: { primary: '#FB4F14', secondary: '#002244' },
      conference: 'AFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 542,
        losses: 478,
        ties: 10,
        championships: 3,
        playoffAppearances: 24,
      },
    },
    {
      id: 'det',
      name: 'Detroit Lions',
      locationName: 'Detroit',
      colors: { primary: '#0076B6', secondary: '#B0B7BC' },
      conference: 'NFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 625,
        losses: 720,
        ties: 34,
        championships: 4,
        playoffAppearances: 20,
      },
    },
    {
      id: 'gb',
      name: 'Green Bay Packers',
      locationName: 'Green Bay',
      colors: { primary: '#203731', secondary: '#FFB612' },
      conference: 'NFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 826,
        losses: 617,
        ties: 39,
        championships: 13,
        playoffAppearances: 38,
      },
    },
    {
      id: 'hou',
      name: 'Houston Texans',
      locationName: 'Houston',
      colors: { primary: '#03202F', secondary: '#A71930' },
      conference: 'AFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 179,
        losses: 222,
        ties: 1,
        championships: 0,
        playoffAppearances: 9,
      },
    },
    {
      id: 'ind',
      name: 'Indianapolis Colts',
      locationName: 'Indianapolis',
      colors: { primary: '#002C5F', secondary: '#A2AAAD' },
      conference: 'AFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 576,
        losses: 528,
        ties: 8,
        championships: 4,
        playoffAppearances: 29,
      },
    },
    {
      id: 'jax',
      name: 'Jacksonville Jaguars',
      locationName: 'Jacksonville',
      colors: { primary: '#006778', secondary: '#D7A22A' },
      conference: 'AFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 223,
        losses: 290,
        ties: 0,
        championships: 0,
        playoffAppearances: 9,
      },
    },
    {
      id: 'kc',
      name: 'Kansas City Chiefs',
      locationName: 'Kansas City',
      colors: { primary: '#E31837', secondary: '#FFB81C' },
      conference: 'AFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 562,
        losses: 455,
        ties: 12,
        championships: 6,
        playoffAppearances: 27,
      },
    },
    {
      id: 'lv',
      name: 'Las Vegas Raiders',
      locationName: 'Las Vegas',
      colors: { primary: '#000000', secondary: '#A5ACAF' },
      conference: 'AFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 517,
        losses: 502,
        ties: 11,
        championships: 4,
        playoffAppearances: 23,
      },
    },
    {
      id: 'lac',
      name: 'Los Angeles Chargers',
      locationName: 'Los Angeles',
      colors: { primary: '#0080C6', secondary: '#FFC20E' },
      conference: 'AFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 507,
        losses: 512,
        ties: 11,
        championships: 1,
        playoffAppearances: 22,
      },
    },
    {
      id: 'lar',
      name: 'Los Angeles Rams',
      locationName: 'Los Angeles',
      colors: { primary: '#003594', secondary: '#FFA300' },
      conference: 'NFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 643,
        losses: 617,
        ties: 21,
        championships: 4,
        playoffAppearances: 34,
      },
    },
    {
      id: 'mia',
      name: 'Miami Dolphins',
      locationName: 'Miami',
      colors: { primary: '#008E97', secondary: '#FC4C02' },
      conference: 'AFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 512,
        losses: 430,
        ties: 4,
        championships: 2,
        playoffAppearances: 25,
      },
    },
    {
      id: 'min',
      name: 'Minnesota Vikings',
      locationName: 'Minnesota',
      colors: { primary: '#4F2683', secondary: '#FFC62F' },
      conference: 'NFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 556,
        losses: 449,
        ties: 11,
        championships: 0,
        playoffAppearances: 32,
      },
    },
    {
      id: 'ne',
      name: 'New England Patriots',
      locationName: 'New England',
      colors: { primary: '#002244', secondary: '#C60C30' },
      conference: 'AFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 566,
        losses: 455,
        ties: 9,
        championships: 8,
        playoffAppearances: 29,
      },
    },
    {
      id: 'no',
      name: 'New Orleans Saints',
      locationName: 'New Orleans',
      colors: { primary: '#D3BC8D', secondary: '#101820' },
      conference: 'NFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 426,
        losses: 500,
        ties: 5,
        championships: 1,
        playoffAppearances: 14,
      },
    },
    {
      id: 'nyg',
      name: 'New York Giants',
      locationName: 'New York',
      colors: { primary: '#0B2265', secondary: '#A71930' },
      conference: 'NFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 735,
        losses: 681,
        ties: 35,
        championships: 8,
        playoffAppearances: 33,
      },
    },
    {
      id: 'nyj',
      name: 'New York Jets',
      locationName: 'New York',
      colors: { primary: '#125740', secondary: '#000000' },
      conference: 'AFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 440,
        losses: 582,
        ties: 8,
        championships: 1,
        playoffAppearances: 14,
      },
    },
    {
      id: 'phi',
      name: 'Philadelphia Eagles',
      locationName: 'Philadelphia',
      colors: { primary: '#004C54', secondary: '#A5ACAF' },
      conference: 'NFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 653,
        losses: 654,
        ties: 27,
        championships: 4,
        playoffAppearances: 32,
      },
    },
    {
      id: 'pit',
      name: 'Pittsburgh Steelers',
      locationName: 'Pittsburgh',
      colors: { primary: '#FFB612', secondary: '#101820' },
      conference: 'AFC',
      division: 'North',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 699,
        losses: 596,
        ties: 22,
        championships: 6,
        playoffAppearances: 36,
      },
    },
    {
      id: 'sf',
      name: 'San Francisco 49ers',
      locationName: 'San Francisco',
      colors: { primary: '#AA0000', secondary: '#B3995D' },
      conference: 'NFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 654,
        losses: 532,
        ties: 16,
        championships: 5,
        playoffAppearances: 31,
      },
    },
    {
      id: 'sea',
      name: 'Seattle Seahawks',
      locationName: 'Seattle',
      colors: { primary: '#002244', secondary: '#69BE28' },
      conference: 'NFC',
      division: 'West',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 424,
        losses: 381,
        ties: 1,
        championships: 2,
        playoffAppearances: 21,
      },
    },
    {
      id: 'tb',
      name: 'Tampa Bay Buccaneers',
      locationName: 'Tampa Bay',
      colors: { primary: '#D50A0A', secondary: '#34302B' },
      conference: 'NFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 331,
        losses: 474,
        ties: 1,
        championships: 2,
        playoffAppearances: 15,
      },
    },
    {
      id: 'ten',
      name: 'Tennessee Titans',
      locationName: 'Tennessee',
      colors: { primary: '#0C2340', secondary: '#4B92DB' },
      conference: 'AFC',
      division: 'South',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 484,
        losses: 540,
        ties: 6,
        championships: 2,
        playoffAppearances: 25,
      },
    },
    {
      id: 'was',
      name: 'Washington Commanders',
      locationName: 'Washington',
      colors: { primary: '#5A1414', secondary: '#FFB81C' },
      conference: 'NFC',
      division: 'East',
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Head Coach',
      historicalRecord: {
        wins: 652,
        losses: 666,
        ties: 30,
        championships: 5,
        playoffAppearances: 26,
      },
    },
  ];
  const generationSeed = generateFranchiseDefaults
    ? Math.floor(Math.random() * 1_000_000_000) + 1
    : 0;
  if (generateFranchiseDefaults) {
    const nicknames = shuffledWithSeed(
      GENERATED_TEAM_NICKNAMES,
      generationSeed,
    ).slice(0, teams.length);
    teams.forEach((team, index) => {
      team.nickname = nicknames[index];
      team.name = [team.locationName, team.nickname].filter(Boolean).join(' ');
    });
  }
  for (const team of teams) team.shortName = team.id.toUpperCase();

  for (const team of teams)
    team.previousFinishPosition = INITIAL_2025_DIVISION_FINISH[team.id];

  const rosters = Object.fromEntries(
    teams.map((team, index) => [
      team.id,
      generateFranchiseDefaults
        ? createCurrentSeasonGeneratedRoster(
            team.id,
            generationSeed + index * 7919,
          )
        : createRosterForSeason(team.id, 2026),
    ]),
  );
  const scheduleSettings = {
    ...DEFAULT_SCHEDULE_SETTINGS,
    gameDays: [...DEFAULT_SCHEDULE_SETTINGS.gameDays],
  };
  const generatedSchedule = generateSchedule(
    teams,
    scheduleSettings,
    2026,
    createSeededRandom(
      teams.reduce((seed, team) => seed + team.id.charCodeAt(0), 2026),
    ),
  );
  const league = {
    selectedTeamId: 'gb',
    managedTeamIds: ['gb'],
    saveStarted: false,
    godMode: false,
    offseasonStage: 'setup' as const,
    teams,
    ...createAlignmentMetadata(teams),
    rosters,
    freeAgents: createFreeAgentPool(2026, teams.length),
    injuries: [],
    retirements: [],
    draftPicks: createLeagueDraftPicks(teams, 2027, DEFAULT_LEAGUE_RULES),
    tradeHistory: [],
    pendingTradeOffers: [],
    pendingReSignings: [],
    pendingContractOptions: [],
    scoutingWeek: 0,
    seasonLength: scheduleSettings.seasonLength,
    byeWeeks: '6, 12',
    scheduleSettings,
    gameMode: 'advanced' as const,
    leagueRules: { ...DEFAULT_LEAGUE_RULES },
    schedule: generatedSchedule.games,
    preseasonSchedule: [],
    preseasonWeek: 1,
    preseasonResults: [],
    preseasonChanges: [],
    teamByeWeeks: generatedSchedule.teamByeWeeks,
    playoffTeams: 14,
    playoffWeeks: 4,
    playoffSettings: {
      wildcardTeamsPerConference: 3,
      byesPerConference: 1,
      reseedEveryRound: true,
      divisionWinnersQualify: true,
      conferenceBrackets: true,
      seedingMode: 'division-winners-first' as const,
      roundNames: [
        'Wild Card',
        'Divisional',
        'Conference Championship',
        'Championship',
      ],
    },
    salaryCap: 255,
    rookieCap: 25,
    maxContractYears: 6,
    currentWeek: 1,
    results: [],
    stats: createHistoricalStats(teams, rosters, 2026, 18, [6, 12], 4),
    draftClass: createDraftClass(
      2027,
      teams.length,
      DEFAULT_LEAGUE_RULES.draftRounds,
    ),
    ratingChanges: [],
    useGeneratedCurrentSeasonPlayers: generateFranchiseDefaults,
    regenerateImportedPlayerData: false,
  };
  return league;
}

function isFreeAgentPreferences(value: unknown): value is FreeAgentPreferences {
  if (!value || typeof value !== 'object') return false;
  const preferences = value as Record<string, unknown>;
  const weights = preferences.weights;
  return (
    typeof preferences.homeRegion === 'string' &&
    typeof preferences.preferredWeather === 'string' &&
    typeof preferences.preferredYears === 'number' &&
    !!weights &&
    typeof weights === 'object' &&
    [
      'geography',
      'weather',
      'recentSuccess',
      'franchiseHistory',
      'finances',
      'contractLength',
    ].every(
      (key) => typeof (weights as Record<string, unknown>)[key] === 'number',
    )
  );
}

function isCollegeStats(value: unknown): value is CollegeStats {
  if (!value || typeof value !== 'object') return false;
  const stats = value as Record<string, unknown>;
  return [
    'games',
    'passYards',
    'passTouchdowns',
    'interceptions',
    'rushYards',
    'rushTouchdowns',
    'receptions',
    'receivingYards',
    'receivingTouchdowns',
    'tackles',
    'sacks',
    'defensiveInterceptions',
  ].every(
    (key) => typeof stats[key] === 'number' && Number.isFinite(stats[key]),
  );
}

function isPlayer(value: unknown): value is Player {
  if (!value || typeof value !== 'object') return false;
  const player = value as Record<string, unknown>;
  const isAttributeMap = (value: unknown) =>
    !!value &&
    typeof value === 'object' &&
    PROSPECT_ATTRIBUTES.every(
      (attribute) =>
        typeof (value as Record<string, unknown>)[attribute] === 'number',
    );
  return (
    typeof player.id === 'string' &&
    typeof player.name === 'string' &&
    (player.likenessTone === undefined ||
      (typeof player.likenessTone === 'number' &&
        Number.isInteger(player.likenessTone) &&
        player.likenessTone >= 0 &&
        player.likenessTone <= 6)) &&
    (player.number === undefined ||
      (typeof player.number === 'number' &&
        Number.isInteger(player.number) &&
        player.number >= 0 &&
        player.number <= 99)) &&
    typeof player.position === 'string' &&
    typeof player.age === 'number' &&
    typeof player.overall === 'number' &&
    typeof player.salary === 'number' &&
    typeof player.years === 'number' &&
    (player.salarySchedule === undefined ||
      (Array.isArray(player.salarySchedule) &&
        player.salarySchedule.every(
          (salary) => typeof salary === 'number' && Number.isFinite(salary),
        ))) &&
    (player.signingBonus === undefined ||
      (typeof player.signingBonus === 'number' &&
        Number.isFinite(player.signingBonus))) &&
    (player.signingBonusCapHit === undefined ||
      (typeof player.signingBonusCapHit === 'number' &&
        Number.isFinite(player.signingBonusCapHit))) &&
    (player.signingBonusCapSchedule === undefined ||
      (Array.isArray(player.signingBonusCapSchedule) &&
        player.signingBonusCapSchedule.every(
          (amount) => typeof amount === 'number' && Number.isFinite(amount),
        ))) &&
    (player.contractStyle === undefined ||
      ['even', 'front-loaded', 'back-loaded'].includes(
        String(player.contractStyle),
      )) &&
    (player.performanceBonus === undefined ||
      (typeof player.performanceBonus === 'number' &&
        Number.isFinite(player.performanceBonus))) &&
    (player.performanceBonusEarned === undefined ||
      (typeof player.performanceBonusEarned === 'number' &&
        Number.isFinite(player.performanceBonusEarned))) &&
    (player.rookieContractSalary === undefined ||
      (typeof player.rookieContractSalary === 'number' &&
        Number.isFinite(player.rookieContractSalary) &&
        player.rookieContractSalary >= 0)) &&
    (player.rookieContractSigned === undefined ||
      typeof player.rookieContractSigned === 'boolean') &&
    (player.rookieCapExempt === undefined ||
      typeof player.rookieCapExempt === 'boolean') &&
    (player.teamOptionYears === undefined ||
      (typeof player.teamOptionYears === 'number' &&
        Number.isInteger(player.teamOptionYears) &&
        player.teamOptionYears >= 0 &&
        player.teamOptionYears <= 1)) &&
    (player.playerOptionYears === undefined ||
      (typeof player.playerOptionYears === 'number' &&
        Number.isInteger(player.playerOptionYears) &&
        player.playerOptionYears >= 0 &&
        player.playerOptionYears <= 1)) &&
    (player.teamOptionSalary === undefined ||
      (typeof player.teamOptionSalary === 'number' &&
        Number.isFinite(player.teamOptionSalary) &&
        player.teamOptionSalary >= 0)) &&
    (player.playerOptionSalary === undefined ||
      (typeof player.playerOptionSalary === 'number' &&
        Number.isFinite(player.playerOptionSalary) &&
        player.playerOptionSalary >= 0)) &&
    (player.freeAgentPreferences === undefined ||
      isFreeAgentPreferences(player.freeAgentPreferences)) &&
    (player.yearsExp === undefined || typeof player.yearsExp === 'number') &&
    (player.college === undefined || typeof player.college === 'string') &&
    (player.collegeStats === undefined ||
      isCollegeStats(player.collegeStats)) &&
    (player.collegeWeeklyStats === undefined ||
      (Array.isArray(player.collegeWeeklyStats) &&
        player.collegeWeeklyStats.every((entry) => {
          if (!isCollegeStats(entry)) return false;
          return (
            typeof (entry as CollegeWeekStat).week === 'number' &&
            Number.isFinite((entry as CollegeWeekStat).week)
          );
        }))) &&
    (player.collegePlayerOfTheYear === undefined ||
      typeof player.collegePlayerOfTheYear === 'boolean') &&
    (player.draftYear === undefined || typeof player.draftYear === 'number') &&
    (player.potential === undefined || typeof player.potential === 'number') &&
    (player.speedPeak === undefined ||
      (typeof player.speedPeak === 'number' &&
        Number.isFinite(player.speedPeak))) &&
    (player.speedInjuryLoss === undefined ||
      (typeof player.speedInjuryLoss === 'number' &&
        Number.isFinite(player.speedInjuryLoss) &&
        player.speedInjuryLoss >= 0)) &&
    (player.attributes === undefined || isAttributeMap(player.attributes)) &&
    (player.ratingCaps === undefined || isAttributeMap(player.ratingCaps)) &&
    (player.ratingCapAwards === undefined ||
      (Array.isArray(player.ratingCapAwards) &&
        player.ratingCapAwards.every((award) =>
          [
            'college-player-of-the-year',
            'top-five-pick',
            'championship-starter',
            'league-mvp',
            'highest-paid',
          ].includes(String(award)),
        ))) &&
    (player.depthRole === undefined ||
      player.depthRole === 'starter' ||
      player.depthRole === 'backup') &&
    (player.depthChartOrder === undefined ||
      (typeof player.depthChartOrder === 'number' &&
        Number.isFinite(player.depthChartOrder))) &&
    (player.recentPerformance === undefined ||
      (Array.isArray(player.recentPerformance) &&
        player.recentPerformance.every(
          (score) => typeof score === 'number',
        ))) &&
    (player.lastSeasonPerformance === undefined ||
      typeof player.lastSeasonPerformance === 'number') &&
    (player.overallChange === undefined ||
      typeof player.overallChange === 'number') &&
    (player.injuryRating === undefined ||
      [
        'injury-proof',
        'injury-resistant',
        'low',
        'normal',
        'medium',
        'high',
        'extreme',
      ].includes(String(player.injuryRating)))
  );
}

function isPlayerRatingChange(value: unknown): value is PlayerRatingChange {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.teamId === 'string' &&
    typeof record.teamName === 'string' &&
    isPlayer(record.player) &&
    typeof record.oldOverall === 'number' &&
    (record.oldPotential === undefined ||
      typeof record.oldPotential === 'number') &&
    (record.oldAttributes === undefined ||
      (typeof record.oldAttributes === 'object' &&
        record.oldAttributes !== null &&
        PROSPECT_ATTRIBUTES.every(
          (attribute) =>
            typeof (record.oldAttributes as Record<string, unknown>)[
              attribute
            ] === 'number',
        )))
  );
}

function isRetirementRecord(value: unknown): value is RetirementRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.season === 'number' &&
    typeof record.teamName === 'string' &&
    typeof record.playerName === 'string' &&
    typeof record.position === 'string' &&
    typeof record.age === 'number' &&
    typeof record.overall === 'number'
  );
}

function isTeam(value: unknown): value is Team {
  if (!value || typeof value !== 'object') return false;
  const team = value as Record<string, unknown>;
  const colors = team.colors;
  const historicalRecord = team.historicalRecord;
  return (
    typeof team.id === 'string' &&
    (team.shortName === undefined ||
      (typeof team.shortName === 'string' &&
        /^[A-Z0-9]{2,5}$/.test(team.shortName))) &&
    (team.logoDataUrl === undefined ||
      (typeof team.logoDataUrl === 'string' &&
        team.logoDataUrl.length <= 2_200_000 &&
        /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
          team.logoDataUrl,
        ))) &&
    typeof team.name === 'string' &&
    (team.nickname === undefined || typeof team.nickname === 'string') &&
    (team.locationName === undefined ||
      typeof team.locationName === 'string') &&
    (colors === undefined ||
      (!!colors &&
        typeof colors === 'object' &&
        typeof (colors as Record<string, unknown>).primary === 'string' &&
        typeof (colors as Record<string, unknown>).secondary === 'string')) &&
    (historicalRecord === undefined ||
      (!!historicalRecord &&
        typeof historicalRecord === 'object' &&
        typeof (historicalRecord as Record<string, unknown>).wins ===
          'number' &&
        typeof (historicalRecord as Record<string, unknown>).losses ===
          'number' &&
        typeof (historicalRecord as Record<string, unknown>).ties ===
          'number' &&
        typeof (historicalRecord as Record<string, unknown>).championships ===
          'number' &&
        typeof (historicalRecord as Record<string, unknown>)
          .playoffAppearances === 'number')) &&
    typeof team.conference === 'string' &&
    typeof team.division === 'string' &&
    typeof team.wins === 'number' &&
    typeof team.losses === 'number' &&
    typeof team.ties === 'number' &&
    (team.headCoachName === undefined ||
      typeof team.headCoachName === 'string') &&
    (team.previousFinishPosition === undefined ||
      typeof team.previousFinishPosition === 'number')
  );
}

type PersistedLeague = Omit<
  League,
  | 'managedTeamIds'
  | 'saveStarted'
  | 'godMode'
  | 'offseasonStage'
  | 'freeAgents'
  | 'maxContractYears'
  | 'stats'
  | 'scheduleSettings'
  | 'schedule'
  | 'teamByeWeeks'
  | 'playoffSettings'
  | 'draftPicks'
  | 'tradeHistory'
  | 'pendingTradeOffers'
  | 'injuries'
  | 'draftClass'
  | 'ratingChanges'
  | 'gameMode'
  | 'leagueRules'
  | 'rookieCap'
  | 'preseasonSchedule'
  | 'preseasonWeek'
  | 'preseasonResults'
  | 'preseasonChanges'
> & {
  managedTeamIds?: unknown;
  saveStarted?: unknown;
  godMode?: unknown;
  offseasonStage?: unknown;
  freeAgents?: unknown;
  maxContractYears?: unknown;
  stats?: unknown;
  scheduleSettings?: unknown;
  schedule?: unknown;
  teamByeWeeks?: unknown;
  playoffSettings?: unknown;
  draftPicks?: unknown;
  tradeHistory?: unknown;
  pendingTradeOffers?: unknown;
  pendingReSignings?: unknown;
  pendingContractOptions?: unknown;
  scoutingWeek?: unknown;
  injuries?: unknown;
  draftClass?: unknown;
  ratingChanges?: unknown;
  gameMode?: unknown;
  leagueRules?: unknown;
  rookieCap?: unknown;
  preseasonSchedule?: unknown;
  preseasonWeek?: unknown;
  preseasonResults?: unknown;
  preseasonChanges?: unknown;
};

function isScheduledGame(value: unknown): value is ScheduledGame {
  if (!value || typeof value !== 'object') return false;
  const game = value as Record<string, unknown>;
  return (
    typeof game.id === 'string' &&
    typeof game.week === 'number' &&
    typeof game.homeTeamId === 'string' &&
    typeof game.awayTeamId === 'string' &&
    typeof game.gameDay === 'string' &&
    (game.internationalLocation === undefined ||
      typeof game.internationalLocation === 'string') &&
    (game.primetimeType === undefined ||
      [
        'Thursday Night',
        'Sunday Night',
        'Monday Night',
        'Thanksgiving',
        'Thanksgiving Eve',
        'Black Friday',
        'Christmas',
      ].includes(String(game.primetimeType)))
  );
}

function isScheduleSettings(value: unknown): value is ScheduleSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as Record<string, unknown>;
  return (
    typeof settings.regularSeasonGames === 'number' &&
    typeof settings.seasonLength === 'number' &&
    typeof settings.startWeek === 'number' &&
    typeof settings.preseasonWeeks === 'number' &&
    typeof settings.hallOfFameGame === 'boolean' &&
    typeof settings.byeStartWeek === 'number' &&
    typeof settings.byeEndWeek === 'number' &&
    typeof settings.maxByesPerWeek === 'number' &&
    (settings.maxPrimetimeGamesPerTeam === undefined ||
      (typeof settings.maxPrimetimeGamesPerTeam === 'number' &&
        settings.maxPrimetimeGamesPerTeam >= 0)) &&
    (settings.detroitDallasThanksgivingHosts === undefined ||
      typeof settings.detroitDallasThanksgivingHosts === 'boolean') &&
    Array.isArray(settings.gameDays) &&
    settings.gameDays.every((day) => typeof day === 'string') &&
    typeof settings.otherConferenceOpponents === 'number' &&
    typeof settings.divisionGamesEnabled === 'boolean' &&
    typeof settings.divisionMeetings === 'number' &&
    typeof settings.conferenceRotationEnabled === 'boolean' &&
    typeof settings.interConferenceRotationEnabled === 'boolean' &&
    typeof settings.conferencePlacementEnabled === 'boolean' &&
    typeof settings.interConferencePlacementEnabled === 'boolean'
  );
}

function isGameMode(value: unknown): value is GameMode {
  return value === 'advanced' || value === 'simple' || value === 'fantasy';
}

function isLeagueRules(value: unknown): value is LeagueRules {
  if (!value || typeof value !== 'object') return false;
  const rules = value as Record<string, unknown>;
  return (
    Number.isInteger(rules.tradeDeadlineWeek) &&
    Number(rules.tradeDeadlineWeek) >= 0 &&
    Number(rules.tradeDeadlineWeek) <= 50 &&
    Number.isInteger(rules.minimumRosterSize) &&
    Number(rules.minimumRosterSize) >= 11 &&
    Number(rules.minimumRosterSize) <= 70 &&
    Number.isInteger(rules.quarterLengthMinutes) &&
    Number(rules.quarterLengthMinutes) >= 5 &&
    Number(rules.quarterLengthMinutes) <= 20 &&
    Number.isInteger(rules.quartersPerGame) &&
    Number(rules.quartersPerGame) >= 2 &&
    Number(rules.quartersPerGame) <= 6 &&
    Number.isInteger(rules.timeoutsPerHalf) &&
    Number(rules.timeoutsPerHalf) >= 0 &&
    Number(rules.timeoutsPerHalf) <= 5 &&
    Number.isInteger(rules.injuryReserveMinimumWeeks) &&
    Number(rules.injuryReserveMinimumWeeks) >= 1 &&
    Number(rules.injuryReserveMinimumWeeks) <= 12 &&
    Number.isInteger(rules.draftRounds) &&
    Number(rules.draftRounds) >= 1 &&
    Number(rules.draftRounds) <= 20 &&
    typeof rules.snakeDraft === 'boolean' &&
    Number.isInteger(rules.cpuPlayerTradeAggressiveness) &&
    Number(rules.cpuPlayerTradeAggressiveness) >= 0 &&
    Number(rules.cpuPlayerTradeAggressiveness) <= 100 &&
    Number.isInteger(rules.cpuPickTradeAggressiveness) &&
    Number(rules.cpuPickTradeAggressiveness) >= 0 &&
    Number(rules.cpuPickTradeAggressiveness) <= 100 &&
    (rules.scoutsPerWeek === undefined ||
      (Number.isInteger(rules.scoutsPerWeek) &&
        Number(rules.scoutsPerWeek) >= 1 &&
        Number(rules.scoutsPerWeek) <= 20))
  );
}

function isTeamByeWeeks(value: unknown): value is Record<string, number[]> {
  return (
    !!value &&
    typeof value === 'object' &&
    Object.values(value).every(
      (weeks) =>
        Array.isArray(weeks) && weeks.every((week) => typeof week === 'number'),
    )
  );
}

function isPlayoffSettings(value: unknown): value is PlayoffSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as Record<string, unknown>;
  return (
    typeof settings.wildcardTeamsPerConference === 'number' &&
    typeof settings.byesPerConference === 'number' &&
    typeof settings.reseedEveryRound === 'boolean' &&
    typeof settings.divisionWinnersQualify === 'boolean' &&
    (settings.conferenceBrackets === undefined ||
      typeof settings.conferenceBrackets === 'boolean') &&
    (settings.seedingMode === undefined ||
      settings.seedingMode === 'division-winners-first' ||
      settings.seedingMode === 'overall-record') &&
    (settings.roundNames === undefined ||
      (Array.isArray(settings.roundNames) &&
        settings.roundNames.every((name) => typeof name === 'string')))
  );
}

function isGameResult(value: unknown): value is GameResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Record<string, unknown>;
  const isQuarterScoreArray = (scores: unknown): scores is number[] =>
    Array.isArray(scores) &&
    (scores.length === 4 || scores.length === 5) &&
    scores.every((score) => Number.isInteger(score) && score >= 0);
  const homeQuarterScores = result.homeQuarterScores;
  const awayQuarterScores = result.awayQuarterScores;
  const quarterScoresMatch =
    (homeQuarterScores === undefined && awayQuarterScores === undefined) ||
    (isQuarterScoreArray(homeQuarterScores) &&
      isQuarterScoreArray(awayQuarterScores) &&
      homeQuarterScores.length === awayQuarterScores.length &&
      homeQuarterScores.reduce((total, score) => total + score, 0) ===
        result.homeScore &&
      awayQuarterScores.reduce((total, score) => total + score, 0) ===
        result.awayScore);
  return (
    typeof result.week === 'number' &&
    typeof result.homeTeamId === 'string' &&
    typeof result.awayTeamId === 'string' &&
    typeof result.homeScore === 'number' &&
    typeof result.awayScore === 'number' &&
    quarterScoresMatch &&
    (result.overtime === undefined || typeof result.overtime === 'boolean') &&
    (result.season === undefined || typeof result.season === 'number') &&
    (result.phase === undefined ||
      result.phase === 'regular' ||
      result.phase === 'playoffs')
  );
}

function isPreseasonGameResult(value: unknown): value is PreseasonGameResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.id === 'string' &&
    typeof result.week === 'number' &&
    typeof result.homeTeamId === 'string' &&
    typeof result.awayTeamId === 'string' &&
    typeof result.homeScore === 'number' &&
    typeof result.awayScore === 'number' &&
    typeof result.overtime === 'boolean'
  );
}

function isPreseasonPlayerChange(
  value: unknown,
): value is PreseasonPlayerChange {
  if (!value || typeof value !== 'object') return false;
  const change = value as Record<string, unknown>;
  return (
    typeof change.id === 'string' &&
    typeof change.gameId === 'string' &&
    typeof change.week === 'number' &&
    typeof change.teamId === 'string' &&
    typeof change.playerId === 'string' &&
    typeof change.playerName === 'string' &&
    typeof change.position === 'string' &&
    typeof change.oldOverall === 'number' &&
    typeof change.newOverall === 'number' &&
    typeof change.exceptional === 'boolean'
  );
}

function isDraftPick(value: unknown): value is DraftPick {
  if (!value || typeof value !== 'object') return false;
  const pick = value as Record<string, unknown>;
  return (
    typeof pick.id === 'string' &&
    typeof pick.season === 'number' &&
    typeof pick.round === 'number' &&
    typeof pick.pickNumber === 'number' &&
    typeof pick.originalTeamId === 'string' &&
    typeof pick.ownerTeamId === 'string'
  );
}

function isTradeHistoryEntry(value: unknown): value is TradeHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.season === 'number' &&
    typeof entry.week === 'number' &&
    typeof entry.summary === 'string' &&
    (entry.forcedByRequest === undefined ||
      typeof entry.forcedByRequest === 'boolean')
  );
}

function isTradeOffer(value: unknown): value is TradeOffer {
  if (!value || typeof value !== 'object') return false;
  const offer = value as Record<string, unknown>;
  return (
    typeof offer.id === 'string' &&
    typeof offer.fromTeamId === 'string' &&
    typeof offer.toTeamId === 'string' &&
    Array.isArray(offer.fromPlayerIds) &&
    offer.fromPlayerIds.every((id) => typeof id === 'string') &&
    Array.isArray(offer.toPlayerIds) &&
    offer.toPlayerIds.every((id) => typeof id === 'string') &&
    Array.isArray(offer.fromPickIds) &&
    offer.fromPickIds.every((id) => typeof id === 'string') &&
    Array.isArray(offer.toPickIds) &&
    offer.toPickIds.every((id) => typeof id === 'string') &&
    typeof offer.season === 'number' &&
    typeof offer.week === 'number'
  );
}

function isPendingPlayerDecision(
  value: unknown,
): value is PendingPlayerDecision {
  if (!value || typeof value !== 'object') return false;
  const decision = value as Record<string, unknown>;
  return typeof decision.teamId === 'string' && isPlayer(decision.player);
}

function growRosterPlayer(
  player: Player,
  achievement: DevelopmentAchievement,
): Player {
  if (
    !player.attributes ||
    !player.ratingCaps ||
    player.potential === undefined
  )
    return player;
  return growRatingCaps(
    {
      ...player,
      attributes: player.attributes,
      ratingCaps: player.ratingCaps,
      potential: player.potential,
      ratingCapAwards: player.ratingCapAwards ?? [],
    },
    achievement,
  );
}

function developChampionshipStarters(roster: Player[]) {
  const topRatingByGroup = new Map<string, number>();
  for (const player of roster) {
    const group = positionGroup(player.position);
    topRatingByGroup.set(
      group,
      Math.max(topRatingByGroup.get(group) ?? 0, player.overall),
    );
  }
  return roster.map((player) =>
    player.draftYear !== undefined &&
    player.overall === topRatingByGroup.get(positionGroup(player.position))
      ? growRosterPlayer(player, 'championship-starter')
      : player,
  );
}

function applyDraftSelection(
  league: League,
  pick: DraftPick,
  prospectId: string,
): League {
  if (league.draftClass.status !== 'drafting') {
    throw new Error('The draft is not currently active.');
  }
  if (league.draftClass.picksMade[pick.id]) {
    throw new Error('That draft pick has already been used.');
  }
  const team = league.teams.find((entry) => entry.id === pick.ownerTeamId);
  const prospect = league.draftClass.prospects.find(
    (entry) => entry.id === prospectId,
  );
  if (!team || !prospect || prospect.draftedByTeamId) {
    throw new Error('That team or prospect is no longer available.');
  }

  const teamRoster = league.rosters[team.id] ?? [];
  const improvedProspect = capDraftProspectForPick(
    growDraftProspectForPick(prospect, pick.pickNumber),
    pick.round,
  );
  const requestedRookieSalary = Math.max(
    0.75,
    Number((4.6 - pick.pickNumber * 0.014).toFixed(1)),
  );
  const isManagedTeam = league.managedTeamIds.includes(team.id);
  const rookieCapUsed = teamRoster
    .filter(
      (entry) =>
        entry.draftYear === league.draftClass.year && entry.rookieCapExempt,
    )
    .reduce((total, entry) => total + entry.salary, 0);
  const remainingRookieCap = league.rookieCap - rookieCapUsed;
  const rookieSigned = !isManagedTeam && remainingRookieCap >= 0.75;
  const rookieSalary = rookieSigned
    ? Math.min(requestedRookieSalary, remainingRookieCap)
    : 0;
  const cpuRookieReleased = !isManagedTeam && !rookieSigned;
  const player: Player = ensurePlayerInjuryRating({
    id: `rookie-${league.draftClass.year}-${prospect.id}`,
    name: prospect.name,
    number: nextJerseyNumber(
      prospect.position,
      teamRoster.map((entry) => entry.number),
      pick.pickNumber + team.id.length,
    ),
    position: prospect.position,
    age: prospect.age,
    overall: improvedProspect.overall,
    salary: rookieSigned ? rookieSalary : 0,
    years: rookieSigned ? 4 : 0,
    salarySchedule: rookieSigned
      ? Array.from({ length: 4 }, () => rookieSalary)
      : undefined,
    rookieContractSalary: requestedRookieSalary,
    rookieContractSigned: rookieSigned,
    rookieCapExempt: rookieSigned,
    teamOptionYears: pick.round === 1 ? 1 : undefined,
    teamOptionSalary:
      pick.round === 1 ? Number((rookieSalary * 1.2).toFixed(2)) : undefined,
    yearsExp: 0,
    college: prospect.college,
    collegeStats: { ...prospect.collegeStats },
    collegeWeeklyStats: [...prospect.weeklyStats],
    collegePlayerOfTheYear: prospect.collegePlayerOfTheYear,
    draftYear: league.draftClass.year,
    potential: improvedProspect.potential,
    attributes: improvedProspect.attributes,
    ratingCaps: improvedProspect.ratingCaps,
    speedPeak: improvedProspect.attributes.speed,
    ratingCapAwards: improvedProspect.ratingCapAwards,
  });
  const picksMade = { ...league.draftClass.picksMade, [pick.id]: prospect.id };
  const currentPicks = league.draftPicks.filter(
    (entry) => entry.season === league.draftClass.year,
  );
  const complete = Object.keys(picksMade).length >= currentPicks.length;
  const updatedProspects = league.draftClass.prospects.map((entry) =>
    entry.id === prospect.id
      ? {
          ...improvedProspect,
          draftedByTeamId: team.id,
          draftPickNumber: pick.pickNumber,
        }
      : entry,
  );
  const undraftedPlayers = complete
    ? updatedProspects
        .filter((entry) => !entry.draftedByTeamId)
        .map((entry, index) =>
          ensurePlayerInjuryRating({
            id: `udfa-${league.draftClass.year}-${entry.id}`,
            name: entry.name,
            number: entry.number ?? index % 100,
            position: entry.position,
            age: entry.age,
            overall: entry.overall,
            salary: 0.75,
            years: 0,
            yearsExp: 0,
            college: entry.college,
            collegeStats: { ...entry.collegeStats },
            collegeWeeklyStats: [...entry.weeklyStats],
            collegePlayerOfTheYear: entry.collegePlayerOfTheYear,
            draftYear: league.draftClass.year,
            potential: entry.potential,
            attributes: entry.attributes,
            ratingCaps: entry.ratingCaps,
            ratingCapAwards: entry.ratingCapAwards,
            freeAgentPreferences: createFreeAgentPreferences(
              league.draftClass.year * 5003 + index * 97,
            ),
          }),
        )
    : [];
  return {
    ...league,
    rosters: {
      ...league.rosters,
      [team.id]: assignDepthRoles([
        ...(league.rosters[team.id] ?? []),
        ...(cpuRookieReleased ? [] : [player]),
      ]),
    },
    freeAgents: [
      ...league.freeAgents,
      ...(cpuRookieReleased
        ? [clearContractTerms({ ...player, salary: 0.75 })]
        : []),
      ...undraftedPlayers,
    ],
    draftClass: {
      ...league.draftClass,
      status: complete ? 'complete' : 'drafting',
      picksMade,
      prospects: updatedProspects,
    },
    offseasonStage: complete ? 'rookie-signing' : league.offseasonStage,
  };
}

function isLeague(value: unknown): value is PersistedLeague {
  if (!value || typeof value !== 'object') return false;
  const league = value as Record<string, unknown>;
  if (
    (league.conferenceNames !== undefined &&
      (!Array.isArray(league.conferenceNames) ||
        !league.conferenceNames.every((name) => typeof name === 'string'))) ||
    (league.divisionsByConference !== undefined &&
      (!league.divisionsByConference ||
        typeof league.divisionsByConference !== 'object' ||
        !Object.values(league.divisionsByConference).every(
          (divisions) =>
            Array.isArray(divisions) &&
            divisions.every((division) => typeof division === 'string'),
        )))
  ) {
    return false;
  }

  if (
    typeof league.selectedTeamId !== 'string' ||
    !Array.isArray(league.teams) ||
    !league.teams.every(isTeam) ||
    !league.rosters ||
    typeof league.rosters !== 'object' ||
    typeof league.seasonLength !== 'number' ||
    typeof league.byeWeeks !== 'string' ||
    typeof league.playoffTeams !== 'number' ||
    typeof league.playoffWeeks !== 'number' ||
    typeof league.salaryCap !== 'number' ||
    (league.rookieCap !== undefined &&
      (typeof league.rookieCap !== 'number' ||
        !Number.isFinite(league.rookieCap) ||
        league.rookieCap < 1)) ||
    (league.ratingChanges !== undefined &&
      (!Array.isArray(league.ratingChanges) ||
        !league.ratingChanges.every(isPlayerRatingChange))) ||
    typeof league.currentWeek !== 'number' ||
    (league.managedTeamIds !== undefined &&
      (!Array.isArray(league.managedTeamIds) ||
        !league.managedTeamIds.every(
          (teamId) => typeof teamId === 'string',
        ))) ||
    (league.saveStarted !== undefined &&
      typeof league.saveStarted !== 'boolean') ||
    (league.useGeneratedCurrentSeasonPlayers !== undefined &&
      typeof league.useGeneratedCurrentSeasonPlayers !== 'boolean') ||
    (league.gameMode !== undefined && !isGameMode(league.gameMode)) ||
    (league.leagueRules !== undefined && !isLeagueRules(league.leagueRules)) ||
    (league.regenerateImportedPlayerData !== undefined &&
      typeof league.regenerateImportedPlayerData !== 'boolean') ||
    (league.godMode !== undefined && typeof league.godMode !== 'boolean') ||
    (league.offseasonStage !== undefined &&
      ![
        'setup',
        'regular-season',
        'playoffs',
        're-sign',
        'free-agency',
        'draft',
        'rookie-signing',
        'progression',
        'schedule-review',
        'preseason',
      ].includes(String(league.offseasonStage))) ||
    (league.scoutingWeek !== undefined &&
      (!Number.isInteger(league.scoutingWeek) ||
        Number(league.scoutingWeek) < 0)) ||
    (league.injuries !== undefined &&
      (!Array.isArray(league.injuries) ||
        !league.injuries.every(isPlayerInjury))) ||
    (league.retirements !== undefined &&
      (!Array.isArray(league.retirements) ||
        !league.retirements.every(isRetirementRecord))) ||
    (league.maxContractYears !== undefined &&
      (typeof league.maxContractYears !== 'number' ||
        league.maxContractYears < 1 ||
        league.maxContractYears > 6)) ||
    !Array.isArray(league.results) ||
    !league.results.every(isGameResult)
  ) {
    return false;
  }

  return (
    Object.values(league.rosters).every(
      (roster) => Array.isArray(roster) && roster.every(isPlayer),
    ) &&
    (league.scheduleSettings === undefined ||
      isScheduleSettings(league.scheduleSettings)) &&
    (league.schedule === undefined ||
      (Array.isArray(league.schedule) &&
        league.schedule.every(isScheduledGame))) &&
    (league.preseasonSchedule === undefined ||
      (Array.isArray(league.preseasonSchedule) &&
        league.preseasonSchedule.every(isScheduledGame))) &&
    (league.preseasonWeek === undefined ||
      (Number.isInteger(league.preseasonWeek) &&
        Number(league.preseasonWeek) >= 1 &&
        Number(league.preseasonWeek) <= 7)) &&
    (league.preseasonResults === undefined ||
      (Array.isArray(league.preseasonResults) &&
        league.preseasonResults.every(isPreseasonGameResult))) &&
    (league.preseasonChanges === undefined ||
      (Array.isArray(league.preseasonChanges) &&
        league.preseasonChanges.every(isPreseasonPlayerChange))) &&
    (league.teamByeWeeks === undefined ||
      isTeamByeWeeks(league.teamByeWeeks)) &&
    (league.playoffSettings === undefined ||
      isPlayoffSettings(league.playoffSettings)) &&
    (league.draftPicks === undefined ||
      (Array.isArray(league.draftPicks) &&
        league.draftPicks.every(isDraftPick))) &&
    (league.tradeHistory === undefined ||
      (Array.isArray(league.tradeHistory) &&
        league.tradeHistory.every(isTradeHistoryEntry))) &&
    (league.pendingTradeOffers === undefined ||
      (Array.isArray(league.pendingTradeOffers) &&
        league.pendingTradeOffers.every(isTradeOffer))) &&
    (league.pendingReSignings === undefined ||
      (Array.isArray(league.pendingReSignings) &&
        league.pendingReSignings.every(isPendingPlayerDecision))) &&
    (league.pendingContractOptions === undefined ||
      (Array.isArray(league.pendingContractOptions) &&
        league.pendingContractOptions.every(isPendingPlayerDecision))) &&
    (league.freeAgents === undefined ||
      (Array.isArray(league.freeAgents) &&
        league.freeAgents.every(isPlayer))) &&
    (league.draftClass === undefined || isDraftClass(league.draftClass))
  );
}

function isCompleteLeague(value: unknown): value is League {
  if (!isLeague(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    Array.isArray(record.managedTeamIds) &&
    typeof record.saveStarted === 'boolean' &&
    typeof record.godMode === 'boolean' &&
    typeof record.offseasonStage === 'string' &&
    Array.isArray(record.freeAgents) &&
    Array.isArray(record.injuries) &&
    Array.isArray(record.retirements) &&
    Array.isArray(record.draftPicks) &&
    Array.isArray(record.tradeHistory) &&
    Array.isArray(record.pendingTradeOffers) &&
    typeof record.scoutingWeek === 'number' &&
    isScheduleSettings(record.scheduleSettings) &&
    isGameMode(record.gameMode) &&
    isLeagueRules(record.leagueRules) &&
    Array.isArray(record.schedule) &&
    Array.isArray(record.preseasonSchedule) &&
    typeof record.preseasonWeek === 'number' &&
    Array.isArray(record.preseasonResults) &&
    Array.isArray(record.preseasonChanges) &&
    isTeamByeWeeks(record.teamByeWeeks) &&
    isPlayoffSettings(record.playoffSettings) &&
    isLeagueStats(record.stats) &&
    isDraftClass(record.draftClass)
  );
}

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (name) {
    case 'overview':
      return (
        <svg {...common}>
          <rect x='3' y='3' width='8' height='8' rx='2' />
          <rect x='14' y='3' width='7' height='5' rx='2' />
          <rect x='14' y='11' width='7' height='10' rx='2' />
          <rect x='3' y='14' width='8' height='7' rx='2' />
        </svg>
      );
    case 'roster':
      return (
        <svg {...common}>
          <circle cx='9' cy='8' r='3' />
          <path d='M3.5 20a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8' />
        </svg>
      );
    case 'injuries':
      return (
        <svg {...common}>
          <path d='M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z' />
        </svg>
      );
    case 'depth-chart':
      return (
        <svg {...common}>
          <path d='M8 5h12M8 12h12M8 19h12' />
          <circle cx='4' cy='5' r='1' />
          <circle cx='4' cy='12' r='1' />
          <circle cx='4' cy='19' r='1' />
        </svg>
      );
    case 'contracts':
      return (
        <svg {...common}>
          <path d='M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z' />
          <path d='M14 3v5h5M9 13h7M9 17h7' />
        </svg>
      );
    case 'stats':
      return (
        <svg {...common}>
          <path d='M4 19V9M10 19V5M16 19v-7M22 19H2' />
          <circle cx='4' cy='7' r='1' />
          <circle cx='10' cy='3' r='1' />
          <circle cx='16' cy='10' r='1' />
        </svg>
      );
    case 'standings':
      return (
        <svg {...common}>
          <path d='M4 20V4M4 20h17M8 16l4-5 3 2 5-7' />
          <circle cx='8' cy='16' r='1' />
          <circle cx='12' cy='11' r='1' />
          <circle cx='15' cy='13' r='1' />
          <circle cx='20' cy='6' r='1' />
        </svg>
      );
    case 'team-ratings':
      return (
        <svg {...common}>
          <path d='M4 20V10M10 20V5M16 20v-8M22 20H2' />
          <path d='m3 8 6-4 6 6 6-7' />
        </svg>
      );
    case 'league':
      return (
        <svg {...common}>
          <circle cx='12' cy='12' r='9' />
          <path d='M3.5 9h17M4 15h16M12 3v18M8 4.5a14 14 0 0 0 0 15M16 4.5a14 14 0 0 1 0 15' />
        </svg>
      );
    case 'scores':
      return (
        <svg {...common}>
          <rect x='3' y='4' width='18' height='16' rx='2' />
          <path d='M8 4v16M3 9h5M3 15h5M12 9h5M12 13h7M12 17h4' />
        </svg>
      );
    case 'schedule':
    case 'schedule-review':
    case 'preseason':
      return (
        <svg {...common}>
          <rect x='3' y='5' width='18' height='16' rx='2' />
          <path d='M16 3v4M8 3v4M3 10h18M8 14h2M14 14h2M8 17h2' />
        </svg>
      );
    case 'playoffs':
      return (
        <svg {...common}>
          <path d='M7 4h10v4a5 5 0 0 1-10 0V4ZM12 13v5M8 21h8M12 18H9v3M5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4' />
        </svg>
      );
    case 'transactions':
      return (
        <svg {...common}>
          <path d='M7 7h13l-3-3M17 17H4l3 3M20 7a7 7 0 0 1-2 5M4 17a7 7 0 0 1 2-5' />
        </svg>
      );
    case 'trades':
      return (
        <svg {...common}>
          <path d='M7 7h13l-3-3M17 17H4l3 3M20 7a7 7 0 0 1-2 5M4 17a7 7 0 0 1 2-5' />
          <path d='M9 12h6' />
        </svg>
      );
    case 'draft':
      return (
        <svg {...common}>
          <path d='M12 3 14.8 8.7 21 9.6l-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z' />
          <path d='m9.5 12 1.7 1.7 3.5-3.5' />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx='10.8' cy='10.8' r='6.8' />
          <path d='m16 16 4 4' />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <path d='M12 5v14M5 12h14' />
        </svg>
      );
    case 'arrow':
      return (
        <svg {...common}>
          <path d='M5 12h14M13 6l6 6-6 6' />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x='4' y='5' width='16' height='16' rx='2' />
          <path d='M8 3v4M16 3v4M4 10h16' />
        </svg>
      );
    case 'trend':
      return (
        <svg {...common}>
          <path d='m3 17 6-6 4 4 8-9M15 6h6v6' />
        </svg>
      );
    case 'save':
      return (
        <svg {...common}>
          <path d='M5 3h12l4 4v14H3V5a2 2 0 0 1 2-2Z' />
          <path d='M7 3v6h10V3M7 21v-8h10v8' />
        </svg>
      );
    case 'bell':
      return (
        <svg {...common}>
          <path d='M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4' />
        </svg>
      );
    case 'close':
      return (
        <svg {...common}>
          <path d='m6 6 12 12M18 6 6 18' />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx='12' cy='12' r='9' />
        </svg>
      );
  }
}

function money(value: number) {
  return `$${value.toFixed(1)}M`;
}

function getByeWeeks(value: string) {
  return [
    ...new Set(
      value
        .split(',')
        .map((week) => Number(week.trim()))
        .filter((week) => Number.isInteger(week) && week > 0),
    ),
  ];
}

function mapTeamForSchedule(team: Team) {
  return {
    id: team.id,
    name: team.name,
    conference: team.conference,
    division: team.division,
    wins: team.wins,
    losses: team.losses,
    ties: team.ties,
    previousFinishPosition: team.previousFinishPosition,
  };
}

function rankTeamsWithinDivisions(teams: Team[]) {
  const groups = new Map<string, Team[]>();
  for (const team of teams) {
    const key = `${team.conference}\u0000${team.division}`;
    groups.set(key, [...(groups.get(key) ?? []), team]);
  }
  const finishByTeam = new Map<string, number>();
  for (const divisionTeams of groups.values()) {
    const ordered = [...divisionTeams].sort((first, second) => {
      const firstGames = first.wins + first.losses + first.ties;
      const secondGames = second.wins + second.losses + second.ties;
      const firstPercentage = firstGames
        ? (first.wins + first.ties / 2) / firstGames
        : 0;
      const secondPercentage = secondGames
        ? (second.wins + second.ties / 2) / secondGames
        : 0;
      return (
        secondPercentage - firstPercentage ||
        second.wins - first.wins ||
        first.name.localeCompare(second.name)
      );
    });
    ordered.forEach((team, index) => finishByTeam.set(team.id, index + 1));
  }
  return teams.map((team) => ({
    ...team,
    previousFinishPosition: finishByTeam.get(team.id) ?? 1,
  }));
}

function describeTradeAssets(
  league: League,
  playerIds: string[],
  pickIds: string[],
  includePlayerDetails = false,
) {
  const players = Object.values(league.rosters).flat();
  const playerNames = playerIds.flatMap((id) => {
    const player = players.find((entry) => entry.id === id);
    return player
      ? [
          includePlayerDetails
            ? `${player.name} (${player.position}, ${player.overall} OVR)`
            : player.name,
        ]
      : [];
  });
  const pickNames = pickIds.flatMap((id) => {
    const pick = league.draftPicks.find((entry) => entry.id === id);
    return pick
      ? [`${pick.season} round ${pick.round} (#${pick.pickNumber})`]
      : [];
  });
  return [...playerNames, ...pickNames];
}

function applyTrade(
  league: League,
  terms: TradeTerms,
  season: number,
  week: number,
  forcedByRequest = false,
): League {
  if (terms.fromTeamId === terms.toTeamId)
    throw new Error('A team cannot trade with itself.');
  const fromRoster = league.rosters[terms.fromTeamId] ?? [];
  const toRoster = league.rosters[terms.toTeamId] ?? [];
  const fromPlayers = fromRoster.filter((player) =>
    terms.fromPlayerIds.includes(player.id),
  );
  const toPlayers = toRoster.filter((player) =>
    terms.toPlayerIds.includes(player.id),
  );
  if (
    fromPlayers.length !== new Set(terms.fromPlayerIds).size ||
    toPlayers.length !== new Set(terms.toPlayerIds).size
  ) {
    throw new Error(
      'One or more players are no longer available for this trade.',
    );
  }
  const fromPicks = league.draftPicks.filter(
    (pick) =>
      terms.fromPickIds.includes(pick.id) &&
      pick.ownerTeamId === terms.fromTeamId,
  );
  const toPicks = league.draftPicks.filter(
    (pick) =>
      terms.toPickIds.includes(pick.id) && pick.ownerTeamId === terms.toTeamId,
  );
  if (
    fromPicks.length !== new Set(terms.fromPickIds).size ||
    toPicks.length !== new Set(terms.toPickIds).size
  ) {
    throw new Error(
      'One or more draft picks are no longer available for this trade.',
    );
  }
  const fromTeam = league.teams.find((team) => team.id === terms.fromTeamId);
  const toTeam = league.teams.find((team) => team.id === terms.toTeamId);
  if (!fromTeam || !toTeam)
    throw new Error('A trade team is no longer active in this league.');

  const rosters = {
    ...league.rosters,
    [terms.fromTeamId]: assignDepthRoles([
      ...fromRoster.filter(
        (player) => !terms.fromPlayerIds.includes(player.id),
      ),
      ...toPlayers,
    ]),
    [terms.toTeamId]: assignDepthRoles([
      ...toRoster.filter((player) => !terms.toPlayerIds.includes(player.id)),
      ...fromPlayers,
    ]),
  };
  const draftPicks = league.draftPicks.map((pick) => {
    if (
      terms.fromPickIds.includes(pick.id) &&
      pick.ownerTeamId === terms.fromTeamId
    ) {
      return { ...pick, ownerTeamId: terms.toTeamId };
    }
    if (
      terms.toPickIds.includes(pick.id) &&
      pick.ownerTeamId === terms.toTeamId
    ) {
      return { ...pick, ownerTeamId: terms.fromTeamId };
    }
    return pick;
  });
  const fromAssets = describeTradeAssets(
    league,
    terms.fromPlayerIds,
    terms.fromPickIds,
  );
  const toAssets = describeTradeAssets(
    league,
    terms.toPlayerIds,
    terms.toPickIds,
  );
  const tradeHistory = [
    ...league.tradeHistory,
    {
      id: terms.id,
      season,
      week,
      summary: `${fromTeam.name} sent ${fromAssets.join(', ')} to ${toTeam.name} for ${toAssets.join(', ')}${forcedByRequest ? ' after a player trade request' : ''}.`,
      forcedByRequest,
    },
  ];
  return {
    ...league,
    rosters,
    draftPicks,
    tradeHistory,
    pendingTradeOffers: league.pendingTradeOffers.filter(
      (offer) => offer.id !== terms.id,
    ),
  };
}

function chooseWeightedPlayer(
  players: Player[],
  weight: (player: Player) => number,
  random: () => number,
) {
  const weighted = players
    .map((player) => ({ player, weight: Math.max(0, weight(player)) }))
    .filter((entry) => entry.weight > 0);
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) return undefined;
  let threshold = random() * total;
  for (const entry of weighted) {
    threshold -= entry.weight;
    if (threshold <= 0) return entry.player;
  }
  return weighted[weighted.length - 1]?.player;
}

function maybeProposeTradeToManagedTeam(
  league: League,
  random: () => number,
  week: number,
): { league: League; message: string } | undefined {
  const targetTeamId = league.managedTeamIds.includes(league.selectedTeamId)
    ? league.selectedTeamId
    : league.managedTeamIds[0];
  if (
    !targetTeamId ||
    league.pendingTradeOffers.some((offer) =>
      league.managedTeamIds.includes(offer.toTeamId),
    ) ||
    !league.rosters[targetTeamId]?.length ||
    random() >= 0.2 * (league.leagueRules.cpuPickTradeAggressiveness / 100)
  ) {
    return undefined;
  }
  const destinations = league.teams.filter((team) => team.id !== targetTeamId);
  const fromTeam = destinations[Math.floor(random() * destinations.length)];
  const targetPlayer = chooseWeightedPlayer(
    league.rosters[targetTeamId] ?? [],
    (player) =>
      getPlayerTradeValue(
        player,
        league.stats.playerSeasons.filter(
          (entry) => entry.playerId === player.id,
        ),
      ),
    random,
  );
  if (!fromTeam || !targetPlayer) return undefined;
  const value = getPlayerTradeValue(
    targetPlayer,
    league.stats.playerSeasons.filter(
      (entry) => entry.playerId === targetPlayer.id,
    ),
  );
  const picks = findPickPackage(
    league.draftPicks,
    fromTeam.id,
    value,
    1 + Math.round((league.leagueRules.cpuPickTradeAggressiveness / 100) * 4),
  );
  const pickValue = picks.reduce(
    (sum, pick) => sum + getDraftPickValue(pick.pickNumber),
    0,
  );
  if (
    picks.length === 0 ||
    Math.abs(pickValue - value) >
      Math.max(
        100,
        value *
          (0.2 + (league.leagueRules.cpuPickTradeAggressiveness / 100) * 0.6),
      )
  ) {
    return undefined;
  }
  const offer: TradeOffer = {
    id: `offer-${league.stats.currentSeason}-${week}-${targetPlayer.id}`,
    fromTeamId: fromTeam.id,
    toTeamId: targetTeamId,
    fromPlayerIds: [],
    toPlayerIds: [targetPlayer.id],
    fromPickIds: picks.map((pick) => pick.id),
    toPickIds: [],
    season: league.stats.currentSeason,
    week,
  };
  return {
    league: {
      ...league,
      pendingTradeOffers: [...league.pendingTradeOffers, offer],
    },
    message: `${fromTeam.name} sent a draft-pick offer for ${targetPlayer.name}.`,
  };
}

function runCpuTradeMarket(
  league: League,
  random: () => number = Math.random,
  activityWeek = league.currentWeek,
): { league: League; message?: string } {
  if (
    tradeDeadlineHasPassed(
      activityWeek,
      league.leagueRules,
      league.offseasonStage,
    )
  ) {
    return { league, message: 'The league trade deadline has passed.' };
  }
  const playerTradeAggressiveness =
    league.leagueRules.cpuPlayerTradeAggressiveness / 100;
  const pickTradeAggressiveness =
    league.leagueRules.cpuPickTradeAggressiveness / 100;
  const cpuTeams = league.teams.filter(
    (team) => !league.managedTeamIds.includes(team.id),
  );
  const managedTeamOffer = maybeProposeTradeToManagedTeam(
    league,
    random,
    activityWeek,
  );
  if (managedTeamOffer) return managedTeamOffer;
  const allPlayers = cpuTeams.flatMap((team) =>
    (league.rosters[team.id] ?? []).map((player) => ({ team, player })),
  );
  for (const { team, player } of allPlayers) {
    if (
      pickTradeAggressiveness === 0 ||
      random() >= 0.00001 * playerTradeAggressiveness
    ) {
      continue;
    }
    const destinations = cpuTeams.filter((entry) => entry.id !== team.id);
    if (destinations.length === 0) break;
    const destination =
      destinations[Math.floor(random() * destinations.length)];
    const value = getPlayerTradeValue(
      player,
      league.stats.playerSeasons.filter(
        (entry) => entry.playerId === player.id,
      ),
    );
    const picks = findPickPackage(
      league.draftPicks,
      destination.id,
      value * 1.25,
      1 + Math.round(pickTradeAggressiveness * 4),
    );
    if (picks.length === 0) continue;
    const terms: TradeTerms = {
      id: `request-${league.stats.currentSeason}-${league.currentWeek}-${player.id}`,
      fromTeamId: team.id,
      toTeamId: destination.id,
      fromPlayerIds: [player.id],
      toPlayerIds: [],
      fromPickIds: [],
      toPickIds: picks.map((pick) => pick.id),
    };
    const updated = applyTrade(
      league,
      terms,
      league.stats.currentSeason,
      league.currentWeek,
      true,
    );
    return {
      league: updated,
      message: `${player.name} requested a trade and moved to ${destination.name} for a major draft-pick package.`,
    };
  }

  if (cpuTeams.length > 1 && random() < 0.7 * playerTradeAggressiveness) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const fromTeam = cpuTeams[Math.floor(random() * cpuTeams.length)];
      const destinations = cpuTeams.filter((team) => team.id !== fromTeam.id);
      const toTeam = destinations[Math.floor(random() * destinations.length)];
      const player = chooseWeightedPlayer(
        league.rosters[fromTeam.id] ?? [],
        (entry) =>
          getCpuTradeWillingness(entry) *
          (0.25 + playerTradeAggressiveness * 1.5) *
          getPlayerTradeValue(
            entry,
            league.stats.playerSeasons.filter(
              (stat) => stat.playerId === entry.id,
            ),
          ),
        random,
      );
      if (!player) continue;
      const value = getPlayerTradeValue(
        player,
        league.stats.playerSeasons.filter(
          (entry) => entry.playerId === player.id,
        ),
      );
      const picks = findPickPackage(
        league.draftPicks,
        toTeam.id,
        value,
        1 + Math.round(pickTradeAggressiveness * 4),
      );
      const pickValue = picks.reduce(
        (sum, pick) => sum + getDraftPickValue(pick.pickNumber),
        0,
      );
      if (
        picks.length === 0 ||
        Math.abs(pickValue - value) >
          Math.max(100, value * (0.1 + pickTradeAggressiveness * 0.6))
      )
        continue;
      const terms: TradeTerms = {
        id: `cpu-${league.stats.currentSeason}-${league.currentWeek}-${player.id}`,
        fromTeamId: fromTeam.id,
        toTeamId: toTeam.id,
        fromPlayerIds: [player.id],
        toPlayerIds: [],
        fromPickIds: [],
        toPickIds: picks.map((pick) => pick.id),
      };
      return {
        league: applyTrade(
          league,
          terms,
          league.stats.currentSeason,
          league.currentWeek,
        ),
        message: `${fromTeam.name} and ${toTeam.name} completed a trade.`,
      };
    }
  }

  return { league };
}

function maybeExtendCpuContracts(league: League) {
  if (
    league.offseasonStage !== 'regular-season' ||
    league.currentWeek < league.scheduleSettings.startWeek + 5
  )
    return { league };
  const updatedRosters = { ...league.rosters };
  let extensions = 0;
  for (const team of league.teams) {
    if (league.managedTeamIds.includes(team.id)) continue;
    const roster = updatedRosters[team.id] ?? [];
    updatedRosters[team.id] = roster.map((player) => {
      if (
        player.years !== 1 ||
        player.overall < 80 ||
        (player.lastSeasonPerformance ?? 0) < 0.95
      )
        return player;
      const random = createSeededRandom(
        league.stats.currentSeason * 1_003 +
          league.currentWeek * 97 +
          [...player.id].reduce(
            (sum, character) => sum + character.charCodeAt(0),
            0,
          ),
      );
      if (random() >= 0.08) return player;
      const extensionYears = Math.min(
        league.maxContractYears,
        player.overall >= 90 ? 3 : 2,
      );
      const annualSalary = Number(
        (player.salary + Math.max(0, player.overall - 80) * 0.2).toFixed(2),
      );
      extensions += 1;
      return {
        ...player,
        years: player.years + extensionYears,
        salarySchedule: [
          ...(player.salarySchedule?.length
            ? player.salarySchedule
            : [player.salary]),
          ...Array.from({ length: extensionYears }, () => annualSalary),
        ],
      };
    });
    updatedRosters[team.id] = assignDepthRoles(updatedRosters[team.id]);
  }
  return {
    league: { ...league, rosters: updatedRosters },
    message: extensions
      ? `${extensions} CPU player${extensions === 1 ? '' : 's'} received in-season contract extensions.`
      : undefined,
  };
}

const NAV_ITEMS: { id: View; label: string; group: string }[] = [
  { id: 'overview', label: 'Overview', group: 'FRONT OFFICE' },
  { id: 'scores', label: 'Scores', group: 'LEAGUE' },
  { id: 'fantasy', label: 'Fantasy', group: 'LEAGUE' },
  { id: 'schedule', label: 'Schedule', group: 'LEAGUE' },
  { id: 'standings', label: 'Standings', group: 'LEAGUE' },
  { id: 'playoffs', label: 'Playoffs', group: 'LEAGUE' },
  { id: 'stats', label: 'Statistics', group: 'FRONT OFFICE' },
  { id: 'roster', label: 'Team roster', group: 'FRONT OFFICE' },
  { id: 'depth-chart', label: 'Depth chart', group: 'FRONT OFFICE' },
  { id: 'injuries', label: 'Injuries', group: 'FRONT OFFICE' },
  { id: 'contracts', label: 'Contracts', group: 'FRONT OFFICE' },
  { id: 'trades', label: 'Trade market', group: 'FRONT OFFICE' },
  { id: 'free-agency', label: 'Free agency', group: 'FRONT OFFICE' },
  { id: 'draft', label: 'Draft & scouting', group: 'FRONT OFFICE' },
  { id: 'rookie-signing', label: 'Rookie signing', group: 'FRONT OFFICE' },
  { id: 'progression', label: 'Player progression', group: 'FRONT OFFICE' },
  {
    id: 'schedule-review',
    label: 'Next season schedule',
    group: 'FRONT OFFICE',
  },
  { id: 'preseason', label: 'Preseason', group: 'FRONT OFFICE' },
  { id: 'transactions', label: 'Transactions', group: 'FRONT OFFICE' },
  { id: 'league', label: 'League setup', group: 'LEAGUE' },
  { id: 'team-ratings', label: 'Team ratings', group: 'LEAGUE' },
];

const TEAM_MANAGEMENT_VIEW_IDS: View[] = [
  'contracts',
  'free-agency',
  'trades',
  'draft',
  'rookie-signing',
  'transactions',
];

export default function Home() {
  const [league, setLeague] = useState<League>(createInitialLeague);
  const [simulatingRegularSeason, setSimulatingRegularSeason] = useState(false);
  const advanceWeekRef = useRef<() => boolean>(() => false);
  const [fantasySave, setFantasySave] = useState<FantasySave | null>(null);
  const [gameScreen, setGameScreen] = useState<GameScreen>('main-menu');
  const [saveSlots, setSaveSlots] = useState<Array<StoredSaveSlot | null>>([
    null,
    null,
    null,
  ]);
  const [selectedNewSlot, setSelectedNewSlot] = useState<number | null>(null);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [activeSaveMode, setActiveSaveMode] =
    useState<GameSaveMode>('franchise');
  const [saveNameDraft, setSaveNameDraft] = useState('');
  const [slotsLoaded, setSlotsLoaded] = useState(false);
  const [view, setView] = useState<View>('league');
  const [teamManagementMenuOpen, setTeamManagementMenuOpen] = useState(false);
  const [leagueSetupTab, setLeagueSetupTab] =
    useState<LeagueSetupTab>('league');
  const [statsCategory, setStatsCategory] = useState<StatsCategory>('passing');
  const [query, setQuery] = useState('');
  const [positionFilter, setPositionFilter] = useState('All positions');
  const [weekFilter, setWeekFilter] = useState(
    DEFAULT_SCHEDULE_SETTINGS.startWeek,
  );
  const [scheduleViewTab, setScheduleViewTab] = useState<'full' | 'team'>(
    'full',
  );
  const [rosterSort, setRosterSort] = useState<RosterSort>({
    key: 'overall',
    direction: 'desc',
  });
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [viewingPlayerId, setViewingPlayerId] = useState<string | null>(null);
  const [progressionTeamFilter, setProgressionTeamFilter] =
    useState('selected');
  const [progressionSort, setProgressionSort] = useState<
    'change' | 'old' | 'new'
  >('change');
  const [viewingProgressionChangeId, setViewingProgressionChangeId] = useState<
    string | null
  >(null);
  const [teamEditorTeamId, setTeamEditorTeamId] = useState<string | null>(null);
  const [teamEditorQuery, setTeamEditorQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [tradeToastOfferId, setTradeToastOfferId] = useState<string | null>(
    null,
  );
  const [viewingBoxScoreGame, setViewingBoxScoreGame] =
    useState<GameResult | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>(
    'saving',
  );
  const [tradePartnerId, setTradePartnerId] = useState('');
  const [tradeDraft, setTradeDraft] = useState<TradeDraft>({
    fromPlayerIds: [],
    toPlayerIds: [],
    fromPickIds: [],
    toPickIds: [],
  });
  const [suggestedTradeOffers, setSuggestedTradeOffers] = useState<
    TradeOffer[]
  >([]);
  const [tradePositionFilter, setTradePositionFilter] =
    useState('All positions');
  const [tradeSortBy, setTradeSortBy] = useState<
    'value' | 'overall' | 'age' | 'name'
  >('value');
  const [draftQuery, setDraftQuery] = useState('');
  const [draftPositionFilter, setDraftPositionFilter] =
    useState('All positions');
  const [selectedDraftProspectId, setSelectedDraftProspectId] = useState('');
  const [freeAgentQuery, setFreeAgentQuery] = useState('');
  const [selectedFreeAgentId, setSelectedFreeAgentId] = useState('');

  useEffect(() => {
    let cancelled = false;
    void readSaveSlots()
      .then((slots) => {
        if (!cancelled) setSaveSlots(slots);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error('Could not load save slots.', error);
        setNotice(
          error instanceof Error
            ? `Could not load save slots: ${error.message}`
            : 'Could not load save slots.',
        );
      })
      .finally(() => {
        if (!cancelled) setSlotsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const saved = await readLeagueSave();
          if (cancelled) return;
          if (saved.value !== null) {
            const parsed: unknown =
              saved.source === 'localStorage'
                ? JSON.parse(String(saved.value))
                : saved.value;
            if (!isLeague(parsed))
              throw new Error('Saved franchise data is invalid.');
            if (saved.source === 'localStorage') {
              try {
                await writeLeagueSave(parsed);
              } catch (error) {
                console.error(
                  'Could not migrate the localStorage franchise save.',
                  error,
                );
                setNotice(
                  error instanceof Error
                    ? `Your existing franchise loaded, but could not be moved to larger browser storage: ${error.message}`
                    : 'Your existing franchise loaded, but could not be moved to larger browser storage.',
                );
              }
              if (cancelled) return;
            }
            const teams = parsed.teams.map((team) => ({
              ...team,
              shortName: team.shortName ?? getTeamShortName(team),
              headCoachName: team.headCoachName || 'Head Coach',
            }));
            const rosters = Object.fromEntries(
              teams.map((team) => [
                team.id,
                assignDepthRoles(
                  assignRosterNumbers(
                    parsed.rosters[team.id] ?? [],
                    team.id,
                  ).map((player, index) =>
                    syncPlayerRatings({
                      ...player,
                      ...(player.attributes && player.ratingCaps
                        ? {}
                        : createPlayerRatings(
                            player.position,
                            player.overall,
                            team.id.length * 193 + index * 31,
                          )),
                    }),
                  ),
                ).map(ensurePlayerInjuryRating),
              ]),
            );
            const savedManagedTeamIds = Array.isArray(parsed.managedTeamIds)
              ? [
                  ...new Set(
                    parsed.managedTeamIds.filter(
                      (teamId): teamId is string =>
                        typeof teamId === 'string' &&
                        teams.some((team) => team.id === teamId),
                    ),
                  ),
                ]
              : [parsed.selectedTeamId];
            const managedTeamIds = savedManagedTeamIds.length
              ? savedManagedTeamIds
              : [teams[0]?.id ?? parsed.selectedTeamId];
            const selectedTeamId = teams.some(
              (team) => team.id === parsed.selectedTeamId,
            )
              ? parsed.selectedTeamId
              : managedTeamIds[0];
            const saveStarted =
              typeof parsed.saveStarted === 'boolean'
                ? parsed.saveStarted
                : true;
            const results = parsed.results.map((result) => ({
              ...result,
              season: result.season ?? 2025,
              phase: result.phase ?? ('regular' as const),
            }));
            const currentSeason = isLeagueStats(parsed.stats)
              ? parsed.stats.currentSeason
              : 2026;
            const leagueRules = isLeagueRules(parsed.leagueRules)
              ? { ...DEFAULT_LEAGUE_RULES, ...parsed.leagueRules }
              : { ...DEFAULT_LEAGUE_RULES };
            const gameMode = isGameMode(parsed.gameMode)
              ? parsed.gameMode
              : 'advanced';
            const freeAgents = Array.isArray(parsed.freeAgents)
              ? assignRosterNumbers(parsed.freeAgents, 'free-agent-pool')
                  .map((player, index) =>
                    syncPlayerRatings({
                      ...player,
                      ...(player.attributes && player.ratingCaps
                        ? {}
                        : createPlayerRatings(
                            player.position,
                            player.overall,
                            currentSeason * 167 + index * 23,
                          )),
                    }),
                  )
                  .map(ensurePlayerInjuryRating)
              : createFreeAgentPool(currentSeason, teams.length);
            const retirements = Array.isArray(parsed.retirements)
              ? parsed.retirements.filter(isRetirementRecord)
              : [];
            const draftPicks =
              Array.isArray(parsed.draftPicks) &&
              parsed.draftPicks.every(isDraftPick)
                ? parsed.draftPicks
                : createLeagueDraftPicks(teams, currentSeason + 1, leagueRules);
            const tradeHistory =
              Array.isArray(parsed.tradeHistory) &&
              parsed.tradeHistory.every(isTradeHistoryEntry)
                ? parsed.tradeHistory
                : [];
            const pendingTradeOffers =
              Array.isArray(parsed.pendingTradeOffers) &&
              parsed.pendingTradeOffers.every(isTradeOffer)
                ? parsed.pendingTradeOffers
                : [];
            const draftClass = isDraftClass(parsed.draftClass)
              ? {
                  ...parsed.draftClass,
                  prospects: parsed.draftClass.prospects.map(
                    (prospect, index) => ({
                      ...prospect,
                      number:
                        typeof prospect.number === 'number' &&
                        Number.isInteger(prospect.number) &&
                        prospect.number >= 0 &&
                        prospect.number <= 99
                          ? prospect.number
                          : (index * 7) % 100,
                    }),
                  ),
                }
              : createDraftClass(
                  currentSeason + 1,
                  teams.length,
                  leagueRules.draftRounds,
                );
            const defaultByeEnd = Math.min(
              DEFAULT_SCHEDULE_SETTINGS.byeEndWeek,
              parsed.seasonLength,
            );
            const savedScheduleSettings = isScheduleSettings(
              parsed.scheduleSettings,
            )
              ? parsed.scheduleSettings
              : null;
            const hasLegacyDefaultGameDays =
              savedScheduleSettings?.gameDays.length === 3 &&
              ['Thursday', 'Sunday', 'Monday'].every((day) =>
                savedScheduleSettings.gameDays.includes(day),
              );
            const scheduleSettings = savedScheduleSettings
              ? {
                  ...savedScheduleSettings,
                  seasonLength: parsed.seasonLength,
                  gameDays: hasLegacyDefaultGameDays
                    ? [...DEFAULT_SCHEDULE_SETTINGS.gameDays]
                    : savedScheduleSettings.gameDays,
                  detroitDallasThanksgivingHosts:
                    savedScheduleSettings.detroitDallasThanksgivingHosts ??
                    DEFAULT_SCHEDULE_SETTINGS.detroitDallasThanksgivingHosts,
                  maxPrimetimeGamesPerTeam:
                    savedScheduleSettings.maxPrimetimeGamesPerTeam ??
                    DEFAULT_SCHEDULE_SETTINGS.maxPrimetimeGamesPerTeam,
                }
              : {
                  ...DEFAULT_SCHEDULE_SETTINGS,
                  seasonLength: parsed.seasonLength,
                  regularSeasonGames: Math.min(
                    DEFAULT_SCHEDULE_SETTINGS.regularSeasonGames,
                    parsed.seasonLength,
                  ),
                  byeStartWeek: Math.min(
                    DEFAULT_SCHEDULE_SETTINGS.byeStartWeek,
                    defaultByeEnd,
                  ),
                  byeEndWeek: defaultByeEnd,
                };
            const generatedSchedule = generateSchedule(
              teams.map(mapTeamForSchedule),
              scheduleSettings,
              currentSeason,
              createSeededRandom(
                currentSeason +
                  teams.reduce((seed, team) => seed + team.id.charCodeAt(0), 0),
              ),
            );
            const savedSchedule = Array.isArray(parsed.schedule)
              ? parsed.schedule
              : generatedSchedule.games;
            const schedule = savedSchedule.some((game) => game.primetimeType)
              ? savedSchedule
              : assignPrimetimeGames(
                  savedSchedule,
                  teams.map(mapTeamForSchedule),
                  scheduleSettings,
                  createSeededRandom(currentSeason * 2_171 + teams.length),
                  currentSeason,
                );
            const teamByeWeeks = isTeamByeWeeks(parsed.teamByeWeeks)
              ? parsed.teamByeWeeks
              : generatedSchedule.teamByeWeeks;
            const playoffSettings = isPlayoffSettings(parsed.playoffSettings)
              ? {
                  ...parsed.playoffSettings,
                  conferenceBrackets:
                    parsed.playoffSettings.conferenceBrackets ?? true,
                  seedingMode:
                    parsed.playoffSettings.seedingMode ??
                    'division-winners-first',
                  roundNames: parsed.playoffSettings.roundNames ?? [],
                }
              : {
                  wildcardTeamsPerConference: 3,
                  byesPerConference: 1,
                  reseedEveryRound: true,
                  divisionWinnersQualify: true,
                  conferenceBrackets: true,
                  seedingMode: 'division-winners-first' as const,
                  roundNames: [],
                };
            let stats: LeagueStats;
            if (isLeagueStats(parsed.stats)) {
              stats = parsed.stats;
            } else {
              const completed = new Map<
                string,
                { wins: number; losses: number; ties: number }
              >();
              for (const result of results) {
                if (result.phase !== 'regular') continue;
                for (const teamId of [result.homeTeamId, result.awayTeamId]) {
                  if (!completed.has(teamId))
                    completed.set(teamId, { wins: 0, losses: 0, ties: 0 });
                }
                const home = completed.get(result.homeTeamId)!;
                const away = completed.get(result.awayTeamId)!;
                if (result.homeScore === result.awayScore) {
                  home.ties += 1;
                  away.ties += 1;
                } else if (result.homeScore > result.awayScore) {
                  home.wins += 1;
                  away.losses += 1;
                } else {
                  away.wins += 1;
                  home.losses += 1;
                }
              }
              const baselineTeams = teams.map((team) => {
                const played = completed.get(team.id) ?? {
                  wins: 0,
                  losses: 0,
                  ties: 0,
                };
                return {
                  ...team,
                  wins: Math.max(0, team.wins - played.wins),
                  losses: Math.max(0, team.losses - played.losses),
                  ties: Math.max(0, team.ties - played.ties),
                };
              });
              stats = createHistoricalStats(
                baselineTeams,
                rosters,
                currentSeason,
                parsed.seasonLength,
                getByeWeeks(parsed.byeWeeks),
                parsed.playoffTeams,
                gameDurationMultiplier(leagueRules),
              );
              for (const result of results) {
                const homeTeam = teams.find(
                  (team) => team.id === result.homeTeamId,
                );
                const awayTeam = teams.find(
                  (team) => team.id === result.awayTeamId,
                );
                if (!homeTeam || !awayTeam) continue;
                stats = recordGameStats(stats, {
                  homeTeam,
                  awayTeam,
                  homeRoster: rosters[homeTeam.id] ?? [],
                  awayRoster: rosters[awayTeam.id] ?? [],
                  season: result.season ?? 2025,
                  week: result.week,
                  phase: result.phase ?? 'regular',
                  homeScore: result.homeScore,
                  awayScore: result.awayScore,
                  gameDurationMultiplier: gameDurationMultiplier(leagueRules),
                });
              }
            }
            let offseasonStage: League['offseasonStage'];
            if (
              parsed.offseasonStage === 'setup' ||
              parsed.offseasonStage === 'regular-season' ||
              parsed.offseasonStage === 'playoffs' ||
              parsed.offseasonStage === 're-sign' ||
              parsed.offseasonStage === 'free-agency' ||
              parsed.offseasonStage === 'draft' ||
              parsed.offseasonStage === 'rookie-signing' ||
              parsed.offseasonStage === 'progression' ||
              parsed.offseasonStage === 'schedule-review' ||
              parsed.offseasonStage === 'preseason'
            ) {
              offseasonStage = parsed.offseasonStage;
            } else if (!saveStarted) {
              offseasonStage = 'setup';
            } else if (
              stats.teamGames.some(
                (game) =>
                  game.season === currentSeason && game.phase === 'playoffs',
              )
            ) {
              offseasonStage = 'free-agency';
            } else {
              offseasonStage = 'regular-season';
            }
            setLeague({
              ...parsed,
              selectedTeamId,
              managedTeamIds,
              saveStarted,
              godMode: parsed.godMode === true,
              gameMode,
              leagueRules,
              useGeneratedCurrentSeasonPlayers:
                parsed.useGeneratedCurrentSeasonPlayers === true,
              regenerateImportedPlayerData:
                parsed.regenerateImportedPlayerData === true,
              offseasonStage,
              freeAgents,
              ...createAlignmentMetadata(
                teams,
                parsed.conferenceNames,
                parsed.divisionsByConference,
              ),
              injuries: Array.isArray(parsed.injuries) ? parsed.injuries : [],
              retirements,
              maxContractYears:
                typeof parsed.maxContractYears === 'number'
                  ? parsed.maxContractYears
                  : 6,
              rookieCap:
                typeof parsed.rookieCap === 'number' ? parsed.rookieCap : 25,
              ratingChanges: Array.isArray(parsed.ratingChanges)
                ? parsed.ratingChanges.filter(isPlayerRatingChange)
                : [],
              teams,
              rosters,
              results,
              stats,
              draftPicks,
              tradeHistory,
              pendingTradeOffers,
              pendingReSignings: Array.isArray(parsed.pendingReSignings)
                ? parsed.pendingReSignings
                : [],
              pendingContractOptions: Array.isArray(
                parsed.pendingContractOptions,
              )
                ? parsed.pendingContractOptions
                : [],
              scoutingWeek:
                typeof parsed.scoutingWeek === 'number' &&
                Number.isInteger(parsed.scoutingWeek) &&
                parsed.scoutingWeek >= 0
                  ? parsed.scoutingWeek
                  : Math.max(
                      0,
                      parsed.currentWeek - scheduleSettings.startWeek,
                    ),
              scheduleSettings,
              schedule,
              preseasonSchedule: Array.isArray(parsed.preseasonSchedule)
                ? parsed.preseasonSchedule.filter(isScheduledGame)
                : [],
              preseasonWeek:
                typeof parsed.preseasonWeek === 'number' &&
                Number.isInteger(parsed.preseasonWeek) &&
                parsed.preseasonWeek >= 1 &&
                parsed.preseasonWeek <= 7
                  ? parsed.preseasonWeek
                  : 1,
              preseasonResults: Array.isArray(parsed.preseasonResults)
                ? parsed.preseasonResults.filter(isPreseasonGameResult)
                : [],
              preseasonChanges: Array.isArray(parsed.preseasonChanges)
                ? parsed.preseasonChanges.filter(isPreseasonPlayerChange)
                : [],
              teamByeWeeks,
              playoffSettings,
              draftClass,
            });
            setView(
              saveStarted
                ? offseasonStage === 'schedule-review'
                  ? 'schedule-review'
                  : offseasonStage === 'preseason'
                    ? 'preseason'
                    : 'overview'
                : 'league',
            );
            setWeekFilter(scheduleSettings.startWeek);
          }
        } catch (error) {
          setNotice(
            error instanceof Error
              ? `Could not restore your saved franchise: ${error.message}`
              : 'Could not restore your saved franchise.',
          );
        } finally {
          if (!cancelled) setHydrated(true);
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (
      !hydrated ||
      activeSlot === null ||
      gameScreen !== 'franchise' ||
      activeSaveMode !== 'franchise'
    ) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSaveStatus('saving');
      const savedAt = new Date().toISOString();
      const name = saveNameDraft.trim() || `Franchise Save ${activeSlot + 1}`;
      const record: StoredSaveSlot = {
        version: 1,
        mode: 'franchise',
        name,
        savedAt,
        data: league,
      };
      void writeSaveSlot(activeSlot, record)
        .then(() => {
          if (cancelled) return;
          setSaveStatus('saved');
          setSaveSlots((current) =>
            current.map((slot, index) =>
              index === activeSlot ? record : slot,
            ),
          );
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          console.error('Could not save franchise data.', error);
          setSaveStatus('error');
          const message =
            error instanceof Error
              ? `Your changes could not be saved: ${error.message}`
              : 'Your changes could not be saved.';
          setNotice(message);
        });
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSaveMode, activeSlot, gameScreen, league, hydrated, saveNameDraft]);

  useEffect(() => {
    if (
      !hydrated ||
      activeSlot === null ||
      gameScreen !== 'fantasy' ||
      activeSaveMode !== 'fantasy' ||
      !fantasySave
    ) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSaveStatus('saving');
      const record: StoredSaveSlot = {
        version: 1,
        mode: 'fantasy',
        name: saveNameDraft.trim() || `Fantasy Save ${activeSlot + 1}`,
        savedAt: new Date().toISOString(),
        data: fantasySave,
      };
      void writeSaveSlot(activeSlot, record)
        .then(() => {
          if (cancelled) return;
          setSaveStatus('saved');
          setSaveSlots((current) =>
            current.map((slot, index) =>
              index === activeSlot ? record : slot,
            ),
          );
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          console.error('Could not save fantasy data.', error);
          setSaveStatus('error');
          setNotice(
            error instanceof Error
              ? `Fantasy changes could not be saved: ${error.message}`
              : 'Fantasy changes could not be saved.',
          );
        });
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeSaveMode,
    activeSlot,
    fantasySave,
    gameScreen,
    hydrated,
    saveNameDraft,
  ]);

  const selectedTeam =
    league.teams.find((team) => team.id === league.selectedTeamId) ??
    league.teams[0];
  const tradeDeadlineClosed = tradeDeadlineHasPassed(
    league.currentWeek,
    league.leagueRules,
    league.offseasonStage,
  );
  const tradeToastOffer = league.pendingTradeOffers.find(
    (offer) => offer.id === tradeToastOfferId,
  );
  const tradePartner =
    league.teams.find(
      (team) => team.id === tradePartnerId && team.id !== selectedTeam?.id,
    ) ?? league.teams.find((team) => team.id !== selectedTeam?.id);
  const tradePartnerRoster = tradePartner
    ? (league.rosters[tradePartner.id] ?? [])
    : [];
  const selectedTeamPicks = league.draftPicks.filter(
    (pick) => pick.ownerTeamId === selectedTeam?.id,
  );
  const tradePartnerPicks = league.draftPicks.filter(
    (pick) => pick.ownerTeamId === tradePartner?.id,
  );
  const offeredAssetValue =
    playerValueForOffer(
      tradeDraft.fromPlayerIds,
      league.rosters,
      league.stats.playerSeasons,
    ) + pickValueForOffer(tradeDraft.fromPickIds, league.draftPicks);
  const requestedAssetValue =
    playerValueForOffer(
      tradeDraft.toPlayerIds,
      league.rosters,
      league.stats.playerSeasons,
    ) + pickValueForOffer(tradeDraft.toPickIds, league.draftPicks);
  const roster = useMemo(
    () => league.rosters[league.selectedTeamId] ?? [],
    [league.rosters, league.selectedTeamId],
  );
  const tradePositionOptions = [
    ...new Set(
      Object.values(league.rosters)
        .flat()
        .map((player) => player.position),
    ),
  ].sort((first, second) => first.localeCompare(second));
  const sortTradePlayers = (players: Player[]) => {
    const playerValues =
      tradeSortBy === 'value'
        ? new Map(
            players.map((player) => [
              player.id,
              getPlayerTradeValue(
                player,
                league.stats.playerSeasons.filter(
                  (entry) => entry.playerId === player.id,
                ),
              ),
            ]),
          )
        : new Map<string, number>();
    return [...players]
      .filter(
        (player) =>
          tradePositionFilter === 'All positions' ||
          player.position === tradePositionFilter,
      )
      .sort((first, second) => {
        if (tradeSortBy === 'overall') {
          return (
            second.overall - first.overall ||
            first.name.localeCompare(second.name)
          );
        }
        if (tradeSortBy === 'age') {
          return first.age - second.age || second.overall - first.overall;
        }
        if (tradeSortBy === 'name') {
          return first.name.localeCompare(second.name);
        }
        return (
          (playerValues.get(second.id) ?? 0) -
            (playerValues.get(first.id) ?? 0) || second.overall - first.overall
        );
      });
  };
  const sortedSelectedTradePlayers = sortTradePlayers(roster);
  const sortedTradePartnerPlayers = sortTradePlayers(tradePartnerRoster);
  const viewedPlayerEntry = (() => {
    if (!viewingPlayerId) return null;
    for (const team of league.teams) {
      const player = league.rosters[team.id]?.find(
        (entry) => entry.id === viewingPlayerId,
      );
      if (player) return { player, team };
    }
    return null;
  })();
  const viewedFreeAgent = league.freeAgents.find(
    (player) => player.id === viewingPlayerId,
  );
  const viewedHistoricalRecord =
    league.stats.playerSeasons
      .filter((record) => record.playerId === viewingPlayerId)
      .sort((first, second) => second.season - first.season)[0] ?? null;
  const viewedPlayer =
    viewedPlayerEntry?.player ??
    viewedFreeAgent ??
    (viewedHistoricalRecord
      ? {
          id: viewedHistoricalRecord.playerId,
          name: viewedHistoricalRecord.playerName,
          position: viewedHistoricalRecord.position,
          number: 0,
          age: 0,
          overall: 0,
          salary: 0,
          years: 0,
        }
      : null);
  const viewedPlayerTeamName =
    viewedPlayerEntry?.team.name ??
    (viewedFreeAgent ? 'Free agent' : viewedHistoricalRecord?.teamName);
  const viewedPlayerTeamId =
    viewedPlayerEntry?.team.id ??
    (viewedFreeAgent ? 'free-agents' : viewedHistoricalRecord?.teamId);
  const viewedPlayerIsHistorical =
    !viewedPlayerEntry && !viewedFreeAgent && Boolean(viewedHistoricalRecord);
  const depthChartGroups = useMemo(() => {
    const groups = new Map<string, Player[]>();
    for (const player of roster) {
      const group = positionGroup(player.position);
      groups.set(group, [...(groups.get(group) ?? []), player]);
    }
    return [...groups.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([position, players]) => ({
        position,
        players: [...players].sort(compareDepthChartPlayers),
      }));
  }, [roster]);
  const capUsed = roster.reduce(
    (total, player) => total + playerCapHit(player),
    0,
  );
  const capSpace = league.salaryCap - capUsed;
  const progressionChanges = useMemo(() => {
    const teamFilter =
      progressionTeamFilter === 'selected'
        ? selectedTeam.id
        : progressionTeamFilter;
    return [...(league.ratingChanges ?? [])]
      .filter((entry) => teamFilter === 'all' || entry.teamId === teamFilter)
      .sort((first, second) => {
        const firstChange = first.player.overall - first.oldOverall;
        const secondChange = second.player.overall - second.oldOverall;
        if (progressionSort === 'old') {
          return second.oldOverall - first.oldOverall;
        }
        if (progressionSort === 'new') {
          return second.player.overall - first.player.overall;
        }
        return (
          Math.abs(secondChange) - Math.abs(firstChange) ||
          second.player.overall - first.player.overall
        );
      });
  }, [
    league.ratingChanges,
    progressionSort,
    progressionTeamFilter,
    selectedTeam.id,
  ]);
  const viewingProgressionChange = (league.ratingChanges ?? []).find(
    (entry) => entry.id === viewingProgressionChangeId,
  );
  const firstScheduleWeek = league.scheduleSettings.startWeek;
  const lastScheduleWeek = firstScheduleWeek + league.seasonLength - 1;
  const currentScheduleWeek = Math.min(
    lastScheduleWeek,
    Math.max(firstScheduleWeek, league.currentWeek),
  );
  const navigateToView = (nextView: View) => {
    if (
      nextView === 'schedule' ||
      nextView === 'scores' ||
      nextView === 'fantasy'
    ) {
      setWeekFilter(currentScheduleWeek);
    }
    setView(nextView);
  };
  const playoffsComplete =
    league.offseasonStage === 're-sign' ||
    league.offseasonStage === 'free-agency' ||
    league.offseasonStage === 'draft' ||
    league.offseasonStage === 'rookie-signing' ||
    league.offseasonStage === 'progression' ||
    league.offseasonStage === 'schedule-review' ||
    league.offseasonStage === 'preseason';
  const canEditLeagueSettings =
    !league.saveStarted ||
    (playoffsComplete && league.offseasonStage !== 'preseason');
  const canAccessLeagueSetup = !league.saveStarted || playoffsComplete;
  const isTeamEditorProfile = Boolean(
    teamEditorTeamId &&
    viewedPlayerEntry?.team.id === teamEditorTeamId &&
    canAccessLeagueSetup,
  );
  const teamEditorTeam = league.teams.find(
    (team) => team.id === teamEditorTeamId,
  );
  const teamEditorRoster = useMemo(() => {
    if (!teamEditorTeamId) return [];
    const search = teamEditorQuery.trim().toLowerCase();
    return [...(league.rosters[teamEditorTeamId] ?? [])]
      .filter(
        (player) =>
          !search ||
          player.name.toLowerCase().includes(search) ||
          player.position.toLowerCase().includes(search) ||
          String(player.number).includes(search),
      )
      .sort(
        (first, second) =>
          second.overall - first.overall ||
          first.name.localeCompare(second.name),
      );
  }, [league.rosters, teamEditorQuery, teamEditorTeamId]);
  const canManageSelectedTeam =
    league.saveStarted && league.managedTeamIds.includes(league.selectedTeamId);
  const canEditRosterFields = league.saveStarted && league.godMode;
  const canEditRosterNumber = canManageSelectedTeam || canEditRosterFields;
  const hideExactOveralls = !canManageSelectedTeam && !league.godMode;
  const scheduleWeeks = Array.from(
    { length: league.seasonLength },
    (_, index) => firstScheduleWeek + index,
  );
  const byeWeeks = league.teamByeWeeks[league.selectedTeamId] ?? [];
  const sortedTeams = useMemo(
    () =>
      [...league.teams].sort(
        (a, b) =>
          b.wins - a.wins ||
          a.losses - b.losses ||
          a.name.localeCompare(b.name),
      ),
    [league.teams],
  );
  const conferenceNames = listConferenceNames(
    league.teams,
    league.conferenceNames,
  );
  const divisionGroups = conferenceNames.flatMap((conference) =>
    listDivisionNames(
      league.teams,
      conference,
      league.divisionsByConference,
    ).map((division) => ({ conference, division })),
  );
  const playoffFields = useMemo(
    () =>
      createPlayoffFields(
        league.teams,
        sortedTeams,
        league.playoffTeams,
        league.playoffSettings,
      ),
    [league.teams, sortedTeams, league.playoffTeams, league.playoffSettings],
  );
  const playoffGameCounts = useMemo(
    () =>
      getPlayoffGameCounts(
        playoffFields,
        league.playoffSettings,
        league.playoffWeeks,
      ),
    [playoffFields, league.playoffSettings, league.playoffWeeks],
  );
  const playoffBracketRounds = useMemo(() => {
    const bracketRounds: PlayoffBracketRound[] = [];
    const seasonResults = league.results.filter(
      (result) =>
        result.season === league.stats.currentSeason &&
        result.phase === 'playoffs',
    );
    const getResult = (round: number, homeTeam: Team, awayTeam: Team) =>
      seasonResults.find(
        (result) =>
          result.round === round &&
          result.homeTeamId === homeTeam.id &&
          result.awayTeamId === awayTeam.id,
      );
    const addRound = (
      conference: string,
      round: number,
      matchups: [Team, Team][],
      byes: Team[],
      slotOrder?: PlayoffAdvancementSlot[],
    ) => {
      const entries = matchups.map(([home, away]) => ({
        home,
        away,
        result: getResult(round, home, away),
      }));
      bracketRounds.push({
        conference,
        round,
        matchups: entries,
        byes,
        slotOrder,
      });
      return entries;
    };
    const completedWinners = (matchups: PlayoffMatchup[]) => {
      if (matchups.some((matchup) => !matchup.result)) return null;
      return matchups.map(({ home, away, result }) =>
        (result?.homeScore ?? 0) > (result?.awayScore ?? 0) ? home : away,
      );
    };
    const conferenceChampions: Team[] = [];
    let conferenceRounds = 0;

    for (const playoffField of playoffFields) {
      let teams = [...playoffField.teams];
      const seedOrder = new Map(
        playoffField.teams.map((team, index) => [team.id, index]),
      );
      let round = 1;
      conferenceRounds = Math.max(
        conferenceRounds,
        getPlayoffConferenceRoundCount(
          teams.length,
          league.playoffSettings.byesPerConference,
        ),
      );
      if (teams.length > 1) {
        const openingRound = createPlayoffOpeningRound(
          teams,
          league.playoffSettings.byesPerConference,
        );
        const firstRound = addRound(
          playoffField.conference,
          round,
          openingRound.matchups,
          openingRound.byes,
          openingRound.advancementOrder,
        );
        const winners = completedWinners(firstRound);
        if (!winners) continue;
        teams = openingRound.advancementOrder.map((slot) =>
          'bye' in slot ? slot.bye : winners[slot.matchupIndex],
        );
        round += 1;
      }

      while (teams.length > 1 && round <= league.playoffWeeks) {
        const { matchups, byes } = pairPlayoffRound(
          teams,
          league.playoffSettings.reseedEveryRound,
          seedOrder,
        );
        const roundMatchups = addRound(
          playoffField.conference,
          round,
          matchups,
          byes,
        );
        const winners = completedWinners(roundMatchups);
        if (!winners) break;
        teams = league.playoffSettings.reseedEveryRound
          ? [...byes, ...winners]
          : [...winners, ...byes];
        round += 1;
      }
      if (teams.length === 1) conferenceChampions.push(teams[0]);
    }

    let titleTeams = conferenceChampions;
    let championshipRound = conferenceRounds + 1;
    const allConferenceChampionsKnown =
      conferenceChampions.length ===
      playoffFields.filter((field) => field.teams.length > 0).length;
    while (
      allConferenceChampionsKnown &&
      titleTeams.length > 1 &&
      championshipRound <= league.playoffWeeks
    ) {
      const { matchups, byes } = pairPlayoffRound(titleTeams, false, new Map());
      const roundMatchups = addRound(
        'Championship',
        championshipRound,
        matchups,
        byes,
      );
      const winners = completedWinners(roundMatchups);
      if (!winners) break;
      titleTeams = [...winners, ...byes];
      championshipRound += 1;
    }
    return bracketRounds;
  }, [
    league.results,
    league.stats.currentSeason,
    league.playoffSettings.byesPerConference,
    league.playoffSettings.reseedEveryRound,
    league.playoffWeeks,
    playoffFields,
  ]);
  const playoffConferenceCount = playoffFields.filter(
    (field) => field.teams.length > 0,
  ).length;
  const hasConferenceChampionship =
    league.playoffSettings.conferenceBrackets !== false &&
    playoffConferenceCount > 1;
  const hasTwoConferenceBracketLayout =
    hasConferenceChampionship && playoffConferenceCount === 2;
  const championshipBracketRound = playoffBracketRounds.find(
    (bracketRound) => bracketRound.conference === 'Championship',
  );
  const conferenceChampionshipRound = Math.max(
    0,
    ...playoffFields.map((field) =>
      getPlayoffConferenceRoundCount(
        field.teams.length,
        league.playoffSettings.byesPerConference,
      ),
    ),
  );
  const managedPlayoffTeams = playoffFields
    .flatMap((field) => field.teams)
    .filter((team) => league.managedTeamIds.includes(team.id));
  const standingsRows = useMemo(
    () =>
      calculateStandings(
        league.teams,
        league.results,
        league.schedule,
        league.stats.currentSeason,
      ),
    [league.teams, league.results, league.schedule, league.stats.currentSeason],
  );
  const selectedDivisionStandings = useMemo(
    () =>
      selectedTeam
        ? orderStandings(
            standingsRows.filter(
              (row) =>
                row.team.conference === selectedTeam.conference &&
                row.team.division === selectedTeam.division,
            ),
            league.results,
            'division',
            league.stats.currentSeason,
          )
        : [],
    [selectedTeam, standingsRows, league.results, league.stats.currentSeason],
  );
  const filteredRoster = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const players = roster.filter((player) => {
      const matchesPosition =
        positionFilter === 'All positions' ||
        player.position === positionFilter;
      const matchesQuery =
        !normalizedQuery ||
        player.name.toLowerCase().includes(normalizedQuery) ||
        player.position.toLowerCase().includes(normalizedQuery);
      return matchesPosition && matchesQuery;
    });
    const direction = rosterSort.direction === 'asc' ? 1 : -1;
    return players.sort((first, second) => {
      const firstValue = first[rosterSort.key];
      const secondValue = second[rosterSort.key];
      const comparison =
        typeof firstValue === 'string' && typeof secondValue === 'string'
          ? firstValue.localeCompare(secondValue)
          : Number(firstValue) - Number(secondValue);
      return comparison * direction || first.name.localeCompare(second.name);
    });
  }, [roster, query, positionFilter, rosterSort]);
  const filteredFreeAgents = useMemo(() => {
    const normalizedQuery = freeAgentQuery.trim().toLowerCase();
    return league.freeAgents
      .filter(
        (player) =>
          !normalizedQuery ||
          player.name.toLowerCase().includes(normalizedQuery) ||
          player.position.toLowerCase().includes(normalizedQuery),
      )
      .sort(
        (first, second) =>
          second.overall - first.overall || first.age - second.age,
      );
  }, [league.freeAgents, freeAgentQuery]);
  const selectedFreeAgent =
    league.freeAgents.find((player) => player.id === selectedFreeAgentId) ??
    filteredFreeAgents[0];
  const selectedFreeAgentStats = selectedFreeAgent
    ? league.stats.playerSeasons
        .filter((entry) => entry.playerId === selectedFreeAgent.id)
        .sort((first, second) => second.season - first.season)
        .slice(0, 3)
        .map((entry) => entry.stats)
    : [];
  const canSignFreeAgents =
    league.saveStarted &&
    league.offseasonStage === 'free-agency' &&
    playoffsComplete &&
    canManageSelectedTeam;
  const seasonDraftPicks = useMemo(
    () =>
      league.draftPicks
        .filter((pick) => pick.season === league.draftClass.year)
        .sort((first, second) => first.pickNumber - second.pickNumber),
    [league.draftPicks, league.draftClass.year],
  );
  const nextDraftPick = seasonDraftPicks.find(
    (pick) => !league.draftClass.picksMade[pick.id],
  );
  const selectedDraftProspect = league.draftClass.prospects.find(
    (prospect) => prospect.id === selectedDraftProspectId,
  );
  const scoutingAssignmentsUsed = league.draftClass.prospects.filter(
    (prospect) => prospect.lastScoutedWeek === league.scoutingWeek,
  ).length;
  const filteredProspects = useMemo(() => {
    const normalizedQuery = draftQuery.trim().toLowerCase();
    return [...league.draftClass.prospects]
      .filter((prospect) => !prospect.draftedByTeamId)
      .filter(
        (prospect) =>
          (draftPositionFilter === 'All positions' ||
            prospect.position === draftPositionFilter) &&
          (!normalizedQuery ||
            prospect.name.toLowerCase().includes(normalizedQuery) ||
            prospect.college.toLowerCase().includes(normalizedQuery) ||
            prospect.position.toLowerCase().includes(normalizedQuery)),
      )
      .sort(
        (first, second) =>
          (first.mockRank ?? Number.POSITIVE_INFINITY) -
            (second.mockRank ?? Number.POSITIVE_INFINITY) ||
          second.overall - first.overall,
      );
  }, [league.draftClass.prospects, draftQuery, draftPositionFilter]);
  const viewedDraftProspect = selectedDraftProspect ?? filteredProspects[0];
  const selectedTeamNeeds = teamPositionNeeds(
    league.rosters[league.selectedTeamId] ?? [],
  );
  const selectedTeamDraftNeeds = teamPositionNeeds(
    league.rosters[nextDraftPick?.ownerTeamId ?? league.selectedTeamId] ?? [],
  );
  const draftTeamPositionPlayers =
    draftPositionFilter === 'All positions'
      ? []
      : (league.rosters[selectedTeam.id] ?? [])
          .filter(
            (player) =>
              positionGroup(player.position) ===
              positionGroup(draftPositionFilter),
          )
          .sort(
            (first, second) =>
              (first.depthRole === 'starter' ? 0 : 1) -
                (second.depthRole === 'starter' ? 0 : 1) ||
              second.overall - first.overall,
          );
  const draftPositionRatingPlayers = draftTeamPositionPlayers.some(
    (player) => player.depthRole === 'starter',
  )
    ? draftTeamPositionPlayers.filter(
        (player) => player.depthRole === 'starter',
      )
    : draftTeamPositionPlayers.slice(0, 3);
  const draftPositionGroupOverall = draftPositionRatingPlayers.length
    ? Math.round(
        draftPositionRatingPlayers.reduce(
          (total, player) => total + player.overall,
          0,
        ) / draftPositionRatingPlayers.length,
      )
    : null;

  const upcomingGame = league.schedule.find(
    (game) =>
      game.week === league.currentWeek &&
      (game.homeTeamId === league.selectedTeamId ||
        game.awayTeamId === league.selectedTeamId),
  );
  const latestTeamGame = [...league.results]
    .filter(
      (result) =>
        result.season === league.stats.currentSeason &&
        (result.homeTeamId === league.selectedTeamId ||
          result.awayTeamId === league.selectedTeamId),
    )
    .sort(
      (first, second) =>
        second.week - first.week || (second.round ?? 0) - (first.round ?? 0),
    )[0];
  const upcomingOpponentId = upcomingGame
    ? upcomingGame.homeTeamId === league.selectedTeamId
      ? upcomingGame.awayTeamId
      : upcomingGame.homeTeamId
    : undefined;
  const upcomingOpponent = league.teams.find(
    (team) => team.id === upcomingOpponentId,
  );
  const selectedWeekGame = league.schedule.find(
    (game) =>
      game.week === weekFilter &&
      (game.homeTeamId === league.selectedTeamId ||
        game.awayTeamId === league.selectedTeamId),
  );
  const selectedWeekOpponentId = selectedWeekGame
    ? selectedWeekGame.homeTeamId === league.selectedTeamId
      ? selectedWeekGame.awayTeamId
      : selectedWeekGame.homeTeamId
    : undefined;
  const selectedWeekGames = league.schedule
    .filter((game) => game.week === weekFilter)
    .sort((first, second) => {
      const dayOrder = [
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday',
        'Monday',
        'Tuesday',
      ];
      return (
        dayOrder.indexOf(first.gameDay) - dayOrder.indexOf(second.gameDay) ||
        first.homeTeamId.localeCompare(second.homeTeamId)
      );
    });
  const scheduleTeamRecords = new Map<
    string,
    { wins: number; losses: number; ties: number }
  >();
  for (const team of league.teams) {
    scheduleTeamRecords.set(team.id, { wins: 0, losses: 0, ties: 0 });
  }
  for (const result of league.results) {
    if (
      result.season !== league.stats.currentSeason ||
      (result.phase ?? 'regular') !== 'regular' ||
      result.week >= weekFilter
    ) {
      continue;
    }
    const homeRecord = scheduleTeamRecords.get(result.homeTeamId);
    const awayRecord = scheduleTeamRecords.get(result.awayTeamId);
    if (!homeRecord || !awayRecord) continue;
    if (result.homeScore === result.awayScore) {
      homeRecord.ties += 1;
      awayRecord.ties += 1;
    } else if (result.homeScore > result.awayScore) {
      homeRecord.wins += 1;
      awayRecord.losses += 1;
    } else {
      homeRecord.losses += 1;
      awayRecord.wins += 1;
    }
  }
  const scoreDayOrder = [
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
    'Monday',
    'Tuesday',
  ];
  const scoreGames = league.results
    .filter(
      (result) =>
        result.season === league.stats.currentSeason &&
        result.week === weekFilter &&
        (result.phase ?? 'regular') === 'regular',
    )
    .flatMap((result) => {
      const homeTeam = league.teams.find(
        (team) => team.id === result.homeTeamId,
      );
      const awayTeam = league.teams.find(
        (team) => team.id === result.awayTeamId,
      );
      if (!homeTeam || !awayTeam) return [];
      const scheduledGame = league.schedule.find(
        (game) =>
          game.week === result.week &&
          game.homeTeamId === result.homeTeamId &&
          game.awayTeamId === result.awayTeamId,
      );
      const playerGames = league.stats.playerGames.filter(
        (playerGame) =>
          playerGame.season === result.season &&
          playerGame.week === result.week &&
          playerGame.phase === 'regular' &&
          (playerGame.teamId === homeTeam.id ||
            playerGame.teamId === awayTeam.id),
      );
      const homeWon = result.homeScore > result.awayScore;
      const awayWon = result.awayScore > result.homeScore;
      const recordAfterGame = (teamId: string, won: boolean, lost: boolean) => {
        const record = scheduleTeamRecords.get(teamId) ?? {
          wins: 0,
          losses: 0,
          ties: 0,
        };
        return {
          wins: record.wins + Number(won),
          losses: record.losses + Number(lost),
          ties: record.ties + Number(!won && !lost),
        };
      };
      const leaderFor = (stat: 'passYards' | 'rushYards' | 'receivingYards') =>
        [...playerGames]
          .filter((playerGame) => (playerGame.stats[stat] ?? 0) > 0)
          .sort(
            (first, second) =>
              (second.stats[stat] ?? 0) - (first.stats[stat] ?? 0),
          )[0];
      const highlightPlayer = [...playerGames].sort((first, second) => {
        const impact = (playerGame: PlayerGameStat) => {
          const stats = playerGame.stats;
          return (
            (stats.passYards ?? 0) +
            (stats.rushYards ?? 0) +
            (stats.receivingYards ?? 0) +
            ((stats.passTouchdowns ?? 0) +
              (stats.rushTouchdowns ?? 0) +
              (stats.receivingTouchdowns ?? 0)) *
              100 +
            ((stats.defensiveSacks ?? 0) +
              (stats.interceptions ?? 0) +
              (stats.defensiveTouchdowns ?? 0)) *
              40
          );
        };
        return impact(second) - impact(first);
      })[0];
      const highlightStats = highlightPlayer?.stats;
      const highlightTouchdowns =
        (highlightStats?.passTouchdowns ?? 0) +
        (highlightStats?.rushTouchdowns ?? 0) +
        (highlightStats?.receivingTouchdowns ?? 0);
      const highlightYards =
        (highlightStats?.passYards ?? 0) +
        (highlightStats?.rushYards ?? 0) +
        (highlightStats?.receivingYards ?? 0);
      const winner = homeWon ? homeTeam : awayWon ? awayTeam : undefined;
      const highlight = highlightPlayer
        ? highlightStats?.passTouchdowns
          ? `${highlightPlayer.playerName} threw for ${highlightStats.passYards ?? 0} yards and ${highlightStats.passTouchdowns} TD${highlightStats.passTouchdowns === 1 ? '' : 's'}.`
          : highlightStats?.rushTouchdowns
            ? `${highlightPlayer.playerName} ran for ${highlightStats.rushYards ?? 0} yards and ${highlightStats.rushTouchdowns} TD${highlightStats.rushTouchdowns === 1 ? '' : 's'}.`
            : highlightStats?.receivingTouchdowns
              ? `${highlightPlayer.playerName} caught ${highlightStats.receptions ?? 0} passes for ${highlightStats.receivingYards ?? 0} yards and ${highlightStats.receivingTouchdowns} TD${highlightStats.receivingTouchdowns === 1 ? '' : 's'}.`
              : highlightStats?.defensiveSacks
                ? `${highlightPlayer.playerName} recorded ${highlightStats.defensiveSacks} sack${highlightStats.defensiveSacks === 1 ? '' : 's'} in the game.`
                : `${highlightPlayer.playerName} led the game with ${highlightYards} combined yards${highlightTouchdowns ? ` and ${highlightTouchdowns} TD${highlightTouchdowns === 1 ? '' : 's'}` : ''}.`
        : winner
          ? `${winner.name} won ${result.homeScore}–${result.awayScore}.`
          : `The game finished tied ${result.homeScore}–${result.awayScore}.`;
      const dayIndex = scoreDayOrder.indexOf(scheduledGame?.gameDay ?? 'Other');
      return [
        {
          result,
          game: scheduledGame,
          homeTeam,
          awayTeam,
          homeWon,
          awayWon,
          homeRecord: recordAfterGame(homeTeam.id, homeWon, awayWon),
          awayRecord: recordAfterGame(awayTeam.id, awayWon, homeWon),
          passLeader: leaderFor('passYards'),
          rushLeader: leaderFor('rushYards'),
          receivingLeader: leaderFor('receivingYards'),
          highlight,
          dayIndex: dayIndex < 0 ? scoreDayOrder.length : dayIndex,
          gameDay: scheduledGame?.gameDay ?? 'Other',
        },
      ];
    })
    .sort(
      (first, second) =>
        first.dayIndex - second.dayIndex ||
        (first.game?.homeTeamId ?? first.homeTeam.id).localeCompare(
          second.game?.homeTeamId ?? second.homeTeam.id,
        ),
    );
  const scoreGamesByDay = new Map<string, typeof scoreGames>();
  for (const scoreGame of scoreGames) {
    const dayGames = scoreGamesByDay.get(scoreGame.gameDay) ?? [];
    dayGames.push(scoreGame);
    scoreGamesByDay.set(scoreGame.gameDay, dayGames);
  }
  const selectedWeekOpponent = league.teams.find(
    (team) => team.id === selectedWeekOpponentId,
  );
  const weekResult = league.results.find(
    (result) =>
      result.week === weekFilter &&
      result.season === league.stats.currentSeason &&
      result.phase === 'regular' &&
      (result.homeTeamId === league.selectedTeamId ||
        result.awayTeamId === league.selectedTeamId),
  );
  const weekResultHomeTeam = league.teams.find(
    (team) => team.id === weekResult?.homeTeamId,
  );
  const weekResultAwayTeam = league.teams.find(
    (team) => team.id === weekResult?.awayTeamId,
  );
  const scheduledHomeTeam = league.teams.find(
    (team) => team.id === selectedWeekGame?.homeTeamId,
  );
  const scheduledAwayTeam = league.teams.find(
    (team) => team.id === selectedWeekGame?.awayTeamId,
  );
  function requireOffseasonSettings() {
    if (canEditLeagueSettings) return true;
    setNotice(
      'League settings are locked until the offseason after the playoffs.',
    );
    return false;
  }

  function requireManagedTeam() {
    if (canManageSelectedTeam) return true;
    setNotice(
      league.saveStarted
        ? 'This franchise is view-only. Select one of your managed teams to make changes.'
        : 'Start the league save before managing a team.',
    );
    return false;
  }

  function toggleRosterSort(key: RosterSortKey) {
    setRosterSort((current) => ({
      key,
      direction:
        current.key === key
          ? current.direction === 'asc'
            ? 'desc'
            : 'asc'
          : key === 'name' || key === 'position'
            ? 'asc'
            : 'desc',
    }));
  }

  function updatePlayer(playerId: string, field: keyof Player, value: string) {
    if (
      !canEditRosterFields &&
      !(field === 'number' && canManageSelectedTeam)
    ) {
      if (canManageSelectedTeam)
        setNotice('Enable God Mode to edit player details.');
      else requireManagedTeam();
      return;
    }
    if (field === 'number') {
      const jerseyNumber = Number(value);
      if (
        !Number.isInteger(jerseyNumber) ||
        jerseyNumber < 0 ||
        jerseyNumber > 99
      ) {
        setNotice('Jersey numbers must be a whole number from 0 to 99.');
        return;
      }
    }
    setLeague((current) => {
      const updatedRoster = (current.rosters[current.selectedTeamId] ?? []).map(
        (player) => {
          if (player.id !== playerId) return player;
          if (field === 'name') return { ...player, name: value };
          if (field === 'position')
            return syncPlayerRatings({
              ...player,
              position: value,
              depthChartOrder: undefined,
            });
          const number = Number(value);
          if (!Number.isFinite(number)) return player;
          return {
            ...player,
            [field]: number,
            ...(field === 'salary' && player.salarySchedule?.length
              ? { salarySchedule: [number, ...player.salarySchedule.slice(1)] }
              : {}),
          };
        },
      );
      const rosters = {
        ...current.rosters,
        [current.selectedTeamId]:
          field === 'position'
            ? assignDepthRoles(updatedRoster)
            : updatedRoster,
      };
      if (field === 'salary') {
        const updatedPlayer = rosters[current.selectedTeamId].find(
          (player) => player.id === playerId,
        );
        const highestPaid = Object.values(rosters)
          .flat()
          .filter(
            (player) =>
              player.id !== playerId &&
              positionGroup(player.position) ===
                positionGroup(updatedPlayer?.position ?? ''),
          )
          .reduce((highest, player) => Math.max(highest, player.salary), 0);
        if (updatedPlayer && updatedPlayer.salary > highestPaid) {
          rosters[current.selectedTeamId] = rosters[current.selectedTeamId].map(
            (player) =>
              player.id === playerId
                ? growRosterPlayer(player, 'highest-paid')
                : player,
          );
        }
      }
      return { ...current, rosters };
    });
  }

  function updateTeamRosterPlayer(
    teamId: string,
    playerId: string,
    field: 'name' | 'number' | 'position' | 'likenessTone',
    value: string | number,
  ) {
    if (!requireOffseasonSettings()) return;
    if (field === 'number' || field === 'likenessTone') {
      const numericValue = Number(value);
      const max = field === 'number' ? 99 : 6;
      if (
        !Number.isInteger(numericValue) ||
        numericValue < 0 ||
        numericValue > max
      ) {
        setNotice(
          field === 'number'
            ? 'Jersey numbers must be a whole number from 0 to 99.'
            : 'Choose one of the seven player likenesses.',
        );
        return;
      }
    }
    setLeague((current) => {
      const roster = current.rosters[teamId] ?? [];
      const originalPlayer = roster.find((player) => player.id === playerId);
      if (!originalPlayer) return current;
      const updatedPlayer = syncPlayerRatings({
        ...originalPlayer,
        [field]:
          field === 'number' || field === 'likenessTone'
            ? Number(value)
            : field === 'position'
              ? String(value).toUpperCase()
              : String(value),
        ...(field === 'position' ? { depthChartOrder: undefined } : {}),
      });
      const updatedRoster = roster.map((player) =>
        player.id === playerId ? updatedPlayer : player,
      );
      return {
        ...current,
        rosters: {
          ...current.rosters,
          [teamId]:
            field === 'position'
              ? assignDepthRoles(updatedRoster)
              : updatedRoster,
        },
        stats: {
          ...current.stats,
          playerSeasons: current.stats.playerSeasons.map((record) =>
            record.playerId === playerId
              ? {
                  ...record,
                  playerName: updatedPlayer.name,
                  position: updatedPlayer.position,
                }
              : record,
          ),
          playerGames: current.stats.playerGames.map((record) =>
            record.playerId === playerId
              ? {
                  ...record,
                  playerName: updatedPlayer.name,
                  position: updatedPlayer.position,
                }
              : record,
          ),
        },
      };
    });
  }

  function setInjuryPlayingThrough(injuryId: string, playingThrough: boolean) {
    if (!requireManagedTeam()) return;
    const injury = league.injuries.find((entry) => entry.id === injuryId);
    if (
      !injury ||
      injury.status !== 'out' ||
      (injury.severity !== 'minor' && injury.severity !== 'moderate')
    ) {
      setNotice('This injury is not safe to play through.');
      return;
    }
    setLeague((current) => ({
      ...current,
      injuries: current.injuries.map((entry) =>
        entry.id === injuryId ? { ...entry, playingThrough } : entry,
      ),
    }));
    setNotice(
      playingThrough
        ? `${injury.playerName} will play through the injury; the risk of it worsening is increased.`
        : `${injury.playerName} will sit until the injury heals.`,
    );
  }

  function placeInjuryOnReserve(injuryId: string) {
    if (!requireManagedTeam()) return;
    const injury = league.injuries.find((entry) => entry.id === injuryId);
    if (!injury || injury.status !== 'out' || injury.weeksOut < 4) {
      setNotice(
        'Only injuries expected to miss at least four games qualify for IR.',
      );
      return;
    }
    const returnWeek = Math.max(injury.returnWeek, injury.week + 5);
    if (returnWeek > lastScheduleWeek + league.playoffWeeks) {
      setLeague((current) => ({
        ...current,
        injuries: current.injuries.map((entry) =>
          entry.id === injuryId
            ? {
                ...entry,
                status: 'season-ending',
                returnWeek,
                playingThrough: false,
              }
            : entry,
        ),
      }));
      return;
    }
    setLeague((current) => ({
      ...current,
      injuries: current.injuries.map((entry) =>
        entry.id === injuryId
          ? {
              ...entry,
              status: 'injured-reserve',
              returnWeek,
              returnDesignation: false,
              playingThrough: false,
            }
          : entry,
      ),
    }));
    setNotice(`${injury.playerName} placed on injured reserve.`);
  }

  function designateInjuryReturn(injuryId: string) {
    if (!requireManagedTeam()) return;
    const injury = league.injuries.find((entry) => entry.id === injuryId);
    const designationsUsed = league.injuries.filter(
      (entry) =>
        entry.teamId === league.selectedTeamId &&
        entry.season === league.stats.currentSeason &&
        entry.returnDesignation,
    ).length;
    if (
      !injury ||
      injury.status !== 'injured-reserve' ||
      injury.returnWeek > lastScheduleWeek + league.playoffWeeks
    ) {
      setNotice('This player is not eligible to be designated for return.');
      return;
    }
    if (designationsUsed >= INJURY_RETURN_DESIGNATIONS_PER_TEAM) {
      setNotice(
        'Your team has used all eight IR return designations this season.',
      );
      return;
    }
    setLeague((current) => ({
      ...current,
      injuries: current.injuries.map((entry) =>
        entry.id === injuryId ? { ...entry, returnDesignation: true } : entry,
      ),
    }));
    setNotice(`${injury.playerName} designated to return from IR.`);
  }

  function setInjurySeasonEnding(injuryId: string) {
    if (!requireManagedTeam()) return;
    setLeague((current) => ({
      ...current,
      injuries: current.injuries.map((entry) =>
        entry.id === injuryId
          ? {
              ...entry,
              status: 'season-ending',
              playingThrough: false,
            }
          : entry,
      ),
    }));
  }

  function activateFromInjuredReserve(injuryId: string) {
    if (!requireManagedTeam()) return;
    const injury = league.injuries.find((entry) => entry.id === injuryId);
    if (
      !injury ||
      injury.status !== 'injured-reserve' ||
      !injury.returnDesignation ||
      league.currentWeek < injury.returnWeek
    ) {
      setNotice('This player is not yet eligible to return from IR.');
      return;
    }
    setLeague((current) => ({
      ...current,
      injuries: current.injuries.map((entry) =>
        entry.id === injuryId
          ? {
              ...entry,
              status: 'recovered',
              playingThrough: false,
              activatedWeek: current.currentWeek,
            }
          : entry,
      ),
    }));
    setNotice(`${injury.playerName} activated from injured reserve.`);
  }

  function moveDepthChartPlayer(playerId: string, direction: -1 | 1) {
    if (!requireManagedTeam()) return;
    const player = roster.find((entry) => entry.id === playerId);
    if (!player) return;
    const group = positionGroup(player.position);
    const orderedPlayers = roster
      .filter((entry) => positionGroup(entry.position) === group)
      .sort(compareDepthChartPlayers);
    const index = orderedPlayers.findIndex((entry) => entry.id === playerId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= orderedPlayers.length)
      return;
    [orderedPlayers[index], orderedPlayers[nextIndex]] = [
      orderedPlayers[nextIndex],
      orderedPlayers[index],
    ];
    const orderById = new Map(
      orderedPlayers.map((entry, order) => [entry.id, order]),
    );
    setLeague((current) => {
      const updatedRoster = (current.rosters[current.selectedTeamId] ?? []).map(
        (entry) =>
          positionGroup(entry.position) === group
            ? { ...entry, depthChartOrder: orderById.get(entry.id) }
            : entry,
      );
      return {
        ...current,
        rosters: {
          ...current.rosters,
          [current.selectedTeamId]: assignDepthRoles(updatedRoster),
        },
      };
    });
    setNotice(`${player.name} moved to depth chart position ${nextIndex + 1}.`);
  }

  function saveGodModePlayer(
    updatedPlayer: Player,
    playerSeasons: PlayerSeasonStat[],
    playerGames: PlayerGameStat[],
  ) {
    const savedPlayer = syncPlayerRatings(updatedPlayer);
    const teamEditorAllowed = isTeamEditorProfile;
    if ((!league.godMode || !league.saveStarted) && !teamEditorAllowed) {
      setNotice('Enable God Mode in league settings to edit player data.');
      return;
    }

    setLeague((current) => {
      const currentSetupAllowed =
        !current.saveStarted ||
        current.offseasonStage === 're-sign' ||
        current.offseasonStage === 'free-agency' ||
        current.offseasonStage === 'draft' ||
        current.offseasonStage === 'rookie-signing' ||
        current.offseasonStage === 'progression';
      if (
        (!current.godMode || !current.saveStarted) &&
        (!teamEditorAllowed || !currentSetupAllowed)
      ) {
        return current;
      }
      const rosters = Object.fromEntries(
        Object.entries(current.rosters).map(([teamId, teamRoster]) => {
          const updatedRoster = teamRoster.map((existing) =>
            existing.id === savedPlayer.id
              ? { ...existing, ...savedPlayer }
              : existing,
          );
          return [
            teamId,
            updatedRoster.some(
              (player) =>
                player.id === savedPlayer.id &&
                player.position !==
                  teamRoster.find((entry) => entry.id === player.id)?.position,
            )
              ? assignDepthRoles(updatedRoster)
              : updatedRoster,
          ];
        }),
      );
      const freeAgents = current.freeAgents.map((existing) =>
        existing.id === savedPlayer.id
          ? { ...existing, ...savedPlayer }
          : existing,
      );
      return {
        ...current,
        rosters,
        freeAgents,
        stats: {
          ...current.stats,
          playerSeasons: [
            ...current.stats.playerSeasons.filter(
              (row) => row.playerId !== savedPlayer.id,
            ),
            ...playerSeasons.map((row) => ({
              ...row,
              playerName: savedPlayer.name,
              position: savedPlayer.position,
            })),
          ],
          playerGames: [
            ...current.stats.playerGames.filter(
              (game) => game.playerId !== savedPlayer.id,
            ),
            ...playerGames.map((game) => ({
              ...game,
              playerName: savedPlayer.name,
              position: savedPlayer.position,
            })),
          ],
        },
      };
    });
    setViewingPlayerId(null);
    setNotice(`${savedPlayer.name}'s player data was updated.`);
  }

  function updateSetting(
    field:
      | 'playoffTeams'
      | 'playoffWeeks'
      | 'salaryCap'
      | 'rookieCap'
      | 'maxContractYears',
    value: string,
  ) {
    if (!requireOffseasonSettings()) return;
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return;
    const bounds = {
      playoffTeams: [2, Math.max(2, league.teams.length)],
      playoffWeeks: [1, 6],
      salaryCap: [50, 500],
      rookieCap: [5, 100],
      maxContractYears: [1, 6],
    } as const;
    const [minimum, maximum] = bounds[field];
    const boundedValue = Math.max(minimum, Math.min(maximum, numericValue));
    const normalizedValue =
      field === 'salaryCap' || field === 'rookieCap'
        ? Math.round(boundedValue * 10) / 10
        : Math.round(boundedValue);
    setLeague((current) => {
      const next = { ...current, [field]: normalizedValue };
      if (field === 'playoffTeams') {
        next.playoffSettings = {
          ...current.playoffSettings,
          wildcardTeamsPerConference: defaultWildcardCount(
            current.teams,
            normalizedValue,
            current.playoffSettings.conferenceBrackets !== false,
          ),
        };
      }
      return next;
    });
  }

  function updateLeagueRule(field: keyof LeagueRules, value: string | boolean) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const currentRules = current.leagueRules;
      const nextRules = { ...currentRules };
      if (field === 'snakeDraft') {
        if (typeof value !== 'boolean') return current;
        nextRules.snakeDraft = value;
      } else {
        if (typeof value !== 'string') return current;
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) return current;
        const lastWeek =
          current.scheduleSettings.startWeek +
          current.scheduleSettings.seasonLength -
          1;
        const bounds: Record<
          Exclude<keyof LeagueRules, 'snakeDraft'>,
          [number, number]
        > = {
          tradeDeadlineWeek: [0, lastWeek],
          minimumRosterSize: [11, 70],
          quarterLengthMinutes: [5, 20],
          quartersPerGame: [2, 6],
          timeoutsPerHalf: [0, 5],
          injuryReserveMinimumWeeks: [1, 12],
          draftRounds: [1, 20],
          cpuPlayerTradeAggressiveness: [0, 100],
          cpuPickTradeAggressiveness: [0, 100],
          scoutsPerWeek: [1, 20],
        };
        const [minimum, maximum] = bounds[field];
        nextRules[field] = Math.round(
          Math.max(minimum, Math.min(maximum, numericValue)),
        );
      }
      const draftPicks =
        field === 'draftRounds' || field === 'snakeDraft'
          ? preserveDraftPickOwners(
              createLeagueDraftPicks(
                current.teams,
                current.stats.currentSeason + 1,
                nextRules,
              ),
              current.draftPicks,
            )
          : current.draftPicks;
      const generatedDraftClass =
        field === 'draftRounds'
          ? createDraftClass(
              current.draftClass.year,
              current.teams.length,
              nextRules.draftRounds,
            )
          : null;
      const draftClass =
        generatedDraftClass &&
        generatedDraftClass.prospects.length >
          current.draftClass.prospects.length
          ? {
              ...current.draftClass,
              prospects: [
                ...current.draftClass.prospects,
                ...generatedDraftClass.prospects.slice(
                  current.draftClass.prospects.length,
                ),
              ],
            }
          : current.draftClass;
      return { ...current, leagueRules: nextRules, draftPicks, draftClass };
    });
  }

  function updateScheduleSetting(
    field: keyof ScheduleSettings,
    value: string | boolean,
  ) {
    if (!requireOffseasonSettings()) return;
    if (typeof value === 'boolean') {
      setLeague((current) => ({
        ...current,
        scheduleSettings: { ...current.scheduleSettings, [field]: value },
      }));
      return;
    }

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return;
    setLeague((current) => {
      const bounds: Partial<Record<keyof ScheduleSettings, [number, number]>> =
        {
          regularSeasonGames: [1, current.scheduleSettings.seasonLength],
          seasonLength: [10, 30],
          startWeek: [1, 20],
          preseasonWeeks: [0, 6],
          byeStartWeek: [current.scheduleSettings.startWeek, lastScheduleWeek],
          byeEndWeek: [current.scheduleSettings.startWeek, lastScheduleWeek],
          maxByesPerWeek: [2, current.teams.length],
          maxPrimetimeGamesPerTeam: [
            0,
            Math.min(10, current.scheduleSettings.seasonLength),
          ],
          otherConferenceOpponents: [0, Math.max(0, current.teams.length - 1)],
          divisionMeetings: [1, 4],
        };
      const [minimum, maximum] = bounds[field] ?? [0, 100];
      const normalizedValue = Math.round(
        Math.max(minimum, Math.min(maximum, numericValue)),
      );
      const scheduleSettings = {
        ...current.scheduleSettings,
        [field]: normalizedValue,
      };
      if (field === 'seasonLength' || field === 'startWeek') {
        const lastWeek =
          scheduleSettings.startWeek + scheduleSettings.seasonLength - 1;
        if (field === 'seasonLength') {
          scheduleSettings.regularSeasonGames = Math.min(
            scheduleSettings.regularSeasonGames,
            normalizedValue,
          );
        } else {
          const weekShift =
            normalizedValue - current.scheduleSettings.startWeek;
          scheduleSettings.byeStartWeek += weekShift;
          scheduleSettings.byeEndWeek += weekShift;
        }
        scheduleSettings.byeStartWeek = Math.max(
          scheduleSettings.startWeek,
          Math.min(scheduleSettings.byeStartWeek, lastWeek),
        );
        scheduleSettings.byeEndWeek = Math.max(
          scheduleSettings.byeStartWeek,
          Math.min(scheduleSettings.byeEndWeek, lastWeek),
        );
      }
      if (
        field === 'byeStartWeek' &&
        normalizedValue > current.scheduleSettings.byeEndWeek
      ) {
        scheduleSettings.byeEndWeek = normalizedValue;
      }
      if (
        field === 'byeEndWeek' &&
        normalizedValue < current.scheduleSettings.byeStartWeek
      ) {
        scheduleSettings.byeStartWeek = normalizedValue;
      }
      return {
        ...current,
        seasonLength: scheduleSettings.seasonLength,
        scheduleSettings,
        leagueRules: {
          ...current.leagueRules,
          tradeDeadlineWeek:
            current.leagueRules.tradeDeadlineWeek === 0
              ? 0
              : Math.min(
                  current.leagueRules.tradeDeadlineWeek,
                  scheduleSettings.startWeek +
                    scheduleSettings.seasonLength -
                    1,
                ),
        },
        currentWeek:
          field === 'startWeek' &&
          !current.results.some(
            (result) =>
              result.season === current.stats.currentSeason &&
              result.phase === 'regular',
          )
            ? normalizedValue
            : current.currentWeek,
      };
    });
    if (field === 'startWeek')
      setWeekFilter(Math.max(1, Math.min(20, Math.round(numericValue))));
    if (field === 'seasonLength') {
      setWeekFilter((current) =>
        Math.min(
          Math.max(current, league.scheduleSettings.startWeek),
          numericValue + league.scheduleSettings.startWeek - 1,
        ),
      );
    }
  }

  function toggleGameDay(day: string) {
    if (!requireOffseasonSettings()) return;
    if (
      league.scheduleSettings.gameDays.length === 1 &&
      league.scheduleSettings.gameDays.includes(day)
    ) {
      setNotice('Select at least one game day.');
      return;
    }
    setLeague((current) => {
      const gameDays = current.scheduleSettings.gameDays.includes(day)
        ? current.scheduleSettings.gameDays.filter((entry) => entry !== day)
        : [...current.scheduleSettings.gameDays, day];
      return {
        ...current,
        scheduleSettings: { ...current.scheduleSettings, gameDays },
      };
    });
  }

  function toggleTradeAsset(field: keyof TradeDraft, assetId: string) {
    setSuggestedTradeOffers([]);
    setTradeDraft((current) => ({
      ...current,
      [field]: current[field].includes(assetId)
        ? current[field].filter((id) => id !== assetId)
        : [...current[field], assetId],
    }));
  }

  function clearTradeDraft() {
    setSuggestedTradeOffers([]);
    setTradeDraft({
      fromPlayerIds: [],
      toPlayerIds: [],
      fromPickIds: [],
      toPickIds: [],
    });
  }

  function proposeTrade() {
    if (!requireManagedTeam()) return;
    if (tradeDeadlineClosed) {
      setNotice('The league trade deadline has passed.');
      return;
    }
    if (!selectedTeam || !tradePartner) {
      setNotice('Choose an active CPU franchise to trade with.');
      return;
    }
    if (offeredAssetValue <= 0 || requestedAssetValue <= 0) {
      setNotice('Select assets for both teams before proposing a trade.');
      return;
    }
    const cpuPlayers = tradeDraft.toPlayerIds.flatMap((id) =>
      tradePartnerRoster.filter((player) => player.id === id),
    );
    const resistance = cpuPlayers.length
      ? cpuPlayers.reduce(
          (sum, player) => sum + 1 - getCpuTradeWillingness(player),
          0,
        ) / cpuPlayers.length
      : 0.35;
    const playerAggressiveness =
      league.leagueRules.cpuPlayerTradeAggressiveness / 100;
    const pickAggressiveness =
      league.leagueRules.cpuPickTradeAggressiveness / 100;
    const pickResistance =
      tradeDraft.fromPickIds.length + tradeDraft.toPickIds.length > 0
        ? 1 - pickAggressiveness
        : 0;
    const minimumValue =
      requestedAssetValue *
      (0.88 +
        resistance * 0.16 * (1.5 - playerAggressiveness) +
        pickResistance * 0.08);
    if (offeredAssetValue < minimumValue) {
      setNotice(
        `${tradePartner.name} declined. Their assets are valued at ${Math.round(requestedAssetValue).toLocaleString()} points; offer at least ${Math.round(minimumValue).toLocaleString()}.`,
      );
      return;
    }
    const terms: TradeTerms = {
      id: `manual-${league.stats.currentSeason}-${league.currentWeek}-${Date.now()}`,
      fromTeamId: selectedTeam.id,
      toTeamId: tradePartner.id,
      ...tradeDraft,
    };
    try {
      setLeague(
        applyTrade(
          league,
          terms,
          league.stats.currentSeason,
          league.currentWeek,
        ),
      );
      clearTradeDraft();
      if (league.draftClass.status === 'drafting') setView('draft');
      setNotice(
        `${tradePartner.name} accepted the trade. Both rosters and pick ownership have been updated.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not complete the trade.',
      );
    }
  }

  function suggestTradeOffers() {
    if (!requireManagedTeam()) return;
    if (tradeDeadlineClosed) {
      setNotice('The league trade deadline has passed.');
      return;
    }
    if (!selectedTeam || offeredAssetValue <= 0) {
      setNotice('Select at least one player or draft pick to offer.');
      return;
    }
    const offers = generateTradeSuggestions({
      teams: league.teams,
      userTeamId: selectedTeam.id,
      offeredPlayerIds: tradeDraft.fromPlayerIds,
      offeredPickIds: tradeDraft.fromPickIds,
      rosters: league.rosters,
      picks: league.draftPicks,
      stats: league.stats.playerSeasons,
      season: league.stats.currentSeason,
      week: league.currentWeek,
    });
    setSuggestedTradeOffers(offers);
    setNotice(
      offers.length
        ? `Found ${offers.length} CPU trade ${offers.length === 1 ? 'offer' : 'offers'} for your selected assets.`
        : 'No CPU teams found a close match for those assets. Try adding or changing players or picks.',
    );
  }

  function acceptTradeOffer(offer: TradeOffer) {
    if (
      tradeDeadlineHasPassed(
        offer.week,
        league.leagueRules,
        league.offseasonStage,
      )
    ) {
      setNotice('The league trade deadline has passed.');
      return;
    }
    if (
      !league.saveStarted ||
      !league.managedTeamIds.includes(offer.toTeamId)
    ) {
      setNotice('You can only accept offers for one of your managed teams.');
      return;
    }
    try {
      setLeague(
        applyTrade(
          league,
          offer,
          league.stats.currentSeason,
          league.currentWeek,
        ),
      );
      clearTradeDraft();
      if (league.draftClass.status === 'drafting') setView('draft');
      setNotice(
        'CPU trade accepted. The roster and draft-pick ledger have been updated.',
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not accept that trade offer.',
      );
    }
  }

  function declineTradeOffer(offerId: string) {
    const offer = league.pendingTradeOffers.find(
      (entry) => entry.id === offerId,
    );
    if (!offer || !league.managedTeamIds.includes(offer.toTeamId)) {
      setNotice('You can only decline offers for one of your managed teams.');
      return;
    }

    setLeague((current) => ({
      ...current,
      pendingTradeOffers: current.pendingTradeOffers.filter(
        (offer) => offer.id !== offerId,
      ),
    }));
    setNotice('Trade offer declined.');
  }

  function declineSuggestedTradeOffer(offerId: string) {
    setSuggestedTradeOffers((offers) =>
      offers.filter((offer) => offer.id !== offerId),
    );
    setNotice('Suggested trade declined.');
  }

  function runCpuMarketNow() {
    if (!requireManagedTeam()) return;
    try {
      const activity = runCpuTradeMarket(league);
      setLeague(activity.league);
      setNotice(
        activity.message ?? 'The CPU trade market found no deal this week.',
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not run the CPU trade market.',
      );
    }
  }

  function updatePlayoffSetting(
    field: keyof PlayoffSettings,
    value: string | boolean,
  ) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const settings = { ...current.playoffSettings };
      if (field === 'conferenceBrackets') {
        if (typeof value !== 'boolean') return current;
        settings.conferenceBrackets = value;
        settings.wildcardTeamsPerConference = defaultWildcardCount(
          current.teams,
          current.playoffTeams,
          value,
        );
      } else if (
        field === 'reseedEveryRound' ||
        field === 'divisionWinnersQualify'
      ) {
        if (typeof value !== 'boolean') return current;
        settings[field] = value;
      } else if (field === 'seedingMode') {
        if (value !== 'division-winners-first' && value !== 'overall-record') {
          return current;
        }
        settings.seedingMode = value;
      } else if (
        field === 'wildcardTeamsPerConference' ||
        field === 'byesPerConference'
      ) {
        if (typeof value !== 'string') return current;
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) return current;
        const maximum =
          field === 'wildcardTeamsPerConference'
            ? Math.max(0, current.teams.length)
            : Math.max(
                0,
                Math.floor(
                  current.playoffTeams /
                    Math.max(
                      1,
                      current.playoffSettings.conferenceBrackets === false
                        ? 1
                        : new Set(current.teams.map((team) => team.conference))
                            .size,
                    ),
                ),
              );
        settings[field] = Math.max(
          0,
          Math.min(maximum, Math.round(numericValue)),
        );
      } else {
        return current;
      }
      return { ...current, playoffSettings: settings };
    });
  }

  function updatePlayoffRoundName(round: number, value: string) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const roundNames = [...(current.playoffSettings.roundNames ?? [])];
      roundNames[round - 1] = value.slice(0, 40);
      return {
        ...current,
        playoffSettings: { ...current.playoffSettings, roundNames },
      };
    });
  }

  function updateGameDay(gameId: string, gameDay: string) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => ({
      ...current,
      schedule: current.schedule.map((game) =>
        game.id === gameId
          ? {
              ...game,
              gameDay,
              ...(game.gameDay !== gameDay ? { primetimeType: undefined } : {}),
            }
          : game,
      ),
    }));
  }

  function chooseSeason(value: string) {
    if (!requireOffseasonSettings()) return;
    const season = Number(value);
    if (!Number.isInteger(season) || season < 1920 || season > 2026) {
      setNotice('Choose a season from 1920 through 2026.');
      return;
    }
    if (
      league.currentWeek !== league.scheduleSettings.startWeek ||
      league.results.some(
        (result) => result.season === league.stats.currentSeason,
      )
    ) {
      setNotice(
        'The active season has started. Choose a season before simulating games.',
      );
      return;
    }

    try {
      const baseTeams = league.teams.map((team) => ({
        ...team,
        wins: 0,
        losses: 0,
        ties: 0,
      }));
      const teams =
        season === 2026
          ? baseTeams.map((team) => ({
              ...team,
              previousFinishPosition:
                INITIAL_2025_DIVISION_FINISH[team.id] ??
                team.previousFinishPosition ??
                1,
            }))
          : rankTeamsWithinDivisions(baseTeams);
      const draftPicks = createLeagueDraftPicks(
        teams,
        season + 1,
        league.leagueRules,
      );
      const rosterSeed = Math.trunc(Date.now() % 2_000_000_000) || 1;
      const rosters = Object.fromEntries(
        teams.map((team, index) => [
          team.id,
          fillRosterToMinimum(
            team.id,
            season,
            season === 2026 && league.useGeneratedCurrentSeasonPlayers
              ? createCurrentSeasonGeneratedRoster(team.id, rosterSeed + index)
              : createRosterForSeason(team.id, season),
            league.leagueRules.minimumRosterSize,
          ),
        ]),
      );
      const generated = generateSchedule(
        teams.map(mapTeamForSchedule),
        league.scheduleSettings,
        season,
      );
      const stats = createHistoricalStats(
        teams,
        rosters,
        season,
        league.seasonLength,
        getByeWeeks(league.byeWeeks),
        league.playoffTeams,
        gameDurationMultiplier(league.leagueRules),
      );
      setLeague((current) => ({
        ...current,
        selectedTeamId: current.teams.some(
          (team) => team.id === current.selectedTeamId,
        )
          ? current.selectedTeamId
          : teams[0].id,
        teams,
        rosters,
        draftPicks,
        pendingTradeOffers: [],
        currentWeek: current.scheduleSettings.startWeek,
        results: [],
        schedule: generated.games,
        teamByeWeeks: generated.teamByeWeeks,
        stats,
        freeAgents: createFreeAgentPool(season, teams.length),
        offseasonStage: current.saveStarted ? 'regular-season' : 'setup',
        draftClass: createDraftClass(
          season + 1,
          teams.length,
          league.leagueRules.draftRounds,
        ),
      }));
      setWeekFilter(league.scheduleSettings.startWeek);
      setNotice(
        season === 2026
          ? league.useGeneratedCurrentSeasonPlayers
            ? '2026 selected with newly generated players.'
            : '2026 selected. Week 1 game-day active rosters are loaded.'
          : `${season} selected. Generic players are loaded for this historical season.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not set up that season.',
      );
    }
  }

  function setCurrentSeasonRosterMode(enabled: boolean) {
    if (!requireOffseasonSettings()) return;
    if (league.saveStarted) {
      setNotice(
        'Player generation can only replace rosters before starting a new save.',
      );
      return;
    }
    if (
      !window.confirm(
        enabled
          ? 'Replace every team roster with newly generated players?'
          : 'Replace generated players with the season’s standard roster data?',
      )
    ) {
      return;
    }

    try {
      const season = league.stats.currentSeason;
      const rosterSeed = Math.trunc(Date.now() % 2_000_000_000) || 1;
      const rosters = Object.fromEntries(
        league.teams.map((team, index) => [
          team.id,
          fillRosterToMinimum(
            team.id,
            season,
            enabled
              ? season === 2026
                ? createCurrentSeasonGeneratedRoster(
                    team.id,
                    rosterSeed + index,
                  )
                : createRoster(team.id, rosterSeed + index)
              : createRosterForSeason(team.id, season),
            league.leagueRules.minimumRosterSize,
          ),
        ]),
      );
      const stats = createHistoricalStats(
        league.teams,
        rosters,
        season,
        league.seasonLength,
        getByeWeeks(league.byeWeeks),
        league.playoffTeams,
        gameDurationMultiplier(league.leagueRules),
      );
      setLeague((current) => ({
        ...current,
        useGeneratedCurrentSeasonPlayers: enabled,
        rosters,
        stats,
        injuries: [],
        results: [],
        currentWeek: current.scheduleSettings.startWeek,
      }));
      setNotice(
        enabled
          ? 'New players and career stats generated for every team.'
          : season === 2026
            ? 'The season’s Week 1 active rosters have been restored.'
            : 'The season’s standard generated rosters have been restored.',
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not generate new player rosters.',
      );
    }
  }

  function updateTeamIdentity(
    teamId: string,
    field: 'nickname' | 'locationName',
    value: string,
  ) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const currentTeam = current.teams.find((team) => team.id === teamId);
      if (!currentTeam) return current;
      const nickname =
        field === 'nickname' ? value.trim() : getTeamNickname(currentTeam);
      const locationName =
        field === 'locationName'
          ? value.trim()
          : (currentTeam.locationName?.trim() ?? '');
      const name = [locationName, nickname].filter(Boolean).join(' ');
      const teams = current.teams.map((team) =>
        team.id === teamId ? { ...team, nickname, locationName, name } : team,
      );
      return {
        ...current,
        teams,
        stats: {
          ...current.stats,
          teamSeasons: current.stats.teamSeasons.map((record) =>
            record.teamId === teamId ? { ...record, teamName: name } : record,
          ),
          teamGames: current.stats.teamGames.map((record) =>
            record.teamId === teamId ? { ...record, teamName: name } : record,
          ),
          coachSeasons: current.stats.coachSeasons.map((record) =>
            record.teamId === teamId ? { ...record, teamName: name } : record,
          ),
        },
      };
    });
  }

  function updateTeamHeadCoach(teamId: string, value: string) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => ({
      ...current,
      teams: current.teams.map((team) =>
        team.id === teamId ? { ...team, headCoachName: value } : team,
      ),
    }));
  }

  function updateTeamHistory(
    teamId: string,
    field: keyof HistoricalTeamRecord,
    value: string,
  ) {
    if (!requireOffseasonSettings()) return;
    const numericValue = Number(value);
    if (
      !Number.isInteger(numericValue) ||
      numericValue < 0 ||
      numericValue > 100000
    ) {
      setNotice(
        'Historical team records must be whole numbers from 0 to 100,000.',
      );
      return;
    }
    setLeague((current) => ({
      ...current,
      teams: current.teams.map((team) =>
        team.id === teamId
          ? {
              ...team,
              historicalRecord: {
                wins: 0,
                losses: 0,
                ties: 0,
                championships: 0,
                playoffAppearances: 0,
                ...team.historicalRecord,
                [field]: numericValue,
              },
            }
          : team,
      ),
    }));
  }

  function moveTeamToDivision(
    teamId: string,
    conference: string,
    division: string,
  ) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const teams = current.teams.map((team) =>
        team.id === teamId ? { ...team, conference, division } : team,
      );
      return {
        ...current,
        teams,
        ...createAlignmentMetadata(
          teams,
          current.conferenceNames,
          current.divisionsByConference,
        ),
      };
    });
  }

  function addConference() {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const names = listConferenceNames(current.teams, current.conferenceNames);
      let suffix = 1;
      while (
        names.some((name) => name.toLowerCase() === `conference ${suffix}`)
      )
        suffix += 1;
      const name = `Conference ${suffix}`;
      const metadata = createAlignmentMetadata(
        current.teams,
        [...names, name],
        current.divisionsByConference,
      );
      return {
        ...current,
        ...metadata,
        divisionsByConference: {
          ...metadata.divisionsByConference,
          [name]: [],
        },
      };
    });
  }

  function renameConference(conference: string, value: string) {
    if (!requireOffseasonSettings()) return;
    const name = value.trim();
    const names = listConferenceNames(league.teams, league.conferenceNames);
    if (
      !name ||
      names.some(
        (existing) =>
          existing !== conference &&
          existing.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    ) {
      setNotice('Conference names must be non-empty and unique.');
      return;
    }
    setLeague((current) => {
      const teams = current.teams.map((team) =>
        team.conference === conference ? { ...team, conference: name } : team,
      );
      const divisionsByConference = {
        ...current.divisionsByConference,
        [name]: current.divisionsByConference?.[conference] ?? [],
      };
      delete divisionsByConference[conference];
      return {
        ...current,
        teams,
        conferenceNames: listConferenceNames(
          teams,
          (current.conferenceNames ?? names).map((existing) =>
            existing === conference ? name : existing,
          ),
        ),
        divisionsByConference,
      };
    });
  }

  function removeConference(conference: string) {
    if (!requireOffseasonSettings()) return;
    if (league.teams.some((team) => team.conference === conference)) {
      setNotice('Move all teams out of this conference before removing it.');
      return;
    }
    setLeague((current) => {
      const divisionsByConference = { ...current.divisionsByConference };
      delete divisionsByConference[conference];
      return {
        ...current,
        conferenceNames: listConferenceNames(
          current.teams,
          (current.conferenceNames ?? []).filter((name) => name !== conference),
        ),
        divisionsByConference,
      };
    });
  }

  function addDivision(conference: string) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => {
      const divisions = listDivisionNames(
        current.teams,
        conference,
        current.divisionsByConference,
      );
      let suffix = 1;
      while (
        divisions.some((name) => name.toLowerCase() === `division ${suffix}`)
      )
        suffix += 1;
      const name = `Division ${suffix}`;
      return {
        ...current,
        divisionsByConference: {
          ...current.divisionsByConference,
          [conference]: [...divisions, name],
        },
      };
    });
  }

  function renameDivision(conference: string, division: string, value: string) {
    if (!requireOffseasonSettings()) return;
    const name = value.trim();
    const divisions = listDivisionNames(
      league.teams,
      conference,
      league.divisionsByConference,
    );
    if (
      !name ||
      divisions.some(
        (existing) =>
          existing !== division &&
          existing.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    ) {
      setNotice(
        'Division names must be non-empty and unique within a conference.',
      );
      return;
    }
    setLeague((current) => {
      const teams = current.teams.map((team) =>
        team.conference === conference && team.division === division
          ? { ...team, division: name }
          : team,
      );
      const names = listDivisionNames(
        teams,
        conference,
        current.divisionsByConference,
      ).map((existing) => (existing === division ? name : existing));
      return {
        ...current,
        teams,
        divisionsByConference: {
          ...current.divisionsByConference,
          [conference]: names,
        },
      };
    });
  }

  function removeDivision(conference: string, division: string) {
    if (!requireOffseasonSettings()) return;
    if (
      league.teams.some(
        (team) => team.conference === conference && team.division === division,
      )
    ) {
      setNotice('Move all teams out of this division before removing it.');
      return;
    }
    setLeague((current) => ({
      ...current,
      divisionsByConference: {
        ...current.divisionsByConference,
        [conference]: listDivisionNames(
          current.teams,
          conference,
          current.divisionsByConference,
        ).filter((name) => name !== division),
      },
    }));
  }

  function updateTeamColor(
    teamId: string,
    field: keyof TeamColors,
    value: string,
  ) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => ({
      ...current,
      teams: current.teams.map((team) =>
        team.id === teamId
          ? {
              ...team,
              colors: {
                primary: team.colors?.primary ?? '#426d4e',
                secondary: team.colors?.secondary ?? '#e6efe7',
                [field]: value,
              },
            }
          : team,
      ),
    }));
  }

  function updateTeamShortName(teamId: string, value: string) {
    if (!requireOffseasonSettings()) return;
    const shortName = value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5);
    if (!shortName) return;
    if (
      league.teams.some(
        (team) =>
          team.id !== teamId &&
          getTeamShortName(team).toUpperCase() === shortName,
      )
    ) {
      setNotice('Each team must have a unique short name.');
      return;
    }
    setLeague((current) => ({
      ...current,
      teams: current.teams.map((team) =>
        team.id === teamId ? { ...team, shortName } : team,
      ),
    }));
  }

  function exportTeamCsv(template = false) {
    const records = league.teams.map((team) => {
      if (template) {
        return [
          team.id,
          getTeamShortName(team),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ];
      }
      const history = team.historicalRecord;
      return [
        team.id,
        getTeamShortName(team),
        team.name,
        getTeamNickname(team),
        team.locationName ?? '',
        team.conference,
        team.division,
        team.colors?.primary ?? '#FFFFFF',
        team.colors?.secondary ?? '#000000',
        team.wins,
        team.losses,
        team.ties,
        team.headCoachName,
        history?.wins ?? 0,
        history?.losses ?? 0,
        history?.ties ?? 0,
        history?.championships ?? 0,
        history?.playoffAppearances ?? 0,
        team.previousFinishPosition ?? '',
        JSON.stringify(
          league.stats.teamSeasons.filter(
            (record) => record.teamId === team.id,
          ),
        ),
        JSON.stringify(
          league.stats.teamGames.filter((record) => record.teamId === team.id),
        ),
        JSON.stringify(
          league.stats.coachSeasons.filter(
            (record) => record.teamId === team.id,
          ),
        ),
      ];
    });
    downloadCsv(
      template
        ? 'team-template.csv'
        : `teams-${league.stats.currentSeason}.csv`,
      [TEAM_CSV_HEADERS, ...records],
    );
  }

  function exportRosterCsv(template = false) {
    if (template) {
      downloadCsv('roster-template.csv', [
        ROSTER_CSV_HEADERS,
        ...league.teams.map((team) => [
          getTeamShortName(team),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]),
      ]);
      return;
    }

    const rows = league.teams.flatMap((team) =>
      (league.rosters[team.id] ?? []).map((player) => [
        getTeamShortName(team),
        player.id,
        player.name,
        player.number ?? '',
        player.position,
        player.age,
        player.overall,
        player.salary,
        player.years,
        player.teamOptionYears ?? '',
        player.playerOptionYears ?? '',
        player.teamOptionSalary ?? '',
        player.playerOptionSalary ?? '',
        player.yearsExp ?? '',
        player.college ?? '',
        player.potential ?? '',
        player.attributes ? JSON.stringify(player.attributes) : '',
        player.ratingCaps ? JSON.stringify(player.ratingCaps) : '',
        player.likenessTone ?? getDefaultLikenessTone(player.id),
        JSON.stringify(player),
        JSON.stringify(
          league.stats.playerSeasons.filter(
            (record) => record.playerId === player.id,
          ),
        ),
        JSON.stringify(
          league.stats.playerGames.filter(
            (record) => record.playerId === player.id,
          ),
        ),
      ]),
    );
    downloadCsv(`rosters-${league.stats.currentSeason}.csv`, [
      ROSTER_CSV_HEADERS,
      ...rows,
    ]);
  }

  async function importTeamsCsv(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (!requireOffseasonSettings()) return;
      if (file.size > 10 * 1024 * 1024) {
        throw new Error('Team CSV files must be 10 MB or smaller.');
      }
      const records = parseCsvRecords(await file.text());
      if (records.length !== league.teams.length) {
        throw new Error(
          `Team CSV must contain exactly ${league.teams.length} franchise rows.`,
        );
      }
      const currentTeams = new Map(league.teams.map((team) => [team.id, team]));
      const seen = new Set<string>();
      const importedHistory = new Map<
        string,
        {
          teamSeasons?: TeamSeasonRecord[];
          teamGames?: TeamGameStat[];
          coachSeasons?: CoachSeasonRecord[];
        }
      >();
      const importedTeams = records.map((record, rowIndex): Team => {
        const teamId = record.teamid.trim();
        const current = currentTeams.get(teamId);
        if (!current) {
          throw new Error(`Unknown team ID in CSV row ${rowIndex + 2}.`);
        }
        if (seen.has(teamId)) {
          throw new Error(`Team ${teamId} appears more than once in the CSV.`);
        }
        seen.add(teamId);

        const value = (key: string) => record[key]?.trim() ?? '';
        const optionalNumber = (
          key: string,
          fallback: number,
          options: { min?: number; max?: number; integer?: boolean } = {},
        ) => (value(key) ? csvNumber(value(key), key, options) : fallback);
        const shortName = value('shortname').toUpperCase();
        if (!/^[A-Z0-9]{1,5}$/.test(shortName)) {
          throw new Error(`Invalid short name in CSV row ${rowIndex + 2}.`);
        }
        const primary = value('primarycolor') || current.colors?.primary || '';
        const secondary =
          value('secondarycolor') || current.colors?.secondary || '';
        if (
          !/^#[\da-f]{6}$/i.test(primary) ||
          !/^#[\da-f]{6}$/i.test(secondary)
        ) {
          throw new Error(
            `Team colors in CSV row ${rowIndex + 2} must be 6-digit hex colors.`,
          );
        }
        const oldHistory = current.historicalRecord ?? {
          wins: 0,
          losses: 0,
          ties: 0,
          championships: 0,
          playoffAppearances: 0,
        };
        const required = (key: string, fallback: string) =>
          value(key) || fallback;
        const importedName = required('name', current.name);
        const locationName =
          value('locationname') || current.locationName || '';
        const nickname =
          value('nickname') ||
          getTeamNickname({
            ...current,
            name: importedName,
            locationName,
            nickname: undefined,
          });
        const name = value('nickname')
          ? [locationName, nickname].filter(Boolean).join(' ')
          : importedName;
        const conference = required('conference', current.conference);
        const division = required('division', current.division);
        const parseHistory = <T,>(
          key: string,
          label: string,
          isValid: (entry: unknown) => entry is T,
        ) => {
          const parsed = jsonCell(value(key), label);
          if (parsed === undefined) return undefined;
          if (!Array.isArray(parsed) || !parsed.every(isValid)) {
            throw new Error(
              `${label} in CSV row ${rowIndex + 2} must be a valid JSON array.`,
            );
          }
          return parsed;
        };
        const teamSeasons = parseHistory(
          'teamseasonhistory',
          'teamSeasonHistory',
          isTeamSeasonStat,
        )?.map((history) => ({
          ...history,
          teamId,
          teamName: name,
          conference,
          division,
        }));
        const teamGames = parseHistory(
          'teamgamehistory',
          'teamGameHistory',
          isTeamGameStat,
        )?.map((history) => ({
          ...history,
          teamId,
          teamName: name,
        }));
        const coachSeasons = parseHistory(
          'coachhistory',
          'coachHistory',
          isCoachSeasonStat,
        )?.map((history) => ({
          ...history,
          teamId,
          teamName: name,
        }));
        importedHistory.set(teamId, {
          teamSeasons,
          teamGames,
          coachSeasons,
        });
        return {
          ...current,
          shortName,
          name,
          nickname,
          locationName,
          conference,
          division,
          colors: { primary, secondary },
          wins: optionalNumber('wins', current.wins, {
            min: 0,
            max: 1000,
            integer: true,
          }),
          losses: optionalNumber('losses', current.losses, {
            min: 0,
            max: 1000,
            integer: true,
          }),
          ties: optionalNumber('ties', current.ties, {
            min: 0,
            max: 1000,
            integer: true,
          }),
          headCoachName: value('headcoachname') || current.headCoachName,
          historicalRecord: {
            wins: optionalNumber('historywins', oldHistory.wins, {
              min: 0,
              max: 100000,
              integer: true,
            }),
            losses: optionalNumber('historylosses', oldHistory.losses, {
              min: 0,
              max: 100000,
              integer: true,
            }),
            ties: optionalNumber('historyties', oldHistory.ties, {
              min: 0,
              max: 100000,
              integer: true,
            }),
            championships: optionalNumber(
              'championships',
              oldHistory.championships,
              { min: 0, max: 10000, integer: true },
            ),
            playoffAppearances: optionalNumber(
              'playoffappearances',
              oldHistory.playoffAppearances,
              { min: 0, max: 10000, integer: true },
            ),
          },
          previousFinishPosition: value('previousfinishposition')
            ? csvNumber(
                value('previousfinishposition'),
                'previousFinishPosition',
                {
                  min: 1,
                  max: league.teams.length,
                  integer: true,
                },
              )
            : current.previousFinishPosition,
        };
      });
      if (seen.size !== league.teams.length) {
        throw new Error('Team CSV is missing one or more current franchises.');
      }
      const shortNames = importedTeams.map((team) => team.shortName);
      if (new Set(shortNames).size !== shortNames.length) {
        throw new Error('Team short names must be unique.');
      }
      if (
        !window.confirm(
          'Replace current team names, colors, alignment, and historical records with this CSV?',
        )
      ) {
        return;
      }

      const teamsById = new Map(importedTeams.map((team) => [team.id, team]));
      const stats: LeagueStats = {
        ...league.stats,
        playerSeasons: league.stats.playerSeasons.map((record) => ({
          ...record,
          teamName: teamsById.get(record.teamId)?.name ?? record.teamName,
        })),
        playerGames: league.stats.playerGames.map((record) => ({
          ...record,
          teamName: teamsById.get(record.teamId)?.name ?? record.teamName,
        })),
        teamSeasons: [
          ...league.stats.teamSeasons
            .filter(
              (record) =>
                importedHistory.get(record.teamId)?.teamSeasons === undefined,
            )
            .map((record) => {
              const team = teamsById.get(record.teamId);
              return team
                ? {
                    ...record,
                    teamName: team.name,
                    conference: team.conference,
                    division: team.division,
                  }
                : record;
            }),
          ...importedTeams.flatMap(
            (team) => importedHistory.get(team.id)?.teamSeasons ?? [],
          ),
        ],
        teamGames: [
          ...league.stats.teamGames.filter(
            (record) =>
              importedHistory.get(record.teamId)?.teamGames === undefined,
          ),
          ...importedTeams.flatMap(
            (team) => importedHistory.get(team.id)?.teamGames ?? [],
          ),
        ].map((record) => ({
          ...record,
          teamName: teamsById.get(record.teamId)?.name ?? record.teamName,
          opponentName:
            teamsById.get(record.opponentId)?.name ?? record.opponentName,
        })),
        coachSeasons: [
          ...league.stats.coachSeasons.filter(
            (record) =>
              importedHistory.get(record.teamId)?.coachSeasons === undefined,
          ),
          ...importedTeams.flatMap(
            (team) => importedHistory.get(team.id)?.coachSeasons ?? [],
          ),
        ].map((record) => ({
          ...record,
          teamName: teamsById.get(record.teamId)?.name ?? record.teamName,
        })),
      };
      setLeague((current) => ({
        ...current,
        teams: importedTeams,
        stats,
        ...createAlignmentMetadata(
          importedTeams,
          current.conferenceNames,
          current.divisionsByConference,
        ),
      }));
      setNotice('Team details and historical records imported.');
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'Could not import team CSV.',
      );
    } finally {
      input.value = '';
    }
  }

  async function importRosterCsv(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (!requireOffseasonSettings()) return;
      if (file.size > 50 * 1024 * 1024) {
        throw new Error('Roster CSV files must be 50 MB or smaller.');
      }
      const records = parseCsvRecords(await file.text());
      const teamsByShortName = new Map(
        league.teams.map((team) => [
          getTeamShortName(team).toUpperCase(),
          team,
        ]),
      );
      const seenPlayerIds = new Set<string>();
      const playerRows = records.map((record, rowIndex) => {
        const shortName = record.teamshortname.trim().toUpperCase();
        const team = teamsByShortName.get(shortName);
        if (!team) {
          throw new Error(
            `Unknown team short name "${shortName}" in CSV row ${rowIndex + 2}.`,
          );
        }
        const savedValue = jsonCell(record.playerdata, 'playerData');
        if (
          savedValue !== undefined &&
          (!savedValue ||
            typeof savedValue !== 'object' ||
            Array.isArray(savedValue))
        ) {
          throw new Error(
            `Invalid playerData object in CSV row ${rowIndex + 2}.`,
          );
        }
        const savedPlayer = (savedValue ?? {}) as Record<string, unknown>;
        const text = (column: string, property: keyof Player) => {
          const columnValue = record[column]?.trim();
          const saved = savedPlayer[property];
          return columnValue || (typeof saved === 'string' ? saved : '');
        };
        const number = (
          column: string,
          property: keyof Player,
          options: { min?: number; max?: number; integer?: boolean },
          required: boolean,
        ) => {
          const columnValue = record[column]?.trim();
          const saved = savedPlayer[property];
          const value =
            columnValue ||
            (typeof saved === 'number' && Number.isFinite(saved)
              ? String(saved)
              : '');
          return value
            ? csvNumber(value, column, options)
            : required
              ? csvNumber('', column, options)
              : undefined;
        };
        const playerId =
          text('playerid', 'id') ||
          `import-${shortName.toLowerCase()}-${rowIndex + 1}`;
        const name = text('name', 'name');
        const position = text('position', 'position').toUpperCase();
        if (!playerId || !name || !position) {
          throw new Error(
            `Missing player identity in CSV row ${rowIndex + 2}.`,
          );
        }
        if (seenPlayerIds.has(playerId)) {
          throw new Error(`Duplicate player ID "${playerId}" in roster CSV.`);
        }
        seenPlayerIds.add(playerId);

        const attributes =
          jsonCell(record.attributes, 'attributes') ?? savedPlayer.attributes;
        const ratingCaps =
          jsonCell(record.ratingcaps, 'ratingCaps') ?? savedPlayer.ratingCaps;
        if (
          (attributes !== undefined && !isProspectAttributeMap(attributes)) ||
          (ratingCaps !== undefined && !isProspectAttributeMap(ratingCaps))
        ) {
          throw new Error(
            `Player ratings in CSV row ${rowIndex + 2} must be JSON objects with numeric 0–99 attributes.`,
          );
        }
        const playerNumber = number(
          'number',
          'number',
          { min: 0, max: 99, integer: true },
          false,
        );
        const player: Player = syncPlayerRatings({
          ...(savedPlayer as Partial<Player>),
          id: playerId,
          name,
          likenessTone:
            number(
              'likenesstone',
              'likenessTone',
              { min: 0, max: 6, integer: true },
              false,
            ) ?? getDefaultLikenessTone(playerId),
          number: playerNumber ?? 0,
          position,
          age: number('age', 'age', { min: 18, max: 60, integer: true }, true)!,
          overall: number(
            'overall',
            'overall',
            { min: 0, max: 99, integer: true },
            true,
          )!,
          salary: number('salary', 'salary', { min: 0, max: 1000 }, true)!,
          years: number(
            'contractyears',
            'years',
            { min: 0, max: 30, integer: true },
            true,
          )!,
          teamOptionYears: number(
            'teamoptionyears',
            'teamOptionYears',
            { min: 0, max: 1, integer: true },
            false,
          ),
          playerOptionYears: number(
            'playeroptionyears',
            'playerOptionYears',
            { min: 0, max: 1, integer: true },
            false,
          ),
          teamOptionSalary: number(
            'teamoptionsalary',
            'teamOptionSalary',
            { min: 0, max: 100 },
            false,
          ),
          playerOptionSalary: number(
            'playeroptionsalary',
            'playerOptionSalary',
            { min: 0, max: 100 },
            false,
          ),
          yearsExp: number(
            'yearsexp',
            'yearsExp',
            { min: 0, max: 50, integer: true },
            false,
          ),
          college: text('college', 'college') || undefined,
          potential: number(
            'potential',
            'potential',
            { min: 0, max: 99, integer: true },
            false,
          ),
          ...(attributes ? { attributes } : {}),
          ...(ratingCaps ? { ratingCaps } : {}),
        });
        if (!isPlayer(player)) {
          throw new Error(`Invalid player data in CSV row ${rowIndex + 2}.`);
        }

        const rawSeasonStats = jsonCell(record.seasonstats, 'seasonStats');
        const rawGameStats = jsonCell(record.gamestats, 'gameStats');
        const parseStatRecords = <T,>(
          value: unknown,
          label: string,
          validate: (item: unknown) => item is T,
        ) => {
          if (value === undefined) return undefined;
          if (!Array.isArray(value) || !value.every(validate)) {
            throw new Error(
              `${label} in CSV row ${rowIndex + 2} must be a valid JSON array.`,
            );
          }
          return value;
        };
        const seasonStats = parseStatRecords(
          rawSeasonStats,
          'seasonStats',
          isPlayerSeasonStat,
        )?.map((record) => ({
          ...record,
          playerId: player.id,
          playerName: player.name,
          position: player.position,
          teamId: team.id,
          teamName: team.name,
          stats: normalizeStatLine(record.stats),
          bestGame: normalizeStatLine(record.bestGame),
        }));
        const gameStats = parseStatRecords(
          rawGameStats,
          'gameStats',
          isPlayerGameStat,
        )?.map((record) => ({
          ...record,
          playerId: player.id,
          playerName: player.name,
          position: player.position,
          teamId: team.id,
          teamName: team.name,
          stats: normalizeStatLine(record.stats),
        }));
        return {
          team,
          player,
          hasPlayerNumber: playerNumber !== undefined,
          seasonStats,
          gameStats,
        };
      });

      const playersByTeam = new Map<string, Player[]>();
      for (const { team, player } of playerRows) {
        playersByTeam.set(team.id, [
          ...(playersByTeam.get(team.id) ?? []),
          player,
        ]);
      }
      for (const teamId of playersByTeam.keys()) {
        const numbers = playerRows
          .filter((row) => row.team.id === teamId && row.hasPlayerNumber)
          .map((row) => row.player.number);
        if (new Set(numbers).size !== numbers.length) {
          throw new Error(
            `Roster CSV has duplicate jersey numbers for ${getTeamShortName(league.teams.find((team) => team.id === teamId) ?? league.teams[0])}.`,
          );
        }
      }
      if (
        !window.confirm(
          `Replace every team roster and the current player statistics with this CSV? Teams below the ${league.leagueRules.minimumRosterSize}-player minimum will be filled with generated players.`,
        )
      ) {
        return;
      }

      const regenerate = league.regenerateImportedPlayerData === true;
      const generationSeed = Math.trunc(Date.now() % 2_000_000_000) || 1;
      const preparedRows = playerRows.map((row, index) => {
        const generatedRatings = createPlayerRatings(
          row.player.position,
          row.player.overall,
          generationSeed + index * 31,
          regenerate,
        );
        const player = regenerate
          ? { ...row.player, ...generatedRatings }
          : {
              ...row.player,
              attributes: row.player.attributes ?? generatedRatings.attributes,
              ratingCaps: row.player.ratingCaps ?? generatedRatings.ratingCaps,
              potential: row.player.potential ?? generatedRatings.potential,
            };
        return { ...row, player: syncPlayerRatings(player) };
      });
      for (const { player } of preparedRows) {
        if (!isPlayer(player)) {
          throw new Error('Invalid player data in roster CSV.');
        }
      }

      const rosters = Object.fromEntries(
        league.teams.map((team) => {
          const teamRows = preparedRows.filter(
            (row) => row.team.id === team.id,
          );
          const players = [
            ...teamRows.filter((row) => row.hasPlayerNumber),
            ...teamRows.filter((row) => !row.hasPlayerNumber),
          ].map((row) => ({
            ...row.player,
            number: row.hasPlayerNumber ? row.player.number : undefined,
          }));
          return [
            team.id,
            fillRosterToMinimum(
              team.id,
              league.stats.currentSeason,
              assignDepthRoles(assignRosterNumbers(players, team.id)).map(
                ensurePlayerInjuryRating,
              ),
              league.leagueRules.minimumRosterSize,
            ),
          ];
        }),
      );
      const generatedStats = createHistoricalStats(
        league.teams,
        rosters,
        league.stats.currentSeason,
        league.seasonLength,
        getByeWeeks(league.byeWeeks),
        league.playoffTeams,
        gameDurationMultiplier(league.leagueRules),
      );
      const rowsWithStats = regenerate
        ? []
        : preparedRows.filter(
            (row) =>
              row.seasonStats !== undefined || row.gameStats !== undefined,
          );
      const replacedHistoryIds = new Set(
        rowsWithStats.map((row) => row.player.id),
      );
      const importedSeasonStats = rowsWithStats.flatMap(
        (row) => row.seasonStats ?? [],
      );
      const importedGameStats = rowsWithStats.flatMap(
        (row) => row.gameStats ?? [],
      );
      const importedSeasonKeys = importedSeasonStats.map(
        (record) => `${record.playerId}:${record.season}:${record.phase}`,
      );
      if (new Set(importedSeasonKeys).size !== importedSeasonKeys.length) {
        throw new Error(
          'Imported season statistics contain duplicate player-season records.',
        );
      }
      if (
        new Set(importedGameStats.map((record) => record.id)).size !==
        importedGameStats.length
      ) {
        throw new Error('Imported game statistics contain duplicate IDs.');
      }
      const stats: LeagueStats = {
        ...league.stats,
        playerSeasons: [
          ...generatedStats.playerSeasons.filter(
            (record) => !replacedHistoryIds.has(record.playerId),
          ),
          ...importedSeasonStats,
        ],
        playerGames: importedGameStats,
      };
      if (!isLeagueStats(stats)) {
        throw new Error('Imported statistics are not valid league data.');
      }
      setLeague((current) => ({
        ...current,
        rosters,
        stats,
        injuries: [],
        pendingTradeOffers: [],
      }));
      setNotice(
        regenerate
          ? 'Rosters imported; player ratings and career stats were regenerated.'
          : 'Rosters and player statistics imported.',
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'Could not import roster CSV.',
      );
    } finally {
      input.value = '';
    }
  }

  async function importTeamLogos(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (!requireOffseasonSettings()) return;
      if (!file.name.toLowerCase().endsWith('.zip')) {
        throw new Error('Upload a .zip file containing team logos.');
      }
      if (file.size > 25 * 1024 * 1024) {
        throw new Error('Logo ZIP files must be 25 MB or smaller.');
      }
      const archive = await JSZip.loadAsync(file);
      const files = Object.values(archive.files).filter(
        (entry) =>
          !entry.dir &&
          !entry.name.startsWith('__MACOSX/') &&
          !entry.name.split('/').pop()?.startsWith('.'),
      );
      if (!files.length || files.length > 100) {
        throw new Error('The logo ZIP must contain between 1 and 100 files.');
      }
      const teamsByShortName = new Map(
        league.teams.map((team) => [
          getTeamShortName(team).toUpperCase(),
          team,
        ]),
      );
      const logos = new Map<string, string>();
      let totalBytes = 0;
      for (const entry of files) {
        const zipData = (
          entry as JSZip.JSZipObject & {
            _data?: { uncompressedSize?: number };
          }
        )._data;
        if (
          typeof zipData?.uncompressedSize === 'number' &&
          zipData.uncompressedSize > 1_500_000
        ) {
          throw new Error(
            `${entry.name} exceeds the 1.5 MB uncompressed image limit.`,
          );
        }
        const basename = entry.name.split('/').pop() ?? '';
        const extension = basename.split('.').pop()?.toLowerCase() ?? '';
        const shortName = basename
          .slice(0, -(extension.length + 1))
          .toUpperCase();
        const team = teamsByShortName.get(shortName);
        if (!team) {
          throw new Error(
            `Logo filename "${basename}" must match a team short name (for example GB.png).`,
          );
        }
        if (!['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
          throw new Error(
            `Unsupported logo format for ${basename}. Use PNG, JPEG, or WebP.`,
          );
        }
        if (logos.has(team.id)) {
          throw new Error(`More than one logo was provided for ${shortName}.`);
        }
        const bytes = await entry.async('uint8array');
        if (bytes.length > 1_500_000) {
          throw new Error(`${basename} exceeds the 1.5 MB image limit.`);
        }
        totalBytes += bytes.length;
        if (totalBytes > 20 * 1024 * 1024) {
          throw new Error('Combined logo image data must be 20 MB or smaller.');
        }
        const isPng =
          extension === 'png' &&
          bytes.length >= 8 &&
          bytes[0] === 0x89 &&
          bytes[1] === 0x50 &&
          bytes[2] === 0x4e &&
          bytes[3] === 0x47;
        const isJpeg =
          (extension === 'jpg' || extension === 'jpeg') &&
          bytes.length >= 3 &&
          bytes[0] === 0xff &&
          bytes[1] === 0xd8 &&
          bytes[2] === 0xff;
        const isWebp =
          extension === 'webp' &&
          bytes.length >= 12 &&
          String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
          String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
        if (!isPng && !isJpeg && !isWebp) {
          throw new Error(
            `${basename} does not contain a valid matching image.`,
          );
        }
        const mime =
          extension === 'png' ? 'png' : extension === 'webp' ? 'webp' : 'jpeg';
        logos.set(team.id, `data:image/${mime};base64,${bytesToBase64(bytes)}`);
      }
      setLeague((current) => ({
        ...current,
        teams: current.teams.map((team) => ({
          ...team,
          ...(logos.has(team.id) ? { logoDataUrl: logos.get(team.id) } : {}),
        })),
      }));
      setNotice(
        `${logos.size} team logo${logos.size === 1 ? '' : 's'} imported.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'Could not import team logos.',
      );
    } finally {
      input.value = '';
    }
  }

  function toggleManagedTeam(teamId: string) {
    if (!requireOffseasonSettings()) return;
    if (
      league.managedTeamIds.includes(teamId) &&
      league.managedTeamIds.length === 1
    ) {
      setNotice('Select at least one team to manage.');
      return;
    }
    setLeague((current) => {
      const managedTeamIds = current.managedTeamIds.includes(teamId)
        ? current.managedTeamIds.filter((id) => id !== teamId)
        : [...current.managedTeamIds, teamId];
      return {
        ...current,
        managedTeamIds,
        selectedTeamId: managedTeamIds.includes(current.selectedTeamId)
          ? current.selectedTeamId
          : managedTeamIds[0],
      };
    });
  }

  function randomizeSchedule() {
    if (!requireOffseasonSettings()) return;
    try {
      const generated = generateSchedule(
        league.teams.map(mapTeamForSchedule),
        league.scheduleSettings,
        league.stats.currentSeason +
          (league.offseasonStage === 'schedule-review' ? 1 : 0),
      );
      setLeague((current) => ({
        ...current,
        schedule: generated.games,
        teamByeWeeks: generated.teamByeWeeks,
      }));
      setWeekFilter(league.scheduleSettings.startWeek);
      const primetimeGames = generated.games.filter(
        (game) => game.primetimeType,
      ).length;
      setNotice(
        `The schedule, bye weeks, and ${primetimeGames} primetime slots have been randomized.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not generate the schedule.',
      );
    }
  }

  function editScheduledGame(gameId: string, opponentId: string) {
    if (!requireOffseasonSettings()) return;
    const game = league.schedule.find((entry) => entry.id === gameId);
    if (!game) return;
    const selectedTeamIsHome = game.homeTeamId === league.selectedTeamId;
    if (opponentId === league.selectedTeamId) {
      setNotice('A team cannot play itself.');
      return;
    }
    const otherGame = league.schedule.find(
      (entry) =>
        entry.week === game.week &&
        entry.id !== game.id &&
        (entry.homeTeamId === opponentId || entry.awayTeamId === opponentId),
    );
    if (!otherGame) {
      setNotice(
        'Choose a team with a game this week so the schedule can swap both matchups.',
      );
      return;
    }
    const replacedOpponentId = selectedTeamIsHome
      ? game.awayTeamId
      : game.homeTeamId;
    const otherTeamIsHome = otherGame.homeTeamId === opponentId;
    setLeague((current) => ({
      ...current,
      schedule: current.schedule.map((entry) => {
        if (entry.id === gameId) {
          return selectedTeamIsHome
            ? { ...entry, awayTeamId: opponentId }
            : { ...entry, homeTeamId: opponentId };
        }
        if (entry.id === otherGame.id) {
          return otherTeamIsHome
            ? { ...entry, homeTeamId: replacedOpponentId }
            : { ...entry, awayTeamId: replacedOpponentId };
        }
        return entry;
      }),
    }));
  }

  function toggleHomeField(gameId: string) {
    if (!requireOffseasonSettings()) return;
    setLeague((current) => ({
      ...current,
      schedule: current.schedule.map((game) =>
        game.id === gameId
          ? {
              ...game,
              homeTeamId: game.awayTeamId,
              awayTeamId: game.homeTeamId,
            }
          : game,
      ),
    }));
  }

  function addPlayer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requireManagedTeam()) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const position = String(data.get('position') ?? 'WR');
    const age = Number(data.get('age'));
    const overall = Number(data.get('overall'));
    const salary = Number(data.get('salary'));
    const years = Number(data.get('years'));
    if (
      !name ||
      !Number.isFinite(age) ||
      !Number.isFinite(overall) ||
      !Number.isFinite(salary) ||
      !Number.isFinite(years)
    ) {
      setNotice('Enter valid details for every player field.');
      return;
    }

    const teamRoster = league.rosters[league.selectedTeamId] ?? [];
    const player: Player = ensurePlayerInjuryRating({
      id: `${league.selectedTeamId}-player-${league.stats.playerSeasons.length + 1}`,
      name,
      number: nextJerseyNumber(
        position,
        teamRoster.map((entry) => entry.number),
        teamRoster.length + league.stats.playerSeasons.length,
      ),
      position,
      age,
      salary,
      years,
      ...createPlayerRatings(
        position,
        overall,
        league.stats.playerSeasons.length + 79,
      ),
    });
    const playerTeam = league.teams.find(
      (team) => team.id === league.selectedTeamId,
    );
    if (!playerTeam) {
      setNotice('Select an active franchise before signing a player.');
      return;
    }
    const priorByeWeeks = byeWeeks.filter(
      (week) => week < league.currentWeek,
    ).length;
    const regularGames = Math.max(
      0,
      Math.min(league.currentWeek - 1 - priorByeWeeks, league.seasonLength),
    );
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [current.selectedTeamId]: assignDepthRoles([
          ...(current.rosters[current.selectedTeamId] ?? []),
          player,
        ]),
      },
      stats: addPlayerHistory(current.stats, player, playerTeam, regularGames),
    }));
    setAddingPlayer(false);
    setNotice(`${name} added to the active roster.`);
  }

  function signFreeAgent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSignFreeAgents || !selectedFreeAgent || !selectedTeam) {
      setNotice(
        'Free agency is only available to managed teams after the playoffs.',
      );
      return;
    }
    const data = new FormData(event.currentTarget);
    const years = Number(data.get('years'));
    const annualSalary = Number(data.get('annualSalary'));
    const signingBonus = Number(data.get('signingBonus'));
    const performanceBonus = Number(data.get('performanceBonus'));
    const styleValue = String(data.get('style'));
    const optionTypeValue = String(data.get('optionType'));
    const optionType: ContractOptionType =
      optionTypeValue === 'team' ||
      optionTypeValue === 'player' ||
      optionTypeValue === 'both'
        ? optionTypeValue
        : 'none';
    const style: ContractStyle =
      styleValue === 'front-loaded'
        ? 'front-loaded'
        : styleValue === 'back-loaded'
          ? 'back-loaded'
          : 'even';
    if (
      !Number.isInteger(years) ||
      years < 1 ||
      years > league.maxContractYears ||
      !Number.isFinite(annualSalary) ||
      annualSalary < 0 ||
      annualSalary > 100 ||
      !Number.isFinite(signingBonus) ||
      signingBonus < 0 ||
      signingBonus > 100 ||
      !Number.isFinite(performanceBonus) ||
      performanceBonus < 0 ||
      performanceBonus > 100 ||
      !['even', 'front-loaded', 'back-loaded'].includes(styleValue) ||
      !['none', 'team', 'player', 'both'].includes(optionTypeValue)
    ) {
      setNotice(
        `Enter valid offer details. Contracts may be 1-${league.maxContractYears} years.`,
      );
      return;
    }
    const salarySchedule = calculateSalarySchedule(annualSalary, years, style);
    const signingBonusCapHit = Number((signingBonus / years).toFixed(2));
    const firstYearCapHit = (salarySchedule[0] ?? 0) + signingBonusCapHit;
    if (firstYearCapHit > capSpace) {
      setNotice(
        `That offer exceeds ${selectedTeam.name}'s cap space by $${(firstYearCapHit - capSpace).toFixed(2)}M.`,
      );
      return;
    }
    const preferences =
      selectedFreeAgent.freeAgentPreferences ??
      createFreeAgentPreferences(
        selectedFreeAgent.id.length * 53 + league.stats.currentSeason,
      );
    const stats = selectedFreeAgentStats;
    const demand = freeAgentDemand(selectedFreeAgent, stats);
    const offer: ContractOffer = {
      years,
      annualSalary,
      signingBonus,
      performanceBonus,
      style,
      ...contractOptionYears(optionType),
    };
    const evaluation = evaluateFreeAgentOffer(
      demand,
      preferences,
      freeAgentTeamProfile(selectedTeam),
      offer,
    );
    if (!evaluation.accepted) {
      setNotice(
        `${selectedFreeAgent.name} declined. Their estimated minimum is $${evaluation.requiredAnnualSalary.toFixed(2)}M per year before bonuses.`,
      );
      return;
    }
    const teamRoster = league.rosters[selectedTeam.id] ?? [];
    const signedPlayer: Player = {
      ...selectedFreeAgent,
      number: nextJerseyNumber(
        selectedFreeAgent.position,
        teamRoster.map((player) => player.number),
        teamRoster.length + league.stats.playerSeasons.length,
      ),
      salary: salarySchedule[0] ?? annualSalary,
      years,
      salarySchedule,
      signingBonus,
      signingBonusCapHit,
      signingBonusCapSchedule: Array.from(
        { length: years },
        () => signingBonusCapHit,
      ),
      contractStyle: style,
      performanceBonus,
      performanceBonusEarned: 0,
      ...contractOptionYears(optionType),
      teamOptionSalary:
        optionType === 'team' || optionType === 'both'
          ? annualSalary
          : undefined,
      playerOptionSalary:
        optionType === 'player' || optionType === 'both'
          ? annualSalary
          : undefined,
      freeAgentPreferences: preferences,
    };
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [selectedTeam.id]: assignDepthRoles([
          ...(current.rosters[selectedTeam.id] ?? []),
          signedPlayer,
        ]),
      },
      freeAgents: current.freeAgents.filter(
        (player) => player.id !== selectedFreeAgent.id,
      ),
    }));
    setNotice(
      `${selectedFreeAgent.name} signed with the ${selectedTeam.name} for ${years} years.`,
    );
  }

  function reSignPlayer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (league.offseasonStage !== 're-sign') {
      setNotice('The re-signing period is closed.');
      return;
    }
    const data = new FormData(event.currentTarget);
    const teamId = String(data.get('teamId') ?? '');
    const playerId = String(data.get('playerId') ?? '');
    const candidate = (league.pendingReSignings ?? []).find(
      (entry) => entry.teamId === teamId && entry.player.id === playerId,
    );
    const team = league.teams.find((entry) => entry.id === teamId);
    if (!candidate || !team || !league.managedTeamIds.includes(teamId)) {
      setNotice('That player is no longer available to re-sign.');
      return;
    }
    const years = Number(data.get('years'));
    const annualSalary = Number(data.get('annualSalary'));
    const optionTypeValue = String(data.get('optionType'));
    const optionType: ContractOptionType =
      optionTypeValue === 'team' ||
      optionTypeValue === 'player' ||
      optionTypeValue === 'both'
        ? optionTypeValue
        : 'none';
    if (
      !Number.isInteger(years) ||
      years < 1 ||
      years > league.maxContractYears ||
      !Number.isFinite(annualSalary) ||
      annualSalary <= 0 ||
      annualSalary > 100 ||
      !['none', 'team', 'player', 'both'].includes(optionTypeValue)
    ) {
      setNotice(
        `Enter valid re-signing terms. Contracts may be 1-${league.maxContractYears} years.`,
      );
      return;
    }
    const teamRoster = league.rosters[teamId] ?? [];
    const teamCapUsed = teamRoster.reduce(
      (total, player) => total + playerCapHit(player),
      0,
    );
    const salarySchedule = Array.from({ length: years }, () => annualSalary);
    if ((salarySchedule[0] ?? 0) > league.salaryCap - teamCapUsed) {
      setNotice(`${team.name} does not have enough cap space for that offer.`);
      return;
    }
    const playerStats = league.stats.playerSeasons
      .filter((entry) => entry.playerId === candidate.player.id)
      .sort((first, second) => second.season - first.season)
      .slice(0, 3)
      .map((entry) => entry.stats);
    const preferences =
      candidate.player.freeAgentPreferences ??
      createFreeAgentPreferences(
        candidate.player.id.length * 53 + league.stats.currentSeason,
      );
    const offer: ContractOffer = {
      years,
      annualSalary,
      signingBonus: 0,
      performanceBonus: 0,
      style: 'even',
      ...contractOptionYears(optionType),
    };
    const evaluation = evaluateFreeAgentOffer(
      freeAgentDemand(candidate.player, playerStats),
      preferences,
      freeAgentTeamProfile(team),
      offer,
    );
    if (!evaluation.accepted) {
      setNotice(
        `${candidate.player.name} declined. Their estimated minimum is $${evaluation.requiredAnnualSalary.toFixed(2)}M per year.`,
      );
      return;
    }
    const signedPlayer: Player = {
      ...candidate.player,
      number: nextJerseyNumber(
        candidate.player.position,
        teamRoster.map((player) => player.number),
        teamRoster.length + league.stats.playerSeasons.length,
      ),
      salary: annualSalary,
      years,
      salarySchedule,
      signingBonus: undefined,
      signingBonusCapHit: undefined,
      signingBonusCapSchedule: undefined,
      performanceBonus: undefined,
      performanceBonusEarned: 0,
      ...contractOptionYears(optionType),
      teamOptionSalary:
        optionType === 'team' || optionType === 'both'
          ? annualSalary
          : undefined,
      playerOptionSalary:
        optionType === 'player' || optionType === 'both'
          ? annualSalary
          : undefined,
      freeAgentPreferences: preferences,
    };
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [teamId]: assignDepthRoles([
          ...(current.rosters[teamId] ?? []),
          signedPlayer,
        ]),
      },
      pendingReSignings: (current.pendingReSignings ?? []).filter(
        (entry) => entry.player.id !== playerId,
      ),
    }));
    setNotice(`${candidate.player.name} re-signed with the ${team.name}.`);
  }

  function declineReSignCandidate(teamId: string, playerId: string) {
    const candidate = (league.pendingReSignings ?? []).find(
      (entry) => entry.teamId === teamId && entry.player.id === playerId,
    );
    if (!candidate) return;
    setLeague((current) => ({
      ...current,
      freeAgents: [...current.freeAgents, clearContractTerms(candidate.player)],
      pendingReSignings: (current.pendingReSignings ?? []).filter(
        (entry) => entry.player.id !== playerId,
      ),
    }));
    setNotice(`${candidate.player.name} was released to free agency.`);
  }

  function decideContractOption(
    teamId: string,
    playerId: string,
    accept: boolean,
  ) {
    const decision = (league.pendingContractOptions ?? []).find(
      (entry) => entry.teamId === teamId && entry.player.id === playerId,
    );
    if (!decision) return;
    const player = decision.player;
    if (!accept) {
      setLeague((current) => ({
        ...current,
        freeAgents: [...current.freeAgents, clearContractTerms(player)],
        pendingContractOptions: (current.pendingContractOptions ?? []).filter(
          (entry) => entry.player.id !== playerId,
        ),
      }));
      setNotice(`${player.name}'s option was declined.`);
      return;
    }
    const annualSalary = Math.max(
      (player.teamOptionYears ?? 0) > 0
        ? (player.teamOptionSalary ?? player.salary)
        : 0,
      (player.playerOptionYears ?? 0) > 0
        ? (player.playerOptionSalary ?? player.salary)
        : 0,
    );
    const teamRoster = league.rosters[teamId] ?? [];
    const teamCapUsed = teamRoster.reduce(
      (total, entry) => total + playerCapHit(entry),
      0,
    );
    if (annualSalary > league.salaryCap - teamCapUsed) {
      setNotice(
        `The option would put ${player.name}'s team over the salary cap.`,
      );
      return;
    }
    const extendedPlayer: Player = {
      ...player,
      years: 1,
      salary: annualSalary,
      salarySchedule: [annualSalary],
      signingBonus: undefined,
      signingBonusCapHit: undefined,
      signingBonusCapSchedule: undefined,
      teamOptionYears: undefined,
      playerOptionYears: undefined,
      teamOptionSalary: undefined,
      playerOptionSalary: undefined,
    };
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [teamId]: assignDepthRoles([
          ...(current.rosters[teamId] ?? []),
          extendedPlayer,
        ]),
      },
      pendingContractOptions: (current.pendingContractOptions ?? []).filter(
        (entry) => entry.player.id !== playerId,
      ),
    }));
    setNotice(`${player.name}'s option was accepted for one year.`);
  }

  function extendPlayerContract(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requireManagedTeam()) return;
    const data = new FormData(event.currentTarget);
    const playerId = String(data.get('playerId') ?? '');
    const player = roster.find((entry) => entry.id === playerId);
    if (!player || player.years <= 0) {
      setNotice('Choose a player whose contract is still active.');
      return;
    }
    const extensionYears = Number(data.get('years'));
    const annualSalary = Number(data.get('annualSalary'));
    const signingBonus = Number(data.get('signingBonus'));
    const performanceBonus = Number(data.get('performanceBonus'));
    const styleValue = String(data.get('style'));
    const optionTypeValue = String(data.get('optionType'));
    const optionType: ContractOptionType =
      optionTypeValue === 'team' ||
      optionTypeValue === 'player' ||
      optionTypeValue === 'both'
        ? optionTypeValue
        : 'none';
    const style: ContractStyle =
      styleValue === 'front-loaded'
        ? 'front-loaded'
        : styleValue === 'back-loaded'
          ? 'back-loaded'
          : 'even';
    if (
      !Number.isInteger(extensionYears) ||
      extensionYears < 1 ||
      extensionYears > league.maxContractYears ||
      !Number.isFinite(annualSalary) ||
      annualSalary < 0 ||
      annualSalary > 100 ||
      !Number.isFinite(signingBonus) ||
      signingBonus < 0 ||
      signingBonus > 100 ||
      !Number.isFinite(performanceBonus) ||
      performanceBonus < 0 ||
      performanceBonus > 100 ||
      !['even', 'front-loaded', 'back-loaded'].includes(styleValue) ||
      !['none', 'team', 'player', 'both'].includes(optionTypeValue)
    ) {
      setNotice(
        `Enter valid extension terms. Extensions may be 1-${league.maxContractYears} years.`,
      );
      return;
    }
    const currentSalarySchedule = player.salarySchedule?.length
      ? player.salarySchedule
      : Array.from({ length: player.years }, () => player.salary);
    const currentBonusSchedule = player.signingBonusCapSchedule?.length
      ? player.signingBonusCapSchedule
      : Array.from(
          { length: player.years },
          () => player.signingBonusCapHit ?? 0,
        );
    const extensionSalarySchedule = calculateSalarySchedule(
      annualSalary,
      extensionYears,
      style,
    );
    const extensionBonusCapHit = Number(
      (signingBonus / (player.years + extensionYears)).toFixed(2),
    );
    const proposedCurrentCapHit = playerCapHit(player) + extensionBonusCapHit;
    if (
      capUsed - playerCapHit(player) + proposedCurrentCapHit >
      league.salaryCap
    ) {
      setNotice('That extension would exceed the team salary cap.');
      return;
    }
    const extended: Player = {
      ...player,
      years: player.years + extensionYears,
      salarySchedule: [...currentSalarySchedule, ...extensionSalarySchedule],
      signingBonus: (player.signingBonus ?? 0) + signingBonus,
      signingBonusCapSchedule: [
        ...currentBonusSchedule.map((amount) =>
          Number((amount + extensionBonusCapHit).toFixed(2)),
        ),
        ...Array.from({ length: extensionYears }, () => extensionBonusCapHit),
      ],
      signingBonusCapHit: (currentBonusSchedule[0] ?? 0) + extensionBonusCapHit,
      contractStyle: style,
      performanceBonus: (player.performanceBonus ?? 0) + performanceBonus,
      performanceBonusEarned: player.performanceBonusEarned ?? 0,
      teamOptionYears: Math.min(
        1,
        (player.teamOptionYears ?? 0) +
          contractOptionYears(optionType).teamOptionYears,
      ),
      playerOptionYears: Math.min(
        1,
        (player.playerOptionYears ?? 0) +
          contractOptionYears(optionType).playerOptionYears,
      ),
      teamOptionSalary:
        optionType === 'team' || optionType === 'both'
          ? annualSalary
          : player.teamOptionSalary,
      playerOptionSalary:
        optionType === 'player' || optionType === 'both'
          ? annualSalary
          : player.playerOptionSalary,
    };
    extended.salary = extended.salarySchedule?.[0] ?? player.salary;
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [current.selectedTeamId]: assignDepthRoles(
          (current.rosters[current.selectedTeamId] ?? []).map((entry) =>
            entry.id === player.id ? extended : entry,
          ),
        ),
      },
    }));
    setNotice(
      `${player.name}'s contract was extended by ${extensionYears} years.`,
    );
    event.currentTarget.reset();
  }

  function cutPlayer(player: Player) {
    if (!requireManagedTeam()) return;
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [current.selectedTeamId]: assignDepthRoles(
          (current.rosters[current.selectedTeamId] ?? []).filter(
            (entry) => entry.id !== player.id,
          ),
        ),
      },
      freeAgents: [...current.freeAgents, clearContractTerms(player)],
    }));
    setNotice(`${player.name} removed from the roster.`);
  }

  function addTeam() {
    if (!requireOffseasonSettings()) return;
    let teamIndex = league.teams.length + 1;
    while (league.teams.some((team) => team.id === `team-${teamIndex}`)) {
      teamIndex += 1;
    }
    let shortNameIndex = teamIndex;
    while (
      league.teams.some(
        (team) => getTeamShortName(team) === `T${shortNameIndex}`,
      )
    ) {
      shortNameIndex += 1;
    }
    const id = `team-${teamIndex}`;
    const defaultConference = conferenceNames.includes('NFC')
      ? 'NFC'
      : (conferenceNames[0] ?? 'NFC');
    const defaultDivision =
      listDivisionNames(
        league.teams,
        defaultConference,
        league.divisionsByConference,
      ).find((division) => division === 'West') ??
      listDivisionNames(
        league.teams,
        defaultConference,
        league.divisionsByConference,
      )[0] ??
      'West';
    const team: Team = {
      id,
      shortName: `T${shortNameIndex}`,
      name: 'New Franchise',
      locationName: 'New',
      colors: { primary: '#426d4e', secondary: '#e6efe7' },
      conference: defaultConference,
      division: defaultDivision,
      wins: 0,
      losses: 0,
      ties: 0,
      headCoachName: 'Jordan Ellis',
    };
    const roster = fillRosterToMinimum(
      id,
      league.stats.currentSeason,
      league.stats.currentSeason === 2026 &&
        league.useGeneratedCurrentSeasonPlayers
        ? createCurrentSeasonGeneratedRoster(
            id,
            teamIndex * 13_007 + league.stats.currentSeason,
          )
        : createRoster(id),
      league.leagueRules.minimumRosterSize,
    );
    const teams = [...league.teams, team];
    let schedule: ScheduledGame[] = [];
    let teamByeWeeks: Record<string, number[]> = {};
    if (teams.length % 2 === 0) {
      try {
        const generatedSchedule = generateSchedule(
          teams.map(mapTeamForSchedule),
          league.scheduleSettings,
          league.stats.currentSeason,
        );
        schedule = generatedSchedule.games;
        teamByeWeeks = generatedSchedule.teamByeWeeks;
      } catch (error) {
        setNotice(
          error instanceof Error
            ? error.message
            : 'Could not generate the schedule.',
        );
        return;
      }
    }
    const rosters = { ...league.rosters, [id]: roster };
    const generated = createHistoricalStats(
      teams,
      rosters,
      league.stats.currentSeason,
      league.seasonLength,
      getByeWeeks(league.byeWeeks),
      league.playoffTeams,
      gameDurationMultiplier(league.leagueRules),
    );
    setLeague((current) => ({
      ...current,
      teams,
      ...createAlignmentMetadata(
        teams,
        current.conferenceNames,
        current.divisionsByConference,
      ),
      rosters,
      draftPicks: createLeagueDraftPicks(
        teams,
        current.stats.currentSeason + 1,
        current.leagueRules,
      ),
      pendingTradeOffers: [],
      schedule,
      teamByeWeeks,
      stats: mergeFranchiseHistory(current.stats, generated, id),
    }));
    setNotice(
      teams.length % 2 !== 0
        ? 'Franchise added. This league needs an even number of teams; add or remove one more franchise before scheduling games.'
        : 'Franchise added and the league schedule regenerated.',
    );
  }

  function removeTeam(team: Team) {
    if (!requireOffseasonSettings()) return;
    if (league.teams.length <= 2) {
      setNotice('A league needs at least two teams.');
      return;
    }
    const remainingTeams = league.teams.filter((entry) => entry.id !== team.id);
    const rosters = { ...league.rosters };
    delete rosters[team.id];
    let schedule: ScheduledGame[] = [];
    let teamByeWeeks: Record<string, number[]> = {};
    if (remainingTeams.length % 2 === 0) {
      try {
        const generated = generateSchedule(
          remainingTeams.map(mapTeamForSchedule),
          league.scheduleSettings,
          league.stats.currentSeason,
        );
        schedule = generated.games;
        teamByeWeeks = generated.teamByeWeeks;
      } catch (error) {
        setNotice(
          error instanceof Error
            ? error.message
            : 'Could not generate the schedule.',
        );
        return;
      }
    }
    const remainingManagedTeamIds = league.managedTeamIds.filter(
      (teamId) => teamId !== team.id,
    );
    if (remainingManagedTeamIds.length === 0)
      remainingManagedTeamIds.push(remainingTeams[0].id);
    setLeague((current) => ({
      ...current,
      teams: remainingTeams,
      ...createAlignmentMetadata(
        remainingTeams,
        current.conferenceNames,
        current.divisionsByConference,
      ),
      managedTeamIds: remainingManagedTeamIds,
      rosters,
      draftPicks: createLeagueDraftPicks(
        remainingTeams,
        current.stats.currentSeason + 1,
        current.leagueRules,
      ),
      pendingTradeOffers: current.pendingTradeOffers.filter(
        (offer) => offer.fromTeamId !== team.id && offer.toTeamId !== team.id,
      ),
      schedule,
      teamByeWeeks,
      results: current.results.filter(
        (result) =>
          result.homeTeamId !== team.id && result.awayTeamId !== team.id,
      ),
      selectedTeamId:
        current.selectedTeamId === team.id
          ? remainingManagedTeamIds[0]
          : current.selectedTeamId,
      playoffTeams: Math.min(current.playoffTeams, remainingTeams.length),
    }));
    setNotice(
      remainingTeams.length % 2 !== 0
        ? `${team.name} removed. This league needs an even number of teams; add or remove one more franchise before scheduling games.`
        : `${team.name} removed from the league.`,
    );
  }

  function startLeagueSave() {
    if (league.saveStarted) {
      setNotice('This league save has already started.');
      return;
    }
    if (league.managedTeamIds.length === 0) {
      setNotice('Select at least one team to manage before starting the save.');
      return;
    }
    if (league.teams.length % 2 !== 0) {
      setNotice(
        'The league needs an even number of teams before the season can start.',
      );
      return;
    }
    setLeague((current) => ({
      ...current,
      saveStarted: true,
      offseasonStage: 'regular-season',
    }));
    setView('overview');
    setNotice(
      'League save started. Team and league controls are locked until the offseason after playoffs.',
    );
  }

  function chooseNewSaveSlot(slotIndex: number) {
    if (saveSlots[slotIndex]) return;
    setSelectedNewSlot(slotIndex);
    setSaveNameDraft('');
    setGameScreen('mode-select');
  }

  function beginNewGame(mode: GameSaveMode) {
    if (selectedNewSlot === null || saveSlots[selectedNewSlot]) return;
    const freshLeague = createInitialLeague(mode === 'franchise');
    if (mode === 'fantasy') {
      const injuryRiskByRating: Record<
        NonNullable<Player['injuryRating']>,
        number
      > = {
        'injury-proof': 0,
        'injury-resistant': 0.1,
        normal: 0.2,
        low: 0.25,
        medium: 0.35,
        high: 0.5,
        extreme: 0.65,
      };
      const realTeams = freshLeague.teams.map((team) => ({
        ...team,
        shortName: getTeamShortName(team),
      }));
      const fantasyPlayers: FantasyPlayer[] = freshLeague.teams.flatMap(
        (team) =>
          (freshLeague.rosters[team.id] ?? []).map((player) => ({
            id: player.id,
            name: player.name,
            position: player.position,
            overall: player.overall,
            age: player.age,
            teamId: team.id,
            teamName: team.name,
            depthRole: player.depthRole,
            depthChartOrder: player.depthChartOrder,
            attributes: player.attributes,
            injuryRisk: player.injuryRating
              ? injuryRiskByRating[player.injuryRating]
              : 0.2,
            isRookie:
              player.yearsExp === 0 ||
              player.draftYear === freshLeague.stats.currentSeason,
          })),
      );
      setFantasySave(
        createFantasySave(
          realTeams,
          fantasyPlayers,
          freshLeague.stats.currentSeason,
        ),
      );
    }
    setLeague(freshLeague);
    setView('league');
    setLeagueSetupTab('league');
    setWeekFilter(freshLeague.scheduleSettings.startWeek);
    setActiveSlot(selectedNewSlot);
    setActiveSaveMode(mode);
    setSaveNameDraft(
      saveNameDraft.trim() ||
        `${mode === 'franchise' ? 'Franchise' : 'Fantasy'} Save ${selectedNewSlot + 1}`,
    );
    setGameScreen(mode === 'franchise' ? 'franchise' : 'fantasy');
    setNotice(
      mode === 'franchise'
        ? 'New franchise setup is ready.'
        : 'Fantasy league setup is ready.',
    );
    setTradePartnerId('');
    setDraftQuery('');
    setDraftPositionFilter('All positions');
    setSelectedDraftProspectId('');
    clearTradeDraft();
  }

  function continueSavedGame(slotIndex: number) {
    const slot = saveSlots[slotIndex];
    if (!slot) return;
    if (slot.mode === 'franchise') {
      if (!isLeague(slot.data)) {
        setNotice(
          `Save slot ${slotIndex + 1} contains invalid franchise data.`,
        );
        return;
      }
      const restoredLeague = isCompleteLeague(slot.data) ? slot.data : league;
      setActiveSlot(slotIndex);
      setActiveSaveMode(slot.mode);
      setSaveNameDraft(slot.name);
      setLeague(restoredLeague);
      setView(
        restoredLeague.saveStarted
          ? restoredLeague.offseasonStage === 'schedule-review'
            ? 'schedule-review'
            : restoredLeague.offseasonStage === 'preseason'
              ? 'preseason'
              : 'overview'
          : 'league',
      );
      setWeekFilter(restoredLeague.scheduleSettings.startWeek);
      setGameScreen('franchise');
      return;
    }
    let fantasySave: FantasySave;
    try {
      fantasySave = normalizeFantasySave(slot.data);
    } catch (error) {
      setNotice(
        `Save slot ${slotIndex + 1} contains invalid fantasy data: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      return;
    }
    setActiveSlot(slotIndex);
    setActiveSaveMode(slot.mode);
    setSaveNameDraft(slot.name);
    setFantasySave(fantasySave);
    setGameScreen('fantasy');
  }

  function deleteSavedGame(slotIndex: number) {
    if (
      !window.confirm(
        `Delete save slot ${slotIndex + 1}? This cannot be undone.`,
      )
    ) {
      return;
    }
    void deleteSaveSlot(slotIndex)
      .then(() => {
        setSaveSlots((current) =>
          current.map((slot, index) => (index === slotIndex ? null : slot)),
        );
        setNotice(`Save slot ${slotIndex + 1} was deleted.`);
      })
      .catch((error: unknown) => {
        console.error('Could not delete the save slot.', error);
        setNotice(
          error instanceof Error
            ? `Could not delete save slot: ${error.message}`
            : 'Could not delete save slot.',
        );
      });
  }

  async function startNewSave() {
    if (activeSlot !== null) {
      const data =
        activeSaveMode === 'franchise' ? league : (fantasySave ?? undefined);
      if (data !== undefined) {
        const record: StoredSaveSlot = {
          version: 1,
          mode: activeSaveMode,
          name:
            saveNameDraft.trim() ||
            `${activeSaveMode === 'franchise' ? 'Franchise' : 'Fantasy'} Save ${activeSlot + 1}`,
          savedAt: new Date().toISOString(),
          data,
        };
        try {
          await writeSaveSlot(activeSlot, record);
          setSaveSlots((current) =>
            current.map((slot, index) =>
              index === activeSlot ? record : slot,
            ),
          );
        } catch (error) {
          console.error(
            'Could not save before returning to the main menu.',
            error,
          );
          setNotice(
            error instanceof Error
              ? `Could not save changes: ${error.message}`
              : 'Could not save changes before returning to the main menu.',
          );
          return;
        }
      }
    }
    setActiveSlot(null);
    setSelectedNewSlot(null);
    setGameScreen('main-menu');
    setNotice('');
  }

  function advanceWeek(): boolean {
    if (!league.saveStarted) {
      setNotice('Start the league save before simulating games.');
      return false;
    }
    if (!requireManagedTeam()) return false;
    if (league.currentWeek > lastScheduleWeek) {
      setNotice(
        'The regular season is complete. Start a new season to keep playing.',
      );
      return false;
    }
    const managedTeamIds = league.managedTeamIds;
    const gamesToSimulate = league.schedule.filter(
      (game) => game.week === league.currentWeek,
    );
    if (gamesToSimulate.length === 0) {
      const advancedLeague = {
        ...league,
        currentWeek: league.currentWeek + 1,
        scoutingWeek: league.scoutingWeek + 1,
        injuries: recoverDueInjuries(
          league.injuries,
          league.stats.currentSeason,
          league.currentWeek,
        ),
        draftClass: advanceDraftWeek(
          league.draftClass,
          league.seasonLength,
          league.teams,
          league.rosters,
          league.draftPicks,
        ),
      };
      const extensions = maybeExtendCpuContracts(advancedLeague);
      const activity = runCpuTradeMarket(
        extensions.league,
        Math.random,
        league.currentWeek,
      );
      const newOffer = activity.league.pendingTradeOffers.find(
        (offer) =>
          !league.pendingTradeOffers.some(
            (existing) => existing.id === offer.id,
          ),
      );
      if (newOffer) setTradeToastOfferId(newOffer.id);
      setLeague(activity.league);
      setNotice(
        activity.message ??
          extensions.message ??
          `All teams are on a bye in week ${league.currentWeek}. Advancing to week ${league.currentWeek + 1}.`,
      );
      return true;
    }
    let updatedTeams = league.teams;
    let updatedStats = league.stats;
    let updatedInjuries = recoverDueInjuries(
      league.injuries,
      league.stats.currentSeason,
      league.currentWeek,
    );
    const results: GameResult[] = [];
    for (const game of gamesToSimulate) {
      const homeTeam = updatedTeams.find((team) => team.id === game.homeTeamId);
      const awayTeam = updatedTeams.find((team) => team.id === game.awayTeamId);
      if (!homeTeam || !awayTeam) {
        setNotice(
          'A scheduled matchup references a team that is no longer active.',
        );
        return false;
      }
      const homeRoster = gameEligibleRoster(
        league.rosters[game.homeTeamId] ?? [],
        updatedInjuries,
        league.stats.currentSeason,
      );
      const awayRoster = gameEligibleRoster(
        league.rosters[game.awayTeamId] ?? [],
        updatedInjuries,
        league.stats.currentSeason,
      );
      const {
        homeScore,
        awayScore,
        overtime,
        homeQuarterScores,
        awayQuarterScores,
      } = simulateGameScore(
        {
          id: homeTeam.id,
          roster: homeRoster,
          wins: homeTeam.wins,
          losses: homeTeam.losses,
          ties: homeTeam.ties,
        },
        {
          id: awayTeam.id,
          roster: awayRoster,
          wins: awayTeam.wins,
          losses: awayTeam.losses,
          ties: awayTeam.ties,
        },
        league.stats.currentSeason,
        league.currentWeek,
        gameDurationMultiplier(league.leagueRules),
      );
      const result: GameResult = {
        week: league.currentWeek,
        homeTeamId: game.homeTeamId,
        awayTeamId: game.awayTeamId,
        homeScore,
        awayScore,
        homeQuarterScores,
        awayQuarterScores,
        season: league.stats.currentSeason,
        phase: 'regular',
        overtime,
      };
      results.push(result);
      const isTie = homeScore === awayScore;
      updatedTeams = updatedTeams.map((team) => {
        if (team.id !== game.homeTeamId && team.id !== game.awayTeamId)
          return team;
        if (isTie) return { ...team, ties: team.ties + 1 };
        const won =
          team.id === game.homeTeamId
            ? homeScore > awayScore
            : awayScore > homeScore;
        return won
          ? { ...team, wins: team.wins + 1 }
          : { ...team, losses: team.losses + 1 };
      });
      updatedStats = recordGameStats(updatedStats, {
        homeTeam,
        awayTeam,
        homeRoster,
        awayRoster,
        season: league.stats.currentSeason,
        week: league.currentWeek,
        phase: 'regular',
        homeScore,
        awayScore,
        gameDurationMultiplier: gameDurationMultiplier(league.leagueRules),
      });
    }
    const participants: InjuryParticipant[] = [
      ...new Set(
        gamesToSimulate.flatMap((game) => [game.homeTeamId, game.awayTeamId]),
      ),
    ].flatMap((teamId) =>
      (league.rosters[teamId] ?? []).map((player) => ({
        id: player.id,
        name: player.name,
        position: player.position,
        teamId,
        injuryRating: player.injuryRating,
      })),
    );
    updatedInjuries = simulateWeekInjuries(
      updatedInjuries,
      participants,
      league.stats.currentSeason,
      league.currentWeek,
      lastScheduleWeek + league.playoffWeeks,
      league.leagueRules.injuryReserveMinimumWeeks,
    );
    const updatedPicks = reorderDraftPicks(
      league.draftPicks,
      updatedTeams,
      league.leagueRules.snakeDraft,
    );
    const updatedRosters = updateCurrentSeasonForm(
      updateEarnedPerformanceBonuses(
        league.rosters,
        updatedStats,
        league.stats.currentSeason,
      ),
      updatedStats,
      league.stats.currentSeason,
    );
    const advancedLeague = {
      ...league,
      currentWeek: league.currentWeek + 1,
      scoutingWeek: league.scoutingWeek + 1,
      results: [
        ...league.results.filter(
          (entry) =>
            !results.some(
              (result) =>
                entry.season === result.season &&
                entry.week === result.week &&
                entry.phase === result.phase &&
                entry.homeTeamId === result.homeTeamId,
            ),
        ),
        ...results,
      ],
      teams: updatedTeams,
      draftPicks: updatedPicks,
      stats: updatedStats,
      rosters: updatedRosters,
      injuries: updatedInjuries,
      draftClass: advanceDraftWeek(
        league.draftClass,
        league.seasonLength,
        updatedTeams,
        updatedRosters,
        updatedPicks,
      ),
    };
    const extensions = maybeExtendCpuContracts(advancedLeague);
    const activity = runCpuTradeMarket(
      extensions.league,
      Math.random,
      league.currentWeek,
    );
    const newOffer = activity.league.pendingTradeOffers.find(
      (offer) =>
        !league.pendingTradeOffers.some((existing) => existing.id === offer.id),
    );
    if (newOffer) setTradeToastOfferId(newOffer.id);
    setLeague(activity.league);
    const managedResults = results
      .filter(
        (result) =>
          managedTeamIds.includes(result.homeTeamId) ||
          managedTeamIds.includes(result.awayTeamId),
      )
      .map((result) => {
        const home =
          updatedTeams.find((team) => team.id === result.homeTeamId)?.name ??
          'Home';
        const away =
          updatedTeams.find((team) => team.id === result.awayTeamId)?.name ??
          'Away';
        return `${home} ${result.homeScore}–${result.awayScore} ${away}${result.overtime ? ' (OT)' : ''}`;
      })
      .join('; ');
    setNotice(
      activity.message
        ? `${managedResults}. ${activity.message}`
        : extensions.message
          ? `${managedResults}. ${extensions.message}`
          : `${managedResults || `Week ${league.currentWeek} complete`}. Week advanced.`,
    );
    return true;
  }

  function prepareNextSeasonSchedule() {
    if (!playoffsComplete) {
      setNotice(
        'Complete the playoff bracket before starting the next season.',
      );
      setView('playoffs');
      return;
    }
    if (league.offseasonStage === 're-sign') {
      setNotice('Complete the re-signing period before free agency opens.');
      setView('free-agency');
      return;
    }
    if (league.offseasonStage === 'free-agency') {
      setNotice('Close free agency before the annual draft can begin.');
      setView('free-agency');
      return;
    }
    if (league.offseasonStage === 'rookie-signing') {
      setNotice('Finish rookie signing before reviewing player progression.');
      setView('rookie-signing');
      return;
    }
    if (
      league.offseasonStage !== 'draft' &&
      league.offseasonStage !== 'progression'
    ) {
      setNotice('Complete free agency before starting the annual draft.');
      setView('free-agency');
      return;
    }
    if (
      league.offseasonStage === 'draft' &&
      league.draftClass.status !== 'complete'
    ) {
      if (league.currentWeek <= lastScheduleWeek) {
        setNotice(
          'Finish the regular season before starting the annual draft.',
        );
        setView('draft');
        return;
      }
      if (league.draftClass.weeksSimulated < league.seasonLength) {
        setNotice(
          'Complete the college season before starting the annual draft.',
        );
        setView('draft');
        return;
      }
      setLeague((current) => ({
        ...current,
        draftClass: { ...current.draftClass, status: 'drafting' },
      }));
      setView('draft');
      setNotice(
        `${league.draftClass.year} Football Draft is ready. Make your selections before starting the next season.`,
      );
      return;
    }
    try {
      const nextSeason = league.stats.currentSeason + 1;
      const finishedTeams = rankTeamsWithinDivisions(league.teams);
      const generated = generateSchedule(
        finishedTeams.map(mapTeamForSchedule),
        league.scheduleSettings,
        nextSeason,
      );
      setLeague((current) => ({
        ...current,
        offseasonStage: 'schedule-review',
        schedule: generated.games,
        teamByeWeeks: generated.teamByeWeeks,
        preseasonSchedule: [],
        preseasonWeek: 1,
        preseasonResults: [],
        preseasonChanges: [],
      }));
      setView('schedule-review');
      setNotice(`Review the ${nextSeason} schedule before preseason begins.`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not prepare the next season schedule.',
      );
    }
  }

  function startPreseason() {
    if (league.offseasonStage !== 'schedule-review') {
      setNotice('Review the next season schedule before starting preseason.');
      setView('schedule-review');
      return;
    }
    if (!league.schedule.length) {
      setNotice('Generate a regular-season schedule before continuing.');
      setView('schedule-review');
      return;
    }
    if (league.scheduleSettings.preseasonWeeks === 0) {
      startRegularSeason();
      return;
    }
    try {
      const generated = generatePreseasonSchedule(
        league.teams.map(mapTeamForSchedule),
        league.scheduleSettings.preseasonWeeks,
        league.stats.currentSeason + 1,
      );
      setLeague((current) => ({
        ...current,
        offseasonStage: 'preseason',
        preseasonSchedule: generated,
        preseasonWeek: 1,
        preseasonResults: [],
        preseasonChanges: [],
      }));
      setView('preseason');
      setNotice('The next season schedule is approved. Preseason is underway.');
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not generate the preseason schedule.',
      );
    }
  }

  function startRegularSeason() {
    if (
      league.offseasonStage !== 'preseason' &&
      league.offseasonStage !== 'schedule-review'
    ) {
      setNotice('Complete the schedule review and preseason first.');
      return;
    }
    if (
      league.offseasonStage === 'preseason' &&
      league.preseasonWeek <= league.scheduleSettings.preseasonWeeks
    ) {
      setNotice('Simulate every preseason week before starting the season.');
      setView('preseason');
      return;
    }
    if (!league.schedule.length) {
      setNotice(
        'Generate a regular-season schedule before starting the season.',
      );
      setView('schedule-review');
      return;
    }

    const nextSeason = league.stats.currentSeason + 1;
    const finishedTeams = rankTeamsWithinDivisions(league.teams);
    setLeague((current) => ({
      ...current,
      currentWeek: current.scheduleSettings.startWeek,
      offseasonStage: 'regular-season',
      results: [],
      teams: finishedTeams.map((team) => ({
        ...team,
        wins: 0,
        losses: 0,
        ties: 0,
      })),
      rosters: Object.fromEntries(
        Object.entries(current.rosters).map(([teamId, roster]) => [
          teamId,
          roster.map((player) => ({
            ...player,
            performanceBonusEarned: 0,
            rookieCapExempt: false,
          })),
        ]),
      ),
      draftPicks: createLeagueDraftPicks(
        finishedTeams,
        nextSeason + 1,
        current.leagueRules,
      ),
      draftClass: createDraftClass(
        nextSeason + 1,
        finishedTeams.length,
        current.leagueRules.draftRounds,
      ),
      pendingTradeOffers: [],
      pendingReSignings: [],
      pendingContractOptions: [],
      scoutingWeek: current.scoutingWeek + 1,
      stats: createSeasonStats(
        current.stats,
        current.teams,
        current.rosters,
        nextSeason,
      ),
    }));
    setWeekFilter(league.scheduleSettings.startWeek);
    setView('overview');
    setNotice(
      `The ${nextSeason} regular season is underway with your approved schedule.`,
    );
  }

  function simulatePreseasonWeek() {
    if (league.offseasonStage !== 'preseason') {
      setNotice('Preseason is not currently active.');
      return;
    }
    if (!requireManagedTeam()) return;
    if (league.preseasonWeek > league.scheduleSettings.preseasonWeeks) {
      startRegularSeason();
      return;
    }
    const games = league.preseasonSchedule.filter(
      (game) => game.week === league.preseasonWeek,
    );
    if (!games.length) {
      setNotice(
        `No preseason games are scheduled for week ${league.preseasonWeek}.`,
      );
      return;
    }

    const season = league.stats.currentSeason + 1;
    const changes: PreseasonPlayerChange[] = [];
    const results: PreseasonGameResult[] = [];
    const rosters = { ...league.rosters };
    for (const game of games) {
      const homeTeam = league.teams.find((team) => team.id === game.homeTeamId);
      const awayTeam = league.teams.find((team) => team.id === game.awayTeamId);
      if (!homeTeam || !awayTeam) {
        setNotice('A preseason matchup references a missing team.');
        return;
      }
      const participationShare = (player: Player) =>
        player.depthRole === 'starter'
          ? 0.25
          : player.age <= 25 || (player.yearsExp ?? 0) === 0
            ? 1
            : 0.65;
      const toSimulationTeam = (teamId: string) => ({
        id: teamId,
        wins: 0,
        losses: 0,
        ties: 0,
        preseason: true,
        roster: (rosters[teamId] ?? []).map((player) => ({
          overall: player.overall,
          position: player.position,
          depthRole: player.depthRole,
          participationShare: participationShare(player),
        })),
      });
      const score = simulateGameScore(
        toSimulationTeam(homeTeam.id),
        toSimulationTeam(awayTeam.id),
        season,
        league.preseasonWeek + 100,
        gameDurationMultiplier(league.leagueRules),
      );
      results.push({
        id: game.id,
        week: league.preseasonWeek,
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeScore: score.homeScore,
        awayScore: score.awayScore,
        overtime: score.overtime,
      });

      for (const teamId of [homeTeam.id, awayTeam.id]) {
        rosters[teamId] = (rosters[teamId] ?? []).map((player) => {
          const seed = [
            ...`${teamId}:${player.id}:${season}:${league.preseasonWeek}`,
          ].reduce((sum, character) => sum + character.charCodeAt(0), 0);
          const development = developPlayerForPreseason(
            player,
            createSeededRandom(seed),
            participationShare(player),
          );
          if (development.overallChange !== 0) {
            changes.push({
              id: `${game.id}-${player.id}`,
              gameId: game.id,
              week: league.preseasonWeek,
              teamId,
              playerId: player.id,
              playerName: player.name,
              position: player.position,
              oldOverall: player.overall,
              newOverall: development.player.overall,
              exceptional: development.exceptional,
            });
          }
          return development.player;
        });
      }
    }
    setLeague((current) => ({
      ...current,
      rosters,
      preseasonWeek: current.preseasonWeek + 1,
      preseasonResults: [...current.preseasonResults, ...results],
      preseasonChanges: [...current.preseasonChanges, ...changes],
    }));
    setNotice(
      `Preseason week ${league.preseasonWeek} complete. ${results.length} games played and ${changes.length} players changed overall.`,
    );
  }

  function makeDraftDayQbTradeOffer(current: League): TradeOffer | undefined {
    const firstOverall = current.draftPicks.find(
      (pick) => pick.round === 1 && pick.pickNumber === 1,
    );
    if (!firstOverall || current.draftClass.picksMade[firstOverall.id])
      return undefined;
    const existingOffer = current.pendingTradeOffers.some(
      (offer) =>
        offer.fromPickIds.includes(firstOverall.id) ||
        offer.toPickIds.includes(firstOverall.id),
    );
    if (existingOffer) return undefined;
    const topQuarterback = current.draftClass.prospects
      .filter(
        (prospect) =>
          prospect.position === 'QB' &&
          (prospect.overall >= 75 || prospect.potential >= 90),
      )
      .sort(
        (first, second) =>
          second.overall - first.overall || second.potential - first.potential,
      )[0];
    if (!topQuarterback) return undefined;

    const packageFor = (teamId: string) =>
      [1, 2, 3, 4]
        .map((round) =>
          current.draftPicks.find(
            (pick) =>
              pick.season === firstOverall.season &&
              pick.ownerTeamId === teamId &&
              pick.round === round,
          ),
        )
        .filter((pick): pick is DraftPick => Boolean(pick));
    const needs = (teamId: string) =>
      teamPositionNeeds(
        (current.rosters[teamId] ?? []).map((player) => ({
          id: player.id,
          position: player.position,
          overall: player.overall,
          age: player.age,
          years: player.years,
        })),
      ).QB ?? 0;
    const makeOffer = (
      fromTeamId: string,
      toTeamId: string,
      fromPickIds: string[],
      toPickIds: string[],
    ): TradeOffer => ({
      id: `draft-day-qb-${current.draftClass.year}-${fromTeamId}-${toTeamId}`,
      fromTeamId,
      toTeamId,
      fromPlayerIds: [],
      toPlayerIds: [],
      fromPickIds,
      toPickIds,
      season: current.stats.currentSeason,
      week: current.currentWeek,
    });

    if (current.managedTeamIds.includes(firstOverall.ownerTeamId)) {
      const buyer = current.teams
        .filter((team) => !current.managedTeamIds.includes(team.id))
        .map((team) => ({
          team,
          need: needs(team.id),
          picks: packageFor(team.id),
        }))
        .filter(
          (candidate) => candidate.need >= 6 && candidate.picks.length >= 3,
        )
        .sort((first, second) => second.need - first.need)[0];
      if (!buyer) return undefined;
      const chance = Math.min(
        0.9,
        0.3 +
          (buyer.need / 18) * 0.45 +
          (topQuarterback.potential >= 92 ? 0.15 : 0),
      );
      const seed =
        current.draftClass.year * 131 +
        buyer.team.id
          .split('')
          .reduce((sum, character) => sum + character.charCodeAt(0), 0);
      if (createSeededRandom(seed)() >= chance) return undefined;
      return makeOffer(
        buyer.team.id,
        firstOverall.ownerTeamId,
        buyer.picks.map((pick) => pick.id),
        [firstOverall.id],
      );
    }

    const userBuyer = current.teams.find(
      (team) => current.managedTeamIds.includes(team.id) && needs(team.id) >= 6,
    );
    if (!userBuyer) return undefined;
    const userPicks = packageFor(userBuyer.id);
    if (userPicks.length < 3) return undefined;
    const userNeed = needs(userBuyer.id);
    const chance = Math.min(
      0.9,
      0.3 +
        (userNeed / 18) * 0.45 +
        (topQuarterback.potential >= 92 ? 0.15 : 0),
    );
    const seed =
      current.draftClass.year * 193 +
      firstOverall.ownerTeamId
        .split('')
        .reduce((sum, character) => sum + character.charCodeAt(0), 0);
    if (createSeededRandom(seed)() >= chance) return undefined;
    return makeOffer(
      firstOverall.ownerTeamId,
      userBuyer.id,
      [firstOverall.id],
      userPicks.map((pick) => pick.id),
    );
  }

  function startAnnualDraft() {
    if (!league.saveStarted) {
      setNotice('Start the league save before beginning the annual draft.');
      return;
    }
    if (league.currentWeek <= lastScheduleWeek) {
      setNotice('Finish the regular season before starting the annual draft.');
      return;
    }
    if (!playoffsComplete || league.offseasonStage !== 'draft') {
      setNotice(
        'Complete playoffs and close free agency before starting the annual draft.',
      );
      setView(playoffsComplete ? 'free-agency' : 'playoffs');
      return;
    }
    if (league.draftClass.weeksSimulated < league.seasonLength) {
      setNotice('Finish the college season before starting the annual draft.');
      return;
    }
    if (league.draftClass.status === 'complete') {
      setNotice(
        'This draft is complete. Start the next season when you are ready.',
      );
      return;
    }
    const userTradeOffer = makeDraftDayQbTradeOffer(league);
    const cpuTrade = userTradeOffer
      ? { picks: league.draftPicks }
      : tradeFirstOverallForQuarterbackNeed(
          league.draftClass.prospects,
          league.teams,
          league.rosters,
          league.draftPicks,
          league.managedTeamIds,
          createSeededRandom(league.draftClass.year * 131 + 19),
        );
    const mockDraft = generateMockDraft(
      league.draftClass.prospects,
      league.teams,
      league.rosters,
      cpuTrade.picks,
      createSeededRandom(league.draftClass.year * 131 + 1),
      3,
    );
    const draftDayOffer =
      userTradeOffer ??
      makeDraftDayQbTradeOffer({ ...league, draftPicks: cpuTrade.picks });
    setLeague((current) => ({
      ...current,
      draftPicks: cpuTrade.picks,
      pendingTradeOffers: draftDayOffer
        ? [...current.pendingTradeOffers, draftDayOffer]
        : current.pendingTradeOffers,
      tradeHistory: cpuTrade.summary
        ? [
            ...current.tradeHistory,
            {
              id: `draft-${current.draftClass.year}-first-overall-trade`,
              season: current.stats.currentSeason,
              week: current.currentWeek,
              summary: cpuTrade.summary,
            },
          ]
        : current.tradeHistory,
      draftClass: { ...current.draftClass, status: 'drafting', mockDraft },
    }));
    setTradeToastOfferId(draftDayOffer?.id ?? null);
    setNotice(
      cpuTrade.summary
        ? `${league.draftClass.year} Football Draft is underway. ${cpuTrade.summary}${draftDayOffer ? ' A quarterback trade offer is waiting.' : ''}`
        : `${league.draftClass.year} Football Draft is underway.${draftDayOffer ? ' A quarterback trade offer is waiting.' : ''}`,
    );
  }

  function closeFreeAgency() {
    if (!playoffsComplete || league.offseasonStage !== 'free-agency') {
      setNotice(
        'Free agency is only open after the playoff bracket is complete.',
      );
      return;
    }
    setLeague((current) => ({ ...current, offseasonStage: 'draft' }));
    setView('draft');
    setNotice('Free agency is closed. The annual draft is now available.');
  }

  function closeReSignPeriod() {
    if (league.offseasonStage !== 're-sign') {
      setNotice('The re-signing period is not open.');
      return;
    }
    const releasedPlayers = [
      ...(league.pendingReSignings ?? []).map(({ player }) =>
        clearContractTerms(player),
      ),
      ...(league.pendingContractOptions ?? []).map(({ player }) =>
        clearContractTerms(player),
      ),
    ];
    setLeague((current) => ({
      ...current,
      offseasonStage: 'free-agency',
      freeAgents: [...current.freeAgents, ...releasedPlayers],
      pendingReSignings: [],
      pendingContractOptions: [],
    }));
    setView('free-agency');
    setNotice('The re-signing period is closed. Free agency is now open.');
  }

  function signRookiePick(teamId: string, playerId: string) {
    if (league.offseasonStage !== 'rookie-signing') {
      setNotice('The rookie signing period is not open.');
      return;
    }
    if (!league.managedTeamIds.includes(teamId)) {
      setNotice('You can only sign rookies for a managed team.');
      return;
    }
    const roster = league.rosters[teamId] ?? [];
    const rookie = roster.find(
      (player) =>
        player.id === playerId &&
        player.draftYear === league.draftClass.year &&
        !player.rookieContractSigned,
    );
    if (!rookie) {
      setNotice('That unsigned rookie is no longer on the roster.');
      return;
    }
    const offer = Number(rookie.rookieContractSalary ?? 0);
    if (!Number.isFinite(offer) || offer < 0.75) {
      setNotice('Rookie contracts must offer at least $0.75M per year.');
      return;
    }
    const currentClassRookieCap = roster
      .filter(
        (player) =>
          player.id !== playerId &&
          player.draftYear === league.draftClass.year &&
          player.rookieCapExempt,
      )
      .reduce((total, player) => total + player.salary, 0);
    if (currentClassRookieCap + offer > league.rookieCap) {
      setNotice(
        `That offer exceeds the ${money(league.rookieCap)} rookie cap by ${money(currentClassRookieCap + offer - league.rookieCap)}.`,
      );
      return;
    }
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [teamId]: assignDepthRoles(
          (current.rosters[teamId] ?? []).map((player) =>
            player.id === playerId
              ? {
                  ...player,
                  salary: offer,
                  years: 4,
                  salarySchedule: Array.from({ length: 4 }, () => offer),
                  rookieContractSigned: true,
                  rookieCapExempt: true,
                  teamOptionYears: player.teamOptionYears === 1 ? 1 : undefined,
                  teamOptionSalary:
                    player.teamOptionYears === 1
                      ? Number((offer * 1.2).toFixed(2))
                      : undefined,
                }
              : player,
          ),
        ),
      },
    }));
    setNotice(
      `${rookie.name} signed for ${money(offer)} per year under the rookie cap.`,
    );
  }

  function updateRookieOffer(teamId: string, playerId: string, value: string) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return;
    const normalized = Math.max(0.75, Math.min(league.rookieCap, amount));
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [teamId]: (current.rosters[teamId] ?? []).map((player) =>
          player.id === playerId && !player.rookieContractSigned
            ? {
                ...player,
                rookieContractSalary: Number(normalized.toFixed(2)),
              }
            : player,
        ),
      },
    }));
  }

  function declineRookiePick(teamId: string, playerId: string) {
    if (league.offseasonStage !== 'rookie-signing') {
      setNotice('The rookie signing period is not open.');
      return;
    }
    const player = (league.rosters[teamId] ?? []).find(
      (entry) => entry.id === playerId && !entry.rookieContractSigned,
    );
    if (!player) return;
    setLeague((current) => ({
      ...current,
      rosters: {
        ...current.rosters,
        [teamId]: assignDepthRoles(
          (current.rosters[teamId] ?? []).filter(
            (entry) => entry.id !== playerId,
          ),
        ),
      },
      freeAgents: [
        ...current.freeAgents,
        clearContractTerms({
          ...player,
          salary: 0.75,
          freeAgentPreferences:
            player.freeAgentPreferences ??
            createFreeAgentPreferences(
              league.draftClass.year * 701 + playerId.length,
            ),
        }),
      ],
    }));
    setNotice(
      `${player.name} declined their rookie contract and entered free agency.`,
    );
  }

  function closeRookieSigningPeriod() {
    if (league.offseasonStage !== 'rookie-signing') {
      setNotice('The rookie signing period is not open.');
      return;
    }
    const unsignedRookies = league.managedTeamIds.flatMap((teamId) =>
      (league.rosters[teamId] ?? [])
        .filter(
          (player) =>
            player.draftYear === league.draftClass.year &&
            !player.rookieContractSigned,
        )
        .map((player) => clearContractTerms({ ...player, salary: 0.75 })),
    );
    const unsignedIds = new Set(unsignedRookies.map((player) => player.id));
    setLeague((current) => ({
      ...current,
      offseasonStage: 'progression',
      rosters: Object.fromEntries(
        Object.entries(current.rosters).map(([teamId, roster]) => [
          teamId,
          assignDepthRoles(
            roster.filter((player) => !unsignedIds.has(player.id)),
          ),
        ]),
      ),
      freeAgents: [...current.freeAgents, ...unsignedRookies],
    }));
    setView('progression');
    setNotice(
      'Rookie signing is closed. Review how every player developed this offseason.',
    );
  }

  function makeUserDraftPick() {
    if (
      !nextDraftPick ||
      !league.managedTeamIds.includes(nextDraftPick.ownerTeamId)
    ) {
      setNotice('One of your managed teams is not on the clock.');
      return;
    }
    const prospectId = selectedDraftProspectId || viewedDraftProspect?.id;
    if (!prospectId) {
      setNotice('Select an available prospect before making your pick.');
      return;
    }
    try {
      const selectedName = league.draftClass.prospects.find(
        (prospect) => prospect.id === prospectId,
      )?.name;
      const updated = applyDraftSelection(league, nextDraftPick, prospectId);
      setLeague(updated);
      setSelectedDraftProspectId('');
      if (updated.offseasonStage === 'rookie-signing') {
        setView('rookie-signing');
      }
      const draftingTeamName =
        league.teams.find((team) => team.id === nextDraftPick.ownerTeamId)
          ?.name ?? 'Your team';
      setNotice(
        updated.draftClass.status === 'complete'
          ? 'The draft is complete. Your rookies have joined the roster.'
          : `${selectedName ?? 'Your prospect'} drafted by ${draftingTeamName}.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Could not make that draft selection.',
      );
    }
  }

  function simulateToNextUserDraftPick() {
    if (league.draftClass.status !== 'drafting') {
      setNotice('Start the annual draft before simulating CPU selections.');
      return;
    }
    let updated = league;
    let pick = seasonDraftPicks.find(
      (entry) => !updated.draftClass.picksMade[entry.id],
    );
    let simulated = 0;
    while (pick && !league.managedTeamIds.includes(pick.ownerTeamId)) {
      const team = updated.teams.find(
        (entry) => entry.id === pick!.ownerTeamId,
      );
      if (!team) {
        setNotice('A draft pick references a team that is no longer active.');
        return;
      }
      const prospect = chooseCpuProspect(
        updated.draftClass.prospects,
        team,
        updated.rosters[team.id] ?? [],
        pick.round,
        createSeededRandom(updated.draftClass.year * 131 + pick.pickNumber),
      );
      if (!prospect) {
        setNotice('No undrafted prospects remain for the CPU selection.');
        return;
      }
      updated = applyDraftSelection(updated, pick, prospect.id);
      simulated += 1;
      pick = seasonDraftPicks.find(
        (entry) => !updated.draftClass.picksMade[entry.id],
      );
    }
    const draftDayOffer = makeDraftDayQbTradeOffer(updated);
    if (draftDayOffer) {
      updated = {
        ...updated,
        pendingTradeOffers: [...updated.pendingTradeOffers, draftDayOffer],
      };
      setTradeToastOfferId(draftDayOffer.id);
    }
    setLeague(updated);
    if (updated.offseasonStage === 'rookie-signing') {
      setView('rookie-signing');
    }
    setNotice(
      updated.draftClass.status === 'complete'
        ? `Draft complete. Simulated ${simulated} CPU selections.`
        : simulated
          ? `Simulated ${simulated} CPU selections. ${updated.teams.find((team) => team.id === pick?.ownerTeamId)?.name ?? 'Your managed team'} is on the clock.`
          : 'One of your managed teams is already on the clock.',
    );
  }

  function scoutSelectedDraftProspect() {
    const prospect = selectedDraftProspect ?? viewedDraftProspect;
    if (!prospect) {
      setNotice('Select a prospect to scout.');
      return;
    }
    if (prospect.scoutingLevel >= 3) {
      setNotice(`${prospect.name} has been fully scouted.`);
      return;
    }
    if (prospect.lastScoutedWeek === league.scoutingWeek) {
      setNotice(`${prospect.name} has already been scouted this week.`);
      return;
    }
    if (scoutingAssignmentsUsed >= league.leagueRules.scoutsPerWeek) {
      setNotice(
        `Your scouting staff has used all ${league.leagueRules.scoutsPerWeek} assignments this week.`,
      );
      return;
    }
    setLeague((current) => ({
      ...current,
      draftClass: scoutProspect(
        current.draftClass,
        prospect.id,
        current.scoutingWeek,
      ),
    }));
    setNotice(`Scouting report expanded for ${prospect.name}.`);
  }

  function simulatePlayoffs() {
    if (league.currentWeek <= lastScheduleWeek) {
      setNotice('Finish the regular season before simulating the playoffs.');
      return;
    }
    if (playoffsComplete) {
      setNotice('This season’s playoff bracket is already complete.');
      return;
    }

    const activeConferenceCount = playoffFields.filter(
      (field) => field.teams.length > 0,
    ).length;
    const conferenceRounds = Math.max(
      0,
      ...playoffFields.map((field) =>
        getPlayoffConferenceRoundCount(
          field.teams.length,
          league.playoffSettings.byesPerConference,
        ),
      ),
    );
    const requiredRounds =
      conferenceRounds +
      (activeConferenceCount > 1
        ? Math.ceil(Math.log2(activeConferenceCount))
        : 0);
    if (league.playoffWeeks < requiredRounds) {
      setNotice(
        `This field needs at least ${requiredRounds} playoff weeks to produce a champion.`,
      );
      return;
    }

    if (playoffFields.flatMap((field) => field.teams).length < 2) {
      setNotice('At least two playoff teams are needed to create a bracket.');
      return;
    }

    let updatedStats = league.stats;
    const playoffResults: GameResult[] = [];
    let updatedInjuries = recoverDueInjuries(
      league.injuries,
      league.stats.currentSeason,
      lastScheduleWeek + 1,
    );
    let pausedForManagedGame = false;
    const simulateRound = (teams: Team[], round: number) => {
      const winners: Team[] = [];
      for (let index = 0; index < teams.length; index += 2) {
        const homeTeam = teams[index];
        const awayTeam = teams[index + 1];
        if (!awayTeam) {
          winners.push(homeTeam);
          continue;
        }
        const week = lastScheduleWeek + round;
        const previousResult = [...playoffResults, ...league.results].find(
          (result) =>
            result.season === league.stats.currentSeason &&
            result.phase === 'playoffs' &&
            result.round === round &&
            result.homeTeamId === homeTeam.id &&
            result.awayTeamId === awayTeam.id,
        );
        if (previousResult) {
          winners.push(
            previousResult.homeScore > previousResult.awayScore
              ? homeTeam
              : awayTeam,
          );
          continue;
        }
        const homeRoster = gameEligibleRoster(
          league.rosters[homeTeam.id] ?? [],
          updatedInjuries,
          league.stats.currentSeason,
        );
        const awayRoster = gameEligibleRoster(
          league.rosters[awayTeam.id] ?? [],
          updatedInjuries,
          league.stats.currentSeason,
        );
        const {
          homeScore,
          awayScore,
          overtime,
          homeQuarterScores,
          awayQuarterScores,
        } = simulateGameScore(
          {
            id: homeTeam.id,
            roster: homeRoster,
            wins: homeTeam.wins,
            losses: homeTeam.losses,
            ties: homeTeam.ties,
          },
          {
            id: awayTeam.id,
            roster: awayRoster,
            wins: awayTeam.wins,
            losses: awayTeam.losses,
            ties: awayTeam.ties,
          },
          league.stats.currentSeason,
          week,
          gameDurationMultiplier(league.leagueRules),
        );
        winners.push(homeScore > awayScore ? homeTeam : awayTeam);
        updatedStats = recordGameStats(updatedStats, {
          homeTeam,
          awayTeam,
          homeRoster,
          awayRoster,
          season: league.stats.currentSeason,
          week,
          phase: 'playoffs',
          homeScore,
          awayScore,
          gameDurationMultiplier: gameDurationMultiplier(league.leagueRules),
        });
        playoffResults.push({
          week,
          homeTeamId: homeTeam.id,
          awayTeamId: awayTeam.id,
          homeScore,
          awayScore,
          homeQuarterScores,
          awayQuarterScores,
          season: league.stats.currentSeason,
          phase: 'playoffs',
          round,
          overtime,
        });
        const participants: InjuryParticipant[] = [
          ...homeRoster.map((player) => ({ player, teamId: homeTeam.id })),
          ...awayRoster.map((player) => ({ player, teamId: awayTeam.id })),
        ].map(({ player, teamId }) => ({
          id: player.id,
          name: player.name,
          position: player.position,
          teamId,
          injuryRating: player.injuryRating,
        }));
        updatedInjuries = simulateWeekInjuries(
          updatedInjuries,
          participants,
          league.stats.currentSeason,
          week,
          lastScheduleWeek + league.playoffWeeks,
          league.leagueRules.injuryReserveMinimumWeeks,
        );
        if (
          league.managedTeamIds.includes(homeTeam.id) ||
          league.managedTeamIds.includes(awayTeam.id)
        ) {
          pausedForManagedGame = true;
          break;
        }
      }
      return winners;
    };

    const savePlayoffProgress = () => {
      const playedGame = playoffResults[playoffResults.length - 1];
      setLeague((current) => ({
        ...current,
        stats: updatedStats,
        injuries: updatedInjuries,
        scoutingWeek: current.scoutingWeek + 1,
        offseasonStage: 'playoffs',
        results: [...current.results, ...playoffResults],
      }));
      setNotice(
        playedGame
          ? `Playoff game complete: ${
              league.teams.find((team) => team.id === playedGame.homeTeamId)
                ?.name ?? 'Home'
            } ${playedGame.homeScore}–${playedGame.awayScore} ${
              league.teams.find((team) => team.id === playedGame.awayTeamId)
                ?.name ?? 'Away'
            }. Simulate your next playoff game when ready.`
          : 'CPU playoff games advanced. Simulate your next playoff game when ready.',
      );
    };

    let champions: Team[] = [];
    for (const originalField of playoffFields) {
      if (originalField.teams.length === 0) continue;
      let field = [...originalField.teams];
      const seedOrder = new Map(
        originalField.teams.map((team, index) => [team.id, index]),
      );
      let round = 1;
      if (field.length > 1) {
        const openingRound = createPlayoffOpeningRound(
          field,
          league.playoffSettings.byesPerConference,
        );
        const winners = simulateRound(openingRound.matchups.flat(), round);
        if (pausedForManagedGame) {
          savePlayoffProgress();
          return;
        }
        field = openingRound.advancementOrder.map((slot) =>
          'bye' in slot ? slot.bye : winners[slot.matchupIndex],
        );
        round += 1;
      }
      while (field.length > 1 && round <= league.playoffWeeks) {
        const { matchups, byes } = pairPlayoffRound(
          field,
          league.playoffSettings.reseedEveryRound,
          seedOrder,
        );
        const winners = simulateRound(matchups.flat(), round);
        field = league.playoffSettings.reseedEveryRound
          ? [...byes, ...winners]
          : [...winners, ...byes];
        if (pausedForManagedGame) {
          savePlayoffProgress();
          return;
        }
        round += 1;
      }
      if (field.length !== 1) {
        setNotice(
          'The configured playoff weeks are not enough to finish the conference brackets.',
        );
        return;
      }
      champions.push(field[0]);
    }

    let finalRound = conferenceRounds + 1;
    while (champions.length > 1) {
      champions = simulateRound(champions, finalRound);
      if (pausedForManagedGame) {
        savePlayoffProgress();
        return;
      }
      finalRound += 1;
    }

    const champion = champions[0];
    updatedStats = finishPlayoffSeason(updatedStats, champion.id);
    const regularSeasonMvp = updatedStats.playerSeasons
      .filter(
        (entry) =>
          entry.season === league.stats.currentSeason &&
          entry.phase === 'regular',
      )
      .sort((first, second) => {
        const score = (stats: (typeof updatedStats.playerSeasons)[number]) =>
          (stats.stats.passYards ?? 0) +
          (stats.stats.rushYards ?? 0) +
          (stats.stats.receivingYards ?? 0) +
          ((stats.stats.passTouchdowns ?? 0) +
            (stats.stats.rushTouchdowns ?? 0) +
            (stats.stats.receivingTouchdowns ?? 0)) *
            55 +
          (stats.stats.defensiveSacks ?? 0) * 45 +
          (stats.stats.interceptions ?? 0) * 35 +
          (stats.stats.tackles ?? 0) * 2;
        return score(second) - score(first);
      })[0];
    const rosters = {
      ...league.rosters,
      [champion.id]: developChampionshipStarters(
        league.rosters[champion.id] ?? [],
      ),
    };
    if (regularSeasonMvp) {
      for (const [teamId, teamRoster] of Object.entries(rosters)) {
        rosters[teamId] = teamRoster.map((player) =>
          player.id === regularSeasonMvp.playerId
            ? growRosterPlayer(player, 'league-mvp')
            : player,
        );
      }
    }
    const lifecycle = finishSeasonPlayerLifecycle(
      rosters,
      updatedStats,
      league.stats.currentSeason,
      league.teams,
      league.managedTeamIds,
      league.salaryCap,
      league.maxContractYears,
      updatedInjuries,
    );
    setLeague((current) => ({
      ...current,
      stats: updatedStats,
      rosters: lifecycle.rosters,
      injuries: updatedInjuries,
      freeAgents: [...current.freeAgents, ...lifecycle.freeAgents],
      retirements: [...lifecycle.retirements, ...current.retirements],
      pendingReSignings: lifecycle.pendingReSignings,
      pendingContractOptions: lifecycle.pendingContractOptions,
      ratingChanges: lifecycle.ratingChanges,
      scoutingWeek: current.scoutingWeek + 1,
      offseasonStage: 're-sign',
      results: [...current.results, ...playoffResults],
    }));
    setNotice(
      `${champion.name} wins the ${league.stats.currentSeason} championship.${regularSeasonMvp ? ` ${regularSeasonMvp.playerName} earns the league MVP rating-cap bonus.` : ''}${lifecycle.retirements.length ? ` ${lifecycle.retirements.length} player${lifecycle.retirements.length === 1 ? '' : 's'} retired after career-ending injuries.` : ''}`,
    );
  }

  const currentIsBye = byeWeeks.includes(league.currentWeek);
  const currentHasResult = league.results.some(
    (result) =>
      result.week === league.currentWeek &&
      result.season === league.stats.currentSeason &&
      result.phase === 'regular' &&
      (result.homeTeamId === league.selectedTeamId ||
        result.awayTeamId === league.selectedTeamId),
  );
  const seasonFinished = league.currentWeek > lastScheduleWeek;
  const totalRegularSeasonWeeks = Math.max(
    1,
    lastScheduleWeek - firstScheduleWeek + 1,
  );
  const completedRegularSeasonWeeks = Math.min(
    totalRegularSeasonWeeks,
    Math.max(0, league.currentWeek - firstScheduleWeek),
  );
  const regularSeasonProgress =
    (completedRegularSeasonWeeks / totalRegularSeasonWeeks) * 100;
  useEffect(() => {
    advanceWeekRef.current = advanceWeek;
  });
  useEffect(() => {
    if (!simulatingRegularSeason) return;
    const timer = window.setTimeout(() => {
      if (!league.saveStarted) {
        setNotice('Start the league save before simulating games.');
        setSimulatingRegularSeason(false);
        return;
      }
      if (league.currentWeek > lastScheduleWeek) {
        setNotice('Regular season complete. The playoffs are ready.');
        setSimulatingRegularSeason(false);
        return;
      }
      try {
        if (!advanceWeekRef.current()) setSimulatingRegularSeason(false);
      } catch (error) {
        setNotice(
          error instanceof Error
            ? `Season simulation stopped: ${error.message}`
            : 'Season simulation stopped unexpectedly.',
        );
        setSimulatingRegularSeason(false);
      }
    }, 75);
    return () => window.clearTimeout(timer);
  }, [
    lastScheduleWeek,
    league.currentWeek,
    league.saveStarted,
    simulatingRegularSeason,
  ]);
  const franchiseAccentTeam =
    league.teams.find((team) => league.managedTeamIds.includes(team.id)) ??
    selectedTeam;
  const franchiseAccent = getFranchiseAccent(
    franchiseAccentTeam?.colors?.primary,
    franchiseAccentTeam?.colors?.secondary,
  );
  const activeAccent = league.saveStarted
    ? franchiseAccent
    : {
        color: '#FFFFFF',
        textColor: '#FFFFFF',
        foregroundColor: '#11141B',
      };
  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      (item.id !== 'league' || canAccessLeagueSetup) &&
      (item.id !== 'rookie-signing' ||
        league.offseasonStage === 'rookie-signing' ||
        view === 'rookie-signing') &&
      (item.id !== 'progression' ||
        league.offseasonStage === 'progression' ||
        view === 'progression') &&
      (item.id !== 'schedule-review' ||
        league.offseasonStage === 'schedule-review' ||
        view === 'schedule-review') &&
      (item.id !== 'preseason' ||
        league.offseasonStage === 'preseason' ||
        view === 'preseason'),
  );
  const teamManagementItems = TEAM_MANAGEMENT_VIEW_IDS.flatMap((id) => {
    const item = visibleNavItems.find((entry) => entry.id === id);
    return item ? [item] : [];
  });
  const firstTeamManagementItemId = teamManagementItems[0]?.id;

  const nextManagedPlayoffMatchup = playoffBracketRounds.flatMap(
    (bracketRound) =>
      bracketRound.matchups
        .filter(
          (matchup) =>
            !matchup.result &&
            (league.managedTeamIds.includes(matchup.home.id) ||
              league.managedTeamIds.includes(matchup.away.id)),
        )
        .map((matchup) => ({ ...matchup, bracketRound })),
  )[0];

  function handleOverviewAction() {
    if (!seasonFinished) {
      advanceWeek();
      return;
    }
    if (!playoffsComplete) {
      simulatePlayoffs();
      return;
    }
    if (
      league.offseasonStage === 're-sign' ||
      league.offseasonStage === 'free-agency'
    ) {
      setView('free-agency');
      return;
    }
    if (league.offseasonStage === 'draft') {
      if (league.draftClass.status === 'complete') prepareNextSeasonSchedule();
      else setView('draft');
      return;
    }
    if (league.offseasonStage === 'rookie-signing') {
      setView('rookie-signing');
      return;
    }
    if (league.offseasonStage === 'progression') {
      setView('progression');
      return;
    }
    if (league.offseasonStage === 'schedule-review') {
      setView('schedule-review');
      return;
    }
    if (league.offseasonStage === 'preseason') {
      setView('preseason');
    }
  }

  if (!hydrated || !slotsLoaded) {
    return (
      <main className='game-menu-shell'>
        <div className='game-menu-loading'>
          <div className='brand-mark'>
            <span>F</span>
          </div>
          <p>Loading your saves…</p>
        </div>
      </main>
    );
  }

  if (gameScreen === 'fantasy') {
    return fantasySave ? (
      <FantasyModeView
        initialSave={fantasySave}
        saveName={saveNameDraft}
        saveStatus={saveStatus}
        saveError={saveStatus === 'error' ? notice : undefined}
        onSave={setFantasySave}
        onExit={startNewSave}
      />
    ) : (
      <main className='game-menu-shell'>
        <section className='mode-selection'>
          <h1>Fantasy save is unavailable</h1>
          <p>Return to the main menu and choose a different save slot.</p>
          <button
            className='button button-primary'
            type='button'
            onClick={startNewSave}>
            Main menu
          </button>
        </section>
      </main>
    );
  }

  if (gameScreen === 'main-menu' || gameScreen === 'mode-select') {
    return (
      <main className='game-menu-shell'>
        <section className='game-menu'>
          <div className='game-menu-brand'>
            <div className='brand-mark'>
              <span>F</span>
            </div>
            <div>
              <span className='section-kicker'>FRONT OFFICE</span>
              <h1>Football starts here.</h1>
              <p>Choose a save slot to continue or start a new league.</p>
            </div>
          </div>
          {gameScreen === 'main-menu' ? (
            <div className='save-slot-grid'>
              {saveSlots.map((slot, index) => (
                <article className='save-slot-card' key={index}>
                  <div className='save-slot-card-top'>
                    <span className='save-slot-number'>
                      SLOT {String(index + 1).padStart(2, '0')}
                    </span>
                    {slot && (
                      <span className='save-slot-mode'>
                        {slot.mode === 'franchise'
                          ? 'FRANCHISE MODE'
                          : 'FANTASY MODE'}
                      </span>
                    )}
                  </div>
                  {slot ? (
                    <>
                      <div>
                        <h2>{slot.name}</h2>
                        <p>
                          Last saved{' '}
                          {new Date(slot.savedAt).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                      </div>
                      <div className='save-slot-actions'>
                        <button
                          className='button button-primary'
                          type='button'
                          onClick={() => continueSavedGame(index)}>
                          Continue
                        </button>
                        <button
                          className='button button-subtle'
                          type='button'
                          onClick={() => deleteSavedGame(index)}>
                          Delete
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <h2>Empty save slot</h2>
                        <p>Create a franchise or fantasy league here.</p>
                      </div>
                      <button
                        className='button button-primary'
                        type='button'
                        onClick={() => chooseNewSaveSlot(index)}>
                        New game
                      </button>
                    </>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className='mode-selection'>
              <div className='mode-selection-header'>
                <div>
                  <span className='section-kicker'>
                    SAVE SLOT{' '}
                    {String((selectedNewSlot ?? 0) + 1).padStart(2, '0')}
                  </span>
                  <h2>Choose your game mode</h2>
                </div>
                <button
                  className='button button-subtle'
                  type='button'
                  onClick={() => {
                    setSelectedNewSlot(null);
                    setGameScreen('main-menu');
                  }}>
                  Back to saves
                </button>
              </div>
              <label className='mode-save-name'>
                <span>SAVE NAME</span>
                <input
                  value={saveNameDraft}
                  maxLength={40}
                  placeholder={`Save ${String((selectedNewSlot ?? 0) + 1).padStart(2, '0')}`}
                  onChange={(event) => setSaveNameDraft(event.target.value)}
                />
              </label>
              <div className='mode-card-grid'>
                <button
                  className='mode-card'
                  type='button'
                  onClick={() => beginNewGame('franchise')}>
                  <span className='section-kicker'>BUILD A TEAM</span>
                  <strong>Franchise Mode</strong>
                  <span>
                    Manage a Football team through seasons, trades, and the
                    draft.
                  </span>
                  <b>Start franchise →</b>
                </button>
                <button
                  className='mode-card'
                  type='button'
                  onClick={() => beginNewGame('fantasy')}>
                  <span className='section-kicker'>BUILD A ROSTER</span>
                  <strong>Fantasy Mode</strong>
                  <span>
                    Draft Football players, set your lineup, and compete against
                    CPU fantasy teams.
                  </span>
                  <b>Start fantasy league →</b>
                </button>
              </div>
            </div>
          )}
          {notice && (
            <p className='game-menu-notice' role='status'>
              {notice}
            </p>
          )}
          <footer className='game-menu-footer'>
            Three local save slots · Saves stay in this browser
          </footer>
        </section>
      </main>
    );
  }

  return (
    <div
      className='app-shell'
      style={
        {
          '--team-primary': selectedTeam?.colors?.primary ?? '#2d754f',
          '--team-secondary': selectedTeam?.colors?.secondary ?? '#e6efe7',
          '--franchise-accent': activeAccent.color,
          '--franchise-accent-text': activeAccent.textColor,
          '--franchise-accent-foreground': activeAccent.foregroundColor,
        } as CSSProperties
      }>
      <aside className='sidebar'>
        <div className='brand-lockup'>
          <div className='brand-mark'>
            <span>F</span>
          </div>
          <div className='brand-copy'>
            <strong>FRONT OFFICE</strong>
            <span>FRANCHISE MODE</span>
          </div>
        </div>
        <div className='season-label'>YOUR ORGANIZATION</div>
        <div className='sidebar-team'>
          {selectedTeam ? (
            <TeamMark team={selectedTeam} className='team-avatar' />
          ) : (
            <div className='team-avatar'>?</div>
          )}
          <div className='sidebar-team-copy'>
            <strong>{selectedTeam?.name ?? 'Select a team'}</strong>
            <span>
              {selectedTeam?.conference} · {selectedTeam?.division}
            </span>
          </div>
          <span className='team-menu-dot'>•••</span>
        </div>
        <nav className='primary-nav' aria-label='Main navigation'>
          {visibleNavItems.map((item, index) => {
            if (TEAM_MANAGEMENT_VIEW_IDS.includes(item.id)) {
              if (item.id !== firstTeamManagementItemId) return null;
              return (
                <div
                  className={`team-management-nav ${teamManagementMenuOpen ? 'is-open' : ''}`}
                  key='team-management'
                  onMouseEnter={() => setTeamManagementMenuOpen(true)}
                  onMouseLeave={(event) => {
                    if (!event.currentTarget.contains(document.activeElement)) {
                      setTeamManagementMenuOpen(false);
                    }
                  }}
                  onFocus={() => setTeamManagementMenuOpen(true)}
                  onBlur={(event) => {
                    const nextTarget = event.relatedTarget;
                    if (
                      !(nextTarget instanceof Node) ||
                      !event.currentTarget.contains(nextTarget)
                    ) {
                      setTeamManagementMenuOpen(false);
                    }
                  }}>
                  {(index === 0 ||
                    visibleNavItems[index - 1].group !== item.group) && (
                    <div className='nav-group-label'>{item.group}</div>
                  )}
                  <button
                    className={`nav-item nav-dropdown-trigger ${teamManagementItems.some((entry) => entry.id === view) ? 'active' : ''}`}
                    type='button'
                    aria-haspopup='true'
                    aria-expanded={teamManagementMenuOpen}
                    aria-controls='team-management-menu'
                    disabled={!league.saveStarted}
                    onClick={() => setTeamManagementMenuOpen(true)}>
                    <Icon name='contracts' />
                    <span>Team management</span>
                    <span className='nav-dropdown-caret' aria-hidden='true' />
                  </button>
                  <div
                    className='nav-dropdown-menu'
                    id='team-management-menu'
                    role='group'
                    aria-label='Team management pages'>
                    {teamManagementItems.map((managementItem) => (
                      <button
                        className={`nav-dropdown-item ${view === managementItem.id ? 'active' : ''}`}
                        key={managementItem.id}
                        disabled={!league.saveStarted}
                        type='button'
                        onClick={() => {
                          navigateToView(managementItem.id);
                          setTeamManagementMenuOpen(false);
                        }}>
                        <Icon name={managementItem.id} size={16} />
                        <span>{managementItem.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            }
            return (
              <div key={item.id}>
                {(index === 0 ||
                  visibleNavItems[index - 1].group !== item.group) && (
                  <div className='nav-group-label'>{item.group}</div>
                )}
                <button
                  className={`nav-item ${view === item.id ? 'active' : ''}`}
                  onClick={() => navigateToView(item.id)}
                  disabled={!league.saveStarted && item.id !== 'league'}
                  type='button'>
                  <Icon name={item.id} />
                  <span>{item.label}</span>
                </button>
              </div>
            );
          })}
        </nav>
        <div className='sidebar-bottom'>
          <div className='season-card'>
            <div className='season-card-top'>
              <span className='live-dot' /> SEASON IN PROGRESS
            </div>
            <strong>
              Week{' '}
              {Math.min(
                league.currentWeek - firstScheduleWeek + 1,
                league.seasonLength,
              )}{' '}
              <span>of {league.seasonLength}</span>
            </strong>
            <div className='season-progress'>
              <span
                style={{
                  width: `${Math.min(100, ((league.currentWeek - firstScheduleWeek + 1) / league.seasonLength) * 100)}%`,
                }}
              />
            </div>
          </div>
          <button
            className='account-row'
            type='button'
            onClick={() => setNotice('Front office profile')}>
            <div className='account-avatar'>GM</div>
            <div>
              <strong>General Manager</strong>
              <span>Owner access</span>
            </div>
            <span className='team-menu-dot'>•••</span>
          </button>
        </div>
      </aside>

      <main className='main-panel'>
        <header className='topbar'>
          <div className='breadcrumbs'>
            <span>FRONT OFFICE</span>
            <span className='crumb-slash'>/</span>
            <strong>
              {NAV_ITEMS.find((item) => item.id === view)?.label.toUpperCase()}
            </strong>
          </div>
          <div className='topbar-actions'>
            <label className='search-box'>
              <Icon name='search' size={16} />
              <input
                aria-label='Search players'
                placeholder='Search players...'
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (event.target.value) setView('roster');
                }}
              />
              <kbd>⌘ K</kbd>
            </label>
            <span className='topbar-divider' />
            <div className='save-status'>
              <span
                className={`save-dot ${saveStatus === 'error' || notice.startsWith('Could not') || notice.startsWith('Your changes') ? 'error' : ''}`}
              />
              {!hydrated
                ? 'Loading...'
                : saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'error'
                    ? 'Save error'
                    : 'Autosaved'}
            </div>
            {league.saveStarted && !canAccessLeagueSetup && (
              <button
                className='button button-subtle new-save-button'
                type='button'
                aria-label='Return to the main menu'
                title='Return to the main menu'
                onClick={startNewSave}>
                <Icon name='plus' size={14} />
                <span>Main menu</span>
              </button>
            )}
            <button
              className='icon-button notification-button'
              type='button'
              aria-label='Notifications'
              onClick={() => setNotice('You’re all caught up.')}>
              <span className='notification-mark' />
              <Icon name='bell' size={16} />
            </button>
          </div>
        </header>

        <div className='page-content'>
          <div
            className={`page-heading ${view === 'overview' ? 'overview-heading' : ''}`}>
            <div>
              <div className='eyebrow'>
                <span className='eyebrow-line' /> {league.stats.currentSeason}{' '}
                SEASON <span className='eyebrow-separator'>·</span>{' '}
                {selectedTeam?.conference} CONFERENCE
              </div>
              <h1>
                {view === 'overview'
                  ? 'Good morning, GM.'
                  : NAV_ITEMS.find((item) => item.id === view)?.label}
              </h1>
              {view === 'overview' && (
                <p>
                  Your franchise, your call. Here’s where things stand today.
                </p>
              )}
            </div>
            {(view !== 'overview' || league.managedTeamIds.length > 1) && (
              <div className='heading-actions'>
                <label className='team-select-wrap'>
                  <span className='team-select-label'>
                    {canManageSelectedTeam ? 'MANAGING' : 'VIEWING'}
                  </span>
                  <select
                    aria-label='Select franchise'
                    value={league.selectedTeamId}
                    onChange={(event) => {
                      setLeague((current) => ({
                        ...current,
                        selectedTeamId: event.target.value,
                      }));
                      clearTradeDraft();
                    }}>
                    {league.teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </label>
                {view === 'roster' && (
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={() => setAddingPlayer(true)}
                    disabled={!canManageSelectedTeam}>
                    <Icon name='plus' size={16} /> Add player
                  </button>
                )}
              </div>
            )}
          </div>

          {tradeToastOffer && (
            <section className='trade-toast' role='status' aria-live='polite'>
              <div>
                <span className='section-kicker'>TRADE PROPOSAL</span>
                <strong>
                  {league.teams.find(
                    (team) => team.id === tradeToastOffer.fromTeamId,
                  )?.name ?? 'A CPU team'}{' '}
                  wants{' '}
                  {league.rosters[tradeToastOffer.toTeamId]?.find((player) =>
                    tradeToastOffer.toPlayerIds.includes(player.id),
                  )?.name ?? 'a player'}
                  .
                </strong>
                <small>
                  Offered{' '}
                  {tradeToastOffer.fromPickIds
                    .map((pickId) => {
                      const pick = league.draftPicks.find(
                        (entry) => entry.id === pickId,
                      );
                      return pick
                        ? `Round ${pick.round}, pick ${pick.pickNumber}`
                        : '';
                    })
                    .filter(Boolean)
                    .join(' + ')}
                </small>
              </div>
              <div className='trade-toast-actions'>
                <button
                  className='button button-primary'
                  type='button'
                  onClick={() => {
                    acceptTradeOffer(tradeToastOffer);
                    setTradeToastOfferId(null);
                  }}>
                  Accept
                </button>
                <button
                  className='button button-subtle'
                  type='button'
                  onClick={() => {
                    declineTradeOffer(tradeToastOffer.id);
                    setTradeToastOfferId(null);
                  }}>
                  Decline
                </button>
              </div>
              <button
                className='trade-toast-dismiss'
                type='button'
                aria-label='Dismiss trade proposal notification'
                onClick={() => setTradeToastOfferId(null)}>
                <Icon name='close' size={15} />
              </button>
            </section>
          )}

          {notice && (
            <div
              className={`notice ${notice.startsWith('Could not') || notice.startsWith('Your changes') ? 'notice-error' : ''}`}
              role='status'>
              <span>{notice}</span>
              <button
                type='button'
                aria-label='Dismiss notification'
                onClick={() => setNotice('')}>
                <Icon name='close' size={15} />
              </button>
            </div>
          )}

          {view === 'overview' && selectedTeam && (
            <>
              <section className='hero-card'>
                <div className='hero-pattern' aria-hidden='true'>
                  <span>
                    {selectedTeam.name.split(' ').pop()?.toUpperCase()}
                  </span>
                </div>
                <div className='hero-copy'>
                  <div className='hero-kicker'>
                    <span className='live-dot' /> {selectedTeam.conference} ·{' '}
                    {selectedTeam.division} DIVISION
                  </div>
                  <h2>
                    <span>
                      {selectedTeam.locationName ?? selectedTeam.name}
                    </span>
                    <br />
                    {selectedTeam.locationName
                      ? selectedTeam.name
                          .replace(selectedTeam.locationName, '')
                          .trim()
                      : 'Franchise'}
                  </h2>
                  <p>
                    {selectedTeam.wins}–{selectedTeam.losses}
                    {selectedTeam.ties ? `–${selectedTeam.ties}` : ''} this
                    season
                    <br />
                    Your team. Your season. Your next move.
                  </p>
                  <button
                    className='hero-button'
                    type='button'
                    onClick={() => setView('roster')}>
                    Manage your roster <Icon name='arrow' size={15} />
                  </button>
                </div>
                <div className='hero-record'>
                  <div className='hero-record-kicker'>CURRENT RECORD</div>
                  <div className='record-numbers'>
                    <strong>{selectedTeam.wins}</strong>
                    <span>—</span>
                    <strong>{selectedTeam.losses}</strong>
                  </div>
                  <div className='record-labels'>
                    <span>WINS</span>
                    <span>LOSSES</span>
                  </div>
                  <div className='hero-record-foot'>
                    <span className='hero-record-dot' />{' '}
                    {selectedTeam.wins >= selectedTeam.losses
                      ? 'IN THE HUNT'
                      : 'BUILDING MOMENTUM'}
                  </div>
                </div>
                <div className='hero-bottom'>
                  <span>
                    <span className='hero-bottom-dot' /> FRANCHISE CONTROL
                  </span>
                  <span>
                    {selectedTeam.conference} · {selectedTeam.division} DIVISION
                  </span>
                </div>
              </section>

              <section className='metric-grid' aria-label='Franchise summary'>
                <MetricCard
                  label='WIN PERCENTAGE'
                  value={`${Math.round((selectedTeam.wins / Math.max(1, selectedTeam.wins + selectedTeam.losses + selectedTeam.ties)) * 100)}%`}
                  icon='trend'
                  detail={`${selectedTeam.wins}-${selectedTeam.losses} this season`}
                  accent='green'
                />
                <MetricCard
                  label='AVAILABLE CAP'
                  value={money(capSpace)}
                  icon='contracts'
                  detail={`${money(capUsed)} committed`}
                  accent='purple'
                />
                <MetricCard
                  label='ROSTER SIZE'
                  value={`${roster.length}`}
                  icon='roster'
                  detail='Active contracts'
                  accent='blue'
                />
                <MetricCard
                  label='NEXT GAME'
                  value={
                    currentIsBye ? 'BYE WEEK' : `WEEK ${league.currentWeek}`
                  }
                  icon='calendar'
                  detail={
                    currentIsBye
                      ? 'A week to reset'
                      : `vs. ${upcomingOpponent?.name ?? 'TBD'}`
                  }
                  accent='orange'
                />
              </section>

              <section className='dashboard-grid'>
                <div className='panel standings-panel'>
                  <div className='panel-heading'>
                    <div>
                      <div className='section-kicker'>THE BIG PICTURE</div>
                      <h3>League standings</h3>
                    </div>
                    <button
                      className='text-button'
                      type='button'
                      onClick={() => setView('standings')}>
                      Full league <Icon name='arrow' size={14} />
                    </button>
                  </div>
                  <div className='division-standings-table-wrap'>
                    <table className='division-standings-table'>
                      <thead>
                        <tr>
                          <th scope='col'>TEAM</th>
                          <th scope='col'>REC</th>
                          <th scope='col'>PCT</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedDivisionStandings.map((standing, index) => (
                          <tr
                            className={
                              standing.team.id === selectedTeam.id
                                ? 'my-team-row'
                                : ''
                            }
                            key={standing.team.id}>
                            <td>
                              <span className='standing-team'>
                                <span
                                  className={`rank-number ${index === 0 ? 'rank-first' : ''}`}>
                                  {String(index + 1).padStart(2, '0')}
                                </span>
                                <TeamMark
                                  team={standing.team}
                                  className='mini-team-mark'
                                />
                                <span className='standing-name'>
                                  {standing.team.name}
                                  {standing.team.id === selectedTeam.id && (
                                    <em>YOU</em>
                                  )}
                                </span>
                              </span>
                            </td>
                            <td>
                              {standing.record.wins}-{standing.record.losses}-
                              {standing.record.ties}
                            </td>
                            <td className='standing-pct'>
                              {standing.winPercentage
                                .toFixed(3)
                                .replace(/^0/, '')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className='standings-footer'>
                    <span>
                      {selectedTeam.division} · {selectedTeam.conference}
                    </span>
                    <span className='footer-dot' />{' '}
                    <span>
                      {selectedDivisionStandings.length} franchise
                      {selectedDivisionStandings.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div className='panel next-game-panel'>
                  <div className='panel-heading'>
                    <div>
                      <div className='section-kicker'>
                        {seasonFinished ? 'SEASON COMPLETE' : 'UP NEXT'}
                      </div>
                      <h3>{seasonFinished ? 'Postseason' : 'Game day'}</h3>
                    </div>
                    <span className='week-pill'>
                      {seasonFinished
                        ? 'PLAYOFFS'
                        : `WEEK ${league.currentWeek}`}
                    </span>
                  </div>
                  {seasonFinished ? (
                    <div className='postseason-overview'>
                      {managedPlayoffTeams.length ? (
                        <>
                          <div className='postseason-status'>
                            <span className='section-kicker'>
                              {playoffsComplete
                                ? 'PLAYOFFS COMPLETE'
                                : 'PLAYOFF QUALIFIER'}
                            </span>
                            <strong>
                              {playoffsComplete
                                ? 'The season champion has been crowned.'
                                : nextManagedPlayoffMatchup
                                  ? `Round ${nextManagedPlayoffMatchup.bracketRound.round} matchup`
                                  : 'Your team is in the playoff field.'}
                            </strong>
                            {nextManagedPlayoffMatchup && (
                              <span>
                                {nextManagedPlayoffMatchup.home.name} vs.{' '}
                                {nextManagedPlayoffMatchup.away.name}
                                {' · '}
                                {
                                  nextManagedPlayoffMatchup.bracketRound
                                    .conference
                                }
                              </span>
                            )}
                          </div>
                          {league.managedTeamIds.length > 1 && (
                            <div className='postseason-managed-teams'>
                              {managedPlayoffTeams.map((team) => (
                                <span key={team.id}>
                                  <TeamMark
                                    team={team}
                                    className='mini-team-mark'
                                  />
                                  {team.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className='postseason-status'>
                          <span className='section-kicker'>
                            {playoffsComplete
                              ? 'POSTSEASON COMPLETE'
                              : 'PLAYOFF FIELD SET'}
                          </span>
                          <strong>
                            {playoffsComplete
                              ? 'The offseason is ready.'
                              : 'No managed team qualified this season.'}
                          </strong>
                          <span>
                            {playoffsComplete
                              ? 'Continue with free agency and the draft.'
                              : 'Simulate the bracket to crown a champion.'}
                          </span>
                        </div>
                      )}
                      <button
                        className='inline-link'
                        type='button'
                        onClick={() => setView('playoffs')}>
                        View playoff bracket <Icon name='arrow' size={13} />
                      </button>
                    </div>
                  ) : currentIsBye ? (
                    <div className='bye-card'>
                      <div className='bye-icon'>✳</div>
                      <strong>Time to recharge.</strong>
                      <span>It’s a bye week. The best GMs use it wisely.</span>
                    </div>
                  ) : (
                    <div className='game-matchup'>
                      <div className='game-date'>
                        <span className='calendar-dot' /> SUNDAY · 1:00 PM
                      </div>
                      <div className='matchup-teams'>
                        <div className='matchup-team'>
                          <TeamMark
                            team={selectedTeam}
                            className='matchup-crest home-crest'
                          />
                          <strong>{selectedTeam.name}</strong>
                          <span>
                            {selectedTeam.wins}–{selectedTeam.losses}
                          </span>
                        </div>
                        <div className='matchup-vs'>VS</div>
                        <div className='matchup-team'>
                          {upcomingOpponent ? (
                            <TeamMark
                              team={upcomingOpponent}
                              className='matchup-crest away-crest'
                            />
                          ) : (
                            <div className='matchup-crest away-crest'>?</div>
                          )}
                          <strong>{upcomingOpponent?.name ?? 'TBD'}</strong>
                          <span>
                            {upcomingOpponent?.wins ?? 0}–
                            {upcomingOpponent?.losses ?? 0}
                          </span>
                        </div>
                      </div>
                      <div className='game-location'>
                        ⌖ &nbsp; {selectedTeam.name.toUpperCase()} HOME FIELD
                      </div>
                    </div>
                  )}
                  <div
                    className={`game-panel-actions ${seasonFinished ? 'single' : ''}`}>
                    <button
                      className='simulate-button'
                      type='button'
                      onClick={handleOverviewAction}
                      disabled={
                        (!seasonFinished && currentHasResult) ||
                        simulatingRegularSeason
                      }>
                      {!seasonFinished
                        ? simulatingRegularSeason
                          ? `Simulating week ${league.currentWeek}…`
                          : currentHasResult
                            ? 'Game already played'
                            : 'Simulate game & advance'
                        : !playoffsComplete
                          ? managedPlayoffTeams.length
                            ? 'Simulate next playoff game'
                            : 'Simulate playoffs'
                          : league.offseasonStage === 're-sign'
                            ? 'Re-sign players'
                            : league.offseasonStage === 'free-agency'
                              ? 'Go to free agency'
                              : league.offseasonStage === 'rookie-signing'
                                ? 'Sign draft picks'
                                : league.offseasonStage === 'progression'
                                  ? 'Review player progression'
                                  : league.draftClass.status === 'complete'
                                    ? 'Start next season'
                                    : 'Go to draft'}{' '}
                      {!simulatingRegularSeason && (
                        <Icon name='arrow' size={15} />
                      )}
                    </button>
                    {!seasonFinished && (
                      <button
                        className='button button-subtle'
                        type='button'
                        disabled={
                          !league.saveStarted ||
                          currentHasResult ||
                          simulatingRegularSeason
                        }
                        onClick={() => setSimulatingRegularSeason(true)}>
                        {simulatingRegularSeason ? 'Simulating…' : 'Sim Season'}
                      </button>
                    )}
                  </div>
                  {simulatingRegularSeason && (
                    <div
                      aria-live='polite'
                      className='season-simulation-status franchise-season-simulation-status'
                      role='status'>
                      <span
                        aria-hidden='true'
                        className='season-simulation-spinner'
                      />
                      <div className='season-simulation-copy'>
                        <strong>Simulating regular season</strong>
                        <small>
                          Week {Math.min(league.currentWeek, lastScheduleWeek)}{' '}
                          of {lastScheduleWeek}
                        </small>
                      </div>
                      <div
                        aria-label='Regular season simulation progress'
                        aria-valuemax={totalRegularSeasonWeeks}
                        aria-valuemin={0}
                        aria-valuenow={completedRegularSeasonWeeks}
                        className='season-simulation-progress'
                        role='progressbar'>
                        <span style={{ width: `${regularSeasonProgress}%` }} />
                      </div>
                    </div>
                  )}
                  <div className='game-panel-foot'>
                    <span>Next move</span>
                    <button
                      type='button'
                      onClick={() =>
                        navigateToView(seasonFinished ? 'playoffs' : 'schedule')
                      }>
                      {seasonFinished ? 'Open bracket' : 'View full schedule'}{' '}
                      <Icon name='arrow' size={13} />
                    </button>
                  </div>
                  {latestTeamGame && (
                    <button
                      className='last-box-score-link'
                      type='button'
                      onClick={() => setViewingBoxScoreGame(latestTeamGame)}>
                      <span>
                        LAST GAME · WEEK {latestTeamGame.week}
                        {latestTeamGame.phase === 'playoffs'
                          ? ` · PLAYOFF ROUND ${latestTeamGame.round ?? 1}`
                          : ''}
                      </span>
                      <strong>
                        {league.teams.find(
                          (team) => team.id === latestTeamGame.homeTeamId,
                        )?.name ?? latestTeamGame.homeTeamId}{' '}
                        {latestTeamGame.homeScore}–{latestTeamGame.awayScore}{' '}
                        {league.teams.find(
                          (team) => team.id === latestTeamGame.awayTeamId,
                        )?.name ?? latestTeamGame.awayTeamId}
                      </strong>
                      <small>View box score</small>
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          {view === 'roster' && selectedTeam && (
            <>
              <section className='metric-grid compact-metrics'>
                <MetricCard
                  label='ACTIVE ROSTER'
                  value={`${roster.length}`}
                  icon='roster'
                  detail='Players under contract'
                  accent='green'
                />
                <MetricCard
                  label='TEAM CAP'
                  value={money(capUsed)}
                  icon='contracts'
                  detail={`of ${money(league.salaryCap)} limit`}
                  accent='purple'
                />
                <MetricCard
                  label='CAP SPACE'
                  value={money(capSpace)}
                  icon='trend'
                  detail='Available to spend'
                  accent='blue'
                />
                <MetricCard
                  label='AVG. OVERALL'
                  value={
                    roster.length
                      ? `${Math.round(roster.reduce((sum, player) => sum + player.overall, 0) / roster.length)}`
                      : '—'
                  }
                  icon='overview'
                  detail='Roster rating'
                  accent='orange'
                />
              </section>
              <section className='panel roster-panel'>
                <div className='panel-heading roster-toolbar'>
                  <div>
                    <div className='section-kicker'>
                      PERSONNEL · {selectedTeam.conference}{' '}
                      {selectedTeam.division.toUpperCase()}
                    </div>
                    <h3>
                      Active roster{' '}
                      <span className='count-badge'>{roster.length}</span>
                    </h3>
                  </div>
                  <div className='roster-filters'>
                    <button
                      className='button button-subtle'
                      type='button'
                      onClick={() => setView('depth-chart')}>
                      <Icon name='depth-chart' size={15} /> Depth chart
                    </button>
                    <label className='filter-select'>
                      <select
                        aria-label='Filter by position'
                        value={positionFilter}
                        onChange={(event) =>
                          setPositionFilter(event.target.value)
                        }>
                        <option>All positions</option>
                        {POSITIONS.map((position) => (
                          <option key={position}>{position}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      className='button button-subtle'
                      type='button'
                      onClick={() =>
                        setNotice(
                          'Roster changes are autosaved to this browser.',
                        )
                      }>
                      <Icon name='save' size={15} /> Autosaved
                    </button>
                  </div>
                </div>
                <div className='roster-table-wrap'>
                  <table className='data-table roster-table'>
                    <thead>
                      <tr>
                        <RosterSortHeading
                          label='PLAYER'
                          sortKey='name'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <RosterSortHeading
                          label='NO.'
                          sortKey='number'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <RosterSortHeading
                          label='POS'
                          sortKey='position'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <RosterSortHeading
                          label='AGE'
                          sortKey='age'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <RosterSortHeading
                          label='OVR'
                          sortKey='overall'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <RosterSortHeading
                          label='ANNUAL VALUE'
                          sortKey='salary'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <RosterSortHeading
                          label='YEARS LEFT'
                          sortKey='years'
                          sort={rosterSort}
                          onSort={toggleRosterSort}
                        />
                        <th>STATUS</th>
                        <th aria-label='Actions' />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRoster.map((player) => (
                        <tr key={player.id}>
                          <td>
                            <div className='player-cell'>
                              <button
                                className='player-avatar player-profile-trigger'
                                type='button'
                                aria-label={`View ${player.name} player card`}
                                title='View player card'
                                onClick={() => setViewingPlayerId(player.id)}>
                                <PlayerLikeness
                                  playerId={player.id}
                                  tone={player.likenessTone}
                                  primaryColor={
                                    selectedTeam.colors?.primary ?? '#34445C'
                                  }
                                />
                              </button>
                              {canEditRosterFields ? (
                                <input
                                  aria-label={`${player.name} player name`}
                                  className='cell-input player-name-input'
                                  value={player.name}
                                  onChange={(event) =>
                                    updatePlayer(
                                      player.id,
                                      'name',
                                      event.target.value,
                                    )
                                  }
                                />
                              ) : (
                                <span className='roster-static-value'>
                                  {player.name}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            {canEditRosterNumber ? (
                              <input
                                aria-label={`${player.name} jersey number`}
                                className='cell-input numeric-input jersey-number-input'
                                type='number'
                                min='0'
                                max='99'
                                value={player.number}
                                onChange={(event) =>
                                  updatePlayer(
                                    player.id,
                                    'number',
                                    event.target.value,
                                  )
                                }
                              />
                            ) : (
                              <span className='roster-static-value'>
                                {player.number}
                              </span>
                            )}
                          </td>
                          <td>
                            {canEditRosterFields ? (
                              <select
                                className='cell-select position-cell'
                                aria-label={`${player.name} position`}
                                value={player.position}
                                onChange={(event) =>
                                  updatePlayer(
                                    player.id,
                                    'position',
                                    event.target.value,
                                  )
                                }>
                                {POSITIONS.map((position) => (
                                  <option key={position}>{position}</option>
                                ))}
                              </select>
                            ) : (
                              <span className='roster-static-value'>
                                {player.position}
                              </span>
                            )}
                          </td>
                          <td>
                            {canEditRosterFields ? (
                              <input
                                aria-label={`${player.name} age`}
                                className='cell-input numeric-input'
                                type='number'
                                min='18'
                                max='45'
                                value={player.age}
                                onChange={(event) =>
                                  updatePlayer(
                                    player.id,
                                    'age',
                                    event.target.value,
                                  )
                                }
                              />
                            ) : (
                              <span className='roster-static-value'>
                                {player.age}
                              </span>
                            )}
                          </td>
                          <td>
                            <div
                              className={`rating-cell ${hideExactOveralls ? 'rating-cell-grade' : ''}`}>
                              <span
                                className={`rating-number ${player.overall >= 85 ? 'rating-elite' : ''}`}>
                                {hideExactOveralls
                                  ? overallGrade(player.overall)
                                  : player.overall}
                              </span>
                              {!hideExactOveralls &&
                                player.overallChange !== undefined &&
                                player.overallChange !== 0 && (
                                  <small
                                    className={`rating-change ${player.overallChange > 0 ? 'rating-change-up' : 'rating-change-down'}`}>
                                    {player.overallChange > 0 ? '+' : ''}
                                    {player.overallChange}
                                  </small>
                                )}
                              {!hideExactOveralls && (
                                <span className='rating-track'>
                                  <span
                                    style={{ width: `${player.overall}%` }}
                                  />
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            {canEditRosterFields ? (
                              <input
                                aria-label={`${player.name} annual salary in millions`}
                                className='cell-input salary-input'
                                type='number'
                                min='0.1'
                                max='100'
                                step='0.1'
                                value={player.salary}
                                onChange={(event) =>
                                  updatePlayer(
                                    player.id,
                                    'salary',
                                    event.target.value,
                                  )
                                }
                              />
                            ) : (
                              <span className='roster-static-value'>
                                {money(player.salary)}
                              </span>
                            )}
                          </td>
                          <td>
                            {canEditRosterFields ? (
                              <input
                                aria-label={`${player.name} contract years remaining`}
                                className='cell-input numeric-input'
                                type='number'
                                min='0'
                                max='10'
                                value={player.years}
                                onChange={(event) =>
                                  updatePlayer(
                                    player.id,
                                    'years',
                                    event.target.value,
                                  )
                                }
                              />
                            ) : (
                              <span className='roster-static-value'>
                                {player.years}
                              </span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`status-pill ${player.years <= 1 ? 'status-expiring' : 'status-active'}`}>
                              {player.depthRole === 'backup'
                                ? 'BACKUP'
                                : 'STARTER'}{' '}
                              · {player.years <= 1 ? 'EXPIRING' : 'ACTIVE'}
                            </span>
                            {((player.teamOptionYears ?? 0) > 0 ||
                              (player.playerOptionYears ?? 0) > 0) && (
                              <small className='option-year-note'>
                                {(player.teamOptionYears ?? 0) > 0 &&
                                (player.playerOptionYears ?? 0) > 0
                                  ? 'Team + player option'
                                  : (player.teamOptionYears ?? 0) > 0
                                    ? 'Team option'
                                    : 'Player option'}
                              </small>
                            )}
                          </td>
                          <td>
                            {canManageSelectedTeam && (
                              <button
                                className='row-action'
                                type='button'
                                aria-label={`Remove ${player.name}`}
                                onClick={() => cutPlayer(player)}>
                                <Icon name='close' size={15} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredRoster.length === 0 && (
                        <tr>
                          <td className='empty-state' colSpan={9}>
                            No players match your search. Try another name or
                            position.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className='table-footer'>
                  <span>
                    Showing <strong>{filteredRoster.length}</strong> of{' '}
                    <strong>{roster.length}</strong> players
                  </span>
                  <span>
                    <span className='footer-dot' /> Changes save automatically
                  </span>
                </div>
              </section>
            </>
          )}

          {view === 'injuries' && selectedTeam && (
            <InjuriesView
              teamName={selectedTeam.name}
              players={roster}
              injuries={league.injuries}
              season={league.stats.currentSeason}
              week={league.currentWeek}
              lastWeek={lastScheduleWeek + league.playoffWeeks}
              returnDesignationsUsed={
                league.injuries.filter(
                  (injury) =>
                    injury.teamId === selectedTeam.id &&
                    injury.season === league.stats.currentSeason &&
                    injury.returnDesignation,
                ).length
              }
              canManage={canManageSelectedTeam}
              onViewPlayer={setViewingPlayerId}
              onSetPlayingThrough={setInjuryPlayingThrough}
              onPlaceOnInjuredReserve={placeInjuryOnReserve}
              onDesignateReturn={designateInjuryReturn}
              onSetSeasonEnding={setInjurySeasonEnding}
              onActivateFromReserve={activateFromInjuredReserve}
            />
          )}

          {view === 'depth-chart' && selectedTeam && (
            <section className='panel depth-chart-panel'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>
                    PERSONNEL · {selectedTeam.conference}{' '}
                    {selectedTeam.division.toUpperCase()}
                  </div>
                  <h3>{selectedTeam.name} depth chart</h3>
                </div>
                <button
                  className='button button-subtle'
                  type='button'
                  onClick={() => setView('roster')}>
                  <Icon name='roster' size={15} /> Team roster
                </button>
              </div>
              <div className='depth-chart-grid'>
                {depthChartGroups.map(({ position, players }) => (
                  <section className='depth-chart-group' key={position}>
                    <div className='depth-chart-group-heading'>
                      <strong>{position}</strong>
                      <span>{players.length} players</span>
                    </div>
                    <ol className='depth-chart-list'>
                      {players.map((player, index) => (
                        <li
                          className={`depth-chart-player ${player.depthRole === 'starter' ? 'depth-chart-starter' : ''}`}
                          key={player.id}>
                          <span className='depth-chart-rank'>{index + 1}</span>
                          <button
                            className='depth-chart-player-name'
                            type='button'
                            onClick={() => setViewingPlayerId(player.id)}>
                            <strong>{player.name}</strong>
                            <span>
                              #{player.number} · {player.position} · age{' '}
                              {player.age}
                            </span>
                          </button>
                          <span
                            className={`depth-chart-role ${player.depthRole === 'starter' ? 'is-starter' : ''}`}>
                            {player.depthRole === 'starter'
                              ? 'STARTER'
                              : 'BACKUP'}
                          </span>
                          <strong className='depth-chart-overall'>
                            {player.overall}
                          </strong>
                          <div className='depth-chart-reorder'>
                            <button
                              type='button'
                              aria-label={`Move ${player.name} up`}
                              title='Move up'
                              disabled={!canManageSelectedTeam || index === 0}
                              onClick={() =>
                                moveDepthChartPlayer(player.id, -1)
                              }>
                              ↑
                            </button>
                            <button
                              type='button'
                              aria-label={`Move ${player.name} down`}
                              title='Move down'
                              disabled={
                                !canManageSelectedTeam ||
                                index === players.length - 1
                              }
                              onClick={() =>
                                moveDepthChartPlayer(player.id, 1)
                              }>
                              ↓
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
            </section>
          )}

          {view === 'contracts' && selectedTeam && (
            <section className='panel contracts-panel'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>FINANCIAL OPERATIONS</div>
                  <h3>Contract overview</h3>
                </div>
                <button
                  className='button button-primary'
                  type='button'
                  onClick={() => setView('roster')}>
                  <Icon name='roster' size={15} /> Edit contracts
                </button>
              </div>
              <div className='cap-summary-grid'>
                <CapSummary
                  label='SALARY CAP'
                  amount={money(league.salaryCap)}
                  tone='neutral'
                />
                <CapSummary
                  label='CAP COMMITTED'
                  amount={money(capUsed)}
                  tone='purple'
                />
                <CapSummary
                  label='AVAILABLE SPACE'
                  amount={money(capSpace)}
                  tone='green'
                />
              </div>
              <div className='cap-bar-area'>
                <div className='cap-bar-heading'>
                  <span>CAP ALLOCATION</span>
                  <strong>
                    {Math.round((capUsed / league.salaryCap) * 100)}% committed
                  </strong>
                </div>
                <div className='cap-bar'>
                  <span
                    style={{
                      width: `${Math.max(0, Math.min(100, (capUsed / league.salaryCap) * 100))}%`,
                    }}
                  />
                </div>
                <div className='cap-bar-labels'>
                  <span>$0</span>
                  <span>League limit {money(league.salaryCap)}</span>
                </div>
              </div>
              <div className='contract-heading'>
                <div>
                  <div className='section-kicker'>THE BOOKS</div>
                  <h3>Largest commitments</h3>
                </div>
                <span className='muted-copy'>Sorted by annual value</span>
              </div>
              <div className='roster-table-wrap'>
                <table className='data-table contract-table'>
                  <thead>
                    <tr>
                      <th>PLAYER</th>
                      <th>POSITION</th>
                      <th>CAP HIT</th>
                      <th>CONTRACT LENGTH</th>
                      <th>CONTRACT STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...roster]
                      .sort((a, b) => playerCapHit(b) - playerCapHit(a))
                      .slice(0, 12)
                      .map((player, index) => (
                        <tr key={player.id}>
                          <td>
                            <div className='player-cell'>
                              <div
                                className={`player-avatar contract-avatar avatar-tone-${index % 4}`}>
                                {player.name
                                  .split(' ')
                                  .map((part) => part[0])
                                  .join('')
                                  .slice(0, 2)}
                              </div>
                              <strong>
                                <span className='player-jersey-number'>
                                  #{player.number}
                                </span>{' '}
                                {player.name}
                              </strong>
                            </div>
                          </td>
                          <td>
                            <span className='position-badge'>
                              {player.position}
                            </span>
                          </td>
                          <td>
                            <strong className='salary-value'>
                              {money(playerCapHit(player))}
                            </strong>
                          </td>
                          <td>
                            <span>
                              {player.years}{' '}
                              {player.years === 1 ? 'year' : 'years'} remaining
                            </span>
                            <div className='contract-years-track'>
                              <span
                                style={{
                                  width: `${(player.years / 5) * 100}%`,
                                }}
                              />
                            </div>
                          </td>
                          <td>
                            <span
                              className={`status-pill ${player.years <= 1 ? 'status-expiring' : 'status-active'}`}>
                              {player.years <= 1
                                ? 'EXPIRING'
                                : 'UNDER CONTRACT'}
                            </span>
                            {((player.teamOptionYears ?? 0) > 0 ||
                              (player.playerOptionYears ?? 0) > 0) && (
                              <small className='option-year-note'>
                                {(player.teamOptionYears ?? 0) > 0 &&
                                (player.playerOptionYears ?? 0) > 0
                                  ? 'Team + player option'
                                  : (player.teamOptionYears ?? 0) > 0
                                    ? 'Team option'
                                    : 'Player option'}
                              </small>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className='table-footer'>
                <span>{roster.length} player contracts on the books</span>
                <button
                  className='inline-link'
                  type='button'
                  onClick={() => setView('roster')}>
                  Manage roster <Icon name='arrow' size={13} />
                </button>
              </div>
              <form
                className='contract-extension-panel'
                onSubmit={extendPlayerContract}>
                <div>
                  <div className='section-kicker'>CONTRACT MANAGEMENT</div>
                  <h3>Extend an active player</h3>
                  <p>
                    Extensions add years after the current deal; expired
                    contracts must be signed through free agency.
                  </p>
                </div>
                <div className='contract-extension-fields'>
                  <label>
                    <span>Player</span>
                    <select
                      name='playerId'
                      defaultValue={
                        roster.find((player) => player.years > 0)?.id ?? ''
                      }
                      disabled={
                        !canManageSelectedTeam ||
                        !roster.some((player) => player.years > 0)
                      }>
                      {roster
                        .filter((player) => player.years > 0)
                        .map((player) => (
                          <option key={player.id} value={player.id}>
                            #{player.number} {player.name} · {player.years}{' '}
                            years left
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    <span>Extension length</span>
                    <input
                      name='years'
                      type='number'
                      min='1'
                      max={league.maxContractYears}
                      defaultValue='2'
                      disabled={!canManageSelectedTeam}
                    />
                  </label>
                  <label>
                    <span>Annual salary ($M)</span>
                    <input
                      name='annualSalary'
                      type='number'
                      min='0'
                      max='100'
                      step='0.1'
                      defaultValue='5'
                      disabled={!canManageSelectedTeam}
                    />
                  </label>
                  <label>
                    <span>Signing bonus ($M)</span>
                    <input
                      name='signingBonus'
                      type='number'
                      min='0'
                      max='100'
                      step='0.1'
                      defaultValue='0'
                      disabled={!canManageSelectedTeam}
                    />
                  </label>
                  <label>
                    <span>Performance incentive ($M)</span>
                    <input
                      name='performanceBonus'
                      type='number'
                      min='0'
                      max='100'
                      step='0.1'
                      defaultValue='0'
                      disabled={!canManageSelectedTeam}
                    />
                  </label>
                  <label>
                    <span>Salary structure</span>
                    <select
                      name='style'
                      defaultValue='even'
                      disabled={!canManageSelectedTeam}>
                      <option value='even'>Even each year</option>
                      <option value='front-loaded'>
                        More at the beginning
                      </option>
                      <option value='back-loaded'>More at the end</option>
                    </select>
                  </label>
                  <label>
                    <span>Additional option year</span>
                    <select
                      name='optionType'
                      defaultValue='none'
                      disabled={!canManageSelectedTeam}>
                      <option value='none'>None</option>
                      <option value='team'>Team option</option>
                      <option value='player'>Player option</option>
                      <option value='both'>Both parties</option>
                    </select>
                  </label>
                </div>
                <div className='contract-extension-footer'>
                  <span>
                    New years are appended to the existing contract. Bonus cap
                    charges are prorated across the extended term.
                  </span>
                  <button
                    className='button button-primary'
                    type='submit'
                    disabled={
                      !canManageSelectedTeam ||
                      !roster.some((player) => player.years > 0)
                    }>
                    Extend contract
                  </button>
                </div>
              </form>
            </section>
          )}

          {view === 'stats' && (
            <StatsView
              history={league.stats}
              teams={league.teams}
              onOpenPlayer={setViewingPlayerId}
              category={statsCategory}
              onCategoryChange={setStatsCategory}
            />
          )}

          {view === 'fantasy' && (
            <FantasyView
              teams={league.teams}
              playerGames={league.stats.playerGames}
              teamGames={league.stats.teamGames}
              season={league.stats.currentSeason}
              week={weekFilter}
              weeks={scheduleWeeks}
              onWeekChange={setWeekFilter}
              onOpenPlayer={setViewingPlayerId}
            />
          )}

          {view === 'standings' && selectedTeam && (
            <StandingsView
              teams={league.teams}
              results={league.results}
              schedule={league.schedule}
              season={league.stats.currentSeason}
              selectedTeamId={selectedTeam.id}
              playoffTeams={league.playoffTeams}
            />
          )}

          {view === 'team-ratings' && (
            <section className='panel'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>LEAGUE COMPARISON</div>
                  <h3>Team ratings</h3>
                </div>
                <span className='settings-badge'>
                  {league.teams.length} TEAMS
                </span>
              </div>
              <p className='panel-description'>
                Ratings are calculated from each team&apos;s active roster and
                depth chart. Overall weights offense, defense, and special
                teams.
              </p>
              <div className='profile-table-wrap'>
                <table className='profile-table team-ratings-table'>
                  <thead>
                    <tr>
                      <th>Team</th>
                      <th>Overall</th>
                      <th>Offense</th>
                      <th>Defense</th>
                      <th>Special teams</th>
                      <th>Available cap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...league.teams]
                      .map((team) => ({
                        team,
                        ratings: calculateTeamRatings(
                          league.rosters[team.id] ?? [],
                        ),
                        availableCap:
                          league.salaryCap -
                          (league.rosters[team.id] ?? []).reduce(
                            (total, player) => total + playerCapHit(player),
                            0,
                          ),
                      }))
                      .sort(
                        (first, second) =>
                          second.ratings.overall - first.ratings.overall ||
                          first.team.name.localeCompare(second.team.name),
                      )
                      .map(({ team, ratings, availableCap }) => (
                        <tr
                          key={team.id}
                          className={
                            team.id === selectedTeam?.id
                              ? 'selected-team-rating'
                              : ''
                          }>
                          <td>
                            <strong>{team.name}</strong>
                            <small>
                              {team.conference} · {team.division}
                            </small>
                          </td>
                          <td>
                            <strong>{Math.round(ratings.overall)}</strong>
                          </td>
                          <td>{Math.round(ratings.offense)}</td>
                          <td>{Math.round(ratings.defense)}</td>
                          <td>{Math.round(ratings.specialTeams)}</td>
                          <td>{money(availableCap)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {view === 'free-agency' && (
            <>
              <section className='metric-grid compact-metrics'>
                <MetricCard
                  label='AVAILABLE PLAYERS'
                  value={`${league.freeAgents.length}`}
                  icon='roster'
                  detail='Unsigned free agents'
                  accent='green'
                />
                <MetricCard
                  label='TEAM CAP SPACE'
                  value={money(capSpace)}
                  icon='contracts'
                  detail={`${money(capUsed)} committed`}
                  accent='purple'
                />
                <MetricCard
                  label='CONTRACT LIMIT'
                  value={`${league.maxContractYears} years`}
                  icon='calendar'
                  detail='Maximum contract length'
                  accent='blue'
                />
                <MetricCard
                  label='OFFSEASON'
                  value={
                    league.offseasonStage === 'free-agency'
                      ? 'OPEN'
                      : league.offseasonStage === 'draft'
                        ? 'DRAFT'
                        : league.offseasonStage === 're-sign'
                          ? 'RE-SIGN'
                          : 'CLOSED'
                  }
                  icon='overview'
                  detail={
                    playoffsComplete
                      ? 'Playoffs complete'
                      : 'Available after playoffs'
                  }
                  accent='orange'
                />
              </section>
              <section className='panel free-agency-panel'>
                <div className='panel-heading'>
                  <div>
                    <div className='section-kicker'>
                      OFFSEASON · {league.stats.currentSeason}
                    </div>
                    <h3>
                      {league.offseasonStage === 're-sign'
                        ? 'Re-sign period'
                        : 'Free agency'}
                    </h3>
                  </div>
                  {league.offseasonStage === 're-sign' && (
                    <button
                      className='button button-primary'
                      type='button'
                      onClick={closeReSignPeriod}>
                      Continue to free agency
                    </button>
                  )}
                  {league.offseasonStage === 'free-agency' &&
                    playoffsComplete && (
                      <button
                        className='button button-primary'
                        type='button'
                        onClick={closeFreeAgency}>
                        Close free agency
                      </button>
                    )}
                  {league.offseasonStage === 'draft' && (
                    <span className='settings-badge'>FREE AGENCY CLOSED</span>
                  )}
                </div>
                {league.offseasonStage !== 'free-agency' &&
                  league.offseasonStage !== 're-sign' && (
                    <p className='read-only-note' role='status'>
                      {league.offseasonStage === 'draft'
                        ? 'Free agency is closed for this offseason. Complete the draft before starting the next season.'
                        : 'Free agency opens after the playoff bracket is complete.'}
                    </p>
                  )}
                {league.retirements.some(
                  (entry) => entry.season === league.stats.currentSeason,
                ) && (
                  <div className='retirement-summary'>
                    <strong>Retirements after the season</strong>
                    <div>
                      {league.retirements
                        .filter(
                          (entry) =>
                            entry.season === league.stats.currentSeason,
                        )
                        .map((entry) => (
                          <span key={entry.id}>
                            {entry.playerName} · {entry.teamName} · age{' '}
                            {entry.age} · {entry.overall} OVR
                          </span>
                        ))}
                    </div>
                  </div>
                )}
                {league.offseasonStage === 're-sign' ? (
                  <div className='resign-period-content'>
                    <p className='panel-description'>
                      Re-sign expiring players or decide which contract options
                      to exercise before the free-agent market opens. Unresolved
                      players will be released when you continue.
                    </p>
                    <section className='resign-decision-list'>
                      <h4>Contract options</h4>
                      {(league.pendingContractOptions ?? [])
                        .filter((entry) =>
                          league.managedTeamIds.includes(entry.teamId),
                        )
                        .map(({ teamId, player }) => (
                          <article
                            className='resign-decision-card'
                            key={`option-${teamId}-${player.id}`}>
                            <div>
                              <strong>{player.name}</strong>
                              <span>
                                {league.teams.find((team) => team.id === teamId)
                                  ?.name ?? teamId}{' '}
                                · {player.position} · {player.overall} OVR
                              </span>
                              <small>
                                {(player.teamOptionYears ?? 0) > 0 &&
                                (player.playerOptionYears ?? 0) > 0
                                  ? 'Team and player option'
                                  : (player.teamOptionYears ?? 0) > 0
                                    ? 'Team option'
                                    : 'Player option'}{' '}
                                · offered salary{' '}
                                {money(
                                  Math.max(
                                    player.teamOptionSalary ?? 0,
                                    player.playerOptionSalary ?? 0,
                                    player.salary,
                                  ),
                                )}
                              </small>
                            </div>
                            <div className='resign-decision-actions'>
                              <button
                                className='button button-primary'
                                type='button'
                                onClick={() =>
                                  decideContractOption(teamId, player.id, true)
                                }>
                                Accept option
                              </button>
                              <button
                                className='button button-subtle'
                                type='button'
                                onClick={() =>
                                  decideContractOption(teamId, player.id, false)
                                }>
                                Decline
                              </button>
                            </div>
                          </article>
                        ))}
                      {(league.pendingContractOptions ?? []).filter((entry) =>
                        league.managedTeamIds.includes(entry.teamId),
                      ).length === 0 && (
                        <p className='empty-state'>
                          No contract options require a decision.
                        </p>
                      )}
                    </section>
                    <section className='resign-decision-list'>
                      <h4>Expiring contracts</h4>
                      {(league.pendingReSignings ?? [])
                        .filter((entry) =>
                          league.managedTeamIds.includes(entry.teamId),
                        )
                        .map(({ teamId, player }) => {
                          const stats = league.stats.playerSeasons
                            .filter((entry) => entry.playerId === player.id)
                            .sort(
                              (first, second) => second.season - first.season,
                            )
                            .slice(0, 3)
                            .map((entry) => entry.stats);
                          const demand = freeAgentDemand(player, stats);
                          return (
                            <article
                              className='resign-decision-card resign-offer-card'
                              key={`resign-${teamId}-${player.id}`}>
                              <div>
                                <strong>{player.name}</strong>
                                <span>
                                  {league.teams.find(
                                    (team) => team.id === teamId,
                                  )?.name ?? teamId}{' '}
                                  · {player.position} · {player.overall} OVR ·
                                  age {player.age}
                                </span>
                                <small>
                                  Estimated annual value {money(demand)}
                                </small>
                              </div>
                              <form
                                className='resign-offer-fields'
                                onSubmit={reSignPlayer}>
                                <input
                                  type='hidden'
                                  name='teamId'
                                  value={teamId}
                                />
                                <input
                                  type='hidden'
                                  name='playerId'
                                  value={player.id}
                                />
                                <label>
                                  <span>Years</span>
                                  <input
                                    name='years'
                                    type='number'
                                    min='1'
                                    max={league.maxContractYears}
                                    defaultValue={Math.min(
                                      league.maxContractYears,
                                      player.overall >= 88
                                        ? 4
                                        : player.overall >= 78
                                          ? 3
                                          : 2,
                                    )}
                                  />
                                </label>
                                <label>
                                  <span>Annual salary ($M)</span>
                                  <input
                                    name='annualSalary'
                                    type='number'
                                    min='0.1'
                                    max='100'
                                    step='0.1'
                                    defaultValue={demand.toFixed(1)}
                                  />
                                </label>
                                <label>
                                  <span>Option year</span>
                                  <select name='optionType' defaultValue='none'>
                                    <option value='none'>None</option>
                                    <option value='team'>Team</option>
                                    <option value='player'>Player</option>
                                    <option value='both'>Both</option>
                                  </select>
                                </label>
                                <button
                                  className='button button-primary'
                                  type='submit'>
                                  Offer re-sign
                                </button>
                                <button
                                  className='button button-subtle'
                                  type='button'
                                  onClick={() =>
                                    declineReSignCandidate(teamId, player.id)
                                  }>
                                  Release
                                </button>
                              </form>
                            </article>
                          );
                        })}
                      {(league.pendingReSignings ?? []).filter((entry) =>
                        league.managedTeamIds.includes(entry.teamId),
                      ).length === 0 && (
                        <p className='empty-state'>
                          No expiring players are waiting for an offer.
                        </p>
                      )}
                    </section>
                  </div>
                ) : (
                  <div className='free-agency-layout'>
                    <div className='free-agent-market'>
                      <div className='free-agent-market-heading'>
                        <strong>
                          Available players{' '}
                          <span className='count-badge'>
                            {filteredFreeAgents.length}
                          </span>
                        </strong>
                        <input
                          aria-label='Search free agents'
                          value={freeAgentQuery}
                          onChange={(event) =>
                            setFreeAgentQuery(event.target.value)
                          }
                          placeholder='Search name or position'
                        />
                      </div>
                      <div className='free-agent-list'>
                        {filteredFreeAgents.map((player) => (
                          <button
                            className={`free-agent-row ${selectedFreeAgent?.id === player.id ? 'selected' : ''}`}
                            type='button'
                            key={player.id}
                            onClick={() => setSelectedFreeAgentId(player.id)}>
                            <span className='free-agent-avatar'>
                              {player.position}
                            </span>
                            <span className='free-agent-copy'>
                              <strong>{player.name}</strong>
                              <small>
                                Age {player.age} · {player.position} ·{' '}
                                {player.yearsExp === 0
                                  ? 'Rookie'
                                  : `${player.yearsExp ?? player.years} years pro`}
                              </small>
                            </span>
                            <span className='free-agent-rating'>
                              <strong>{player.overall}</strong>
                              <small>OVR</small>
                            </span>
                          </button>
                        ))}
                        {filteredFreeAgents.length === 0 && (
                          <p className='empty-state'>
                            No players match that search.
                          </p>
                        )}
                      </div>
                    </div>
                    {selectedFreeAgent ? (
                      <form
                        className='free-agent-offer'
                        key={selectedFreeAgent.id}
                        onSubmit={signFreeAgent}>
                        <div className='free-agent-profile'>
                          <div className='section-kicker'>PLAYER PROFILE</div>
                          <h4>{selectedFreeAgent.name}</h4>
                          <p>
                            #{selectedFreeAgent.number} ·{' '}
                            {selectedFreeAgent.position} · Age{' '}
                            {selectedFreeAgent.age} ·{' '}
                            {selectedFreeAgent.overall} OVR
                          </p>
                          <div className='free-agent-demand'>
                            <span>Estimated annual value</span>
                            <strong>
                              {money(
                                freeAgentDemand(
                                  selectedFreeAgent,
                                  selectedFreeAgentStats,
                                ),
                              )}
                            </strong>
                          </div>
                          {selectedFreeAgentStats[0] && (
                            <div className='free-agent-production'>
                              <span>Recent production</span>
                              <div>
                                {Object.entries(selectedFreeAgentStats[0])
                                  .filter(
                                    ([, value]) =>
                                      typeof value === 'number' && value > 0,
                                  )
                                  .slice(0, 4)
                                  .map(([name, value]) => (
                                    <span key={name}>
                                      {name
                                        .replace(
                                          /[A-Z]/g,
                                          (letter) => ` ${letter}`,
                                        )
                                        .trim()}{' '}
                                      <strong>{value}</strong>
                                    </span>
                                  ))}
                              </div>
                            </div>
                          )}
                        </div>
                        <div className='free-agent-offer-heading'>
                          <strong>Contract offer</strong>
                          <span>First-year cap space: {money(capSpace)}</span>
                        </div>
                        <div className='free-agent-offer-fields'>
                          <label>
                            <span>Length</span>
                            <div>
                              <input
                                name='years'
                                type='number'
                                min='1'
                                max={league.maxContractYears}
                                defaultValue={Math.min(
                                  league.maxContractYears,
                                  selectedFreeAgent.freeAgentPreferences
                                    ?.preferredYears ?? 2,
                                )}
                                disabled={!canSignFreeAgents}
                              />
                              <small>years</small>
                            </div>
                          </label>
                          <label>
                            <span>Annual salary</span>
                            <div>
                              <input
                                name='annualSalary'
                                type='number'
                                min='0'
                                max='100'
                                step='0.1'
                                defaultValue={freeAgentDemand(
                                  selectedFreeAgent,
                                  selectedFreeAgentStats,
                                )}
                                disabled={!canSignFreeAgents}
                              />
                              <small>$M</small>
                            </div>
                          </label>
                          <label>
                            <span>Signing bonus</span>
                            <div>
                              <input
                                name='signingBonus'
                                type='number'
                                min='0'
                                max='100'
                                step='0.1'
                                defaultValue='0'
                                disabled={!canSignFreeAgents}
                              />
                              <small>$M</small>
                            </div>
                          </label>
                          <label>
                            <span>Performance incentive</span>
                            <div>
                              <input
                                name='performanceBonus'
                                type='number'
                                min='0'
                                max='100'
                                step='0.1'
                                defaultValue='0'
                                disabled={!canSignFreeAgents}
                              />
                              <small>$M</small>
                            </div>
                            <small className='incentive-target'>
                              Earned at{' '}
                              {getPerformanceBonusTarget(
                                selectedFreeAgent.position,
                              )}
                              .
                            </small>
                          </label>
                          <label className='free-agent-style-field'>
                            <span>Salary structure</span>
                            <select
                              name='style'
                              defaultValue='even'
                              disabled={!canSignFreeAgents}>
                              <option value='even'>Even each year</option>
                              <option value='front-loaded'>
                                More at the beginning
                              </option>
                              <option value='back-loaded'>
                                More at the end
                              </option>
                            </select>
                          </label>
                          <label className='free-agent-style-field'>
                            <span>Additional option year</span>
                            <select
                              name='optionType'
                              defaultValue='none'
                              disabled={!canSignFreeAgents}>
                              <option value='none'>None</option>
                              <option value='team'>Team option</option>
                              <option value='player'>Player option</option>
                              <option value='both'>Both parties</option>
                            </select>
                          </label>
                        </div>
                        <div className='free-agent-offer-footer'>
                          <span>
                            Signing bonus is prorated across the contract.
                            Incentives are charged only when earned.
                          </span>
                          <button
                            className='button button-primary'
                            type='submit'
                            disabled={!canSignFreeAgents}>
                            Submit offer
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className='free-agent-offer free-agent-empty'>
                        <h4>No free agents available</h4>
                        <p>
                          Adjust your search or check back after contracts
                          expire.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {view === 'trades' && selectedTeam && tradePartner && (
            <div className='trade-market-layout'>
              <section className='panel trade-builder-panel'>
                <div className='panel-heading'>
                  <div>
                    <div className='section-kicker'>
                      FRONT OFFICE · NEGOTIATIONS
                    </div>
                    <h3>Build a trade</h3>
                  </div>
                  <label className='filter-select trade-partner-select'>
                    <span>TRADE WITH</span>
                    <select
                      aria-label='Select trade partner'
                      value={tradePartner.id}
                      onChange={(event) => {
                        setTradePartnerId(event.target.value);
                        clearTradeDraft();
                      }}>
                      {league.teams
                        .filter((team) => team.id !== selectedTeam.id)
                        .map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                <div className='trade-value-bar'>
                  <div>
                    <span>{selectedTeam.name} gives</span>
                    <strong>
                      {Math.round(offeredAssetValue).toLocaleString()}{' '}
                      <small>points</small>
                    </strong>
                  </div>
                  <span className='trade-value-versus'>⇄</span>
                  <div>
                    <span>{tradePartner.name} gives</span>
                    <strong>
                      {Math.round(requestedAssetValue).toLocaleString()}{' '}
                      <small>points</small>
                    </strong>
                  </div>
                </div>
                <div className='trade-list-controls'>
                  <label className='filter-select'>
                    <span>POSITION</span>
                    <select
                      aria-label='Filter trade players by position'
                      value={tradePositionFilter}
                      onChange={(event) =>
                        setTradePositionFilter(event.target.value)
                      }>
                      <option>All positions</option>
                      {tradePositionOptions.map((position) => (
                        <option key={position}>{position}</option>
                      ))}
                    </select>
                  </label>
                  <label className='filter-select'>
                    <span>SORT PLAYERS</span>
                    <select
                      aria-label='Sort trade players'
                      value={tradeSortBy}
                      onChange={(event) =>
                        setTradeSortBy(event.target.value as typeof tradeSortBy)
                      }>
                      <option value='value'>Trade value · high to low</option>
                      <option value='overall'>Overall · high to low</option>
                      <option value='age'>Age · young to old</option>
                      <option value='name'>Name · A to Z</option>
                    </select>
                  </label>
                  <span>
                    Position filter applies to players; picks stay visible.
                  </span>
                </div>
                <div className='trade-sides'>
                  <div className='trade-side'>
                    <div className='trade-side-heading'>
                      <strong>{selectedTeam.name}</strong>
                      <span>YOUR OFFER</span>
                    </div>
                    <div className='trade-asset-heading'>
                      Players · {sortedSelectedTradePlayers.length} shown ·{' '}
                      {tradeDraft.fromPlayerIds.length} selected
                    </div>
                    <div className='trade-asset-list'>
                      {sortedSelectedTradePlayers.map((player) => {
                        const value = getPlayerTradeValue(
                          player,
                          league.stats.playerSeasons.filter(
                            (entry) => entry.playerId === player.id,
                          ),
                        );
                        return (
                          <label className='trade-asset-row' key={player.id}>
                            <input
                              type='checkbox'
                              checked={tradeDraft.fromPlayerIds.includes(
                                player.id,
                              )}
                              disabled={!canManageSelectedTeam}
                              onChange={() =>
                                toggleTradeAsset('fromPlayerIds', player.id)
                              }
                            />
                            <span>
                              <strong>
                                #{player.number} {player.name}
                              </strong>
                              <small>
                                {player.position} · age {player.age} · OVR{' '}
                                {player.overall}
                                {player.yearsExp === 0 ? ' · rookie' : ''}
                              </small>
                            </span>
                            <b>{value.toLocaleString()}</b>
                          </label>
                        );
                      })}
                    </div>
                    <div className='trade-asset-heading'>
                      Draft picks · {selectedTeamPicks.length}
                    </div>
                    <div className='trade-pick-list'>
                      {selectedTeamPicks
                        .sort((a, b) => a.pickNumber - b.pickNumber)
                        .map((pick) => (
                          <label className='trade-pick-row' key={pick.id}>
                            <input
                              type='checkbox'
                              checked={tradeDraft.fromPickIds.includes(pick.id)}
                              onChange={() =>
                                toggleTradeAsset('fromPickIds', pick.id)
                              }
                            />
                            <span>
                              {pick.season} · Round {pick.round} · Pick{' '}
                              {pick.pickNumber}
                            </span>
                            <b>
                              {getDraftPickValue(
                                pick.pickNumber,
                              ).toLocaleString()}
                            </b>
                          </label>
                        ))}
                    </div>
                  </div>
                  <div className='trade-side'>
                    <div className='trade-side-heading'>
                      <strong>{tradePartner.name}</strong>
                      <span>CPU OFFER</span>
                    </div>
                    <div className='trade-asset-heading'>
                      Players · {sortedTradePartnerPlayers.length} shown ·{' '}
                      {tradeDraft.toPlayerIds.length} selected
                    </div>
                    <div className='trade-asset-list'>
                      {sortedTradePartnerPlayers.map((player) => {
                        const value = getPlayerTradeValue(
                          player,
                          league.stats.playerSeasons.filter(
                            (entry) => entry.playerId === player.id,
                          ),
                        );
                        return (
                          <label className='trade-asset-row' key={player.id}>
                            <input
                              type='checkbox'
                              checked={tradeDraft.toPlayerIds.includes(
                                player.id,
                              )}
                              disabled={!canManageSelectedTeam}
                              onChange={() =>
                                toggleTradeAsset('toPlayerIds', player.id)
                              }
                            />
                            <span>
                              <strong>
                                #{player.number} {player.name}
                              </strong>
                              <small>
                                {player.position} · age {player.age} · OVR{' '}
                                {player.overall}
                                {player.yearsExp === 0 ? ' · rookie' : ''}
                              </small>
                            </span>
                            <b>{value.toLocaleString()}</b>
                          </label>
                        );
                      })}
                    </div>
                    <div className='trade-asset-heading'>
                      Draft picks · {tradePartnerPicks.length}
                    </div>
                    <div className='trade-pick-list'>
                      {tradePartnerPicks
                        .sort((a, b) => a.pickNumber - b.pickNumber)
                        .map((pick) => (
                          <label className='trade-pick-row' key={pick.id}>
                            <input
                              type='checkbox'
                              checked={tradeDraft.toPickIds.includes(pick.id)}
                              onChange={() =>
                                toggleTradeAsset('toPickIds', pick.id)
                              }
                            />
                            <span>
                              {pick.season} · Round {pick.round} · Pick{' '}
                              {pick.pickNumber}
                            </span>
                            <b>
                              {getDraftPickValue(
                                pick.pickNumber,
                              ).toLocaleString()}
                            </b>
                          </label>
                        ))}
                    </div>
                  </div>
                </div>
                <div className='trade-builder-footer'>
                  <span>
                    Values weigh rating, age, experience, recent production, and
                    the draft-pick chart.
                  </span>
                  <div className='trade-builder-actions'>
                    <button
                      className='button button-subtle'
                      type='button'
                      onClick={suggestTradeOffers}
                      disabled={tradeDeadlineClosed || offeredAssetValue <= 0}>
                      Suggest CPU offers
                    </button>
                    <button
                      className='button button-primary'
                      type='button'
                      onClick={proposeTrade}
                      disabled={
                        tradeDeadlineClosed ||
                        offeredAssetValue <= 0 ||
                        requestedAssetValue <= 0
                      }>
                      Propose trade
                    </button>
                  </div>
                </div>
              </section>

              <section className='panel trade-offers-panel'>
                <div className='panel-heading'>
                  <div>
                    <div className='section-kicker'>CPU FRONT OFFICES</div>
                    <h3>Incoming offers</h3>
                  </div>
                  <button
                    className='button button-subtle'
                    type='button'
                    onClick={runCpuMarketNow}
                    disabled={tradeDeadlineClosed}>
                    Run extra market pass
                  </button>
                </div>
                <p className='panel-description'>
                  The CPU market runs automatically after each regular-season
                  week. CPU teams may trade with one another or send your
                  franchise an offer before the configured trade deadline.
                </p>
                {suggestedTradeOffers.length > 0 && (
                  <div className='suggested-trade-offers'>
                    <div className='trade-history-heading'>
                      <div className='section-kicker'>
                        MATCHED TO YOUR OFFER
                      </div>
                      <strong>Suggested CPU deals</strong>
                    </div>
                    {suggestedTradeOffers.map((offer) => {
                      const cpu = league.teams.find(
                        (team) => team.id === offer.fromTeamId,
                      );
                      const cpuValue =
                        pickValueForOffer(
                          offer.fromPickIds,
                          league.draftPicks,
                        ) +
                        playerValueForOffer(
                          offer.fromPlayerIds,
                          league.rosters,
                          league.stats.playerSeasons,
                        );
                      const userValue =
                        pickValueForOffer(offer.toPickIds, league.draftPicks) +
                        playerValueForOffer(
                          offer.toPlayerIds,
                          league.rosters,
                          league.stats.playerSeasons,
                        );
                      const cpuAssets = describeTradeAssets(
                        league,
                        offer.fromPlayerIds,
                        offer.fromPickIds,
                        true,
                      );
                      const userAssets = describeTradeAssets(
                        league,
                        offer.toPlayerIds,
                        offer.toPickIds,
                      );
                      return (
                        <article
                          className='suggested-trade-card'
                          key={offer.id}>
                          <div className='trade-offer-top'>
                            <strong>{cpu?.name ?? 'CPU team'}</strong>
                            <span>
                              {Math.round(cpuValue).toLocaleString()} vs.{' '}
                              {Math.round(userValue).toLocaleString()} pts
                            </span>
                          </div>
                          <p>
                            They send {cpuAssets.join(', ')} for your{' '}
                            {userAssets.join(', ')}.
                          </p>
                          <div className='trade-offer-actions'>
                            <button
                              className='button button-primary'
                              type='button'
                              onClick={() => acceptTradeOffer(offer)}
                              disabled={tradeDeadlineClosed}>
                              Accept suggestion
                            </button>
                            <button
                              className='button button-subtle'
                              type='button'
                              onClick={() =>
                                declineSuggestedTradeOffer(offer.id)
                              }>
                              Decline
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                <div className='trade-offer-list'>
                  {league.pendingTradeOffers
                    .filter((offer) => offer.toTeamId === selectedTeam.id)
                    .map((offer) => {
                      const cpu = league.teams.find(
                        (team) => team.id === offer.fromTeamId,
                      );
                      const sentValue =
                        pickValueForOffer(
                          offer.fromPickIds,
                          league.draftPicks,
                        ) +
                        playerValueForOffer(
                          offer.fromPlayerIds,
                          league.rosters,
                          league.stats.playerSeasons,
                        );
                      const requestedValue =
                        pickValueForOffer(offer.toPickIds, league.draftPicks) +
                        playerValueForOffer(
                          offer.toPlayerIds,
                          league.rosters,
                          league.stats.playerSeasons,
                        );
                      const offeredAssets = describeTradeAssets(
                        league,
                        offer.fromPlayerIds,
                        offer.fromPickIds,
                      );
                      const requestedAssets = describeTradeAssets(
                        league,
                        offer.toPlayerIds,
                        offer.toPickIds,
                      );
                      return (
                        <article className='trade-offer-card' key={offer.id}>
                          <div className='trade-offer-top'>
                            <strong>{cpu?.name ?? 'CPU team'} offer</strong>
                            <span>
                              {offer.season} · Week {offer.week}
                            </span>
                          </div>
                          <p>
                            They send {offeredAssets.join(', ')}{' '}
                            <b>
                              ({Math.round(sentValue).toLocaleString()} pts)
                            </b>{' '}
                            for {requestedAssets.join(', ')}{' '}
                            <b>
                              ({Math.round(requestedValue).toLocaleString()}{' '}
                              pts)
                            </b>
                            .
                          </p>
                          <div className='trade-offer-actions'>
                            <button
                              className='button button-primary'
                              type='button'
                              onClick={() => acceptTradeOffer(offer)}
                              disabled={tradeDeadlineClosed}>
                              Accept offer
                            </button>
                            <button
                              className='button button-subtle'
                              type='button'
                              onClick={() => declineTradeOffer(offer.id)}>
                              Decline
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  {league.pendingTradeOffers.every(
                    (offer) => offer.toTeamId !== selectedTeam.id,
                  ) && (
                    <div className='trade-empty-state'>
                      No CPU offers right now. Advance the season or run the
                      market to invite new offers.
                    </div>
                  )}
                </div>
                <div className='trade-history-heading'>
                  <div className='section-kicker'>COMPLETED DEALS</div>
                  <strong>Recent trade history</strong>
                </div>
                <div className='trade-history-list'>
                  {league.tradeHistory
                    .slice(-8)
                    .reverse()
                    .map((entry) => (
                      <div className='trade-history-row' key={entry.id}>
                        <span className='trade-history-icon'>
                          <Icon name='trades' size={15} />
                        </span>
                        <span>
                          <strong>{entry.summary}</strong>
                          <small>
                            {entry.season} · Week {entry.week}
                            {entry.forcedByRequest ? ' · player request' : ''}
                          </small>
                        </span>
                      </div>
                    ))}
                  {league.tradeHistory.length === 0 && (
                    <div className='trade-empty-state'>
                      Completed trades will appear here.
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {view === 'draft' && selectedTeam && (
            <section className='draft-hub'>
              <div className='draft-overview-grid'>
                <article className='draft-summary-card'>
                  <span>UPCOMING CLASS</span>
                  <strong>{league.draftClass.year}</strong>
                  <small>
                    {league.draftClass.prospects.length} generated prospects
                  </small>
                </article>
                <article className='draft-summary-card'>
                  <span>COLLEGE SEASON</span>
                  <strong>
                    {league.draftClass.weeksSimulated}
                    <small> / {league.seasonLength}</small>
                  </strong>
                  <small>
                    {league.draftClass.weeksSimulated <
                    Math.ceil(league.seasonLength / 2)
                      ? 'First-round projections arrive at midseason'
                      : `Latest mock: week ${league.draftClass.lastMockWeek || '—'} · ${
                          league.draftClass.mockDraft.some(
                            (pick) => pick.round === 3,
                          )
                            ? '3 rounds'
                            : league.draftClass.mockDraft.some(
                                  (pick) => pick.round === 2,
                                )
                              ? '2 rounds'
                              : '1 round'
                        }`}
                  </small>
                </article>
                <article className='draft-summary-card'>
                  <span>YOUR DRAFT PICKS</span>
                  <strong>
                    {
                      seasonDraftPicks.filter(
                        (pick) => pick.ownerTeamId === selectedTeam.id,
                      ).length
                    }
                  </strong>
                  <small>
                    {league.draftClass.status === 'complete'
                      ? 'Draft complete'
                      : 'Owned picks in this class'}
                  </small>
                </article>
                <article className='draft-summary-card'>
                  <span>CLASS STATUS</span>
                  <strong className='draft-status-value'>
                    {league.draftClass.status.toUpperCase()}
                  </strong>
                  <small>
                    {league.draftClass.status === 'scouting'
                      ? 'Prospect stock updates weekly'
                      : league.draftClass.status === 'ready'
                        ? 'Combine results are in'
                        : league.draftClass.status === 'drafting'
                          ? 'Live draft in progress'
                          : 'Rookie contracts ready'}
                  </small>
                </article>
              </div>

              <section className='panel draft-clock-panel'>
                <div className='draft-clock-copy'>
                  <div className='section-kicker'>THE ROAD TO DRAFT DAY</div>
                  {league.draftClass.status === 'scouting' && (
                    <>
                      <h3>College season in progress</h3>
                      <p>
                        Prospect performances and storylines update as you
                        advance. The first round appears at midseason, with
                        rounds two and three added later. Projections follow
                        current standings and roster needs.
                      </p>
                    </>
                  )}
                  {league.draftClass.status === 'ready' && (
                    <>
                      <h3>The {league.draftClass.year} class is ready</h3>
                      <p>
                        The college season is complete. Combine testing has
                        adjusted athletic ratings and potential ceilings.
                      </p>
                    </>
                  )}
                  {league.draftClass.status === 'drafting' && nextDraftPick && (
                    <>
                      <h3>
                        {nextDraftPick.ownerTeamId === selectedTeam.id
                          ? "You're on the clock"
                          : `${league.teams.find((team) => team.id === nextDraftPick.ownerTeamId)?.name ?? 'CPU team'} is on the clock`}
                      </h3>
                      <p>
                        Pick {nextDraftPick.pickNumber} · Round{' '}
                        {nextDraftPick.round} ·{' '}
                        {
                          league.draftClass.prospects.filter(
                            (prospect) => !prospect.draftedByTeamId,
                          ).length
                        }{' '}
                        prospects remain.
                      </p>
                    </>
                  )}
                  {league.draftClass.status === 'drafting' &&
                    !nextDraftPick && (
                      <>
                        <h3>Draft complete</h3>
                        <p>All available picks have been made.</p>
                      </>
                    )}
                  {league.draftClass.status === 'complete' && (
                    <>
                      <h3>
                        {league.offseasonStage === 'rookie-signing'
                          ? 'Sign your draft picks'
                          : 'Draft complete'}
                      </h3>
                      <p>
                        {league.offseasonStage === 'rookie-signing'
                          ? 'Set rookie salaries under the separate rookie cap before reviewing offseason development.'
                          : league.offseasonStage === 'progression'
                            ? 'Review player ratings and attribute changes before starting the next season.'
                            : 'The next prospect class begins its college season when the new season starts.'}
                      </p>
                    </>
                  )}
                </div>
                <div className='draft-clock-actions'>
                  {league.draftClass.status === 'ready' &&
                    league.currentWeek <= lastScheduleWeek && (
                      <button
                        className='button button-subtle'
                        type='button'
                        disabled>
                        Draft opens after the regular season
                      </button>
                    )}
                  {league.draftClass.status === 'ready' &&
                    league.currentWeek > lastScheduleWeek &&
                    !playoffsComplete && (
                      <button
                        className='button button-subtle'
                        type='button'
                        onClick={() => setView('playoffs')}>
                        Complete playoffs before the draft
                      </button>
                    )}
                  {league.draftClass.status === 'ready' &&
                    playoffsComplete &&
                    league.offseasonStage === 're-sign' && (
                      <button
                        className='button button-subtle'
                        type='button'
                        onClick={() => setView('free-agency')}>
                        Complete the re-signing period
                      </button>
                    )}
                  {league.draftClass.status === 'ready' &&
                    playoffsComplete &&
                    league.offseasonStage === 'free-agency' && (
                      <button
                        className='button button-subtle'
                        type='button'
                        onClick={() => setView('free-agency')}>
                        Close free agency before the draft
                      </button>
                    )}
                  {league.draftClass.status === 'ready' &&
                    playoffsComplete &&
                    league.offseasonStage === 'draft' && (
                      <button
                        className='button button-primary'
                        type='button'
                        onClick={startAnnualDraft}>
                        Start the {league.draftClass.year} draft
                      </button>
                    )}
                  {league.draftClass.status === 'drafting' &&
                    nextDraftPick?.ownerTeamId !== selectedTeam.id &&
                    nextDraftPick && (
                      <button
                        className='button button-primary'
                        type='button'
                        onClick={simulateToNextUserDraftPick}>
                        Simulate to my next pick
                      </button>
                    )}
                  {league.draftClass.status === 'drafting' &&
                    nextDraftPick?.ownerTeamId === selectedTeam.id && (
                      <>
                        <button
                          className='button button-subtle'
                          type='button'
                          onClick={() => setView('trades')}>
                          Explore draft-day trade
                        </button>
                        <button
                          className='button button-primary'
                          type='button'
                          onClick={makeUserDraftPick}>
                          Draft selected prospect
                        </button>
                      </>
                    )}
                  {league.draftClass.status === 'complete' && (
                    <button
                      className='button button-primary'
                      type='button'
                      onClick={() => {
                        if (league.offseasonStage === 'rookie-signing') {
                          setView('rookie-signing');
                        } else if (league.offseasonStage === 'progression') {
                          setView('progression');
                        } else {
                          prepareNextSeasonSchedule();
                        }
                      }}>
                      {league.offseasonStage === 'rookie-signing'
                        ? 'Sign rookie contracts'
                        : league.offseasonStage === 'progression'
                          ? 'Review player progression'
                          : 'Review next season schedule'}
                    </button>
                  )}
                  {league.draftClass.status === 'scouting' && (
                    <span className='draft-clock-note'>
                      Weekly college updates run alongside your league schedule.
                    </span>
                  )}
                </div>
              </section>

              <section className='panel draft-needs-panel'>
                <div>
                  <div className='section-kicker'>ROSTER PRIORITIES</div>
                  <h3>Positions to target</h3>
                  <p>
                    Suggested from your roster depth and the overall ratings of
                    your best players.
                  </p>
                </div>
                <div className='draft-needs-list'>
                  {Object.entries(selectedTeamNeeds)
                    .sort((first, second) => second[1] - first[1])
                    .slice(0, 5)
                    .map(([position, need], index) => (
                      <span key={position}>
                        <strong>{index + 1}</strong>
                        {position}
                        <small>{need.toFixed(1)} need</small>
                      </span>
                    ))}
                </div>
              </section>

              <div className='draft-content-grid'>
                <section className='panel draft-board-panel'>
                  <div className='panel-heading draft-board-heading'>
                    <div>
                      <div className='section-kicker'>
                        SCOUTING DEPARTMENT · CLASS OF {league.draftClass.year}
                      </div>
                      <h3>
                        Prospect board{' '}
                        <span className='count-badge'>
                          {
                            league.draftClass.prospects.filter(
                              (prospect) => !prospect.draftedByTeamId,
                            ).length
                          }
                        </span>
                      </h3>
                    </div>
                    <div className='draft-filters'>
                      <input
                        aria-label='Search prospects'
                        value={draftQuery}
                        onChange={(event) => setDraftQuery(event.target.value)}
                        placeholder='Name, school, position'
                      />
                      <select
                        aria-label='Filter prospects by position'
                        value={draftPositionFilter}
                        onChange={(event) =>
                          setDraftPositionFilter(event.target.value)
                        }>
                        <option>All positions</option>
                        {[
                          ...new Set(
                            league.draftClass.prospects.map(
                              (prospect) => prospect.position,
                            ),
                          ),
                        ]
                          .sort()
                          .map((position) => (
                            <option key={position}>{position}</option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div className='draft-prospect-list'>
                    {filteredProspects.map((prospect) => {
                      const range =
                        prospect.scoutingLevel >= 3
                          ? 0
                          : prospect.scoutingLevel === 2
                            ? 3
                            : prospect.scoutingLevel === 1
                              ? 7
                              : 12;
                      return (
                        <button
                          className={`draft-prospect-row ${viewedDraftProspect?.id === prospect.id ? 'selected' : ''}`}
                          type='button'
                          key={prospect.id}
                          onClick={() =>
                            setSelectedDraftProspectId(prospect.id)
                          }>
                          <span className='draft-prospect-rank'>
                            {prospect.mockRank ? `#${prospect.mockRank}` : '—'}
                          </span>
                          <span className='draft-prospect-main'>
                            <strong>
                              {prospect.name}
                              {prospect.collegePlayerOfTheYear && (
                                <span
                                  className='draft-award-icon'
                                  title='College Player of the Year'
                                  aria-label='College Player of the Year'>
                                  ★
                                </span>
                              )}
                            </strong>
                            <small>
                              {prospect.position} · {prospect.college} · Age{' '}
                              {prospect.age}
                            </small>
                          </span>
                          <span className='draft-prospect-grade'>
                            <strong>
                              {Math.max(40, prospect.overall - range)}-
                              {Math.min(99, prospect.overall + range)}
                            </strong>
                            <small>Projected OVR</small>
                          </span>
                          <span className='draft-prospect-potential'>
                            <strong>
                              {Math.max(
                                prospect.overall,
                                prospect.potential - range,
                              )}
                              -{Math.min(99, prospect.potential + range)}
                            </strong>
                            <small>Ceiling</small>
                          </span>
                        </button>
                      );
                    })}
                    {filteredProspects.length === 0 && (
                      <div className='draft-empty-state'>
                        No prospects match these filters.
                      </div>
                    )}
                  </div>
                </section>

                <aside className='draft-detail-column'>
                  {viewedDraftProspect ? (
                    <section className='panel prospect-detail-panel'>
                      <div className='section-kicker'>PLAYER EVALUATION</div>
                      <div className='prospect-detail-title'>
                        <div>
                          <h3>
                            {viewedDraftProspect.name}
                            {viewedDraftProspect.collegePlayerOfTheYear && (
                              <span
                                className='draft-award-icon'
                                title='College Player of the Year'
                                aria-label='College Player of the Year'>
                                ★
                              </span>
                            )}
                          </h3>
                          <p>
                            #{viewedDraftProspect.number ?? '—'} ·{' '}
                            {viewedDraftProspect.position} ·{' '}
                            {viewedDraftProspect.college} · Age{' '}
                            {viewedDraftProspect.age}
                          </p>
                        </div>
                        <span className='prospect-overall-chip'>
                          {viewedDraftProspect.scoutingLevel >= 3
                            ? viewedDraftProspect.overall
                            : `${Math.max(40, viewedDraftProspect.overall - (viewedDraftProspect.scoutingLevel ? 10 - viewedDraftProspect.scoutingLevel * 3 : 15))}-${Math.min(99, viewedDraftProspect.overall + (viewedDraftProspect.scoutingLevel ? 10 - viewedDraftProspect.scoutingLevel * 3 : 15))}`}
                        </span>
                      </div>
                      <div className='prospect-detail-meta'>
                        <span>
                          Potential{' '}
                          <strong>
                            {viewedDraftProspect.scoutingLevel >= 2
                              ? viewedDraftProspect.potential
                              : `${Math.max(viewedDraftProspect.overall, viewedDraftProspect.potential - 8)}+`}
                          </strong>
                        </span>
                        <span>
                          Scout report{' '}
                          <strong>{viewedDraftProspect.scoutingLevel}/3</strong>
                        </span>
                        <span>
                          Mock rank{' '}
                          <strong>
                            {viewedDraftProspect.mockRank
                              ? `#${viewedDraftProspect.mockRank}`
                              : 'Unranked'}
                          </strong>
                        </span>
                      </div>
                      <button
                        className='button button-subtle scout-action'
                        type='button'
                        onClick={scoutSelectedDraftProspect}
                        disabled={
                          viewedDraftProspect.scoutingLevel >= 3 ||
                          viewedDraftProspect.lastScoutedWeek ===
                            league.scoutingWeek ||
                          scoutingAssignmentsUsed >=
                            league.leagueRules.scoutsPerWeek
                        }>
                        Scout prospect ·{' '}
                        {viewedDraftProspect.scoutingLevel >= 3
                          ? 'Complete'
                          : viewedDraftProspect.lastScoutedWeek ===
                              league.scoutingWeek
                            ? 'Scouted this week'
                            : scoutingAssignmentsUsed >=
                                league.leagueRules.scoutsPerWeek
                              ? 'Weekly limit reached'
                              : `${3 - viewedDraftProspect.scoutingLevel} report${viewedDraftProspect.scoutingLevel === 2 ? '' : 's'} left`}
                      </button>
                      <p className='scouting-usage'>
                        Weekly assignments: {scoutingAssignmentsUsed}/
                        {league.leagueRules.scoutsPerWeek}
                      </p>
                      <div className='prospect-attribute-list'>
                        {Object.entries(viewedDraftProspect.attributes)
                          .sort((first, second) => second[1] - first[1])
                          .slice(
                            0,
                            viewedDraftProspect.scoutingLevel >= 3
                              ? 19
                              : viewedDraftProspect.scoutingLevel === 2
                                ? 10
                                : viewedDraftProspect.scoutingLevel === 1
                                  ? 4
                                  : 0,
                          )
                          .map(([attribute, rating]) => (
                            <div
                              className='prospect-attribute-row'
                              key={attribute}>
                              <span>
                                {attribute
                                  .replace(/[A-Z]/g, (letter) => ` ${letter}`)
                                  .toUpperCase()}
                              </span>
                              <strong>
                                {viewedDraftProspect.scoutingLevel >= 3
                                  ? rating
                                  : `${Math.max(40, rating - 6)}-${Math.min(99, rating + 6)}`}
                              </strong>
                              <span className='prospect-attribute-bar'>
                                <i style={{ width: `${rating}%` }} />
                              </span>
                            </div>
                          ))}
                        {viewedDraftProspect.scoutingLevel === 0 && (
                          <p className='panel-description'>
                            Scout this prospect to reveal projected strengths,
                            weaknesses, and a tighter attribute range.
                          </p>
                        )}
                      </div>
                      <div className='college-stat-block'>
                        <div className='section-kicker'>
                          COLLEGE PRODUCTION ·{' '}
                          {viewedDraftProspect.collegeStats.games} GAMES
                        </div>
                        <div className='college-stat-grid'>
                          <span>
                            Pass yards{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.passYards.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            Pass TD{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.passTouchdowns}
                            </strong>
                          </span>
                          <span>
                            Rush yards{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.rushYards.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            Rec yards{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.receivingYards.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            Receptions{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.receptions}
                            </strong>
                          </span>
                          <span>
                            Tackles{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.tackles}
                            </strong>
                          </span>
                          <span>
                            Sacks{' '}
                            <strong>
                              {viewedDraftProspect.collegeStats.sacks}
                            </strong>
                          </span>
                          <span>
                            INT{' '}
                            <strong>
                              {
                                viewedDraftProspect.collegeStats
                                  .defensiveInterceptions
                              }
                            </strong>
                          </span>
                        </div>
                      </div>
                      {viewedDraftProspect.combine && (
                        <div className='prospect-combine-block'>
                          <div className='section-kicker'>
                            POST-SEASON COMBINE
                          </div>
                          <div className='college-stat-grid'>
                            <span>
                              40-yard{' '}
                              <strong>
                                {viewedDraftProspect.combine.fortyYardDash}s
                              </strong>
                            </span>
                            <span>
                              Bench{' '}
                              <strong>
                                {viewedDraftProspect.combine.benchPress} reps
                              </strong>
                            </span>
                            <span>
                              Vertical{' '}
                              <strong>
                                {viewedDraftProspect.combine.verticalJump}&quot;
                              </strong>
                            </span>
                            <span>
                              Broad{' '}
                              <strong>
                                {viewedDraftProspect.combine.broadJump}&quot;
                              </strong>
                            </span>
                            <span>
                              3-cone{' '}
                              <strong>
                                {viewedDraftProspect.combine.threeCone}s
                              </strong>
                            </span>
                            <span>
                              Shuttle{' '}
                              <strong>
                                {viewedDraftProspect.combine.shuttle}s
                              </strong>
                            </span>
                            {viewedDraftProspect.combine.throwVelocity !==
                              undefined && (
                              <span>
                                Throw velo{' '}
                                <strong>
                                  {viewedDraftProspect.combine.throwVelocity}{' '}
                                  mph
                                </strong>
                              </span>
                            )}
                            {viewedDraftProspect.combine.targetAccuracy !==
                              undefined && (
                              <span>
                                Target accuracy{' '}
                                <strong>
                                  {viewedDraftProspect.combine.targetAccuracy}%
                                </strong>
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                      {viewedDraftProspect.draftedByTeamId && (
                        <div className='drafted-player-banner'>
                          Drafted by{' '}
                          {league.teams.find(
                            (team) =>
                              team.id === viewedDraftProspect.draftedByTeamId,
                          )?.name ?? 'a CPU team'}{' '}
                          · Pick {viewedDraftProspect.draftPickNumber}
                        </div>
                      )}
                    </section>
                  ) : (
                    <section className='panel prospect-detail-panel'>
                      <div className='draft-empty-state'>
                        Choose a prospect to view scouting details.
                      </div>
                    </section>
                  )}

                  {draftPositionFilter !== 'All positions' && (
                    <section className='panel draft-team-position-panel'>
                      <div className='draft-team-position-heading'>
                        <div>
                          <div className='section-kicker'>
                            YOUR ROSTER · {selectedTeam.name}
                          </div>
                          <h3>{draftPositionFilter} group</h3>
                        </div>
                        <div className='draft-team-position-rating'>
                          <span>GROUP OVR</span>
                          <strong>{draftPositionGroupOverall ?? '—'}</strong>
                        </div>
                      </div>
                      <div className='draft-team-position-list'>
                        {draftTeamPositionPlayers.map((player) => (
                          <button
                            className='draft-team-position-player'
                            type='button'
                            key={player.id}
                            onClick={() => setViewingPlayerId(player.id)}>
                            <span className='draft-team-position-player-copy'>
                              <strong>{player.name}</strong>
                              <small>
                                #{player.number} · {player.position}
                                {player.depthRole === 'starter'
                                  ? ' · Starter'
                                  : ''}
                              </small>
                            </span>
                            <strong className='draft-team-position-player-overall'>
                              {player.overall}
                            </strong>
                          </button>
                        ))}
                        {draftTeamPositionPlayers.length === 0 && (
                          <p className='draft-team-position-empty'>
                            No {draftPositionFilter} players are on your roster.
                          </p>
                        )}
                      </div>
                    </section>
                  )}

                  {league.draftClass.status === 'drafting' &&
                    nextDraftPick?.ownerTeamId === selectedTeam.id &&
                    viewedDraftProspect && (
                      <button
                        className='button button-primary draft-pick-button'
                        type='button'
                        onClick={makeUserDraftPick}>
                        Draft {viewedDraftProspect.name}
                      </button>
                    )}
                </aside>
              </div>

              <div className='draft-lower-grid'>
                <section className='panel draft-mock-panel'>
                  <div className='panel-heading'>
                    <div>
                      <div className='section-kicker'>CPU TEAM PROJECTIONS</div>
                      <h3>Weekly mock draft</h3>
                    </div>
                    <span className='settings-badge'>
                      {league.draftClass.lastMockWeek
                        ? `UPDATED · WEEK ${league.draftClass.lastMockWeek}`
                        : 'MIDSEASON ONWARD'}
                    </span>
                  </div>
                  {league.draftClass.mockDraft.length ? (
                    <div className='mock-draft-list'>
                      {league.draftClass.mockDraft.map((mockPick) => {
                        const prospect = league.draftClass.prospects.find(
                          (entry) => entry.id === mockPick.prospectId,
                        );
                        const team = league.teams.find(
                          (entry) => entry.id === mockPick.teamId,
                        );
                        return (
                          <div
                            className='mock-draft-row'
                            key={`${mockPick.pickId}-${mockPick.prospectId}`}>
                            <b>{mockPick.pickNumber}</b>
                            <span>{team?.name ?? 'CPU team'}</span>
                            <strong>{prospect?.name ?? 'Prospect'}</strong>
                            <small>
                              Round{' '}
                              {mockPick.round ??
                                Math.ceil(
                                  mockPick.pickNumber / league.teams.length,
                                )}{' '}
                              · {prospect?.position} · {prospect?.college}
                            </small>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className='draft-empty-state'>
                      The first-round projection begins at midseason and expands
                      to rounds two and three late in the college season. All
                      first-round slots reflect current standings.
                    </div>
                  )}
                </section>
                <section className='panel draft-story-panel'>
                  <div className='panel-heading'>
                    <div>
                      <div className='section-kicker'>CAMPUS WATCH</div>
                      <h3>Weekly storylines</h3>
                    </div>
                    <span className='settings-badge'>
                      {league.draftClass.storylines.length} UPDATES
                    </span>
                  </div>
                  <div className='draft-story-list'>
                    {league.draftClass.storylines
                      .slice(-12)
                      .reverse()
                      .map((story) => (
                        <article
                          className={`draft-story-item story-${story.category}`}
                          key={story.id}>
                          <span>WEEK {story.week}</span>
                          <strong>{story.headline}</strong>
                          <p>{story.detail}</p>
                        </article>
                      ))}
                    {league.draftClass.storylines.length === 0 && (
                      <div className='draft-empty-state'>
                        College performances will appear here as you advance the
                        season.
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {league.draftClass.status === 'drafting' &&
                nextDraftPick?.ownerTeamId === selectedTeam.id && (
                  <div className='draft-need-note'>
                    <strong>{selectedTeam.name} needs</strong>
                    {Object.entries(selectedTeamDraftNeeds)
                      .sort((first, second) => second[1] - first[1])
                      .slice(0, 4)
                      .map(([position, score]) => (
                        <span key={position}>
                          {position} <b>{score.toFixed(1)}</b>
                        </span>
                      ))}
                  </div>
                )}
            </section>
          )}

          {view === 'rookie-signing' && (
            <section className='rookie-signing-page'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>ROOKIE CONTRACT WINDOW</div>
                  <h3>Sign your draft picks</h3>
                  <p className='panel-description'>
                    Set each rookie&apos;s annual salary from the separate{' '}
                    {money(league.rookieCap)} rookie cap. Signed rookie salaries
                    do not use regular salary-cap space this season.
                  </p>
                </div>
                {league.offseasonStage === 'rookie-signing' && (
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={closeRookieSigningPeriod}>
                    Finish rookie signing
                  </button>
                )}
              </div>
              {league.offseasonStage !== 'rookie-signing' ? (
                <div className='panel progression-empty'>
                  Rookie signing is not currently open.
                </div>
              ) : (
                <div className='rookie-signing-teams'>
                  {league.managedTeamIds.map((teamId) => {
                    const team = league.teams.find(
                      (entry) => entry.id === teamId,
                    );
                    if (!team) return null;
                    const rookies = (league.rosters[teamId] ?? []).filter(
                      (player) => player.draftYear === league.draftClass.year,
                    );
                    const rookieCapUsed = rookies
                      .filter((player) => player.rookieCapExempt)
                      .reduce((total, player) => total + player.salary, 0);
                    return (
                      <section
                        className='panel rookie-signing-team'
                        key={teamId}>
                        <div className='panel-heading'>
                          <div>
                            <div className='section-kicker'>
                              MANAGED FRANCHISE
                            </div>
                            <h3>{team.name}</h3>
                          </div>
                          <span className='settings-badge'>
                            ROOKIE CAP {money(rookieCapUsed)} /{' '}
                            {money(league.rookieCap)}
                          </span>
                        </div>
                        {rookies.length ? (
                          <div className='rookie-signing-list'>
                            {rookies.map((player) => (
                              <article
                                className='rookie-signing-row'
                                key={player.id}>
                                <div className='rookie-signing-player'>
                                  <PlayerLikeness
                                    playerId={player.id}
                                    tone={player.likenessTone}
                                    primaryColor={
                                      team.colors?.primary ?? '#34445C'
                                    }
                                  />
                                  <div>
                                    <strong>{player.name}</strong>
                                    <span>
                                      {player.position} · OVR {player.overall} ·{' '}
                                      {player.yearsExp ?? 0} years experience
                                    </span>
                                  </div>
                                </div>
                                {player.rookieContractSigned ? (
                                  <div className='rookie-signing-status'>
                                    <strong>
                                      {money(player.salary)} / year
                                    </strong>
                                    <span>Signed · Rookie cap</span>
                                  </div>
                                ) : (
                                  <>
                                    <label className='rookie-offer-field'>
                                      <span>Annual salary ($M)</span>
                                      <input
                                        aria-label={`${player.name} rookie salary`}
                                        type='number'
                                        min='0.75'
                                        max={league.rookieCap}
                                        step='0.05'
                                        value={
                                          player.rookieContractSalary ?? 0.75
                                        }
                                        onChange={(event) =>
                                          updateRookieOffer(
                                            teamId,
                                            player.id,
                                            event.target.value,
                                          )
                                        }
                                      />
                                    </label>
                                    <div className='rookie-signing-actions'>
                                      <button
                                        className='button button-primary'
                                        type='button'
                                        onClick={() =>
                                          signRookiePick(teamId, player.id)
                                        }
                                        disabled={
                                          rookieCapUsed +
                                            (player.rookieContractSalary ?? 0) >
                                            league.rookieCap ||
                                          (player.rookieContractSalary ?? 0) <
                                            0.75
                                        }>
                                        Sign pick
                                      </button>
                                      <button
                                        className='button button-subtle'
                                        type='button'
                                        onClick={() =>
                                          declineRookiePick(teamId, player.id)
                                        }>
                                        Decline
                                      </button>
                                    </div>
                                  </>
                                )}
                              </article>
                            ))}
                          </div>
                        ) : (
                          <p className='progression-empty'>
                            No draft picks to sign for this franchise.
                          </p>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {view === 'progression' && (
            <section className='player-progression-page'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>
                    OFFSEASON PLAYER DEVELOPMENT
                  </div>
                  <h3>Player progression</h3>
                  <p className='panel-description'>
                    Review every player&apos;s overall and attribute changes
                    from the season. Performance drives growth, aging varies by
                    position, and severe injuries can lower a player&apos;s
                    potential ceiling. Select a player to open their development
                    card.
                  </p>
                </div>
                {league.offseasonStage === 'progression' && (
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={prepareNextSeasonSchedule}>
                    Review next season schedule
                  </button>
                )}
              </div>
              {league.offseasonStage !== 'progression' ? (
                <div className='panel progression-empty'>
                  Player progression becomes available after rookie signing.
                </div>
              ) : (
                <>
                  <div className='progression-controls'>
                    <label>
                      <span>Team</span>
                      <select
                        aria-label='Filter progression by team'
                        value={progressionTeamFilter}
                        onChange={(event) =>
                          setProgressionTeamFilter(event.target.value)
                        }>
                        <option value='selected'>
                          {selectedTeam.name} (selected team)
                        </option>
                        <option value='all'>All teams</option>
                        {league.teams
                          .filter((team) => team.id !== selectedTeam.id)
                          .map((team) => (
                            <option key={team.id} value={team.id}>
                              {team.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      <span>Sort by</span>
                      <select
                        aria-label='Sort player progression'
                        value={progressionSort}
                        onChange={(event) => {
                          if (
                            event.target.value === 'change' ||
                            event.target.value === 'old' ||
                            event.target.value === 'new'
                          ) {
                            setProgressionSort(event.target.value);
                          }
                        }}>
                        <option value='change'>Overall change</option>
                        <option value='old'>Old overall</option>
                        <option value='new'>New overall</option>
                      </select>
                    </label>
                    <span className='progression-count'>
                      {progressionChanges.length} players
                    </span>
                  </div>
                  {progressionChanges.length ? (
                    <div className='progression-table-wrap'>
                      <table className='progression-table'>
                        <thead>
                          <tr>
                            <th>Player</th>
                            <th>Team</th>
                            <th>Pos</th>
                            <th>Age</th>
                            <th>Old OVR</th>
                            <th>New OVR</th>
                            <th>Change</th>
                          </tr>
                        </thead>
                        <tbody>
                          {progressionChanges.map((entry) => {
                            const change =
                              entry.player.overall - entry.oldOverall;
                            return (
                              <tr key={entry.id}>
                                <td>
                                  <button
                                    className='progression-player-link'
                                    type='button'
                                    onClick={() =>
                                      setViewingProgressionChangeId(entry.id)
                                    }>
                                    <PlayerLikeness
                                      playerId={entry.player.id}
                                      tone={entry.player.likenessTone}
                                      primaryColor={
                                        league.teams.find(
                                          (team) => team.id === entry.teamId,
                                        )?.colors?.primary ?? '#34445C'
                                      }
                                    />
                                    <span>{entry.player.name}</span>
                                  </button>
                                </td>
                                <td>{entry.teamName}</td>
                                <td>{entry.player.position}</td>
                                <td>{entry.player.age}</td>
                                <td>{entry.oldOverall}</td>
                                <td>{entry.player.overall}</td>
                                <td
                                  className={
                                    change > 0
                                      ? 'progression-change-up'
                                      : change < 0
                                        ? 'progression-change-down'
                                        : ''
                                  }>
                                  {change > 0 ? '+' : ''}
                                  {change}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className='panel progression-empty'>
                      No player progression records are available for this
                      filter.
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {view === 'league' && canAccessLeagueSetup && (
            <div className='league-setup-page'>
              <div className='setup-save-toolbar'>
                <div>
                  <strong>
                    {league.saveStarted
                      ? playoffsComplete
                        ? 'Offseason controls are open'
                        : 'Season controls are locked'
                      : 'Set up your new league'}
                  </strong>
                  <span>
                    {league.saveStarted
                      ? playoffsComplete
                        ? 'Choose managed teams and adjust settings before the next season.'
                        : 'Team and league changes reopen after the playoff bracket is complete.'
                      : `${league.managedTeamIds.length} managed ${league.managedTeamIds.length === 1 ? 'team' : 'teams'} selected · Other teams remain viewable.`}
                  </span>
                </div>
                <div className='setup-save-toolbar-actions'>
                  <button
                    className='button button-subtle'
                    type='button'
                    onClick={startNewSave}>
                    Return to main menu
                  </button>
                  {!league.saveStarted && (
                    <button
                      className='button button-primary'
                      type='button'
                      onClick={startLeagueSave}
                      disabled={
                        league.teams.length % 2 !== 0 ||
                        league.managedTeamIds.length === 0
                      }>
                      Start league save
                    </button>
                  )}
                </div>
              </div>
              {!canEditLeagueSettings && (
                <div className='schedule-validation-note' role='status'>
                  League setup is read-only during the season. Settings, team
                  selection, and roster moves unlock in the offseason after
                  playoffs.
                </div>
              )}
              <nav
                className='league-setup-tabs'
                role='tablist'
                aria-label='League setup steps'>
                {LEAGUE_SETUP_TABS.map((tab) => (
                  <button
                    className={`league-setup-tab ${leagueSetupTab === tab.id ? 'active' : ''}`}
                    id={`league-setup-tab-${tab.id}`}
                    key={tab.id}
                    type='button'
                    role='tab'
                    aria-selected={leagueSetupTab === tab.id}
                    aria-controls='league-setup-panel'
                    onClick={() => setLeagueSetupTab(tab.id)}>
                    <span>{tab.step}</span>
                    {tab.label}
                  </button>
                ))}
              </nav>
              <fieldset
                className='league-settings-fieldset'
                disabled={!canEditLeagueSettings}>
                <div
                  className='league-layout'
                  id='league-setup-panel'
                  role='tabpanel'
                  aria-labelledby={`league-setup-tab-${leagueSetupTab}`}>
                  {leagueSetupTab === 'league' && (
                    <section className='panel settings-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>FRANCHISE START</div>
                          <h3>Season & team</h3>
                        </div>
                        <span className='settings-badge'>
                          {league.stats.currentSeason} SEASON
                        </span>
                      </div>
                      <p className='panel-description'>
                        Choose one or more teams to manage, or browse any other
                        franchise in read-only mode. Historical seasons use
                        generated players.
                      </p>
                      {league.teams.length % 2 !== 0 && (
                        <div className='schedule-validation-note' role='status'>
                          Schedules require an even number of teams. Add or
                          remove one more franchise before randomizing or
                          simulating.
                        </div>
                      )}
                      <div className='settings-fields'>
                        <label className='setting-row'>
                          <span className='setting-copy'>
                            <strong>Game mode</strong>
                            <small>
                              Advanced is playable now; other modes are planned.
                            </small>
                          </span>
                          <span className='setting-control'>
                            <select
                              aria-label='Game mode'
                              value={league.gameMode}
                              onChange={(event) => {
                                const mode = event.target.value;
                                if (!isGameMode(mode)) return;
                                if (mode !== 'advanced') {
                                  setNotice(
                                    `${mode === 'simple' ? 'Simple' : 'Fantasy'} mode is coming later.`,
                                  );
                                  return;
                                }
                                setLeague((current) => ({
                                  ...current,
                                  gameMode: mode,
                                }));
                              }}>
                              <option value='advanced'>Advanced</option>
                              <option value='simple' disabled>
                                Simple · coming later
                              </option>
                              <option value='fantasy' disabled>
                                Fantasy · coming later
                              </option>
                            </select>
                          </span>
                        </label>
                        <label className='setting-row'>
                          <span className='setting-copy'>
                            <strong>Season</strong>
                            <small>Past seasons use generic players</small>
                          </span>
                          <span className='setting-control'>
                            <select
                              aria-label='Select league season'
                              value={league.stats.currentSeason}
                              onChange={(event) =>
                                chooseSeason(event.target.value)
                              }>
                              {Array.from(
                                { length: 107 },
                                (_, index) => 2026 - index,
                              ).map((season) => (
                                <option key={season} value={season}>
                                  {season}
                                </option>
                              ))}
                            </select>
                          </span>
                        </label>
                        <SwitchSetting
                          label='Generate players for this season'
                          detail='Replaces all team rosters with fresh players before a save starts'
                          checked={
                            league.useGeneratedCurrentSeasonPlayers === true
                          }
                          disabled={league.saveStarted}
                          onChange={setCurrentSeasonRosterMode}
                        />
                      </div>
                      <div className='setup-actions'>
                        <SwitchSetting
                          label='God Mode'
                          detail='Edit player data, contracts, attributes, and stats from player cards'
                          checked={league.godMode}
                          onChange={(checked) =>
                            setLeague((current) => ({
                              ...current,
                              godMode: checked,
                            }))
                          }
                        />
                      </div>
                      <p className='rules-note'>
                        <span className='rules-note-icon'>i</span>
                        <span>
                          Schedule edits apply to the active season before it
                          starts. Future seasons receive a newly randomized
                          schedule.
                        </span>
                      </p>
                    </section>
                  )}

                  {leagueSetupTab === 'financial' && (
                    <section className='panel settings-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>TEAM ECONOMY</div>
                          <h3>Financial settings</h3>
                        </div>
                        <span className='settings-badge'>CONTRACT RULES</span>
                      </div>
                      <div className='settings-fields'>
                        <NumberSetting
                          label='Salary cap'
                          detail='Annual team spending limit'
                          value={league.salaryCap}
                          suffix='$M'
                          min={50}
                          max={500}
                          step={5}
                          onChange={(value) =>
                            updateSetting('salaryCap', value)
                          }
                        />
                        <NumberSetting
                          label='Rookie cap'
                          detail='Per-team draft class budget, separate from the salary cap'
                          value={league.rookieCap}
                          suffix='$M'
                          min={5}
                          max={100}
                          step={1}
                          onChange={(value) =>
                            updateSetting('rookieCap', value)
                          }
                        />
                        <NumberSetting
                          label='Maximum contract length'
                          detail='Longest contract a team may offer'
                          value={league.maxContractYears}
                          suffix='years'
                          min={1}
                          max={6}
                          onChange={(value) =>
                            updateSetting('maxContractYears', value)
                          }
                        />
                      </div>
                    </section>
                  )}

                  {leagueSetupTab === 'rules' && (
                    <section className='panel settings-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>LEAGUE RULES</div>
                          <h3>Game, roster & transaction rules</h3>
                        </div>
                        <span className='settings-badge'>CUSTOMIZE</span>
                      </div>
                      <div className='settings-fields'>
                        <NumberSetting
                          label='Trade deadline week'
                          detail='Set 0 to allow trades throughout the season'
                          value={league.leagueRules.tradeDeadlineWeek}
                          suffix='week'
                          min={0}
                          max={lastScheduleWeek}
                          onChange={(value) =>
                            updateLeagueRule('tradeDeadlineWeek', value)
                          }
                        />
                        <NumberSetting
                          label='Minimum roster size'
                          detail='Roster CSV imports are filled with generated players up to this count'
                          value={league.leagueRules.minimumRosterSize}
                          suffix='players'
                          min={11}
                          max={70}
                          onChange={(value) =>
                            updateLeagueRule('minimumRosterSize', value)
                          }
                        />
                        <NumberSetting
                          label='Quarter length'
                          detail='Player and scoring stats scale with total game time'
                          value={league.leagueRules.quarterLengthMinutes}
                          suffix='minutes'
                          min={5}
                          max={20}
                          onChange={(value) =>
                            updateLeagueRule('quarterLengthMinutes', value)
                          }
                        />
                        <NumberSetting
                          label='Quarters per game'
                          detail='Together with quarter length, controls game duration'
                          value={league.leagueRules.quartersPerGame}
                          suffix='quarters'
                          min={2}
                          max={6}
                          onChange={(value) =>
                            updateLeagueRule('quartersPerGame', value)
                          }
                        />
                        <NumberSetting
                          label='Timeouts per half'
                          detail='Available to each team in each half'
                          value={league.leagueRules.timeoutsPerHalf}
                          suffix='timeouts'
                          min={0}
                          max={5}
                          onChange={(value) =>
                            updateLeagueRule('timeoutsPerHalf', value)
                          }
                        />
                        <NumberSetting
                          label='Injured reserve minimum'
                          detail='Minimum weeks out before a player can return from IR'
                          value={league.leagueRules.injuryReserveMinimumWeeks}
                          suffix='weeks'
                          min={1}
                          max={12}
                          onChange={(value) =>
                            updateLeagueRule('injuryReserveMinimumWeeks', value)
                          }
                        />
                        <NumberSetting
                          label='Draft rounds'
                          detail='Number of rounds in each annual draft'
                          value={league.leagueRules.draftRounds}
                          suffix='rounds'
                          min={1}
                          max={20}
                          onChange={(value) =>
                            updateLeagueRule('draftRounds', value)
                          }
                        />
                        <NumberSetting
                          label='Scouting assignments per week'
                          detail='Maximum prospect reports your staff can complete each week'
                          value={league.leagueRules.scoutsPerWeek}
                          suffix='players'
                          min={1}
                          max={20}
                          onChange={(value) =>
                            updateLeagueRule('scoutsPerWeek', value)
                          }
                        />
                        <SwitchSetting
                          label='Snake draft order'
                          detail='Reverse the order in every even-numbered round'
                          checked={league.leagueRules.snakeDraft}
                          onChange={(checked) =>
                            updateLeagueRule('snakeDraft', checked)
                          }
                        />
                      </div>
                      <div className='schedule-rule-list trade-aggression-settings'>
                        <RangeSetting
                          label='CPU player trade aggressiveness'
                          detail='How often CPU teams pursue player deals'
                          value={
                            league.leagueRules.cpuPlayerTradeAggressiveness
                          }
                          onChange={(value) =>
                            updateLeagueRule(
                              'cpuPlayerTradeAggressiveness',
                              value,
                            )
                          }
                        />
                        <RangeSetting
                          label='CPU draft-pick trade aggressiveness'
                          detail='How willing CPU teams are to offer or accept picks'
                          value={league.leagueRules.cpuPickTradeAggressiveness}
                          onChange={(value) =>
                            updateLeagueRule(
                              'cpuPickTradeAggressiveness',
                              value,
                            )
                          }
                        />
                      </div>
                    </section>
                  )}

                  {leagueSetupTab === 'schedule' && (
                    <section className='panel settings-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>REGULAR SEASON</div>
                          <h3>Season structure</h3>
                        </div>
                        <span className='settings-badge'>
                          {Object.values(league.teamByeWeeks).flat().length}{' '}
                          TEAM BYES
                        </span>
                      </div>
                      <div className='settings-fields'>
                        <NumberSetting
                          label='Regular season games'
                          detail='Games scheduled for each team'
                          value={league.scheduleSettings.regularSeasonGames}
                          suffix='games'
                          min={1}
                          max={30}
                          onChange={(value) =>
                            updateScheduleSetting('regularSeasonGames', value)
                          }
                        />
                        <NumberSetting
                          label='Season length'
                          detail='At least 10 calendar weeks for international games and post-game byes'
                          value={league.scheduleSettings.seasonLength}
                          suffix='weeks'
                          min={10}
                          max={30}
                          onChange={(value) =>
                            updateScheduleSetting('seasonLength', value)
                          }
                        />
                        <NumberSetting
                          label='Start week'
                          detail='Week number for the first regular-season game'
                          value={league.scheduleSettings.startWeek}
                          suffix='week'
                          min={1}
                          max={20}
                          onChange={(value) =>
                            updateScheduleSetting('startWeek', value)
                          }
                        />
                        <NumberSetting
                          label='Preseason length'
                          detail='Preseason weeks before the regular season'
                          value={league.scheduleSettings.preseasonWeeks}
                          suffix='weeks'
                          min={0}
                          max={6}
                          onChange={(value) =>
                            updateScheduleSetting('preseasonWeeks', value)
                          }
                        />
                      </div>
                      <div className='settings-fields'>
                        <NumberSetting
                          label='Bye window starts'
                          detail='Earliest season week a team can rest'
                          value={league.scheduleSettings.byeStartWeek}
                          suffix='week'
                          min={league.scheduleSettings.startWeek}
                          max={lastScheduleWeek}
                          onChange={(value) =>
                            updateScheduleSetting('byeStartWeek', value)
                          }
                        />
                        <NumberSetting
                          label='Bye window ends'
                          detail='Latest season week a team can rest'
                          value={league.scheduleSettings.byeEndWeek}
                          suffix='week'
                          min={league.scheduleSettings.startWeek}
                          max={lastScheduleWeek}
                          onChange={(value) =>
                            updateScheduleSetting('byeEndWeek', value)
                          }
                        />
                        <NumberSetting
                          label='Maximum byes per week'
                          detail='League-wide limit for each week'
                          value={league.scheduleSettings.maxByesPerWeek}
                          suffix='teams'
                          min={2}
                          max={league.teams.length}
                          onChange={(value) =>
                            updateScheduleSetting('maxByesPerWeek', value)
                          }
                        />
                        <NumberSetting
                          label='Maximum primetime games per team'
                          detail='Per-season limit, except major-market teams'
                          value={
                            league.scheduleSettings.maxPrimetimeGamesPerTeam
                          }
                          suffix='games'
                          min={0}
                          max={Math.min(
                            10,
                            league.scheduleSettings.seasonLength,
                          )}
                          onChange={(value) =>
                            updateScheduleSetting(
                              'maxPrimetimeGamesPerTeam',
                              value,
                            )
                          }
                        />
                      </div>
                      <div className='game-day-settings'>
                        <strong>Allowed game days</strong>
                        <div className='game-day-options'>
                          {[
                            'Wednesday',
                            'Thursday',
                            'Friday',
                            'Saturday',
                            'Sunday',
                            'Monday',
                          ].map((day) => (
                            <label key={day}>
                              <input
                                type='checkbox'
                                checked={league.scheduleSettings.gameDays.includes(
                                  day,
                                )}
                                onChange={() => toggleGameDay(day)}
                              />
                              <span>{day}</span>
                            </label>
                          ))}
                        </div>
                        <label className='thanksgiving-host-setting'>
                          <input
                            type='checkbox'
                            checked={
                              league.scheduleSettings
                                .detroitDallasThanksgivingHosts
                            }
                            onChange={(event) =>
                              updateScheduleSetting(
                                'detroitDallasThanksgivingHosts',
                                event.target.checked,
                              )
                            }
                          />
                          <span>
                            Detroit and Dallas host Thanksgiving games
                          </span>
                        </label>
                      </div>
                      <p className='rules-note'>
                        <span className='rules-note-icon'>i</span>
                        <span>
                          One Thursday Night game is scheduled except in week
                          one, the final week, and Thanksgiving week; each week
                          has one Sunday Night game and one Monday Night game,
                          with two Monday games in three middle weeks. The final
                          four weeks each have three Saturday games.
                          Thanksgiving week has one Wednesday game, three
                          Thursday games, and one Friday game; no teams receive
                          a bye that week. A game is scheduled on
                          Christmas&apos;s calendar day. Other selected
                          Wednesday, Friday, and Saturday games are limited to
                          later season weeks.
                        </span>
                      </p>
                    </section>
                  )}

                  {leagueSetupTab === 'schedule' && (
                    <section className='panel settings-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>
                            NFL-STYLE MATCHUP FORMULA
                          </div>
                          <h3>Opponent rotations</h3>
                        </div>
                        <span className='settings-badge'>EDITABLE</span>
                      </div>
                      <div className='settings-fields'>
                        <NumberSetting
                          label='Division meetings'
                          detail='Games against each divisional opponent'
                          value={league.scheduleSettings.divisionMeetings}
                          suffix='games'
                          min={1}
                          max={4}
                          onChange={(value) =>
                            updateScheduleSetting('divisionMeetings', value)
                          }
                        />
                        <NumberSetting
                          label='Other-conference opponents'
                          detail='Unique opponents from other conferences'
                          value={
                            league.scheduleSettings.otherConferenceOpponents
                          }
                          suffix='opponents'
                          min={0}
                          max={Math.max(0, league.teams.length - 1)}
                          onChange={(value) =>
                            updateScheduleSetting(
                              'otherConferenceOpponents',
                              value,
                            )
                          }
                        />
                      </div>
                      <div className='schedule-rule-list'>
                        <SwitchSetting
                          label='Divisional games'
                          detail='Prioritize a divisional matchup in the final week'
                          checked={league.scheduleSettings.divisionGamesEnabled}
                          onChange={(checked) =>
                            updateScheduleSetting(
                              'divisionGamesEnabled',
                              checked,
                            )
                          }
                        />
                        <SwitchSetting
                          label='Same-conference division rotation'
                          detail='Play every team in a rotating division'
                          checked={
                            league.scheduleSettings.conferenceRotationEnabled
                          }
                          onChange={(checked) =>
                            updateScheduleSetting(
                              'conferenceRotationEnabled',
                              checked,
                            )
                          }
                        />
                        <SwitchSetting
                          label='Other-conference division rotation'
                          detail='Play every team in a rotating opposing-conference division'
                          checked={
                            league.scheduleSettings
                              .interConferenceRotationEnabled
                          }
                          onChange={(checked) =>
                            updateScheduleSetting(
                              'interConferenceRotationEnabled',
                              checked,
                            )
                          }
                        />
                        <SwitchSetting
                          label='Same-place conference games'
                          detail='Match prior-season standings positions across other divisions'
                          checked={
                            league.scheduleSettings.conferencePlacementEnabled
                          }
                          onChange={(checked) =>
                            updateScheduleSetting(
                              'conferencePlacementEnabled',
                              checked,
                            )
                          }
                        />
                        <SwitchSetting
                          label='Same-place interconference game'
                          detail='Rotate a prior-season placement matchup across conferences'
                          checked={
                            league.scheduleSettings
                              .interConferencePlacementEnabled
                          }
                          onChange={(checked) =>
                            updateScheduleSetting(
                              'interConferencePlacementEnabled',
                              checked,
                            )
                          }
                        />
                      </div>
                    </section>
                  )}

                  {leagueSetupTab === 'postseason' && (
                    <section className='panel settings-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>POSTSEASON</div>
                          <h3>Playoff format</h3>
                        </div>
                        <span className='settings-badge'>
                          {league.playoffTeams} QUALIFIERS
                        </span>
                      </div>
                      <div className='settings-fields'>
                        <NumberSetting
                          label='Playoff qualifiers'
                          detail='Total teams advancing'
                          value={league.playoffTeams}
                          suffix='teams'
                          min={2}
                          max={league.teams.length}
                          onChange={(value) =>
                            updateSetting('playoffTeams', value)
                          }
                        />
                        <NumberSetting
                          label='Playoff length'
                          detail='Maximum rounds in the postseason'
                          value={league.playoffWeeks}
                          suffix='rounds'
                          min={1}
                          max={6}
                          onChange={(value) =>
                            updateSetting('playoffWeeks', value)
                          }
                        />
                        <NumberSetting
                          label={
                            league.playoffSettings.conferenceBrackets === false
                              ? 'Wild cards'
                              : 'Wild cards per conference'
                          }
                          detail='Additional non-division winners admitted'
                          value={
                            league.playoffSettings.wildcardTeamsPerConference
                          }
                          suffix='teams'
                          min={0}
                          max={Math.max(0, league.playoffTeams)}
                          onChange={(value) =>
                            updatePlayoffSetting(
                              'wildcardTeamsPerConference',
                              value,
                            )
                          }
                        />
                        <NumberSetting
                          label={
                            league.playoffSettings.conferenceBrackets === false
                              ? 'First-round byes'
                              : 'First-round byes per conference'
                          }
                          detail='Top seeds skip the opening round'
                          value={league.playoffSettings.byesPerConference}
                          suffix='teams'
                          min={0}
                          max={Math.max(
                            0,
                            Math.floor(
                              league.playoffTeams /
                                Math.max(
                                  1,
                                  league.playoffSettings.conferenceBrackets ===
                                    false
                                    ? 1
                                    : conferenceNames.length,
                                ),
                            ),
                          )}
                          onChange={(value) =>
                            updatePlayoffSetting('byesPerConference', value)
                          }
                        />
                      </div>
                      <div className='schedule-rule-list'>
                        <SwitchSetting
                          label='Separate conference brackets'
                          detail='Keep teams on each side of the bracket in their conference'
                          checked={
                            league.playoffSettings.conferenceBrackets !== false
                          }
                          onChange={(checked) =>
                            updatePlayoffSetting('conferenceBrackets', checked)
                          }
                        />
                        <SwitchSetting
                          label='Division winners qualify'
                          detail='Reserve playoff spots for division champions'
                          checked={
                            league.playoffSettings.divisionWinnersQualify
                          }
                          onChange={(checked) =>
                            updatePlayoffSetting(
                              'divisionWinnersQualify',
                              checked,
                            )
                          }
                        />
                        <SwitchSetting
                          label='Reseed after each round'
                          detail='Highest remaining seed plays the lowest remaining seed'
                          checked={league.playoffSettings.reseedEveryRound}
                          onChange={(checked) =>
                            updatePlayoffSetting('reseedEveryRound', checked)
                          }
                        />
                        <label className='setting-row'>
                          <span className='setting-copy'>
                            <strong>Seeding order</strong>
                            <small>
                              Set whether division winners receive priority
                            </small>
                          </span>
                          <span className='setting-control'>
                            <select
                              aria-label='Playoff seeding order'
                              value={
                                league.playoffSettings.seedingMode ??
                                'division-winners-first'
                              }
                              onChange={(event) =>
                                updatePlayoffSetting(
                                  'seedingMode',
                                  event.target.value,
                                )
                              }>
                              <option value='division-winners-first'>
                                Division winners first
                              </option>
                              <option value='overall-record'>
                                Overall record
                              </option>
                            </select>
                          </span>
                        </label>
                      </div>
                      <div className='playoff-round-editor'>
                        <div className='section-kicker'>
                          ROUND NAMES & FORMAT
                        </div>
                        <p className='muted-copy'>
                          Every matchup is one game. The count shown is the
                          number of games in that round.
                        </p>
                        {playoffGameCounts.map((games, index) => (
                          <div
                            className='playoff-round-row'
                            key={`round-${index + 1}`}>
                            <label>
                              <span>ROUND {index + 1}</span>
                              <input
                                aria-label={`Playoff round ${index + 1} name`}
                                maxLength={40}
                                value={
                                  league.playoffSettings.roundNames?.[index] ??
                                  defaultPlayoffRoundName(
                                    index + 1,
                                    league.playoffWeeks,
                                    league.playoffSettings
                                      .conferenceBrackets !== false,
                                  )
                                }
                                onChange={(event) =>
                                  updatePlayoffRoundName(
                                    index + 1,
                                    event.target.value,
                                  )
                                }
                              />
                            </label>
                            <span>
                              <strong>{games}</strong>{' '}
                              {games === 1 ? 'game' : 'games'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {leagueSetupTab === 'team' && (
                    <section className='panel league-team-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>
                            THE LEAGUE DIRECTORY
                          </div>
                          <h3>
                            Teams & divisions{' '}
                            <span className='count-badge'>
                              {league.teams.length}
                            </span>
                          </h3>
                          <span className='muted-copy'>
                            Select every franchise you want to manage.
                          </span>
                        </div>
                        <button
                          className='button button-subtle add-team-button'
                          type='button'
                          onClick={addTeam}>
                          <Icon name='plus' size={15} /> Add team
                        </button>
                      </div>
                      <div className='league-data-tools'>
                        <div className='league-data-tools-copy'>
                          <strong>Franchise data & logos</strong>
                          <small>
                            Export or replace team and roster CSVs. Team IDs
                            remain stable; logo ZIP filenames must match short
                            names.
                          </small>
                        </div>
                        <div className='league-data-actions'>
                          <button
                            className='button button-subtle'
                            type='button'
                            onClick={() => exportTeamCsv()}>
                            Export teams CSV
                          </button>
                          <button
                            className='button button-subtle'
                            type='button'
                            onClick={() => exportRosterCsv()}>
                            Export rosters CSV
                          </button>
                          <button
                            className='button button-subtle'
                            type='button'
                            onClick={() => exportTeamCsv(true)}>
                            Team CSV template
                          </button>
                          <button
                            className='button button-subtle'
                            type='button'
                            onClick={() => exportRosterCsv(true)}>
                            Roster CSV template
                          </button>
                          <label className='button button-subtle file-upload-button'>
                            Import team CSV
                            <input
                              type='file'
                              accept='.csv,text/csv'
                              aria-label='Import team CSV'
                              onChange={importTeamsCsv}
                            />
                          </label>
                          <label className='button button-subtle file-upload-button'>
                            Import roster CSV
                            <input
                              type='file'
                              accept='.csv,text/csv'
                              aria-label='Import roster CSV'
                              onChange={importRosterCsv}
                            />
                          </label>
                          <label className='button button-subtle file-upload-button'>
                            Upload logos ZIP
                            <input
                              type='file'
                              accept='.zip,application/zip'
                              aria-label='Upload team logos ZIP'
                              onChange={importTeamLogos}
                            />
                          </label>
                        </div>
                        <SwitchSetting
                          label='Regenerate imported ratings & career stats'
                          detail='On roster import, discard CSV ratings and career stats; generate new position-based ratings, potential, and season history'
                          checked={league.regenerateImportedPlayerData === true}
                          onChange={(checked) =>
                            setLeague((current) => ({
                              ...current,
                              regenerateImportedPlayerData: checked,
                            }))
                          }
                        />
                      </div>
                      <div className='team-identity-table-wrap'>
                        <table className='team-identity-table'>
                          <thead>
                            <tr>
                              <th>LOGO</th>
                              <th>SHORT NAME</th>
                              <th>NICKNAME</th>
                              <th>LOCATION</th>
                              <th>COLORS</th>
                              <th>HISTORICAL STATS</th>
                              <th>HEAD COACH</th>
                              <th>MANAGE</th>
                              <th aria-label='Actions' />
                            </tr>
                          </thead>
                          <tbody>
                            {league.teams.map((team) => {
                              const history = team.historicalRecord ?? {
                                wins: 0,
                                losses: 0,
                                ties: 0,
                                championships: 0,
                                playoffAppearances: 0,
                              };
                              return (
                                <tr
                                  className={`league-team-row ${team.id === league.selectedTeamId ? 'selected-league-team' : ''}`}
                                  key={team.id}
                                  tabIndex={0}
                                  aria-label={`Edit ${team.name} roster`}
                                  onClick={(event) => {
                                    const target = event.target;
                                    if (
                                      target instanceof HTMLElement &&
                                      target.closest(
                                        'input, button, select, label',
                                      )
                                    ) {
                                      return;
                                    }
                                    setTeamEditorTeamId(team.id);
                                    setTeamEditorQuery('');
                                  }}
                                  onKeyDown={(event) => {
                                    if (
                                      event.target === event.currentTarget &&
                                      (event.key === 'Enter' ||
                                        event.key === ' ')
                                    ) {
                                      event.preventDefault();
                                      setTeamEditorTeamId(team.id);
                                      setTeamEditorQuery('');
                                    }
                                  }}>
                                  <td>
                                    <TeamMark
                                      team={team}
                                      className='league-team-logo'
                                    />
                                  </td>
                                  <td>
                                    <input
                                      className='team-table-input team-table-shortname'
                                      aria-label={`${team.name} short name`}
                                      maxLength={5}
                                      value={getTeamShortName(team)}
                                      onChange={(event) =>
                                        updateTeamShortName(
                                          team.id,
                                          event.target.value,
                                        )
                                      }
                                    />
                                  </td>
                                  <td>
                                    <input
                                      className='team-table-input'
                                      aria-label={`${team.name} nickname`}
                                      value={getTeamNickname(team)}
                                      onChange={(event) =>
                                        updateTeamIdentity(
                                          team.id,
                                          'nickname',
                                          event.target.value,
                                        )
                                      }
                                    />
                                  </td>
                                  <td>
                                    <input
                                      className='team-table-input'
                                      aria-label={`${team.name} location`}
                                      value={team.locationName ?? ''}
                                      placeholder='Location'
                                      onChange={(event) =>
                                        updateTeamIdentity(
                                          team.id,
                                          'locationName',
                                          event.target.value,
                                        )
                                      }
                                    />
                                  </td>
                                  <td>
                                    <div className='team-table-colors'>
                                      <label title='Primary team color'>
                                        <span>Primary</span>
                                        <input
                                          type='color'
                                          aria-label={`${team.name} primary color`}
                                          value={
                                            team.colors?.primary ?? '#426d4e'
                                          }
                                          onChange={(event) =>
                                            updateTeamColor(
                                              team.id,
                                              'primary',
                                              event.target.value,
                                            )
                                          }
                                        />
                                      </label>
                                      <label title='Secondary team color'>
                                        <span>Secondary</span>
                                        <input
                                          type='color'
                                          aria-label={`${team.name} secondary color`}
                                          value={
                                            team.colors?.secondary ?? '#e6efe7'
                                          }
                                          onChange={(event) =>
                                            updateTeamColor(
                                              team.id,
                                              'secondary',
                                              event.target.value,
                                            )
                                          }
                                        />
                                      </label>
                                    </div>
                                  </td>
                                  <td>
                                    <div className='team-history-fields'>
                                      {(
                                        [
                                          ['wins', 'W'],
                                          ['losses', 'L'],
                                          ['ties', 'T'],
                                          ['championships', 'Titles'],
                                          ['playoffAppearances', 'Playoffs'],
                                        ] as const
                                      ).map(([field, label]) => (
                                        <label key={field}>
                                          <span>{label}</span>
                                          <input
                                            type='number'
                                            min='0'
                                            step='1'
                                            aria-label={`${team.name} historical ${label}`}
                                            value={history[field]}
                                            onChange={(event) =>
                                              updateTeamHistory(
                                                team.id,
                                                field,
                                                event.target.value,
                                              )
                                            }
                                          />
                                        </label>
                                      ))}
                                    </div>
                                  </td>
                                  <td>
                                    <input
                                      className='team-table-input'
                                      aria-label={`${team.name} head coach`}
                                      value={team.headCoachName}
                                      onChange={(event) =>
                                        updateTeamHeadCoach(
                                          team.id,
                                          event.target.value,
                                        )
                                      }
                                    />
                                  </td>
                                  <td>
                                    <label
                                      className='managed-team-toggle'
                                      title={`Manage ${team.name}`}>
                                      <input
                                        className='managed-team-checkbox'
                                        type='checkbox'
                                        aria-label={`Manage ${team.name}`}
                                        checked={league.managedTeamIds.includes(
                                          team.id,
                                        )}
                                        onChange={() =>
                                          toggleManagedTeam(team.id)
                                        }
                                      />
                                    </label>
                                  </td>
                                  <td>
                                    <button
                                      className='row-action'
                                      type='button'
                                      aria-label={`Remove ${team.name}`}
                                      onClick={() => removeTeam(team)}>
                                      <Icon name='close' size={14} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <div className='table-footer'>
                        <span>
                          Team alignment is managed in the conference and
                          division setup step.
                        </span>
                        <span>
                          <span className='footer-dot' /> {league.teams.length}{' '}
                          active franchises
                        </span>
                      </div>
                    </section>
                  )}

                  {leagueSetupTab === 'alignment' && (
                    <section className='panel alignment-editor-panel'>
                      <div className='panel-heading'>
                        <div>
                          <div className='section-kicker'>LEAGUE ALIGNMENT</div>
                          <h3>Conferences & divisions</h3>
                          <span className='muted-copy'>
                            Move teams between divisions, rename groups, or
                            create new alignment structures.
                          </span>
                        </div>
                        <button
                          className='button button-subtle'
                          type='button'
                          onClick={addConference}>
                          <Icon name='plus' size={15} /> Add conference
                        </button>
                      </div>
                      <div className='conference-editor-grid'>
                        {conferenceNames.map((conference) => {
                          const divisions = listDivisionNames(
                            league.teams,
                            conference,
                            league.divisionsByConference,
                          );
                          const conferenceTeamCount = league.teams.filter(
                            (team) => team.conference === conference,
                          ).length;
                          return (
                            <article
                              className='conference-editor-card'
                              key={conference}>
                              <div className='conference-editor-heading'>
                                <label>
                                  <span>CONFERENCE NAME</span>
                                  <input
                                    key={conference}
                                    aria-label={`${conference} conference name`}
                                    defaultValue={conference}
                                    onBlur={(event) => {
                                      const value = event.currentTarget.value;
                                      renameConference(conference, value);
                                      if (
                                        !value.trim() ||
                                        conferenceNames.some(
                                          (name) =>
                                            name !== conference &&
                                            name.toLowerCase() ===
                                              value.trim().toLowerCase(),
                                        )
                                      ) {
                                        event.currentTarget.value = conference;
                                      }
                                    }}
                                  />
                                </label>
                                <button
                                  className='row-action'
                                  type='button'
                                  aria-label={`Remove ${conference} conference`}
                                  title={
                                    conferenceTeamCount > 0
                                      ? 'Move all teams out before removing this conference'
                                      : 'Remove empty conference'
                                  }
                                  disabled={conferenceTeamCount > 0}
                                  onClick={() => removeConference(conference)}>
                                  <Icon name='close' size={14} />
                                </button>
                              </div>
                              <div className='conference-divisions-grid'>
                                {divisions.map((division) => {
                                  const teams = league.teams.filter(
                                    (team) =>
                                      team.conference === conference &&
                                      team.division === division,
                                  );
                                  return (
                                    <section
                                      className='division-editor-card'
                                      key={`${conference}-${division}`}>
                                      <div className='division-editor-heading'>
                                        <input
                                          key={`${conference}-${division}`}
                                          aria-label={`${conference} ${division} division name`}
                                          defaultValue={division}
                                          onBlur={(event) => {
                                            const value =
                                              event.currentTarget.value;
                                            renameDivision(
                                              conference,
                                              division,
                                              value,
                                            );
                                            if (
                                              !value.trim() ||
                                              divisions.some(
                                                (name) =>
                                                  name !== division &&
                                                  name.toLowerCase() ===
                                                    value.trim().toLowerCase(),
                                              )
                                            ) {
                                              event.currentTarget.value =
                                                division;
                                            }
                                          }}
                                        />
                                        <button
                                          className='row-action'
                                          type='button'
                                          aria-label={`Remove ${conference} ${division} division`}
                                          title={
                                            teams.length > 0
                                              ? 'Move all teams out before removing this division'
                                              : 'Remove empty division'
                                          }
                                          disabled={teams.length > 0}
                                          onClick={() =>
                                            removeDivision(conference, division)
                                          }>
                                          <Icon name='close' size={13} />
                                        </button>
                                      </div>
                                      <div className='division-team-list'>
                                        {teams.map((team) => (
                                          <label
                                            className='division-team-row'
                                            key={team.id}>
                                            <span>{team.name}</span>
                                            <select
                                              aria-label={`Move ${team.name} to a different division`}
                                              value={JSON.stringify([
                                                team.conference,
                                                team.division,
                                              ])}
                                              onChange={(event) => {
                                                const target =
                                                  divisionGroups.find(
                                                    (group) =>
                                                      JSON.stringify([
                                                        group.conference,
                                                        group.division,
                                                      ]) === event.target.value,
                                                  );
                                                if (target)
                                                  moveTeamToDivision(
                                                    team.id,
                                                    target.conference,
                                                    target.division,
                                                  );
                                              }}>
                                              {divisionGroups.map((group) => (
                                                <option
                                                  key={`${group.conference}-${group.division}`}
                                                  value={JSON.stringify([
                                                    group.conference,
                                                    group.division,
                                                  ])}>
                                                  {group.conference} ·{' '}
                                                  {group.division}
                                                </option>
                                              ))}
                                            </select>
                                          </label>
                                        ))}
                                        {teams.length === 0 && (
                                          <span className='empty-division-copy'>
                                            No teams assigned
                                          </span>
                                        )}
                                      </div>
                                    </section>
                                  );
                                })}
                              </div>
                              <button
                                className='button button-subtle add-division-button'
                                type='button'
                                onClick={() => addDivision(conference)}>
                                <Icon name='plus' size={14} /> Add division
                              </button>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </div>
                {leagueSetupTab === 'schedule' && (
                  <div className='setup-schedule-actions'>
                    <SwitchSetting
                      label='Hall of Fame game'
                      detail='Include the preseason kickoff game'
                      checked={league.scheduleSettings.hallOfFameGame}
                      onChange={(checked) =>
                        updateScheduleSetting('hallOfFameGame', checked)
                      }
                    />
                    <button
                      className='button button-primary'
                      type='button'
                      onClick={randomizeSchedule}
                      disabled={league.teams.length % 2 !== 0}>
                      Randomize schedule <Icon name='calendar' size={15} />
                    </button>
                  </div>
                )}
                {leagueSetupTab === 'schedule' && (
                  <ScheduleMatrix
                    teams={sortedTeams}
                    games={league.schedule}
                    teamByeWeeks={league.teamByeWeeks}
                    weeks={scheduleWeeks}
                  />
                )}
                {leagueSetupTab === 'schedule' && selectedTeam && (
                  <details className='schedule-editor-details'>
                    <summary>Advanced schedule editor</summary>
                    <ScheduleEditor
                      teams={league.teams}
                      selectedTeam={selectedTeam}
                      schedule={league.schedule}
                      results={league.results}
                      season={league.stats.currentSeason}
                      currentWeek={league.currentWeek}
                      gameDays={league.scheduleSettings.gameDays}
                      weeks={scheduleWeeks}
                      disabled={!canEditLeagueSettings}
                      onEditScheduledGame={editScheduledGame}
                      onToggleHomeField={toggleHomeField}
                      onUpdateGameDay={updateGameDay}
                    />
                  </details>
                )}
              </fieldset>
            </div>
          )}

          {view === 'schedule-review' && (
            <section className='season-preparation-page'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>
                    OFFSEASON · SCHEDULE APPROVAL
                  </div>
                  <h3>
                    {league.stats.currentSeason + 1} regular-season schedule
                  </h3>
                  <p className='panel-description'>
                    Review or rerandomize the full schedule matrix before
                    preseason. The approved regular-season schedule stays fixed
                    while preseason games are played.
                  </p>
                </div>
                <div className='schedule-heading-actions'>
                  <button
                    className='button button-subtle'
                    type='button'
                    onClick={randomizeSchedule}
                    disabled={league.teams.length % 2 !== 0}>
                    Randomize schedule
                  </button>
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={startPreseason}
                    disabled={!league.schedule.length}>
                    {league.scheduleSettings.preseasonWeeks === 0
                      ? 'Start regular season'
                      : `Approve & start ${league.scheduleSettings.preseasonWeeks}-week preseason`}
                  </button>
                </div>
              </div>
              <ScheduleMatrix
                teams={league.teams}
                games={league.schedule}
                teamByeWeeks={league.teamByeWeeks}
                weeks={scheduleWeeks}
              />
            </section>
          )}

          {view === 'preseason' && (
            <section className='season-preparation-page'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>
                    ROSTER EVALUATION · PRESEASON
                  </div>
                  <h3>
                    {league.preseasonWeek <=
                    league.scheduleSettings.preseasonWeeks
                      ? `Preseason week ${league.preseasonWeek} of ${league.scheduleSettings.preseasonWeeks}`
                      : 'Preseason complete'}
                  </h3>
                  <p className='panel-description'>
                    Rookies and younger backups receive most of the playing
                    time. Projected starters play about a quarter of each game;
                    player ratings change only slightly, with rare standout
                    development.
                  </p>
                </div>
                {league.preseasonWeek <=
                league.scheduleSettings.preseasonWeeks ? (
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={simulatePreseasonWeek}>
                    Simulate preseason week {league.preseasonWeek}
                  </button>
                ) : (
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={startRegularSeason}>
                    Start regular season
                  </button>
                )}
              </div>
              {league.preseasonWeek > 1 && (
                <section className='panel preseason-results-panel'>
                  <div className='panel-heading'>
                    <div>
                      <div className='section-kicker'>
                        GAME-BY-GAME DEVELOPMENT
                      </div>
                      <h3>Week {league.preseasonWeek - 1} results</h3>
                    </div>
                    <span className='settings-badge'>
                      {
                        league.preseasonResults.filter(
                          (result) => result.week === league.preseasonWeek - 1,
                        ).length
                      }{' '}
                      GAMES
                    </span>
                  </div>
                  <div className='preseason-game-list'>
                    {league.preseasonResults
                      .filter(
                        (result) => result.week === league.preseasonWeek - 1,
                      )
                      .map((result) => {
                        const home = league.teams.find(
                          (team) => team.id === result.homeTeamId,
                        );
                        const away = league.teams.find(
                          (team) => team.id === result.awayTeamId,
                        );
                        const gameChanges = league.preseasonChanges.filter(
                          (change) => change.gameId === result.id,
                        );
                        return (
                          <article
                            className='preseason-game-report'
                            key={result.id}>
                            <div className='preseason-game-score'>
                              <strong>{home?.name ?? result.homeTeamId}</strong>
                              <b>
                                {result.homeScore} – {result.awayScore}
                                {result.overtime ? ' OT' : ''}
                              </b>
                              <strong>{away?.name ?? result.awayTeamId}</strong>
                            </div>
                            <div className='preseason-change-list'>
                              {gameChanges.length ? (
                                gameChanges.map((change) => (
                                  <div
                                    className='preseason-change-row'
                                    key={change.id}>
                                    <span>
                                      <strong>{change.playerName}</strong>
                                      <small>
                                        {change.position} ·{' '}
                                        {change.teamId.toUpperCase()}
                                      </small>
                                    </span>
                                    <b
                                      className={
                                        change.newOverall > change.oldOverall
                                          ? 'is-positive'
                                          : 'is-negative'
                                      }>
                                      {change.oldOverall} → {change.newOverall}
                                      {change.exceptional ? ' · Breakout' : ''}
                                    </b>
                                  </div>
                                ))
                              ) : (
                                <p>
                                  No player overall changes in this matchup.
                                </p>
                              )}
                            </div>
                          </article>
                        );
                      })}
                  </div>
                </section>
              )}
            </section>
          )}

          {view === 'scores' && selectedTeam && (
            <section className='panel scores-page'>
              <div className='panel-heading scores-page-heading'>
                <div>
                  <div className='section-kicker'>LEAGUE SCOREBOARD</div>
                  <h3>Scores</h3>
                </div>
                <label className='filter-select week-select'>
                  <span>WEEK</span>
                  <select
                    aria-label='Select scores week'
                    value={weekFilter}
                    onChange={(event) =>
                      setWeekFilter(Number(event.target.value))
                    }>
                    {scheduleWeeks.map((week) => (
                      <option key={week} value={week}>
                        {String(week).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className='panel-description scores-page-description'>
                Final scores for the {league.stats.currentSeason} season,
                grouped by game day. Kickoff windows use standard times inferred
                from each game day. Select a matchup to open its box score.
              </p>
              {scoreGamesByDay.size === 0 ? (
                <p className='score-empty-state'>
                  No final scores for Week {String(weekFilter).padStart(2, '0')}
                  . Simulate the week to add game results.
                </p>
              ) : (
                <div className='score-day-groups'>
                  {Array.from(scoreGamesByDay, ([day, games]) => (
                    <section className='score-day-group' key={day}>
                      <div className='score-day-heading'>
                        <strong>{day}</strong>
                        <span>
                          {league.stats.currentSeason} · WEEK{' '}
                          {String(weekFilter).padStart(2, '0')}
                        </span>
                      </div>
                      {games.map((scoreGame) => {
                        const recordLabel = (record: {
                          wins: number;
                          losses: number;
                          ties: number;
                        }) =>
                          `${record.wins}-${record.losses}${record.ties ? `-${record.ties}` : ''}`;
                        const location =
                          scoreGame.game?.internationalLocation ??
                          scoreGame.homeTeam.locationName ??
                          `${scoreGame.homeTeam.name} home`;
                        const outcomeLabel = (won: boolean, lost: boolean) =>
                          won ? 'W' : lost ? 'L' : 'T';
                        return (
                          <article
                            className='score-game-card'
                            key={`${scoreGame.result.homeTeamId}-${scoreGame.result.awayTeamId}-${scoreGame.result.week}`}>
                            <div className='score-game-main'>
                              <div className='score-game-matchup'>
                                <div
                                  className={`score-team-row ${scoreGame.awayWon ? 'score-team-winner' : ''}`}>
                                  <TeamMark
                                    team={scoreGame.awayTeam}
                                    className='score-team-mark'
                                  />
                                  <span className='score-team-name'>
                                    <strong>{scoreGame.awayTeam.name}</strong>
                                    <small>
                                      {recordLabel(scoreGame.awayRecord)}
                                    </small>
                                  </span>
                                  <strong className='score-team-points'>
                                    {scoreGame.result.awayScore}
                                  </strong>
                                  <span className='score-result-pill'>
                                    {outcomeLabel(
                                      scoreGame.awayWon,
                                      scoreGame.homeWon,
                                    )}
                                  </span>
                                </div>
                                <div
                                  className={`score-team-row ${scoreGame.homeWon ? 'score-team-winner' : ''}`}>
                                  <TeamMark
                                    team={scoreGame.homeTeam}
                                    className='score-team-mark'
                                  />
                                  <span className='score-team-name'>
                                    <strong>{scoreGame.homeTeam.name}</strong>
                                    <small>
                                      {recordLabel(scoreGame.homeRecord)}
                                    </small>
                                  </span>
                                  <strong className='score-team-points'>
                                    {scoreGame.result.homeScore}
                                  </strong>
                                  <span className='score-result-pill'>
                                    {outcomeLabel(
                                      scoreGame.homeWon,
                                      scoreGame.awayWon,
                                    )}
                                  </span>
                                </div>
                              </div>
                              <div className='score-game-final'>
                                <strong>FINAL</strong>
                                {scoreGame.result.overtime && <small>OT</small>}
                              </div>
                              <div className='score-game-details'>
                                <div>
                                  <small>LOCATION</small>
                                  <strong>{location}</strong>
                                </div>
                                <div>
                                  <small>KICKOFF WINDOW</small>
                                  <strong>
                                    {getKickoffLabel(scoreGame.game)}
                                  </strong>
                                </div>
                                {scoreGame.game?.primetimeType && (
                                  <div className='score-game-broadcast'>
                                    {scoreGame.game.primetimeType}
                                  </div>
                                )}
                              </div>
                              <div className='score-game-leaders'>
                                <div className='score-game-leader-row'>
                                  <span>PASS</span>
                                  {scoreGame.passLeader ? (
                                    <>
                                      <strong>
                                        {scoreGame.passLeader.playerName}
                                      </strong>
                                      <small>
                                        {scoreGame.passLeader.stats.passYards?.toLocaleString() ??
                                          0}{' '}
                                        YDS ·{' '}
                                        {scoreGame.passLeader.stats
                                          .passTouchdowns ?? 0}{' '}
                                        TD ·{' '}
                                        {scoreGame.passLeader.stats
                                          .interceptionsThrown ?? 0}{' '}
                                        INT
                                      </small>
                                    </>
                                  ) : (
                                    <small>No passing stats</small>
                                  )}
                                </div>
                                <div className='score-game-leader-row'>
                                  <span>RUSH</span>
                                  {scoreGame.rushLeader ? (
                                    <>
                                      <strong>
                                        {scoreGame.rushLeader.playerName}
                                      </strong>
                                      <small>
                                        {scoreGame.rushLeader.stats.rushYards?.toLocaleString() ??
                                          0}{' '}
                                        YDS ·{' '}
                                        {scoreGame.rushLeader.stats
                                          .rushAttempts ?? 0}{' '}
                                        ATT ·{' '}
                                        {scoreGame.rushLeader.stats
                                          .rushTouchdowns ?? 0}{' '}
                                        TD
                                      </small>
                                    </>
                                  ) : (
                                    <small>No rushing stats</small>
                                  )}
                                </div>
                                <div className='score-game-leader-row'>
                                  <span>REC</span>
                                  {scoreGame.receivingLeader ? (
                                    <>
                                      <strong>
                                        {scoreGame.receivingLeader.playerName}
                                      </strong>
                                      <small>
                                        {scoreGame.receivingLeader.stats
                                          .receptions ?? 0}{' '}
                                        REC ·{' '}
                                        {scoreGame.receivingLeader.stats.receivingYards?.toLocaleString() ??
                                          0}{' '}
                                        YDS ·{' '}
                                        {scoreGame.receivingLeader.stats
                                          .receivingTouchdowns ?? 0}{' '}
                                        TD
                                      </small>
                                    </>
                                  ) : (
                                    <small>No receiving stats</small>
                                  )}
                                </div>
                              </div>
                              <button
                                className='score-game-boxscore'
                                type='button'
                                onClick={() =>
                                  setViewingBoxScoreGame(scoreGame.result)
                                }>
                                Box score
                              </button>
                            </div>
                            <div className='score-game-highlight'>
                              <span>HIGHLIGHT</span>
                              <p>{scoreGame.highlight}</p>
                            </div>
                          </article>
                        );
                      })}
                    </section>
                  ))}
                </div>
              )}
            </section>
          )}

          {view === 'schedule' && selectedTeam && (
            <section className='panel schedule-panel'>
              <div className='panel-heading schedule-heading'>
                <div>
                  <div className='section-kicker'>LEAGUE SCHEDULE</div>
                  <h3>
                    {scheduleViewTab === 'full'
                      ? 'Full schedule'
                      : `${selectedTeam.name} schedule`}
                  </h3>
                </div>
                <div className='schedule-heading-actions'>
                  <label className='filter-select week-select'>
                    <span>WEEK</span>
                    <select
                      aria-label='Select schedule week'
                      value={weekFilter}
                      onChange={(event) =>
                        setWeekFilter(Number(event.target.value))
                      }>
                      {scheduleWeeks.map((week) => (
                        <option key={week} value={week}>
                          {String(week).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              <nav
                className='schedule-view-tabs'
                role='tablist'
                aria-label='Schedule views'>
                <button
                  type='button'
                  role='tab'
                  id='full-schedule-tab-button'
                  aria-controls='full-schedule-tab'
                  aria-selected={scheduleViewTab === 'full'}
                  className={scheduleViewTab === 'full' ? 'active' : ''}
                  onClick={() => setScheduleViewTab('full')}>
                  Full schedule
                </button>
                <button
                  type='button'
                  role='tab'
                  id='team-schedule-tab-button'
                  aria-controls='team-schedule-tab'
                  aria-selected={scheduleViewTab === 'team'}
                  className={scheduleViewTab === 'team' ? 'active' : ''}
                  onClick={() => setScheduleViewTab('team')}>
                  Team schedule
                </button>
              </nav>
              {scheduleViewTab === 'full' ? (
                <FullScheduleWeek
                  teams={league.teams}
                  games={selectedWeekGames}
                  results={league.results}
                  records={scheduleTeamRecords}
                  week={weekFilter}
                  season={league.stats.currentSeason}
                  currentWeek={league.currentWeek}
                  onViewBoxScore={(game) => setViewingBoxScoreGame(game)}
                />
              ) : (
                <div
                  id='team-schedule-tab'
                  role='tabpanel'
                  aria-labelledby='team-schedule-tab-button'>
                  <div className='schedule-table-wrap'>
                    <table className='data-table schedule-table'>
                      <thead>
                        <tr>
                          <th scope='col'>WEEK</th>
                          <th scope='col'>OPPONENT</th>
                          <th scope='col'>DAY</th>
                          <th scope='col'>RESULT</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scheduleWeeks.map((week) => {
                          const game = league.schedule.find(
                            (entry) =>
                              entry.week === week &&
                              (entry.homeTeamId === selectedTeam.id ||
                                entry.awayTeamId === selectedTeam.id),
                          );
                          const result = league.results.find(
                            (entry) =>
                              entry.season === league.stats.currentSeason &&
                              entry.phase === 'regular' &&
                              entry.week === week &&
                              (entry.homeTeamId === selectedTeam.id ||
                                entry.awayTeamId === selectedTeam.id),
                          );
                          const isBye = byeWeeks.includes(week);
                          const isHome = game?.homeTeamId === selectedTeam.id;
                          const opponentId = game
                            ? isHome
                              ? game.awayTeamId
                              : game.homeTeamId
                            : undefined;
                          const opponent = league.teams.find(
                            (team) => team.id === opponentId,
                          );
                          const teamScore = result
                            ? result.homeTeamId === selectedTeam.id
                              ? result.homeScore
                              : result.awayScore
                            : undefined;
                          const opponentScore = result
                            ? result.homeTeamId === selectedTeam.id
                              ? result.awayScore
                              : result.homeScore
                            : undefined;
                          const outcome = result
                            ? result.homeScore === result.awayScore
                              ? 'TIE'
                              : (
                                    isHome
                                      ? result.homeScore > result.awayScore
                                      : result.awayScore > result.homeScore
                                  )
                                ? 'WIN'
                                : 'LOSS'
                            : isBye
                              ? 'BYE'
                              : 'UPCOMING';
                          return (
                            <tr
                              className={`schedule-table-row schedule-${outcome.toLowerCase()}`}
                              key={week}>
                              <td>WEEK {String(week).padStart(2, '0')}</td>
                              {isBye ? (
                                <td
                                  className='schedule-bye-row-cell'
                                  colSpan={3}>
                                  BYE
                                </td>
                              ) : (
                                <>
                                  <td>
                                    {game ? (
                                      <>
                                        <span className='schedule-home-away'>
                                          {isHome ? 'vs.' : '@'}
                                        </span>{' '}
                                        {opponent?.name ?? 'Opponent TBD'}
                                      </>
                                    ) : (
                                      'Opponent TBD'
                                    )}
                                  </td>
                                  <td>
                                    {game?.primetimeType ??
                                      game?.gameDay ??
                                      '—'}
                                    {game?.internationalLocation && (
                                      <small className='schedule-international-label'>
                                        INTL · {game.internationalLocation}
                                      </small>
                                    )}
                                  </td>
                                  <td>
                                    {result ? (
                                      <button
                                        className='box-score-inline-link'
                                        type='button'
                                        onClick={() =>
                                          setViewingBoxScoreGame(result)
                                        }>
                                        {outcome} {teamScore}–{opponentScore}
                                        {result.overtime ? ' · OT' : ''} · BOX
                                        SCORE
                                      </button>
                                    ) : (
                                      outcome
                                    )}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {league.teams.length % 2 !== 0 && (
                    <div className='schedule-validation-note' role='status'>
                      Schedules require an even number of teams. Add or remove
                      one more franchise before randomizing or simulating.
                    </div>
                  )}
                  <div className='schedule-focus'>
                    <div className='schedule-week-label'>
                      <span>WEEK {String(weekFilter).padStart(2, '0')}</span>
                      <span>
                        {byeWeeks.includes(weekFilter)
                          ? 'REGULAR-SEASON BYE'
                          : 'REGULAR SEASON'}
                      </span>
                    </div>
                    {byeWeeks.includes(weekFilter) ? (
                      <div className='schedule-bye'>
                        <span className='bye-icon'>✳</span>
                        <div>
                          <strong>Off this week</strong>
                          <span>
                            Take the bye week to reset, review the roster, and
                            prepare for the final stretch.
                          </span>
                        </div>
                        <span className='bye-week-tag'>BYE</span>
                      </div>
                    ) : weekResult ? (
                      <div className='schedule-game'>
                        <div className='schedule-team'>
                          {weekResultHomeTeam ? (
                            <TeamMark
                              team={weekResultHomeTeam}
                              className='matchup-crest home-crest'
                            />
                          ) : (
                            <div className='matchup-crest home-crest'>H</div>
                          )}
                          <span>
                            <strong>
                              {
                                league.teams.find(
                                  (team) => team.id === weekResult.homeTeamId,
                                )?.name
                              }
                            </strong>
                            <small>
                              {selectedWeekGame?.primetimeType
                                ? `${selectedWeekGame.primetimeType.toUpperCase()} · `
                                : ''}
                              HOME
                            </small>
                          </span>
                        </div>
                        <div className='schedule-score'>
                          {weekResult.homeScore}
                          <span>—</span>
                          {weekResult.awayScore}
                          <small>
                            {weekResult.overtime ? 'FINAL/OT' : 'FINAL'}
                          </small>
                        </div>
                        <div className='schedule-team schedule-away'>
                          <span>
                            <strong>
                              {
                                league.teams.find(
                                  (team) => team.id === weekResult.awayTeamId,
                                )?.name
                              }
                            </strong>
                            <small>
                              {selectedWeekGame?.primetimeType
                                ? `${selectedWeekGame.primetimeType.toUpperCase()} · `
                                : ''}
                              AWAY
                            </small>
                          </span>
                          {weekResultAwayTeam ? (
                            <TeamMark
                              team={weekResultAwayTeam}
                              className='matchup-crest away-crest'
                            />
                          ) : (
                            <div className='matchup-crest away-crest'>A</div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className='schedule-game'>
                        <div className='schedule-team'>
                          {scheduledHomeTeam ? (
                            <TeamMark
                              team={scheduledHomeTeam}
                              className='matchup-crest home-crest'
                            />
                          ) : (
                            <div className='matchup-crest home-crest'>H</div>
                          )}
                          <span>
                            <strong>
                              {league.teams.find(
                                (team) =>
                                  team.id === selectedWeekGame?.homeTeamId,
                              )?.name ?? 'Home team TBD'}
                            </strong>
                            <small>
                              {selectedWeekGame?.primetimeType ??
                                selectedWeekGame?.gameDay ??
                                'DAY TBD'}{' '}
                              · HOME
                            </small>
                            {selectedWeekGame?.internationalLocation && (
                              <small className='schedule-international-label'>
                                {selectedWeekGame.internationalLocation}
                              </small>
                            )}
                          </span>
                        </div>
                        <div className='schedule-score schedule-vs'>
                          VS
                          <small>
                            {selectedWeekGame?.internationalLocation ??
                              (selectedWeekOpponent
                                ? 'REGULAR SEASON'
                                : 'SCHEDULE')}
                          </small>
                        </div>
                        <div className='schedule-team schedule-away'>
                          <span>
                            <strong>
                              {league.teams.find(
                                (team) =>
                                  team.id === selectedWeekGame?.awayTeamId,
                              )?.name ?? 'Away team TBD'}
                            </strong>
                            <small>
                              {selectedWeekGame?.primetimeType ??
                                selectedWeekGame?.gameDay ??
                                'DAY TBD'}{' '}
                              · AWAY
                            </small>
                            {selectedWeekGame?.internationalLocation && (
                              <small className='schedule-international-label'>
                                {selectedWeekGame.internationalLocation}
                              </small>
                            )}
                          </span>
                          {scheduledAwayTeam ? (
                            <TeamMark
                              team={scheduledAwayTeam}
                              className='matchup-crest away-crest'
                            />
                          ) : (
                            <div className='matchup-crest away-crest'>A</div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  {weekResult && (
                    <button
                      className='box-score-inline-link schedule-box-score-button'
                      type='button'
                      onClick={() => setViewingBoxScoreGame(weekResult)}>
                      View full box score
                    </button>
                  )}
                  {league.scheduleSettings.hallOfFameGame && (
                    <div className='preseason-banner'>
                      <strong>Hall of Fame game</strong>
                      <span>
                        Scheduled as the preseason kickoff ·{' '}
                        {league.scheduleSettings.preseasonWeeks} preseason weeks
                      </span>
                    </div>
                  )}
                  <div className='panel-heading schedule-list-heading'>
                    <div>
                      <div className='section-kicker'>SEASON AT A GLANCE</div>
                      <h3>Regular season</h3>
                    </div>
                    <span className='muted-copy'>
                      {league.seasonLength} weeks · {byeWeeks.length} team{' '}
                      {byeWeeks.length === 1 ? 'bye' : 'byes'}
                    </span>
                  </div>
                  <div className='week-grid'>
                    {scheduleWeeks.map((week) => {
                      const result = league.results.find(
                        (entry) =>
                          entry.season === league.stats.currentSeason &&
                          entry.phase === 'regular' &&
                          entry.week === week &&
                          (entry.homeTeamId === league.selectedTeamId ||
                            entry.awayTeamId === league.selectedTeamId),
                      );
                      const isBye = byeWeeks.includes(week);
                      return (
                        <button
                          key={week}
                          type='button'
                          className={`week-card ${week === weekFilter ? 'week-card-active' : ''} ${result ? 'week-card-complete' : ''} ${isBye ? 'week-card-bye' : ''}`}
                          onClick={() => setWeekFilter(week)}>
                          <span className='week-card-top'>
                            WEEK {String(week).padStart(2, '0')}
                          </span>
                          <strong>
                            {isBye
                              ? 'BYE'
                              : result
                                ? `${result.homeTeamId === league.selectedTeamId ? result.homeScore : result.awayScore}–${result.homeTeamId === league.selectedTeamId ? result.awayScore : result.homeScore}`
                                : '—'}
                          </strong>
                          <span className='week-card-bottom'>
                            {isBye
                              ? 'Rest week'
                              : result
                                ? result.overtime
                                  ? 'FINAL/OT'
                                  : 'FINAL'
                                : 'UPCOMING'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className='schedule-editor'>
                    <div className='panel-heading schedule-list-heading'>
                      <div>
                        <div className='section-kicker'>SCHEDULE EDITOR</div>
                        <h3>Adjust matchups</h3>
                      </div>
                      <span className='muted-copy'>
                        Opponent changes swap both games
                      </span>
                    </div>
                    <div className='schedule-edit-list'>
                      {scheduleWeeks.map((week) => {
                        const game = league.schedule.find(
                          (entry) =>
                            entry.week === week &&
                            (entry.homeTeamId === selectedTeam.id ||
                              entry.awayTeamId === selectedTeam.id),
                        );
                        const result = league.results.some(
                          (entry) =>
                            entry.season === league.stats.currentSeason &&
                            entry.phase === 'regular' &&
                            entry.week === week &&
                            (entry.homeTeamId === selectedTeam.id ||
                              entry.awayTeamId === selectedTeam.id),
                        );
                        if (!game)
                          return (
                            <div className='schedule-edit-row' key={week}>
                              <strong>
                                WEEK {String(week).padStart(2, '0')}
                              </strong>
                              <span className='schedule-editor-bye'>BYE</span>
                            </div>
                          );
                        const opponentId =
                          game.homeTeamId === selectedTeam.id
                            ? game.awayTeamId
                            : game.homeTeamId;
                        const eligibleOpponents = league.teams.filter(
                          (team) =>
                            team.id !== selectedTeam.id &&
                            league.schedule.some(
                              (entry) =>
                                entry.week === week &&
                                (entry.homeTeamId === team.id ||
                                  entry.awayTeamId === team.id),
                            ),
                        );
                        return (
                          <div className='schedule-edit-row' key={game.id}>
                            <strong>
                              WEEK {String(week).padStart(2, '0')}
                              {game.primetimeType && (
                                <span
                                  className='schedule-prime-mark'
                                  title={game.primetimeType}
                                  aria-label={game.primetimeType}>
                                  ★
                                </span>
                              )}
                            </strong>
                            <select
                              aria-label={`Week ${week} opponent`}
                              value={opponentId}
                              disabled={result || week < league.currentWeek}
                              onChange={(event) =>
                                editScheduledGame(game.id, event.target.value)
                              }>
                              {eligibleOpponents.map((team) => (
                                <option key={team.id} value={team.id}>
                                  {team.name}
                                </option>
                              ))}
                            </select>
                            <button
                              className='schedule-side-toggle'
                              type='button'
                              disabled={result || week < league.currentWeek}
                              onClick={() => toggleHomeField(game.id)}>
                              {game.homeTeamId === selectedTeam.id
                                ? 'HOME'
                                : 'AWAY'}
                            </button>
                            <select
                              aria-label={`Week ${week} game day`}
                              value={game.gameDay}
                              disabled={result || week < league.currentWeek}
                              onChange={(event) =>
                                updateGameDay(game.id, event.target.value)
                              }>
                              {[
                                ...new Set([
                                  game.gameDay,
                                  ...league.scheduleSettings.gameDays,
                                ]),
                              ].map((day) => (
                                <option key={day}>{day}</option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className='table-footer'>
                    <span>
                      Simulate the next game from your franchise overview.
                    </span>
                    <button
                      className='inline-link'
                      type='button'
                      onClick={() => setView('overview')}>
                      Go to overview <Icon name='arrow' size={13} />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {view === 'playoffs' && (
            <section className='panel playoffs-panel'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>THE ROAD TO THE TITLE</div>
                  <h3>Postseason picture</h3>
                </div>
                <div className='playoff-actions'>
                  <span className='settings-badge'>
                    {league.playoffTeams} TEAMS · {league.playoffWeeks} ROUNDS
                  </span>
                  <button
                    className='button button-primary'
                    type='button'
                    onClick={() => {
                      if (playoffsComplete) {
                        setView(
                          league.offseasonStage === 'draft'
                            ? 'draft'
                            : league.offseasonStage === 'rookie-signing'
                              ? 'rookie-signing'
                              : league.offseasonStage === 'progression'
                                ? 'progression'
                                : 'free-agency',
                        );
                      } else {
                        simulatePlayoffs();
                      }
                    }}
                    disabled={
                      league.currentWeek <= lastScheduleWeek &&
                      !playoffsComplete
                    }>
                    {playoffsComplete
                      ? league.offseasonStage === 'draft'
                        ? 'Go to draft'
                        : league.offseasonStage === 'rookie-signing'
                          ? 'Sign draft picks'
                          : league.offseasonStage === 'progression'
                            ? 'Review player progression'
                            : league.offseasonStage === 're-sign'
                              ? 'Re-sign players'
                              : 'Go to free agency'
                      : league.currentWeek <= lastScheduleWeek
                        ? 'Finish regular season first'
                        : managedPlayoffTeams.length
                          ? 'Simulate next playoff game'
                          : 'Simulate playoffs & open free agency'}
                  </button>
                </div>
              </div>
              <div
                className={`playoff-conferences ${hasTwoConferenceBracketLayout ? 'playoff-conferences-with-final' : ''}`}>
                {playoffFields.map(({ conference, teams }, fieldIndex) => {
                  const byeCount = getPlayoffByeCount(
                    teams.length,
                    league.playoffSettings.byesPerConference,
                  );
                  const rounds = playoffBracketRounds.filter(
                    (bracketRound) => bracketRound.conference === conference,
                  );
                  const roundCount = getPlayoffConferenceRoundCount(
                    teams.length,
                    league.playoffSettings.byesPerConference,
                  );
                  const firstRound = rounds.find(
                    (bracketRound) => bracketRound.round === 1,
                  );
                  const baseSlotCount = firstRound
                    ? firstRound.matchups.length + firstRound.byes.length
                    : 0;
                  const conferenceSideClass = hasTwoConferenceBracketLayout
                    ? fieldIndex === 0
                      ? 'playoff-conference-side-left'
                      : 'playoff-conference-side-right'
                    : '';
                  return (
                    <div
                      className={`conference-bracket ${conferenceSideClass}`}
                      key={conference}>
                      <div className='conference-title'>
                        <span
                          className={`conference-token ${conference.toLowerCase()}`}>
                          {conference}
                        </span>
                        <strong>{conference} playoff seeding</strong>
                        <span>{teams.length} qualifiers</span>
                      </div>
                      <div className='seed-list'>
                        {teams.map((team, index) => (
                          <div
                            className={`seed-row ${team.id === league.selectedTeamId ? 'seed-row-you' : ''} ${league.managedTeamIds.includes(team.id) ? 'seed-row-managed' : ''}`}
                            key={team.id}>
                            <span className='seed-number'>{index + 1}</span>
                            <span className='seed-team'>
                              {team.name}
                              {team.id === league.selectedTeamId && (
                                <em>YOU</em>
                              )}
                            </span>
                            <span className='seed-record'>
                              {team.wins}–{team.losses}
                            </span>
                            {index < byeCount && (
                              <span className='clinched-pill'>BYE</span>
                            )}
                          </div>
                        ))}
                      </div>
                      {roundCount > 0 && baseSlotCount > 0 && (
                        <div
                          className='playoff-bracket-rounds'
                          style={
                            {
                              '--bracket-round-count': roundCount,
                            } as CSSProperties
                          }>
                          {Array.from({ length: roundCount }, (_, index) => {
                            const roundNumber = index + 1;
                            const bracketRound = rounds.find(
                              (entry) => entry.round === roundNumber,
                            );
                            const slotCount = Math.max(
                              1,
                              Math.ceil(baseSlotCount / 2 ** index),
                            );
                            return (
                              <PlayoffRoundView
                                key={`${conference}-${roundNumber}`}
                                bracketRound={bracketRound}
                                heading={playoffRoundName(
                                  league.playoffSettings,
                                  roundNumber,
                                  league.playoffWeeks,
                                )}
                                baseSlotCount={baseSlotCount}
                                slotCount={slotCount}
                                roundIndex={index}
                                isFinalRound={index === roundCount - 1}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {hasConferenceChampionship && (
                  <div className='conference-bracket championship-bracket'>
                    <div className='conference-title'>
                      <span className='conference-token championship-token'>
                        SB
                      </span>
                      <strong>Championship</strong>
                    </div>
                    <div
                      className='playoff-bracket-rounds championship-bracket-rounds'
                      style={
                        {
                          '--bracket-round-count': 1,
                        } as CSSProperties
                      }>
                      <PlayoffRoundView
                        bracketRound={championshipBracketRound}
                        heading={playoffRoundName(
                          league.playoffSettings,
                          championshipBracketRound?.round ??
                            conferenceChampionshipRound + 1,
                          league.playoffWeeks,
                        )}
                        baseSlotCount={Math.max(
                          1,
                          (championshipBracketRound?.matchups.length ?? 0) +
                            (championshipBracketRound?.byes.length ?? 0),
                        )}
                        slotCount={Math.max(
                          1,
                          (championshipBracketRound?.matchups.length ?? 0) +
                            (championshipBracketRound?.byes.length ?? 0),
                        )}
                        roundIndex={0}
                        isFinalRound
                      />
                    </div>
                  </div>
                )}
              </div>
              <div className='championship-callout'>
                <div className='trophy-mark'>
                  <Icon name='playoffs' size={22} />
                </div>
                <div>
                  <strong>One goal. One champion.</strong>
                  <span>
                    Playoff matchups lock when the regular season ends in week{' '}
                    {lastScheduleWeek}.
                  </span>
                </div>
                <button
                  className='text-button'
                  type='button'
                  onClick={() => setView('schedule')}>
                  Season schedule <Icon name='arrow' size={14} />
                </button>
              </div>
            </section>
          )}

          {view === 'transactions' && (
            <section className='panel transactions-panel'>
              <div className='panel-heading'>
                <div>
                  <div className='section-kicker'>ROSTER MOVES</div>
                  <h3>Transaction log</h3>
                </div>
                <button
                  className='button button-primary'
                  type='button'
                  onClick={() => setAddingPlayer(true)}>
                  <Icon name='plus' size={15} /> Sign player
                </button>
              </div>
              <div className='transaction-banner'>
                <div className='transaction-banner-mark' aria-hidden='true'>
                  <Icon name='transactions' size={19} />
                </div>
                <button
                  className='text-button'
                  type='button'
                  onClick={() => setView('roster')}>
                  Manage roster <Icon name='arrow' size={14} />
                </button>
              </div>
              <div className='section-kicker transaction-history-label'>
                RECENT ACTIVITY
              </div>
              <div className='transaction-list'>
                {league.results
                  .slice(-8)
                  .reverse()
                  .map((result) => {
                    const homeTeam = league.teams.find(
                      (team) => team.id === result.homeTeamId,
                    );
                    const awayTeam = league.teams.find(
                      (team) => team.id === result.awayTeamId,
                    );
                    return (
                      <div
                        className='transaction-row'
                        key={`game-${result.season}-${result.week}-${result.homeTeamId}`}>
                        <span className='transaction-icon game-transaction'>
                          <Icon name='calendar' size={17} />
                        </span>
                        <div className='transaction-copy'>
                          <strong>
                            {result.phase === 'playoffs'
                              ? `Playoff round ${result.round ?? 1}`
                              : `Week ${result.week} game`}{' '}
                            simulated
                          </strong>
                          <span>
                            {homeTeam?.name} {result.homeScore} –{' '}
                            {result.awayScore} {awayTeam?.name} ·{' '}
                            {result.season}
                          </span>
                        </div>
                        <span className='transaction-type'>
                          {result.phase === 'playoffs'
                            ? 'POSTSEASON'
                            : 'GAME RESULT'}
                        </span>
                      </div>
                    );
                  })}
                {league.tradeHistory
                  .slice(-8)
                  .reverse()
                  .map((entry) => (
                    <div className='transaction-row' key={`trade-${entry.id}`}>
                      <span className='transaction-icon game-transaction'>
                        <Icon name='trades' size={17} />
                      </span>
                      <div className='transaction-copy'>
                        <strong>
                          {entry.forcedByRequest
                            ? 'Player-request trade completed'
                            : 'Trade completed'}
                        </strong>
                        <span>
                          {entry.summary} · {entry.season}, week {entry.week}
                        </span>
                      </div>
                      <span className='transaction-type'>TRADE</span>
                    </div>
                  ))}
                <div className='transaction-row'>
                  <span className='transaction-icon contract-transaction'>
                    <Icon name='contracts' size={17} />
                  </span>
                  <div className='transaction-copy'>
                    <strong>Front office workspace ready</strong>
                    <span>
                      Review player contracts, cap space, and roster
                      composition.
                    </span>
                  </div>
                  <span className='transaction-type'>SYSTEM</span>
                </div>
                <div className='transaction-empty'>
                  <span className='footer-dot' /> Games and trades are recorded
                  here as your franchise moves through the season.
                </div>
              </div>
            </section>
          )}

          <footer className='page-footer'>
            <span>
              FRONT OFFICE <span>·</span> FRANCHISE MANAGEMENT SIM
            </span>
            <span>
              {hydrated
                ? saveStatus === 'saving'
                  ? 'Saving franchise...'
                  : saveStatus === 'error'
                    ? 'Save failed; changes may not persist'
                    : 'Changes saved in this browser'
                : 'Restoring your franchise...'}
            </span>
          </footer>
        </div>
      </main>

      {viewingBoxScoreGame && (
        <BoxScoreView
          game={viewingBoxScoreGame}
          teams={league.teams}
          currentSeason={league.stats.currentSeason}
          playerGames={league.stats.playerGames}
          teamGames={league.stats.teamGames}
          onClose={() => setViewingBoxScoreGame(null)}
        />
      )}

      {teamEditorTeam && (
        <div
          className='modal-backdrop team-editor-backdrop'
          role='presentation'
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setTeamEditorTeamId(null);
              setViewingPlayerId(null);
            }
          }}>
          <section
            className='team-editor-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='team-editor-title'>
            <header className='team-editor-header'>
              <div className='team-editor-title'>
                <TeamMark team={teamEditorTeam} className='team-editor-mark' />
                <div>
                  <div className='section-kicker'>FRANCHISE PERSONNEL</div>
                  <h2 id='team-editor-title'>
                    {teamEditorTeam.locationName
                      ? `${teamEditorTeam.locationName} ${getTeamNickname(teamEditorTeam)}`
                      : getTeamNickname(teamEditorTeam)}
                  </h2>
                  <p>
                    {teamEditorTeam.conference} · {teamEditorTeam.division} ·{' '}
                    {teamEditorTeam.headCoachName}
                  </p>
                </div>
              </div>
              <div className='team-editor-summary'>
                <span>
                  <strong>
                    {teamEditorTeam.historicalRecord?.wins ?? 0}–
                    {teamEditorTeam.historicalRecord?.losses ?? 0}–
                    {teamEditorTeam.historicalRecord?.ties ?? 0}
                  </strong>
                  <small>ALL-TIME RECORD</small>
                </span>
                <span>
                  <strong>
                    {teamEditorTeam.historicalRecord?.championships ?? 0}
                  </strong>
                  <small>TITLES</small>
                </span>
                <span>
                  <strong>
                    {teamEditorTeam.historicalRecord?.playoffAppearances ?? 0}
                  </strong>
                  <small>PLAYOFFS</small>
                </span>
              </div>
              <button
                className='icon-button'
                type='button'
                aria-label='Close team roster editor'
                onClick={() => {
                  setTeamEditorTeamId(null);
                  setViewingPlayerId(null);
                }}>
                <Icon name='close' />
              </button>
            </header>
            <div className='team-editor-toolbar'>
              <div>
                <div className='section-kicker'>ACTIVE ROSTER</div>
                <h3>
                  Players{' '}
                  <span className='count-badge'>{teamEditorRoster.length}</span>
                </h3>
              </div>
              <label className='team-editor-search'>
                <span className='sr-only'>Search roster</span>
                <Icon name='search' size={15} />
                <input
                  type='search'
                  placeholder='Search name, number, or position'
                  value={teamEditorQuery}
                  onChange={(event) => setTeamEditorQuery(event.target.value)}
                />
              </label>
            </div>
            <div className='team-editor-roster-wrap'>
              <table className='team-editor-roster'>
                <thead>
                  <tr>
                    <th>PLAYER LIKENESS</th>
                    <th>PLAYER NAME</th>
                    <th>NO.</th>
                    <th>POSITION</th>
                    <th>OVR</th>
                    <th>ADVANCED</th>
                  </tr>
                </thead>
                <tbody>
                  {teamEditorRoster.map((player) => (
                    <tr key={player.id}>
                      <td>
                        <LikenessPicker
                          playerId={player.id}
                          tone={player.likenessTone}
                          primaryColor={
                            teamEditorTeam.colors?.primary ?? '#34445C'
                          }
                          onChange={(tone) =>
                            updateTeamRosterPlayer(
                              teamEditorTeam.id,
                              player.id,
                              'likenessTone',
                              tone,
                            )
                          }
                        />
                      </td>
                      <td>
                        <input
                          className='team-roster-edit-input player-name-field'
                          aria-label={`${player.name} player name`}
                          maxLength={60}
                          value={player.name}
                          onChange={(event) =>
                            updateTeamRosterPlayer(
                              teamEditorTeam.id,
                              player.id,
                              'name',
                              event.target.value,
                            )
                          }
                        />
                      </td>
                      <td>
                        <input
                          className='team-roster-edit-input team-roster-number'
                          type='number'
                          min='0'
                          max='99'
                          aria-label={`${player.name} jersey number`}
                          value={player.number}
                          onChange={(event) =>
                            updateTeamRosterPlayer(
                              teamEditorTeam.id,
                              player.id,
                              'number',
                              event.target.value,
                            )
                          }
                        />
                      </td>
                      <td>
                        <select
                          className='team-roster-edit-input'
                          aria-label={`${player.name} position`}
                          value={player.position}
                          onChange={(event) =>
                            updateTeamRosterPlayer(
                              teamEditorTeam.id,
                              player.id,
                              'position',
                              event.target.value,
                            )
                          }>
                          {POSITIONS.map((position) => (
                            <option key={position}>{position}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span className='team-roster-overall'>
                          {player.overall}
                        </span>
                      </td>
                      <td>
                        <button
                          className='button button-subtle team-roster-advanced'
                          type='button'
                          onClick={() => setViewingPlayerId(player.id)}>
                          Advanced
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!teamEditorRoster.length && (
                    <tr>
                      <td colSpan={6} className='team-editor-empty'>
                        No players match this search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <footer className='team-editor-footer'>
              <span>
                <span className='footer-dot' /> Changes save automatically. Use
                Advanced for contracts, attributes, injury risk, stats, and
                records.
              </span>
              <button
                className='button button-subtle'
                type='button'
                onClick={() => {
                  setTeamEditorTeamId(null);
                  setViewingPlayerId(null);
                }}>
                Done
              </button>
            </footer>
          </section>
        </div>
      )}

      {viewingProgressionChange && (
        <div className='progression-modal-backdrop'>
          <section
            className='progression-player-card'
            role='dialog'
            aria-modal='true'
            aria-labelledby='progression-player-title'>
            <header className='progression-player-card-heading'>
              <div className='progression-player-identity'>
                <PlayerLikeness
                  playerId={viewingProgressionChange.player.id}
                  tone={viewingProgressionChange.player.likenessTone}
                  primaryColor={
                    league.teams.find(
                      (team) => team.id === viewingProgressionChange.teamId,
                    )?.colors?.primary ?? '#34445C'
                  }
                />
                <div>
                  <span>{viewingProgressionChange.teamName}</span>
                  <h3 id='progression-player-title'>
                    {viewingProgressionChange.player.name}
                  </h3>
                  <small>
                    {viewingProgressionChange.player.position} · Age{' '}
                    {viewingProgressionChange.player.age}
                  </small>
                </div>
              </div>
              <button
                className='icon-button'
                type='button'
                aria-label='Close player progression card'
                onClick={() => setViewingProgressionChangeId(null)}>
                ×
              </button>
            </header>
            <div className='progression-overall-summary'>
              <div>
                <span>LAST SEASON</span>
                <strong>{viewingProgressionChange.oldOverall}</strong>
              </div>
              <span aria-hidden='true'>→</span>
              <div>
                <span>NEW OVERALL</span>
                <strong>{viewingProgressionChange.player.overall}</strong>
              </div>
              <b
                className={
                  viewingProgressionChange.player.overall >
                  viewingProgressionChange.oldOverall
                    ? 'progression-change-up'
                    : viewingProgressionChange.player.overall <
                        viewingProgressionChange.oldOverall
                      ? 'progression-change-down'
                      : ''
                }>
                {viewingProgressionChange.player.overall >
                viewingProgressionChange.oldOverall
                  ? '+'
                  : ''}
                {viewingProgressionChange.player.overall -
                  viewingProgressionChange.oldOverall}
              </b>
            </div>
            {viewingProgressionChange.oldPotential !== undefined &&
              viewingProgressionChange.player.potential !== undefined && (
                <div className='progression-potential-summary'>
                  <span>Potential ceiling</span>
                  <strong>
                    {viewingProgressionChange.oldPotential}
                    <span aria-hidden='true'> → </span>
                    {viewingProgressionChange.player.potential}
                  </strong>
                </div>
              )}
            <div className='progression-attribute-grid'>
              {PROSPECT_ATTRIBUTES.map((attribute) => {
                const oldValue =
                  viewingProgressionChange.oldAttributes?.[attribute];
                const newValue =
                  viewingProgressionChange.player.attributes?.[attribute];
                const delta =
                  oldValue === undefined || newValue === undefined
                    ? undefined
                    : newValue - oldValue;
                return (
                  <div className='progression-attribute' key={attribute}>
                    <span>{attribute.replace(/([A-Z])/g, ' $1')}</span>
                    <strong>{newValue ?? '—'}</strong>
                    <small>
                      {oldValue === undefined ? '—' : oldValue}
                      {delta !== undefined && delta !== 0 && (
                        <em
                          className={
                            delta > 0
                              ? 'progression-change-up'
                              : 'progression-change-down'
                          }>
                          {delta > 0 ? '+' : ''}
                          {delta}
                        </em>
                      )}
                    </small>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {viewedPlayer && viewedPlayerTeamName && viewedPlayerTeamId && (
        <PlayerProfile
          key={`${viewedPlayer.id}-${viewedPlayerIsHistorical ? 'archive' : 'active'}`}
          player={viewedPlayer}
          teamName={viewedPlayerTeamName}
          currentSeason={league.stats.currentSeason}
          leagueStats={league.stats}
          injuries={league.injuries}
          teams={league.teams}
          godMode={
            !viewedPlayerIsHistorical &&
            ((league.godMode && league.saveStarted) || isTeamEditorProfile)
          }
          editorMode={isTeamEditorProfile}
          canManageInjuries={
            !viewedPlayerIsHistorical &&
            viewedPlayerEntry !== null &&
            league.managedTeamIds.includes(viewedPlayerEntry.team.id)
          }
          onSetPlayingThrough={setInjuryPlayingThrough}
          teamId={viewedPlayerTeamId}
          teamColors={viewedPlayerEntry?.team.colors}
          onSaveGodMode={saveGodModePlayer}
          historicalOnly={viewedPlayerIsHistorical}
          onClose={() => setViewingPlayerId(null)}
        />
      )}

      {addingPlayer && (
        <div
          className='modal-backdrop'
          role='presentation'
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAddingPlayer(false);
          }}>
          <section
            className='player-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='modal-title'>
            <div className='modal-heading'>
              <div>
                <div className='section-kicker'>PERSONNEL DEPARTMENT</div>
                <h2 id='modal-title'>Add a player</h2>
              </div>
              <button
                className='icon-button'
                type='button'
                aria-label='Close dialog'
                onClick={() => setAddingPlayer(false)}>
                <Icon name='close' />
              </button>
            </div>
            <p>
              Add a player to {selectedTeam?.name}. Contract details update your
              cap space automatically.
            </p>
            <form className='player-form' onSubmit={addPlayer}>
              <label className='form-field form-field-wide'>
                <span>PLAYER NAME</span>
                <input
                  name='name'
                  required
                  maxLength={60}
                  placeholder='e.g. Alex Morgan'
                  autoFocus
                />
              </label>
              <label className='form-field'>
                <span>POSITION</span>
                <select name='position'>
                  {POSITIONS.map((position) => (
                    <option key={position}>{position}</option>
                  ))}
                </select>
              </label>
              <label className='form-field'>
                <span>AGE</span>
                <input
                  name='age'
                  type='number'
                  required
                  min={18}
                  max={45}
                  defaultValue={24}
                />
              </label>
              <label className='form-field'>
                <span>OVERALL RATING</span>
                <input
                  name='overall'
                  type='number'
                  required
                  min={40}
                  max={99}
                  defaultValue={72}
                />
              </label>
              <label className='form-field'>
                <span>ANNUAL VALUE ($M)</span>
                <input
                  name='salary'
                  type='number'
                  required
                  min={0.1}
                  max={100}
                  step={0.1}
                  defaultValue={1.2}
                />
              </label>
              <label className='form-field'>
                <span>YEARS</span>
                <input
                  name='years'
                  type='number'
                  required
                  min={0}
                  max={10}
                  defaultValue={2}
                />
              </label>
              <div className='modal-actions'>
                <button
                  className='button button-subtle'
                  type='button'
                  onClick={() => setAddingPlayer(false)}>
                  Cancel
                </button>
                <button className='button button-primary' type='submit'>
                  <Icon name='plus' size={15} /> Add to roster
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  detail,
  accent,
}: {
  label: string;
  value: string;
  icon: string;
  detail: string;
  accent: string;
}) {
  return (
    <article className='metric-card'>
      <div className={`metric-icon metric-${accent}`}>
        <Icon name={icon} size={17} />
      </div>
      <div className='metric-label'>{label}</div>
      <div className='metric-value'>{value}</div>
      <div className='metric-detail'>{detail}</div>
    </article>
  );
}

function CapSummary({
  label,
  amount,
  tone,
}: {
  label: string;
  amount: string;
  tone: string;
}) {
  return (
    <div className='cap-summary'>
      <span className={`cap-dot cap-${tone}`} />{' '}
      <div>
        <span>{label}</span>
        <strong>{amount}</strong>
      </div>
    </div>
  );
}

function NumberSetting({
  label,
  detail,
  value,
  suffix,
  onChange,
  type = 'number',
  min,
  max,
  step,
}: {
  label: string;
  detail: string;
  value: number | string;
  suffix: string;
  onChange: (value: string) => void;
  type?: 'number' | 'text';
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className='setting-row'>
      <span className='setting-copy'>
        <strong>{label}</strong>
        <small>{detail}</small>
      </span>
      <span className='setting-control'>
        <input
          type={type}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <span>{suffix}</span>
      </span>
    </label>
  );
}

function RangeSetting({
  label,
  detail,
  value,
  onChange,
}: {
  label: string;
  detail: string;
  value: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className='setting-row range-setting'>
      <span className='setting-copy'>
        <strong>{label}</strong>
        <small>{detail}</small>
      </span>
      <span className='range-setting-control'>
        <input
          aria-label={label}
          type='range'
          min='0'
          max='100'
          step='1'
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <strong>{value}%</strong>
      </span>
    </label>
  );
}

function SwitchSetting({
  label,
  detail,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className='setting-row switch-setting'>
      <span className='setting-copy'>
        <strong>{label}</strong>
        <small>{detail}</small>
      </span>
      <input
        type='checkbox'
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

function ScheduleEditor({
  teams,
  selectedTeam,
  schedule,
  results,
  season,
  currentWeek,
  gameDays,
  weeks,
  disabled,
  onEditScheduledGame,
  onToggleHomeField,
  onUpdateGameDay,
}: {
  teams: Team[];
  selectedTeam: Team;
  schedule: ScheduledGame[];
  results: GameResult[];
  season: number;
  currentWeek: number;
  gameDays: string[];
  weeks: number[];
  disabled: boolean;
  onEditScheduledGame: (gameId: string, opponentId: string) => void;
  onToggleHomeField: (gameId: string) => void;
  onUpdateGameDay: (gameId: string, gameDay: string) => void;
}) {
  return (
    <section className='panel schedule-editor'>
      <div className='panel-heading schedule-list-heading'>
        <div>
          <div className='section-kicker'>SCHEDULE EDITOR</div>
          <h3>Adjust matchups</h3>
        </div>
        <span className='muted-copy'>Opponent changes swap both games</span>
      </div>
      <div className='schedule-edit-list'>
        {weeks.map((week) => {
          const game = schedule.find(
            (entry) =>
              entry.week === week &&
              (entry.homeTeamId === selectedTeam.id ||
                entry.awayTeamId === selectedTeam.id),
          );
          const hasResult = results.some(
            (entry) =>
              entry.season === season &&
              entry.phase === 'regular' &&
              entry.week === week &&
              (entry.homeTeamId === selectedTeam.id ||
                entry.awayTeamId === selectedTeam.id),
          );
          if (!game)
            return (
              <div className='schedule-edit-row' key={week}>
                <strong>WEEK {String(week).padStart(2, '0')}</strong>
                <span className='schedule-editor-bye'>BYE</span>
              </div>
            );
          const opponentId =
            game.homeTeamId === selectedTeam.id
              ? game.awayTeamId
              : game.homeTeamId;
          const eligibleOpponents = teams.filter(
            (team) =>
              team.id !== selectedTeam.id &&
              schedule.some(
                (entry) =>
                  entry.week === week &&
                  (entry.homeTeamId === team.id ||
                    entry.awayTeamId === team.id),
              ),
          );
          const gameLocked = disabled || hasResult || week < currentWeek;
          return (
            <div className='schedule-edit-row' key={game.id}>
              <strong>
                WEEK {String(week).padStart(2, '0')}
                {game.primetimeType && (
                  <span
                    className='schedule-prime-mark'
                    title={game.primetimeType}
                    aria-label={game.primetimeType}>
                    ★
                  </span>
                )}
              </strong>
              <select
                aria-label={`Week ${week} opponent`}
                value={opponentId}
                disabled={gameLocked}
                onChange={(event) =>
                  onEditScheduledGame(game.id, event.target.value)
                }>
                {eligibleOpponents.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
              <button
                className='schedule-side-toggle'
                type='button'
                disabled={gameLocked}
                onClick={() => onToggleHomeField(game.id)}>
                {game.homeTeamId === selectedTeam.id ? 'HOME' : 'AWAY'}
              </button>
              <select
                aria-label={`Week ${week} game day`}
                value={game.gameDay}
                disabled={gameLocked}
                onChange={(event) =>
                  onUpdateGameDay(game.id, event.target.value)
                }>
                {[...new Set([game.gameDay, ...gameDays])].map((day) => (
                  <option key={day}>{day}</option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FullScheduleWeek({
  teams,
  games,
  results,
  records,
  week,
  season,
  currentWeek,
  onViewBoxScore,
}: {
  teams: Team[];
  games: ScheduledGame[];
  results: GameResult[];
  records: Map<string, { wins: number; losses: number; ties: number }>;
  week: number;
  season: number;
  currentWeek: number;
  onViewBoxScore: (game: GameResult) => void;
}) {
  const teamsById = new Map(teams.map((team) => [team.id, team]));
  const formatRecord = (teamId: string) => {
    const record = records.get(teamId) ?? { wins: 0, losses: 0, ties: 0 };
    return `${record.wins}-${record.losses}${record.ties ? `-${record.ties}` : ''}`;
  };

  return (
    <section
      id='full-schedule-tab'
      className='full-schedule-week'
      role='tabpanel'
      aria-labelledby='full-schedule-tab-button'>
      <div className='full-schedule-week-heading'>
        <div>
          <div className='section-kicker'>
            WEEK {String(week).padStart(2, '0')}
          </div>
          <h4>All games</h4>
        </div>
        <span>Records entering this week</span>
      </div>
      {games.length ? (
        <div className='full-schedule-table-wrap'>
          <table className='data-table full-schedule-table'>
            <thead>
              <tr>
                <th scope='col'>DAY</th>
                <th scope='col'>MATCHUP</th>
                <th scope='col'>GAME</th>
                <th scope='col'>SCORE</th>
              </tr>
            </thead>
            <tbody>
              {games.map((game) => {
                const home = teamsById.get(game.homeTeamId);
                const away = teamsById.get(game.awayTeamId);
                const result = results.find(
                  (entry) =>
                    entry.season === season &&
                    (entry.phase ?? 'regular') === 'regular' &&
                    entry.week === game.week &&
                    entry.homeTeamId === game.homeTeamId &&
                    entry.awayTeamId === game.awayTeamId,
                );
                return (
                  <tr key={game.id}>
                    <td className='full-schedule-day'>{game.gameDay}</td>
                    <td>
                      <div className='full-schedule-matchup'>
                        <div className='full-schedule-team'>
                          {home && (
                            <TeamMark
                              team={home}
                              className='full-schedule-mark'
                            />
                          )}
                          <span>
                            <strong>{home?.name ?? game.homeTeamId}</strong>
                            <small>
                              {formatRecord(game.homeTeamId)} · HOME
                            </small>
                          </span>
                        </div>
                        <div className='full-schedule-team'>
                          {away && (
                            <TeamMark
                              team={away}
                              className='full-schedule-mark'
                            />
                          )}
                          <span>
                            <strong>{away?.name ?? game.awayTeamId}</strong>
                            <small>
                              {formatRecord(game.awayTeamId)} · AWAY
                            </small>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className='full-schedule-game-tags'>
                      {game.internationalLocation && (
                        <span className='schedule-game-tag schedule-game-tag-international'>
                          International · {game.internationalLocation}
                        </span>
                      )}
                      {game.primetimeType && (
                        <span className='schedule-game-tag schedule-game-tag-primetime'>
                          ★ {game.primetimeType}
                        </span>
                      )}
                      {!game.internationalLocation && !game.primetimeType && (
                        <span className='schedule-game-tag'>
                          Regular season
                        </span>
                      )}
                    </td>
                    <td className='full-schedule-score'>
                      {result ? (
                        <>
                          <strong>
                            {result.homeScore}–{result.awayScore}
                            {result.overtime ? ' OT' : ''}
                          </strong>
                          <button
                            className='box-score-inline-link'
                            type='button'
                            onClick={() => onViewBoxScore(result)}>
                            Box score
                          </button>
                        </>
                      ) : (
                        <span>
                          {week < currentWeek ? 'NO SCORE' : 'UPCOMING'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className='full-schedule-empty'>
          No games are scheduled for this week.
        </p>
      )}
    </section>
  );
}

function ScheduleMatrix({
  teams,
  games,
  teamByeWeeks,
  weeks,
}: {
  teams: Team[];
  games: ScheduledGame[];
  teamByeWeeks: Record<string, number[]>;
  weeks: number[];
}) {
  const gameByTeamAndWeek = new Map(
    games.flatMap((game) => [
      [`${game.homeTeamId}:${game.week}`, game] as const,
      [`${game.awayTeamId}:${game.week}`, game] as const,
    ]),
  );
  const readableText = (color: string) => {
    const match = /^#?([0-9a-f]{6})$/i.exec(color);
    if (!match) return '#ffffff';
    const red = parseInt(match[1].slice(0, 2), 16);
    const green = parseInt(match[1].slice(2, 4), 16);
    const blue = parseInt(match[1].slice(4, 6), 16);
    return (red * 299 + green * 587 + blue * 114) / 1000 > 150
      ? '#17241f'
      : '#ffffff';
  };

  return (
    <section className='panel schedule-matrix-panel'>
      <div className='panel-heading'>
        <div>
          <div className='section-kicker'>LEAGUE SCHEDULE</div>
          <h3>Weekly matchup matrix</h3>
        </div>
        <div className='schedule-matrix-legend'>
          <span>
            <i className='schedule-matrix-home-swatch' /> Home
          </span>
          <span>
            <i className='schedule-matrix-away-swatch' /> Away
          </span>
          <span>
            <b>★</b> Primetime / holiday
          </span>
        </div>
      </div>
      <p className='panel-description'>
        Home games use the home team&apos;s primary color; away games use the
        neutral background. A star marks Thursday, Sunday, or Monday night and
        holiday games.
      </p>
      <div className='schedule-matrix-wrap'>
        <table className='schedule-matrix'>
          <thead>
            <tr>
              <th scope='col'>TEAM</th>
              {weeks.map((week) => (
                <th scope='col' key={week}>
                  W{String(week).padStart(2, '0')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {teams.map((team) => (
              <tr key={team.id}>
                <th scope='row'>
                  <span className='schedule-matrix-team'>
                    <i
                      style={{
                        backgroundColor: team.colors?.primary ?? '#426d4e',
                      }}
                    />
                    {team.name}
                  </span>
                </th>
                {weeks.map((week) => {
                  const game = gameByTeamAndWeek.get(`${team.id}:${week}`);
                  const isBye = (teamByeWeeks[team.id] ?? []).includes(week);
                  if (!game) {
                    return (
                      <td
                        key={week}
                        className={
                          isBye
                            ? 'schedule-matrix-bye'
                            : 'schedule-matrix-empty'
                        }
                        aria-label={
                          isBye
                            ? `${team.name} bye, week ${week}`
                            : `${team.name}, no game, week ${week}`
                        }>
                        {isBye ? 'BYE' : '—'}
                      </td>
                    );
                  }
                  const isHome = game.homeTeamId === team.id;
                  const opponentId = isHome ? game.awayTeamId : game.homeTeamId;
                  const opponent = teams.find(
                    (entry) => entry.id === opponentId,
                  );
                  const label = game.primetimeType
                    ? `${game.primetimeType} · ${game.gameDay}`
                    : game.gameDay;
                  const internationalLabel = game.internationalLocation
                    ? ` · International · ${game.internationalLocation}`
                    : '';
                  return (
                    <td
                      key={week}
                      className={`schedule-matrix-game ${isHome ? 'schedule-matrix-home' : 'schedule-matrix-away'} ${game.primetimeType ? 'schedule-matrix-primetime' : ''} ${game.internationalLocation ? 'schedule-matrix-international' : ''}`}
                      style={
                        isHome
                          ? {
                              backgroundColor:
                                team.colors?.primary ?? '#426d4e',
                              color: readableText(
                                team.colors?.primary ?? '#426d4e',
                              ),
                            }
                          : undefined
                      }
                      title={`${opponent?.name ?? opponentId} · ${isHome ? 'Home' : 'Away'} · ${label}${internationalLabel}`}
                      aria-label={`Week ${week}: ${isHome ? 'home versus' : 'away at'} ${opponent?.name ?? opponentId}${game.primetimeType ? `, ${game.primetimeType}` : ''}${internationalLabel}`}>
                      <span>{opponentId.toUpperCase()}</span>
                      {game.internationalLocation && (
                        <small aria-hidden='true'>INTL</small>
                      )}
                      {game.primetimeType && <b aria-hidden='true'>★</b>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
