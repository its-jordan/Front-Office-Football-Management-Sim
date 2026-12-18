'use client';

import { useState } from 'react';
import {
  addStatLines,
  normalizeStatLine,
  STAT_KEYS,
  type LeagueStats,
  type PlayerGameStat,
  type PlayerSeasonStat,
  type StatKey,
  type StatLine,
} from './stats-model';
import {
  calculatePositionOverall,
  PROSPECT_ATTRIBUTES,
  positionGroup,
  type CollegeStats,
  type CollegeWeekStat,
  type ProspectAttributes,
} from './draft-model';
import type { ContractStyle } from './free-agency-model';
import type { PlayerDepthRole } from './player-development-model';
import {
  getActiveInjury,
  injuryChance,
  injuryRatingLabel,
  type InjuryRating,
  type PlayerInjury,
} from './injury-model';
import { PlayerLikeness } from './player-likeness';

export type ProfilePlayer = {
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
  yearsExp?: number;
  college?: string;
  collegeStats?: CollegeStats;
  collegeWeeklyStats?: CollegeWeekStat[];
  collegePlayerOfTheYear?: boolean;
  draftYear?: number;
  potential?: number;
  attributes?: ProspectAttributes;
  ratingCaps?: ProspectAttributes;
  depthRole?: PlayerDepthRole;
  depthChartOrder?: number;
  overallChange?: number;
  injuryRating?: InjuryRating;
};

type PlayerProfileProps = {
  player: ProfilePlayer;
  teamName: string;
  teamId: string;
  teamColors?: { primary?: string; secondary?: string };
  currentSeason: number;
  leagueStats: LeagueStats;
  injuries: PlayerInjury[];
  teams: { id: string; name: string }[];
  godMode: boolean;
  editorMode?: boolean;
  canManageInjuries: boolean;
  historicalOnly?: boolean;
  onSetPlayingThrough: (injuryId: string, playingThrough: boolean) => void;
  onSaveGodMode: (
    player: ProfilePlayer,
    seasons: PlayerSeasonStat[],
    games: PlayerGameStat[],
  ) => void;
  onClose: () => void;
};

type ProfileTab =
  | 'overview'
  | 'season'
  | 'contract'
  | 'attributes'
  | 'college'
  | 'game-log'
  | 'history'
  | 'injuries'
  | 'records';

const PROFILE_TABS: { id: ProfileTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'season', label: 'Current year' },
  { id: 'contract', label: 'Contract' },
  { id: 'attributes', label: 'Attributes' },
  { id: 'college', label: 'College' },
  { id: 'game-log', label: 'Game log' },
  { id: 'history', label: 'History' },
  { id: 'injuries', label: 'Injuries' },
  { id: 'records', label: 'Records' },
];

const POSITION_STAT_KEYS: Record<string, StatKey[]> = {
  QB: [
    'passCompletions',
    'passAttempts',
    'passYards',
    'passTouchdowns',
    'interceptionsThrown',
    'sacksTaken',
    'rushYards',
    'rushTouchdowns',
    'rushAttempts',
    'fumbles',
    'fumblesLost',
  ],
  RB: [
    'rushAttempts',
    'rushYards',
    'rushTouchdowns',
    'targets',
    'receptions',
    'receivingYards',
    'receivingTouchdowns',
    'fumbles',
    'fumblesLost',
    'kickReturns',
    'kickReturnYards',
    'kickReturnTouchdowns',
    'puntReturns',
    'puntReturnYards',
    'puntReturnTouchdowns',
  ],
  FB: [
    'rushAttempts',
    'rushYards',
    'rushTouchdowns',
    'receptions',
    'receivingYards',
    'receivingTouchdowns',
    'fumbles',
    'fumblesLost',
  ],
  WR: [
    'targets',
    'receptions',
    'receivingYards',
    'receivingTouchdowns',
    'kickReturns',
    'kickReturnYards',
    'kickReturnTouchdowns',
    'puntReturns',
    'puntReturnYards',
    'puntReturnTouchdowns',
    'fumbles',
    'fumblesLost',
  ],
  TE: [
    'targets',
    'receptions',
    'receivingYards',
    'receivingTouchdowns',
    'fumbles',
    'fumblesLost',
  ],
  T: [],
  G: [],
  C: [],
  DE: [
    'tackles',
    'soloTackles',
    'assistedTackles',
    'tacklesForLoss',
    'defensiveSacks',
    'interceptions',
    'passDeflections',
    'forcedFumbles',
    'fumbleRecoveries',
    'defensiveTouchdowns',
  ],
  DT: [
    'tackles',
    'soloTackles',
    'assistedTackles',
    'tacklesForLoss',
    'defensiveSacks',
    'interceptions',
    'passDeflections',
    'forcedFumbles',
    'fumbleRecoveries',
    'defensiveTouchdowns',
  ],
  LB: [
    'tackles',
    'soloTackles',
    'assistedTackles',
    'tacklesForLoss',
    'defensiveSacks',
    'interceptions',
    'passDeflections',
    'forcedFumbles',
    'fumbleRecoveries',
    'defensiveTouchdowns',
  ],
  CB: [
    'tackles',
    'soloTackles',
    'assistedTackles',
    'interceptions',
    'passDeflections',
    'forcedFumbles',
    'fumbleRecoveries',
    'defensiveTouchdowns',
  ],
  S: [
    'tackles',
    'soloTackles',
    'assistedTackles',
    'interceptions',
    'passDeflections',
    'forcedFumbles',
    'fumbleRecoveries',
    'defensiveTouchdowns',
  ],
  K: [
    'fieldGoalsMade',
    'fieldGoalsAttempted',
    'longestFieldGoal',
    'extraPointsMade',
    'extraPointsAttempted',
  ],
  P: ['punts', 'puntYards', 'puntsInside20', 'puntTouchbacks', 'longestPunt'],
};

function titleCase(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (character) => character.toUpperCase());
}

function formatNumber(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(
    value,
  );
}

function formatMoney(value: number | undefined) {
  return value === undefined ? '—' : `$${value.toFixed(2)}M`;
}

function ProfileField({
  label,
  value,
  editable,
  onChange,
  type = 'number',
  min,
  max,
  step,
  display,
}: {
  label: string;
  value: string | number;
  editable: boolean;
  onChange: (value: string | number) => void;
  type?: 'text' | 'number';
  min?: number;
  max?: number;
  step?: number;
  display?: (value: number) => string;
}) {
  return (
    <label className='profile-edit-field'>
      <span>{label}</span>
      {editable ? (
        <input
          className='profile-edit-input'
          type={type}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) =>
            onChange(type === 'number' ? Number(event.target.value) : event.target.value)
          }
        />
      ) : (
        <strong>
          {typeof value === 'number' && display ? display(value) : value}
        </strong>
      )}
    </label>
  );
}

function nonZeroStats(line: StatLine) {
  return STAT_KEYS.filter((key) => (line[key] ?? 0) !== 0);
}

function emptyAttributes(): ProspectAttributes {
  const attributes = {} as ProspectAttributes;
  for (const key of PROSPECT_ATTRIBUTES) attributes[key] = 0;
  return attributes;
}

function maxStatValue(
  rows: Iterable<{ stats: StatLine }>,
  key: StatKey,
) {
  let maximum = 0;
  for (const row of rows) maximum = Math.max(maximum, row.stats[key] ?? 0);
  return maximum;
}

function relevantStatKeys(position: string, lines: StatLine[]) {
  const keys = POSITION_STAT_KEYS[positionGroup(position)] ?? [];
  return keys.filter((key) => lines.some((line) => (line[key] ?? 0) !== 0));
}

function careerRecords(
  playerId: string,
  playerSeasons: PlayerSeasonStat[],
  playerGames: PlayerGameStat[],
) {
  const regularSeasons = playerSeasons.filter((row) => row.phase === 'regular');
  const seasonTotals = new Map<string, { playerId: string; season: number; stats: StatLine }>();
  for (const row of regularSeasons) {
    const key = `${row.playerId}:${row.season}`;
    const existing = seasonTotals.get(key);
    seasonTotals.set(key, {
      playerId: row.playerId,
      season: row.season,
      stats: addStatLines(existing?.stats ?? {}, row.stats),
    });
  }
  const careerTotals = new Map<string, StatLine>();
  for (const row of seasonTotals.values()) {
    careerTotals.set(
      row.playerId,
      addStatLines(careerTotals.get(row.playerId) ?? {}, row.stats),
    );
  }

  const records: { title: string; value: number }[] = [];
  for (const key of STAT_KEYS) {
    const playerCareerValue = careerTotals.get(playerId)?.[key] ?? 0;
    let careerRecord = 0;
    for (const line of careerTotals.values()) {
      careerRecord = Math.max(careerRecord, line[key] ?? 0);
    }
    if (playerCareerValue > 0 && playerCareerValue === careerRecord) {
      records.push({ title: `Career ${titleCase(key)}`, value: playerCareerValue });
    }

    const playerSeasonRecord = maxStatValue(
      [...seasonTotals.values()].filter((row) => row.playerId === playerId),
      key,
    );
    const leagueSeasonRecord = maxStatValue(seasonTotals.values(), key);
    if (playerSeasonRecord > 0 && playerSeasonRecord === leagueSeasonRecord) {
      records.push({
        title: `Single-season ${titleCase(key)}`,
        value: playerSeasonRecord,
      });
    }

    const playerGameRecord = maxStatValue(
      playerGames.filter((game) => game.playerId === playerId),
      key,
    );
    const leagueGameRecord = maxStatValue(playerGames, key);
    if (playerGameRecord > 0 && playerGameRecord === leagueGameRecord) {
      records.push({
        title: `Single-game ${titleCase(key)}`,
        value: playerGameRecord,
      });
    }
  }
  return records;
}

function StatGrid({
  stats,
  editable = false,
  onChange,
}: {
  stats: StatLine;
  editable?: boolean;
  onChange?: (key: StatKey, value: number) => void;
}) {
  const normalizedStats = normalizeStatLine(stats);
  const keys = editable ? STAT_KEYS : nonZeroStats(normalizedStats);
  if (!keys.length) return <p className='profile-empty'>No recorded statistics.</p>;
  return (
    <div className='profile-stat-grid'>
      {keys.map((key) => (
        <div className='profile-stat' key={key}>
          <span>{titleCase(key)}</span>
          {editable ? (
            <input
              className='profile-edit-input'
              aria-label={titleCase(key)}
              type='number'
              min='0'
              step={key === 'defensiveSacks' ? '0.5' : '1'}
              value={normalizedStats[key] ?? 0}
              onChange={(event) =>
                onChange?.(key, Number(event.target.value))
              }
            />
          ) : (
            <strong>{formatNumber(normalizedStats[key])}</strong>
          )}
        </div>
      ))}
    </div>
  );
}

function SeasonStatsTable({
  rows,
  position,
  editable,
  onUpdate,
}: {
  rows: PlayerSeasonStat[];
  position: string;
  editable: boolean;
  onUpdate: (
    row: PlayerSeasonStat,
    field: 'games' | StatKey,
    value: number,
  ) => void;
}) {
  const preferredKeys = POSITION_STAT_KEYS[positionGroup(position)] ?? [];
  const orderedStatKeys = preferredKeys;
  const visibleRows = rows.filter(
    (row) => row.phase !== 'playoffs' || row.games > 0,
  );

  return (
    <div className='profile-table-wrap profile-stats-table-wrap'>
      <table className='profile-table profile-stats-table'>
        <thead>
          <tr>
            <th>Season</th>
            <th>Team</th>
            <th>Phase</th>
            <th>GP</th>
            {orderedStatKeys.map((key) => (
              <th key={key}>{titleCase(key)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row) => {
            const stats = normalizeStatLine(row.stats);
            return (
              <tr key={`${row.season}-${row.phase}-${row.teamId}`}>
                <td>{row.season}</td>
                <td>{row.teamName}</td>
                <td>{row.phase === 'regular' ? 'Regular season' : 'Playoffs'}</td>
                <td>
                  {editable ? (
                    <input
                      className='profile-edit-input'
                      aria-label={`${row.season} games played`}
                      type='number'
                      min='0'
                      step='1'
                      value={row.games}
                      onChange={(event) =>
                        onUpdate(row, 'games', Number(event.target.value))
                      }
                    />
                  ) : (
                    formatNumber(row.games)
                  )}
                </td>
                {orderedStatKeys.map((key) => (
                  <td key={key}>
                    {editable ? (
                      <input
                        className='profile-edit-input'
                        aria-label={`${row.season} ${titleCase(key)}`}
                        type='number'
                        min='0'
                        step={key === 'defensiveSacks' ? '0.5' : '1'}
                        value={stats[key] ?? 0}
                        onChange={(event) =>
                          onUpdate(row, key, Number(event.target.value))
                        }
                      />
                    ) : (
                      formatNumber(stats[key])
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function PlayerProfile({
  player,
  teamName,
  teamId,
  teamColors,
  currentSeason,
  leagueStats,
  injuries,
  teams,
  godMode,
  editorMode = false,
  canManageInjuries,
  historicalOnly = false,
  onSetPlayingThrough,
  onSaveGodMode,
  onClose,
}: PlayerProfileProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    historicalOnly ? 'history' : 'overview',
  );
  const [editedPlayer, setEditedPlayer] = useState<ProfilePlayer>(player);
  const [editedSeasons, setEditedSeasons] = useState(() =>
    leagueStats.playerSeasons
      .filter((row) => row.playerId === player.id)
      .map((row) => ({
        ...row,
        stats: normalizeStatLine(row.stats),
        bestGame: normalizeStatLine(row.bestGame),
      }))
      .sort(
        (first, second) =>
          second.season - first.season ||
          first.phase.localeCompare(second.phase),
      ),
  );
  const [editedGames, setEditedGames] = useState(() =>
    leagueStats.playerGames
      .filter((game) => game.playerId === player.id)
      .map((game) => ({ ...game, stats: normalizeStatLine(game.stats) }))
      .sort(
        (first, second) =>
          second.season - first.season ||
          second.week - first.week ||
          first.phase.localeCompare(second.phase),
      ),
  );
  const [hasEdits, setHasEdits] = useState(false);
  const [validationMessage, setValidationMessage] = useState('');
  const playerSeasons = editedSeasons
    .filter((row) => row.playerId === player.id)
    .sort(
      (first, second) =>
        second.season - first.season ||
        first.phase.localeCompare(second.phase),
    );
  const playerGames = editedGames
    .filter((game) => game.playerId === player.id)
    .sort(
      (first, second) =>
        second.season - first.season ||
        second.week - first.week ||
        first.phase.localeCompare(second.phase),
    );
  const currentSeasonRows = playerSeasons.filter(
    (row) => row.season === currentSeason,
  );
  const records = careerRecords(
    player.id,
    [
      ...leagueStats.playerSeasons.filter((row) => row.playerId !== player.id),
      ...playerSeasons,
    ],
    [
      ...leagueStats.playerGames.filter((game) => game.playerId !== player.id),
      ...playerGames,
    ],
  );
  const playerInjuries = injuries
    .filter((injury) => injury.playerId === player.id)
    .sort(
      (first, second) =>
        second.season - first.season || second.week - first.week,
    );
  const currentInjury = getActiveInjury(
    injuries,
    player.id,
    currentSeason,
  );
  const opponentName = (id: string) =>
    teams.find((team) => team.id === id)?.name ?? id.toUpperCase();
  const contractRows = Array.from({ length: Math.max(0, editedPlayer.years) }, (_, index) => {
    const salary = editedPlayer.salarySchedule?.[index] ?? (index === 0 ? editedPlayer.salary : 0);
    const bonus =
      editedPlayer.signingBonusCapSchedule?.[index] ??
      (index === 0 ? editedPlayer.signingBonusCapHit ?? 0 : 0);
    return {
      season: currentSeason + index,
      salary,
      bonus,
      capHit: salary + bonus + (index === 0 ? editedPlayer.performanceBonusEarned ?? 0 : 0),
    };
  });
  const gameLogKeys = relevantStatKeys(
    editedPlayer.position,
    playerGames.map((game) => game.stats),
  );
  const displayedGameLogKeys = godMode ? STAT_KEYS : gameLogKeys;
  const collegeStats = editedPlayer.collegeStats ?? {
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
  const visibleProfileTabs = historicalOnly
    ? PROFILE_TABS.filter(
        (tab) =>
          tab.id === 'game-log' ||
          tab.id === 'history' ||
          tab.id === 'records',
      )
    : PROFILE_TABS;

  function updatePlayerField(
    field: keyof ProfilePlayer,
    value: string | number | boolean | undefined,
  ) {
    setEditedPlayer((current) => {
      const updated = { ...current, [field]: value };
      return {
        ...updated,
        ...(updated.attributes
          ? {
              overall: calculatePositionOverall(
                updated.position,
                updated.attributes,
              ),
            }
          : {}),
        ...(updated.ratingCaps
          ? {
              potential: calculatePositionOverall(
                updated.position,
                updated.ratingCaps,
              ),
            }
          : {}),
      };
    });
    setHasEdits(true);
    setValidationMessage('');
  }

  function updateSeasonRow(
    row: PlayerSeasonStat,
    field: 'games' | StatKey,
    value: number,
  ) {
    if (!Number.isFinite(value) || value < 0) return;
    const normalized =
      field === 'defensiveSacks'
        ? Math.round(value * 2) / 2
        : Math.trunc(value);
    setEditedSeasons((current) =>
      current.map((entry) => {
        if (
          entry.playerId !== row.playerId ||
          entry.season !== row.season ||
          entry.phase !== row.phase ||
          entry.teamId !== row.teamId
        ) {
          return entry;
        }
        return field === 'games'
          ? { ...entry, games: normalized }
          : {
              ...entry,
              stats: {
                ...normalizeStatLine(entry.stats),
                [field]: normalized,
              },
            };
      }),
    );
    setHasEdits(true);
  }

  function updateGameStat(game: PlayerGameStat, key: StatKey, value: number) {
    if (!Number.isFinite(value) || value < 0) return;
    const normalized =
      key === 'defensiveSacks'
        ? Math.round(value * 2) / 2
        : Math.trunc(value);
    const nextGames = editedGames.map((entry) =>
      entry.id === game.id
        ? {
            ...entry,
            stats: { ...normalizeStatLine(entry.stats), [key]: normalized },
          }
        : entry,
    );
    setEditedGames(nextGames);
    const relatedGames = nextGames.filter(
      (entry) =>
        entry.season === game.season &&
        entry.phase === game.phase &&
        entry.teamId === game.teamId,
    );
    const totals = relatedGames.reduce(
      (result, entry) => addStatLines(result, entry.stats),
      {} as StatLine,
    );
    const bestGame = STAT_KEYS.reduce((result, statKey) => {
      result[statKey] = Math.max(
        0,
        ...relatedGames.map((entry) => entry.stats[statKey] ?? 0),
      );
      return result;
    }, {} as StatLine);
    const existing = editedSeasons.find(
      (entry) =>
        entry.season === game.season &&
        entry.phase === game.phase &&
        entry.teamId === game.teamId,
    );
    if (existing) {
      setEditedSeasons((current) =>
        current.map((entry) =>
          entry.season === game.season &&
          entry.phase === game.phase &&
          entry.teamId === game.teamId
            ? {
                ...entry,
                games: relatedGames.length,
                stats: totals,
                bestGame,
              }
            : entry,
        ),
      );
    } else {
      setEditedSeasons((current) => [
        ...current,
        {
          playerId: editedPlayer.id,
          playerName: editedPlayer.name,
          position: editedPlayer.position,
          teamId: game.teamId,
          teamName: game.teamName,
          season: game.season,
          phase: game.phase,
          games: relatedGames.length,
          stats: totals,
          bestGame,
        },
      ]);
    }
    setHasEdits(true);
  }

  function updateAttribute(
    field: 'attributes' | 'ratingCaps',
    attribute: keyof ProspectAttributes,
    value: number,
  ) {
    if (!Number.isFinite(value)) return;
    const normalized = Math.max(0, Math.min(99, Math.trunc(value)));
    setEditedPlayer((current) => {
      const attributes = {
        ...emptyAttributes(),
        ...current.attributes,
      };
      const ratingCaps = {
        ...attributes,
        ...current.ratingCaps,
      };
      if (field === 'attributes') {
        attributes[attribute] = normalized;
        ratingCaps[attribute] = Math.max(ratingCaps[attribute], normalized);
      } else {
        ratingCaps[attribute] = Math.max(
          normalized,
          attributes[attribute],
        );
      }
      return {
        ...current,
        attributes,
        ratingCaps,
        overall: calculatePositionOverall(current.position, attributes),
        potential: calculatePositionOverall(current.position, ratingCaps),
      };
    });
    setHasEdits(true);
  }

  function updateCollegeStat(
    key: keyof CollegeStats,
    value: number,
  ) {
    if (!Number.isFinite(value) || value < 0) return;
    const normalized = Math.trunc(value);
    setEditedPlayer((current) => ({
      ...current,
      collegeStats: {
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
        ...current.collegeStats,
        [key]: normalized,
      },
    }));
    setHasEdits(true);
  }

  function updateContractArray(
    field: 'salarySchedule' | 'signingBonusCapSchedule',
    index: number,
    value: number,
  ) {
    if (!Number.isFinite(value) || value < 0) return;
    setEditedPlayer((current) => {
      const base = field === 'salarySchedule'
        ? current.salarySchedule?.length
          ? [...current.salarySchedule]
          : [current.salary]
        : current.signingBonusCapSchedule?.length
          ? [...current.signingBonusCapSchedule]
          : Array.from({ length: Math.max(1, current.years) }, (_, item) =>
              item === 0 ? current.signingBonusCapHit ?? 0 : 0,
            );
      while (base.length <= index) base.push(0);
      base[index] = value;
      return field === 'salarySchedule'
        ? {
            ...current,
            salarySchedule: base,
            ...(index === 0 ? { salary: value } : {}),
          }
        : {
            ...current,
            signingBonusCapSchedule: base,
            ...(index === 0 ? { signingBonusCapHit: value } : {}),
          };
    });
    setHasEdits(true);
  }

  function addCurrentSeasonRow() {
    if (
      playerSeasons.some(
        (row) =>
          row.season === currentSeason &&
          row.phase === 'regular' &&
          row.teamId === teamId,
      )
    ) {
      return;
    }
    setEditedSeasons((current) => [
      ...current,
      {
        playerId: editedPlayer.id,
        playerName: editedPlayer.name,
        position: editedPlayer.position,
        teamId,
        teamName,
        season: currentSeason,
        phase: 'regular',
        games: 0,
        stats: {},
        bestGame: {},
      },
    ]);
    setHasEdits(true);
  }

  function saveGodModeChanges() {
    if (!editedPlayer.name.trim()) {
      setValidationMessage('Player name cannot be empty.');
      return;
    }
    if (
      !Number.isInteger(editedPlayer.age) ||
      editedPlayer.age < 18 ||
      editedPlayer.age > 60
    ) {
      setValidationMessage('Player age must be a whole number from 18 to 60.');
      return;
    }
    if (
      !Number.isInteger(editedPlayer.number) ||
      editedPlayer.number < 0 ||
      editedPlayer.number > 99
    ) {
      setValidationMessage('Jersey number must be a whole number from 0 to 99.');
      return;
    }
    if (
      !Number.isInteger(editedPlayer.overall) ||
      editedPlayer.overall < 0 ||
      editedPlayer.overall > 99 ||
      !Number.isInteger(editedPlayer.potential ?? editedPlayer.overall) ||
      (editedPlayer.potential ?? editedPlayer.overall) < 0 ||
      (editedPlayer.potential ?? editedPlayer.overall) > 99
    ) {
      setValidationMessage('Overall and potential must be whole numbers from 0 to 99.');
      return;
    }
    if (
      !Number.isInteger(editedPlayer.years) ||
      editedPlayer.years < 0 ||
      editedPlayer.years > 20 ||
      [editedPlayer.salary, editedPlayer.signingBonus ?? 0,
        editedPlayer.signingBonusCapHit ?? 0,
        editedPlayer.performanceBonus ?? 0,
        editedPlayer.performanceBonusEarned ?? 0,
        ...(editedPlayer.salarySchedule ?? []),
        ...(editedPlayer.signingBonusCapSchedule ?? []),
      ].some((value) => !Number.isFinite(value) || value < 0)
    ) {
      setValidationMessage('Contract values must be non-negative and the term must be 0 to 20 years.');
      return;
    }
    onSaveGodMode(
      { ...editedPlayer, name: editedPlayer.name.trim() },
      playerSeasons,
      playerGames,
    );
  }

  return (
    <div
      className='modal-backdrop player-profile-backdrop'
      role='presentation'
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <section
        className='player-profile-modal'
        role='dialog'
        aria-modal='true'
        aria-labelledby='player-profile-title'>
        <header className='player-profile-header'>
          <div className='player-profile-identity'>
            <PlayerLikeness
              playerId={editedPlayer.id}
              tone={editedPlayer.likenessTone}
              primaryColor={teamColors?.primary}
              className='player-profile-likeness'
            />
            <div className='player-profile-jersey'>
              {historicalOnly ? 'H' : editedPlayer.number}
            </div>
            <div>
              <div className='section-kicker'>
                {historicalOnly
                  ? `${teamName} · HISTORICAL ARCHIVE`
                  : `${teamName} · ${editedPlayer.position}`}
              </div>
              <h2 id='player-profile-title'>{editedPlayer.name}</h2>
              <p>{historicalOnly ? editedPlayer.position : <>Age {editedPlayer.age} · {editedPlayer.yearsExp ?? Math.max(0, editedPlayer.age - 22)} seasons{editedPlayer.college ? ` · ${editedPlayer.college}` : ''}</>}</p>
            </div>
          </div>
          {!historicalOnly && (
            <div className='player-profile-rating'>
              <strong>{editedPlayer.overall}</strong>
              <span>OVR</span>
              {editedPlayer.potential !== undefined && (
                <small>Potential {editedPlayer.potential}</small>
              )}
            </div>
          )}
          {godMode && (
            <button
              className='button button-primary profile-save-button'
              type='button'
              disabled={!hasEdits}
              onClick={saveGodModeChanges}>
              Save changes
            </button>
          )}
          <button
            className='icon-button'
            type='button'
            aria-label='Close player profile'
            onClick={onClose}>
            ×
          </button>
        </header>

        <div className='player-profile-tabs' role='tablist' aria-label='Player details'>
          {visibleProfileTabs.map((tab) => (
            <button
              key={tab.id}
              id={`player-tab-${tab.id}`}
              type='button'
              role='tab'
              aria-selected={activeTab === tab.id}
              aria-controls='player-profile-panel'
              onClick={() => setActiveTab(tab.id)}>
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className='player-profile-content'
          id='player-profile-panel'
          role='tabpanel'
          aria-labelledby={`player-tab-${activeTab}`}>
          {godMode && (
            <div className='profile-god-mode-banner'>
              {editorMode
                ? 'TEAM EDITOR · Changes are saved when you select “Save changes”.'
                : 'GOD MODE · Changes are saved when you select “Save changes”.'}
            </div>
          )}
          {validationMessage && (
            <p className='profile-validation-message' role='alert'>
              {validationMessage}
            </p>
          )}
          {activeTab === 'overview' && (
            <div className='profile-overview'>
              {godMode && (
                <div className='profile-identity-editor'>
                  <ProfileField
                    label='Name'
                    type='text'
                    value={editedPlayer.name}
                    editable
                    onChange={(value) =>
                      updatePlayerField('name', String(value))
                    }
                  />
                  <ProfileField
                    label='Position'
                    type='text'
                    value={editedPlayer.position}
                    editable
                    onChange={(value) =>
                      updatePlayerField('position', String(value).toUpperCase())
                    }
                  />
                  <ProfileField
                    label='Jersey number'
                    value={editedPlayer.number}
                    min={0}
                    max={99}
                    step={1}
                    editable
                    onChange={(value) =>
                      updatePlayerField('number', Number(value))
                    }
                  />
                  <ProfileField
                    label='Age'
                    value={editedPlayer.age}
                    min={18}
                    max={60}
                    step={1}
                    editable
                    onChange={(value) =>
                      updatePlayerField('age', Number(value))
                    }
                  />
                  <ProfileField
                    label='Overall'
                    value={editedPlayer.overall}
                    min={0}
                    max={99}
                    step={1}
                    editable={!editedPlayer.attributes}
                    onChange={(value) =>
                      updatePlayerField('overall', Number(value))
                    }
                  />
                  <ProfileField
                    label='Potential'
                    value={editedPlayer.potential ?? editedPlayer.overall}
                    min={0}
                    max={99}
                    step={1}
                    editable={!editedPlayer.ratingCaps}
                    onChange={(value) =>
                      updatePlayerField('potential', Number(value))
                    }
                  />
                  <ProfileField
                    label='Experience'
                    value={editedPlayer.yearsExp ?? 0}
                    min={0}
                    max={50}
                    step={1}
                    editable
                    onChange={(value) =>
                      updatePlayerField('yearsExp', Number(value))
                    }
                  />
                </div>
              )}
              <div className='profile-overview-cards'>
                <div><span>Depth role</span><strong>{editedPlayer.depthRole ?? 'Unassigned'}</strong></div>
                <div><span>Contract years</span><strong>{editedPlayer.years}</strong></div>
                <div><span>Annual salary</span><strong>{formatMoney(editedPlayer.salary)}</strong></div>
                <div>
                  <span>{currentSeason} production</span>
                  <strong>{currentSeasonRows.reduce((total, row) => total + row.games, 0)} GP</strong>
                </div>
              </div>
              <div className='profile-section-heading'>
                <h3>{currentSeason} season at a glance</h3>
                <span>Regular season and playoffs</span>
              </div>
              {currentSeasonRows.length ? (
                currentSeasonRows.map((row) => (
                  <section className='profile-stat-section' key={`${row.season}-${row.phase}-${row.teamId}`}>
                    <h4>{row.phase === 'regular' ? 'Regular season' : 'Playoffs'} · {row.games} games</h4>
                    <StatGrid stats={row.stats} />
                  </section>
                ))
              ) : (
                <p className='profile-empty'>No {currentSeason} game statistics have been recorded yet.</p>
              )}
            </div>
          )}

          {activeTab === 'season' && (
            <div>
              <div className='profile-section-heading'>
                <h3>{currentSeason} statistics</h3>
                <span>Every tracked stat by phase</span>
              </div>
              {currentSeasonRows.length ? (
                <SeasonStatsTable
                  rows={currentSeasonRows}
                  position={editedPlayer.position}
                  editable={godMode}
                  onUpdate={updateSeasonRow}
                />
              ) : (
                <p className='profile-empty'>
                  No game statistics have been recorded for this season.
                </p>
              )}
              {godMode && !currentSeasonRows.some((row) => row.phase === 'regular') && (
                <button
                  className='button button-subtle profile-add-row-button'
                  type='button'
                  onClick={addCurrentSeasonRow}>
                  Add current-season stats row
                </button>
              )}
            </div>
          )}

          {activeTab === 'contract' && (
            <div>
              <div className='profile-section-heading'>
                <h3>Contract details</h3>
                <span>
                  {editedPlayer.contractStyle
                    ? titleCase(editedPlayer.contractStyle)
                    : 'Current contract'}
                </span>
              </div>
              {godMode && (
                <div className='profile-identity-editor'>
                  <ProfileField
                    label='Years remaining'
                    value={editedPlayer.years}
                    min={0}
                    max={20}
                    step={1}
                    editable
                    onChange={(value) =>
                      updatePlayerField('years', Number(value))
                    }
                  />
                  <ProfileField
                    label='Annual salary ($M)'
                    value={editedPlayer.salary}
                    min={0}
                    step={0.01}
                    editable
                    onChange={(value) =>
                      updateContractArray('salarySchedule', 0, Number(value))
                    }
                  />
                  <ProfileField
                    label='Signing bonus ($M)'
                    value={editedPlayer.signingBonus ?? 0}
                    min={0}
                    step={0.01}
                    editable
                    onChange={(value) =>
                      updatePlayerField('signingBonus', Number(value))
                    }
                  />
                  <ProfileField
                    label='Bonus cap charge ($M)'
                    value={
                      editedPlayer.signingBonusCapSchedule?.[0] ??
                      editedPlayer.signingBonusCapHit ??
                      0
                    }
                    min={0}
                    step={0.01}
                    editable
                    onChange={(value) =>
                      updateContractArray(
                        'signingBonusCapSchedule',
                        0,
                        Number(value),
                      )
                    }
                  />
                  <ProfileField
                    label='Performance incentive ($M)'
                    value={editedPlayer.performanceBonus ?? 0}
                    min={0}
                    step={0.01}
                    editable
                    onChange={(value) =>
                      updatePlayerField('performanceBonus', Number(value))
                    }
                  />
                  <ProfileField
                    label='Incentive earned ($M)'
                    value={editedPlayer.performanceBonusEarned ?? 0}
                    min={0}
                    step={0.01}
                    editable
                    onChange={(value) =>
                      updatePlayerField(
                        'performanceBonusEarned',
                        Number(value),
                      )
                    }
                  />
                  <label className='profile-edit-field'>
                    <span>Contract structure</span>
                    <select
                      className='profile-edit-input'
                      value={editedPlayer.contractStyle ?? 'even'}
                      onChange={(event) =>
                        updatePlayerField(
                          'contractStyle',
                          event.target.value as ContractStyle,
                        )
                      }>
                      <option value='even'>Even</option>
                      <option value='front-loaded'>Front-loaded</option>
                      <option value='back-loaded'>Back-loaded</option>
                    </select>
                  </label>
                </div>
              )}
              <div className='profile-overview-cards'>
                <div><span>Years remaining</span><strong>{editedPlayer.years}</strong></div>
                <div><span>Base salary / year</span><strong>{formatMoney(editedPlayer.salary)}</strong></div>
                <div><span>Signing bonus</span><strong>{formatMoney(editedPlayer.signingBonus)}</strong></div>
                <div><span>Current cap hit</span><strong>{formatMoney(editedPlayer.salary + (editedPlayer.signingBonusCapSchedule?.[0] ?? editedPlayer.signingBonusCapHit ?? 0) + (editedPlayer.performanceBonusEarned ?? 0))}</strong></div>
                <div><span>Bonus cap charge</span><strong>{formatMoney(editedPlayer.signingBonusCapSchedule?.[0] ?? editedPlayer.signingBonusCapHit ?? 0)}</strong></div>
                <div><span>Performance incentive</span><strong>{formatMoney(editedPlayer.performanceBonus)}</strong></div>
                <div><span>Incentive earned</span><strong>{formatMoney(editedPlayer.performanceBonusEarned)}</strong></div>
                <div>
                  <span>Remaining base value</span>
                  <strong>
                    {formatMoney(
                      contractRows.reduce((total, row) => total + row.salary, 0),
                    )}
                  </strong>
                </div>
              </div>
              {contractRows.length ? (
                <div className='profile-table-wrap'>
                  <table className='profile-table'>
                    <thead><tr><th>Season</th><th>Base salary</th><th>Bonus cap</th><th>Estimated cap hit</th></tr></thead>
                    <tbody>
                      {contractRows.map((row, index) => (
                        <tr key={row.season}>
                          <td>{row.season}</td>
                          <td>
                            {godMode ? (
                              <input
                                className='profile-edit-input'
                                aria-label={`${row.season} base salary`}
                                type='number'
                                min='0'
                                step='0.01'
                                value={row.salary}
                                onChange={(event) =>
                                  updateContractArray(
                                    'salarySchedule',
                                    index,
                                    Number(event.target.value),
                                  )
                                }
                              />
                            ) : (
                              formatMoney(row.salary)
                            )}
                          </td>
                          <td>
                            {godMode ? (
                              <input
                                className='profile-edit-input'
                                aria-label={`${row.season} bonus cap`}
                                type='number'
                                min='0'
                                step='0.01'
                                value={row.bonus}
                                onChange={(event) =>
                                  updateContractArray(
                                    'signingBonusCapSchedule',
                                    index,
                                    Number(event.target.value),
                                  )
                                }
                              />
                            ) : (
                              formatMoney(row.bonus)
                            )}
                          </td>
                          <td>{formatMoney(row.capHit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className='profile-empty'>This player has no contract years remaining.</p>
              )}
            </div>
          )}

          {activeTab === 'attributes' && (
            <div>
              <div className='profile-section-heading'>
                <h3>Player attributes</h3>
                <span>Current rating and rating cap</span>
              </div>
              {editedPlayer.attributes || godMode ? (
                <div className='profile-attribute-grid'>
                  {PROSPECT_ATTRIBUTES.map((attribute) => (
                    <div className='profile-attribute' key={attribute}>
                      <span>{titleCase(attribute)}</span>
                      {godMode ? (
                        <input
                          className='profile-edit-input'
                          aria-label={`${titleCase(attribute)} rating`}
                          type='number'
                          min='0'
                          max='99'
                          step='1'
                          value={editedPlayer.attributes?.[attribute] ?? 0}
                          onChange={(event) =>
                            updateAttribute(
                              'attributes',
                              attribute,
                              Number(event.target.value),
                            )
                          }
                        />
                      ) : (
                        <strong>
                          {editedPlayer.attributes?.[attribute] ?? '—'}
                        </strong>
                      )}
                      {godMode ? (
                        <label className='profile-cap-edit'>
                          <span>Cap</span>
                          <input
                            className='profile-edit-input'
                            aria-label={`${titleCase(attribute)} rating cap`}
                            type='number'
                            min='0'
                            max='99'
                            step='1'
                            value={editedPlayer.ratingCaps?.[attribute] ?? 0}
                            onChange={(event) =>
                              updateAttribute(
                                'ratingCaps',
                                attribute,
                                Number(event.target.value),
                              )
                            }
                          />
                        </label>
                      ) : (
                        <small>
                          Cap {editedPlayer.ratingCaps?.[attribute] ?? '—'}
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className='profile-empty'>Detailed attributes are unavailable for this player.</p>
              )}
            </div>
          )}

          {activeTab === 'college' && (
            <div>
              <div className='profile-section-heading'>
                <h3>College career</h3>
                <span>
                  {editedPlayer.college ?? 'College not recorded'}
                  {editedPlayer.draftYear
                    ? ` · Drafted ${editedPlayer.draftYear}`
                    : ''}
                  {editedPlayer.collegePlayerOfTheYear
                    ? ' · College Player of the Year'
                    : ''}
                </span>
              </div>
              {godMode && (
                <div className='profile-identity-editor'>
                  <ProfileField
                    label='College'
                    type='text'
                    value={editedPlayer.college ?? ''}
                    editable
                    onChange={(value) =>
                      updatePlayerField('college', String(value))
                    }
                  />
                  <ProfileField
                    label='Draft year'
                    value={editedPlayer.draftYear ?? currentSeason}
                    min={1900}
                    max={currentSeason}
                    step={1}
                    editable
                    onChange={(value) =>
                      updatePlayerField('draftYear', Number(value))
                    }
                  />
                  <label className='profile-edit-field profile-checkbox-field'>
                    <span>College Player of the Year</span>
                    <input
                      type='checkbox'
                      checked={editedPlayer.collegePlayerOfTheYear ?? false}
                      onChange={(event) =>
                        updatePlayerField(
                          'collegePlayerOfTheYear',
                          event.target.checked,
                        )
                      }
                    />
                  </label>
                </div>
              )}
              {editedPlayer.collegeStats || godMode ? (
                <>
                  {godMode && (
                    <div className='profile-identity-editor'>
                    {(
                      [
                        ['Games', 'games'],
                        ['Pass yards', 'passYards'],
                        ['Pass TD', 'passTouchdowns'],
                        ['Interceptions', 'interceptions'],
                        ['Rush yards', 'rushYards'],
                        ['Rush TD', 'rushTouchdowns'],
                        ['Receptions', 'receptions'],
                        ['Receiving yards', 'receivingYards'],
                        ['Receiving TD', 'receivingTouchdowns'],
                        ['Tackles', 'tackles'],
                        ['Sacks', 'sacks'],
                        ['Defensive INT', 'defensiveInterceptions'],
                      ] as [string, keyof CollegeStats][]
                    ).map(([label, key]) => (
                      <ProfileField
                        key={key}
                        label={label}
                        value={collegeStats[key]}
                        min={0}
                        step={1}
                        editable={godMode}
                        onChange={(value) =>
                          updateCollegeStat(key, Number(value))
                        }
                      />
                    ))}
                    </div>
                  )}
                  {!godMode && (
                    <div className='profile-overview-cards'>
                      {Object.entries(collegeStats)
                        .filter(([, value]) => value > 0)
                        .map(([key, value]) => (
                          <div key={key}>
                            <span>{titleCase(key)}</span>
                            <strong>{formatNumber(value)}</strong>
                          </div>
                        ))}
                    </div>
                  )}
                  {editedPlayer.collegeWeeklyStats?.length ? (
                    <div className='profile-table-wrap'>
                      <table className='profile-table'>
                        <thead><tr><th>College week</th><th>Pass yards</th><th>Rush yards</th><th>Receiving yards</th><th>Tackles</th><th>Sacks</th></tr></thead>
                        <tbody>
                          {[...editedPlayer.collegeWeeklyStats].reverse().map((row) => (
                            <tr key={row.week}>
                              <td>{row.week}</td>
                              <td>{formatNumber(row.passYards)}</td>
                              <td>{formatNumber(row.rushYards)}</td>
                              <td>{formatNumber(row.receivingYards)}</td>
                              <td>{formatNumber(row.tackles)}</td>
                              <td>{formatNumber(row.sacks)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className='profile-empty'>College statistics are not available for this player in this save.</p>
              )}
            </div>
          )}

          {activeTab === 'game-log' && (
            <div>
              <div className='profile-section-heading'>
                <h3>Game log</h3>
                <span>{playerGames.length} recorded games</span>
              </div>
              {playerGames.length ? (
                <div className='profile-table-wrap'>
                  <table className='profile-table'>
                    <thead>
                      <tr>
                        <th>Season</th><th>Week</th><th>Phase</th><th>Opponent</th>
                        {displayedGameLogKeys.map((key) => <th key={key}>{titleCase(key)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {playerGames.map((game) => {
                        const stats = normalizeStatLine(game.stats);
                        return (
                        <tr key={game.id}>
                          <td>{game.season}</td>
                          <td>{game.week}</td>
                          <td>{game.phase === 'regular' ? 'REG' : 'PLAYOFF'}</td>
                          <td>{opponentName(game.opponentId)}</td>
                          {displayedGameLogKeys.map((key) => (
                            <td key={key}>
                              {godMode ? (
                                <input
                                  className='profile-edit-input'
                                  aria-label={`${game.season} week ${game.week} ${titleCase(key)}`}
                                  type='number'
                                  min='0'
                                  step={key === 'defensiveSacks' ? '0.5' : '1'}
                                  value={stats[key] ?? 0}
                                  onChange={(event) =>
                                    updateGameStat(
                                      game,
                                      key,
                                      Number(event.target.value),
                                    )
                                  }
                                />
                              ) : (
                                formatNumber(stats[key])
                              )}
                            </td>
                          ))}
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className='profile-empty'>No individual game logs have been recorded yet.</p>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div>
              <div className='profile-section-heading'>
                <h3>Season history</h3>
                <span>{playerSeasons.length} season-phase records · position stats</span>
              </div>
              {playerSeasons.length ? (
                <SeasonStatsTable
                  rows={playerSeasons}
                  position={editedPlayer.position}
                  editable={godMode}
                  onUpdate={updateSeasonRow}
                />
              ) : (
                <p className='profile-empty'>No historical season stats are available yet.</p>
              )}
            </div>
          )}

          {activeTab === 'injuries' && (
            <div className='player-injuries-tab'>
              <div className='profile-section-heading'>
                <h3>Injury history</h3>
                <span>{playerInjuries.length} recorded injuries</span>
              </div>
              <div className='injury-profile-summary'>
                <div>
                  <span>INJURY RATING</span>
                  <strong>{injuryRatingLabel(editedPlayer.injuryRating)}</strong>
                </div>
                {godMode && (
                  <label className='profile-injury-rating-editor'>
                    <span>EDIT INJURY RISK</span>
                    <select
                      className='profile-edit-input'
                      aria-label='Player injury risk'
                      value={editedPlayer.injuryRating ?? 'normal'}
                      onChange={(event) =>
                        updatePlayerField(
                          'injuryRating',
                          event.target.value as InjuryRating,
                        )
                      }>
                      {[
                        'injury-proof',
                        'injury-resistant',
                        'low',
                        'normal',
                        'medium',
                        'high',
                        'extreme',
                      ].map((rating) => (
                        <option key={rating} value={rating}>
                          {rating === 'injury-resistant'
                            ? 'Injury-resistant'
                            : injuryRatingLabel(rating as InjuryRating)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div>
                  <span>WEEKLY INJURY CHANCE</span>
                  <strong>
                    {Math.round(injuryChance(editedPlayer.injuryRating) * 100)}%
                  </strong>
                </div>
                <div>
                  <span>CURRENT STATUS</span>
                  <strong>
                    {currentInjury
                      ? currentInjury.status === 'season-ending'
                        ? 'Season-ending IR'
                        : currentInjury.status === 'injured-reserve'
                          ? 'Injured reserve'
                          : currentInjury.playingThrough
                            ? 'Playing through'
                            : 'Out'
                      : 'Healthy'}
                  </strong>
                </div>
              </div>
              {currentInjury &&
                canManageInjuries &&
                currentInjury.status === 'out' &&
                (currentInjury.severity === 'minor' ||
                  currentInjury.severity === 'moderate') && (
                  <button
                    className='button button-subtle injury-profile-action'
                    type='button'
                    onClick={() =>
                      onSetPlayingThrough(
                        currentInjury.id,
                        !currentInjury.playingThrough,
                      )
                    }>
                    {currentInjury.playingThrough
                      ? 'Sit out until recovered'
                      : 'Play through this injury'}
                  </button>
                )}
              {playerInjuries.length ? (
                <div className='injury-history-list'>
                  {playerInjuries.map((injury) => (
                    <article className='injury-history-card' key={injury.id}>
                      <div className='injury-history-heading'>
                        <div>
                          <strong>{injury.type}</strong>
                          <span>{injury.bodyPart} · {injury.severity}</span>
                        </div>
                        <span className={`injury-status injury-status-${injury.status}`}>
                          {injury.status === 'season-ending'
                            ? 'Season-ending IR'
                            : injury.status === 'injured-reserve'
                              ? 'Injured reserve'
                              : injury.status === 'recovered'
                                ? 'Recovered'
                                : injury.status === 'reinjured'
                                  ? 'Reinjured'
                                  : injury.playingThrough
                                    ? 'Playing through'
                                    : 'Out'}
                        </span>
                      </div>
                      <p>
                        {injury.season}, week {injury.week} · estimated{' '}
                        {injury.weeksOut} week{injury.weeksOut === 1 ? '' : 's'}{' '}
                        out
                        {injury.status !== 'season-ending' &&
                          ` · expected return week ${injury.returnWeek}`}
                      </p>
                      {injury.returnDesignation && (
                        <small>Designated for return from IR</small>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className='profile-empty'>
                  No injuries have been recorded for this player.
                </p>
              )}
            </div>
          )}

          {activeTab === 'records' && (
            <div>
              <div className='profile-section-heading'>
                <h3>League records</h3>
                <span>Best recorded totals in this save</span>
              </div>
              {godMode && (
                <p className='profile-empty'>
                  Records are calculated from season totals and game logs, so
                  editing either will update these records when saved.
                </p>
              )}
              {records.length ? (
                <div className='profile-record-grid'>
                  {records.map((record) => (
                    <div className='profile-record' key={record.title}>
                      <span>{record.title}</span>
                      <strong>{formatNumber(record.value)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className='profile-empty'>
                  This player does not currently hold a tracked league record.
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
