'use client';

import { useMemo, useState } from 'react';
import {
  addStatLines,
  readStatMetric,
  STAT_GROUPS,
  type LeagueStats,
  type StatColumn,
  type StatLine,
  type StatMetric,
  type StatPhase,
  type TeamStatTotals,
} from './stats-model';

type TeamOption = { id: string; name: string };
type Period = 'game' | 'season' | 'career';
export type StatsCategory =
  | 'passing'
  | 'rushing'
  | 'receiving'
  | 'defense'
  | 'returns'
  | 'fantasy'
  | 'kicking-punting';
type StatsTab = 'players' | 'records' | 'teams' | 'coaches';
type PlayerRow = {
  playerId: string;
  playerName: string;
  position: string;
  teamId: string;
  teamName: string;
  season: number;
  games: number;
  stats: StatLine;
};
type TeamRow = {
  teamId: string;
  teamName: string;
  season: number | string;
  wins: number;
  losses: number;
  ties: number;
  games: number;
  championships: number;
  playoffAppearances: number;
  stats: TeamStatTotals;
};
type CoachRow = {
  coachId: string;
  coachName: string;
  teamId: string;
  teamName: string;
  seasons: number;
  wins: number;
  losses: number;
  ties: number;
  playoffWins: number;
  playoffLosses: number;
  playoffAppearances: number;
  championships: number;
};

const STAT_TABS: { id: StatsTab; label: string }[] = [
  { id: 'players', label: 'Player stats' },
  { id: 'records', label: 'Player records' },
  { id: 'teams', label: 'Team records' },
  { id: 'coaches', label: 'Head coaches' },
];

const STAT_CATEGORY_OPTIONS: { id: StatsCategory; label: string }[] = [
  { id: 'passing', label: 'Passing' },
  { id: 'rushing', label: 'Rushing' },
  { id: 'receiving', label: 'Receiving' },
  { id: 'defense', label: 'Defense' },
  { id: 'returns', label: 'Returns' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'kicking-punting', label: 'Kicking/Punting' },
];

const STAT_CATEGORY_GROUPS: Record<
  StatsCategory,
  { label: string; positions?: string[]; columns: StatColumn[] }
> = {
  passing: STAT_GROUPS.passing,
  rushing: STAT_GROUPS.rushing,
  receiving: STAT_GROUPS.receiving,
  defense: STAT_GROUPS.defense,
  returns: STAT_GROUPS.returns,
  fantasy: STAT_GROUPS.fantasy,
  'kicking-punting': {
    label: 'Kicking/Punting',
    positions: ['K', 'P'],
    columns: [
      ...STAT_GROUPS.kicking.columns,
      ...STAT_GROUPS.punting.columns.filter((column) => column.key !== 'games'),
    ],
  },
};

const PERIODS: { id: Period; label: string }[] = [
  { id: 'game', label: 'Game' },
  { id: 'season', label: 'Season' },
  { id: 'career', label: 'Career' },
];

const TEAM_METRICS: { key: StatMetric; label: string }[] = [
  { key: 'pointsFor', label: 'Points scored' },
  { key: 'pointsAgainst', label: 'Points allowed' },
  { key: 'totalYards', label: 'Total yards' },
  { key: 'passingYards', label: 'Passing yards' },
  { key: 'rushingYards', label: 'Rushing yards' },
  { key: 'turnovers', label: 'Turnovers' },
  { key: 'sacks', label: 'Sacks' },
];

function playerRowsFor(
  history: LeagueStats,
  phase: StatPhase,
  period: Period,
  season: number | 'all',
  metric: StatMetric,
): PlayerRow[] {
  if (period === 'game') {
    const historicalRows: PlayerRow[] = history.playerSeasons
      .filter((record) => record.phase === phase)
      .map((record) => ({
        playerId: record.playerId,
        playerName: record.playerName,
        position: record.position,
        teamId: record.teamId,
        teamName: record.teamName,
        season: record.season,
        games: 1,
        stats: record.bestGame,
      }));
    const currentRows: PlayerRow[] = history.playerGames
      .filter(
        (record) =>
          record.phase === phase &&
          (season === 'all' || record.season === season),
      )
      .map((record) => ({
        playerId: record.playerId,
        playerName: record.playerName,
        position: record.position,
        teamId: record.teamId,
        teamName: record.teamName,
        season: record.season,
        games: 1,
        stats: record.stats,
      }));
    const peakByPlayer = new Map<string, PlayerRow>();
    for (const row of [...historicalRows, ...currentRows]) {
      if (season !== 'all' && row.season !== season) continue;
      const previous = peakByPlayer.get(row.playerId);
      if (
        !previous ||
        readStatMetric(row.stats, row.games, metric) >
          readStatMetric(previous.stats, previous.games, metric)
      ) {
        peakByPlayer.set(row.playerId, row);
      }
    }
    return [...peakByPlayer.values()];
  }

  const rows = history.playerSeasons.filter(
    (record) =>
      record.phase === phase &&
      (period === 'career' || season === 'all' || record.season === season),
  );
  if (period === 'season') {
    return rows.map((record) => ({
      playerId: record.playerId,
      playerName: record.playerName,
      position: record.position,
      teamId: record.teamId,
      teamName: record.teamName,
      season: record.season,
      games: record.games,
      stats: record.stats,
    }));
  }

  const careers = new Map<string, PlayerRow>();
  const teamsByPlayer = new Map<string, Set<string>>();
  for (const record of rows) {
    const existing = careers.get(record.playerId);
    if (!existing) {
      careers.set(record.playerId, {
        playerId: record.playerId,
        playerName: record.playerName,
        position: record.position,
        teamId: record.teamId,
        teamName: record.teamName,
        season: record.season,
        games: record.games,
        stats: record.stats,
      });
      teamsByPlayer.set(record.playerId, new Set([record.teamName]));
    } else {
      existing.games += record.games;
      existing.stats = addStatLines(existing.stats, record.stats);
      if (record.season > existing.season) {
        existing.season = record.season;
        existing.playerName = record.playerName;
        existing.position = record.position;
        existing.teamId = record.teamId;
        existing.teamName = record.teamName;
      }
      teamsByPlayer.get(record.playerId)?.add(record.teamName);
    }
  }
  for (const row of careers.values()) {
    if ((teamsByPlayer.get(row.playerId)?.size ?? 0) > 1)
      row.teamName = 'Multiple teams';
  }
  return [...careers.values()];
}

function playerRecordRowsFor(
  history: LeagueStats,
  phase: StatPhase,
  period: Period,
  season: number | 'all',
  metric: StatMetric,
  positions?: string[],
  teamId?: string,
): PlayerRow[] {
  return playerRowsFor(history, phase, period, season, metric)
    .filter((row) => !positions || positions.includes(row.position))
    .filter((row) => !teamId || row.teamId === teamId)
    .sort(
      (first, second) =>
        readStatMetric(second.stats, second.games, metric) -
        readStatMetric(first.stats, first.games, metric),
    );
}

function addTotals(
  left: TeamStatTotals,
  right: TeamStatTotals,
): TeamStatTotals {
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

function readTeamMetric(row: TeamRow, metric: StatMetric) {
  if (metric === 'wins') return row.wins;
  if (metric === 'losses') return row.losses;
  if (metric === 'championships') return row.championships;
  if (metric === 'playoffAppearances') return row.playoffAppearances;
  return row.stats[metric as keyof TeamStatTotals] ?? 0;
}

function teamRowsFor(
  history: LeagueStats,
  phase: StatPhase,
  period: Period,
  season: number | 'all',
): TeamRow[] {
  if (period === 'game') {
    return history.teamGames
      .filter(
        (record) =>
          record.phase === phase &&
          (season === 'all' || record.season === season),
      )
      .map((record) => ({
        teamId: record.teamId,
        teamName: record.teamName,
        season: record.season,
        wins: Number(record.stats.pointsFor > record.stats.pointsAgainst),
        losses: Number(record.stats.pointsFor < record.stats.pointsAgainst),
        ties: Number(record.stats.pointsFor === record.stats.pointsAgainst),
        games: 1,
        championships: 0,
        playoffAppearances: Number(phase === 'playoffs'),
        stats: record.stats,
      }));
  }
  if (period === 'season') {
    return history.teamSeasons
      .filter(
        (record) =>
          record.season === (season === 'all' ? history.currentSeason : season),
      )
      .map((record) => {
        const line = record[phase];
        return {
          teamId: record.teamId,
          teamName: record.teamName,
          season: record.season,
          wins: line.wins,
          losses: line.losses,
          ties: line.ties,
          games: line.games,
          championships: Number(phase === 'playoffs' && record.champion),
          playoffAppearances: Number(record.playoffAppearance),
          stats: line.stats,
        };
      });
  }

  const careers = new Map<string, TeamRow>();
  for (const record of history.teamSeasons) {
    const line = record[phase];
    const existing = careers.get(record.teamId);
    if (!existing) {
      careers.set(record.teamId, {
        teamId: record.teamId,
        teamName: record.teamName,
        season: 'Career',
        wins: line.wins,
        losses: line.losses,
        ties: line.ties,
        games: line.games,
        championships: Number(record.champion),
        playoffAppearances: Number(record.playoffAppearance),
        stats: line.stats,
      });
    } else {
      existing.wins += line.wins;
      existing.losses += line.losses;
      existing.ties += line.ties;
      existing.games += line.games;
      existing.championships += Number(record.champion);
      existing.playoffAppearances += Number(record.playoffAppearance);
      existing.stats = addTotals(existing.stats, line.stats);
      if (record.season === history.currentSeason)
        existing.teamName = record.teamName;
    }
  }
  return [...careers.values()];
}

function coachRowsFor(
  history: LeagueStats,
  phase: StatPhase,
  period: Exclude<Period, 'game'>,
  season: number | 'all',
): CoachRow[] {
  const records = history.coachSeasons.filter(
    (record) =>
      period === 'career' ||
      record.season === (season === 'all' ? history.currentSeason : season),
  );
  const coaches = new Map<string, CoachRow>();
  for (const record of records) {
    const existing = coaches.get(record.coachId);
    const wins = phase === 'regular' ? record.regularWins : record.playoffWins;
    const losses =
      phase === 'regular' ? record.regularLosses : record.playoffLosses;
    const ties = phase === 'regular' ? record.regularTies : 0;
    if (!existing) {
      coaches.set(record.coachId, {
        coachId: record.coachId,
        coachName: record.coachName,
        teamId: record.teamId,
        teamName: record.teamName,
        seasons: 1,
        wins,
        losses,
        ties,
        playoffWins: record.playoffWins,
        playoffLosses: record.playoffLosses,
        playoffAppearances: record.playoffAppearances,
        championships: record.championships,
      });
    } else {
      existing.seasons += 1;
      existing.wins += wins;
      existing.losses += losses;
      existing.ties += ties;
      existing.playoffWins += record.playoffWins;
      existing.playoffLosses += record.playoffLosses;
      existing.playoffAppearances += record.playoffAppearances;
      existing.championships += record.championships;
      if (record.season === history.currentSeason) {
        existing.coachName = record.coachName;
        existing.teamName = record.teamName;
      }
    }
  }
  return [...coaches.values()];
}

function display(value: number, metric: StatMetric) {
  if (metric === 'completionPct' || metric === 'fieldGoalPct')
    return `${value.toFixed(1)}%`;
  if (metric === 'fantasyPoints') return value.toFixed(2);
  if (
    [
      'passerRating',
      'rushAverage',
      'receivingAverage',
      'puntAverage',
      'kickReturnAverage',
    ].includes(metric)
  )
    return value.toFixed(1);
  return Math.round(value).toLocaleString('en-US');
}

function gameLabel(period: Period) {
  return period === 'game'
    ? 'Single game'
    : period === 'season'
      ? 'Season totals'
      : 'Career totals';
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className='stats-leader-card'>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

export default function StatsView({
  history,
  teams,
  onOpenPlayer,
  category,
  onCategoryChange,
}: {
  history: LeagueStats;
  teams: TeamOption[];
  onOpenPlayer: (playerId: string) => void;
  category: StatsCategory;
  onCategoryChange: (category: StatsCategory) => void;
}) {
  const [tab, setTab] = useState<StatsTab>('players');
  const [phase, setPhase] = useState<StatPhase>('regular');
  const [period, setPeriod] = useState<Period>('season');
  const [seasonChoice, setSeasonChoice] = useState('current');
  const [teamChoice, setTeamChoice] = useState('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<StatMetric>(
    () =>
      STAT_CATEGORY_GROUPS[category].columns.find(
        (column) => column.key !== 'games',
      )?.key ?? 'passYards',
  );

  const seasons = useMemo(
    () =>
      [...new Set(history.playerSeasons.map((record) => record.season))].sort(
        (a, b) => b - a,
      ),
    [history.playerSeasons],
  );
  const selectedSeason =
    seasonChoice === 'all'
      ? 'all'
      : Number(
          seasonChoice === 'current' ? history.currentSeason : seasonChoice,
        );
  const groupInfo = STAT_CATEGORY_GROUPS[category];
  const selectedColumns = groupInfo.columns;
  const orderedRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return playerRowsFor(history, phase, period, selectedSeason, sortKey)
      .filter(
        (row) =>
          !groupInfo.positions || groupInfo.positions.includes(row.position),
      )
      .filter((row) => teamChoice === 'all' || row.teamId === teamChoice)
      .filter(
        (row) =>
          !normalizedSearch ||
          row.playerName.toLowerCase().includes(normalizedSearch) ||
          row.teamName.toLowerCase().includes(normalizedSearch),
      )
      .sort(
        (a, b) =>
          readStatMetric(b.stats, b.games, sortKey) -
          readStatMetric(a.stats, a.games, sortKey),
      );
  }, [
    groupInfo.positions,
    history,
    period,
    phase,
    search,
    selectedSeason,
    sortKey,
    teamChoice,
  ]);
  const playerRecordRows = useMemo(
    () =>
      selectedColumns
        .filter((column) => column.key !== 'games')
        .map((column) => ({
          column,
          leader:
            playerRecordRowsFor(
              history,
              phase,
              period,
              selectedSeason,
              column.key,
              groupInfo.positions,
              teamChoice === 'all' ? undefined : teamChoice,
            ).find(
              (row) => readStatMetric(row.stats, row.games, column.key) > 0,
            ) ?? null,
        })),
    [
      groupInfo.positions,
      history,
      period,
      phase,
      selectedColumns,
      selectedSeason,
      teamChoice,
    ],
  );

  const leaderColumns = selectedColumns
    .filter((column) => column.key !== 'games')
    .slice(0, 3);
  const recordMetrics =
    period === 'career'
      ? [
          { key: 'wins' as const, label: 'Most career wins' },
          { key: 'losses' as const, label: 'Most career losses' },
          { key: 'championships' as const, label: 'Most championships' },
          {
            key: 'playoffAppearances' as const,
            label: 'Most playoff appearances',
          },
        ]
      : period === 'season'
        ? [
            { key: 'wins' as const, label: 'Most wins in a season' },
            { key: 'losses' as const, label: 'Most losses in a season' },
            { key: 'pointsFor' as const, label: 'Most points in a season' },
            { key: 'totalYards' as const, label: 'Most yards in a season' },
          ]
        : TEAM_METRICS.slice(0, 4).map((metric) => ({
            key: metric.key,
            label: `Single-game ${metric.label.toLowerCase()}`,
          }));
  const teamRows = useMemo(
    () =>
      teamRowsFor(history, phase, period, selectedSeason)
        .filter((row) => teamChoice === 'all' || row.teamId === teamChoice)
        .sort(
          (a, b) => b.wins - a.wins || b.stats.pointsFor - a.stats.pointsFor,
        ),
    [history, period, phase, selectedSeason, teamChoice],
  );
  const coachRows = useMemo(() => {
    const coachPeriod = period === 'career' ? 'career' : 'season';
    return coachRowsFor(history, phase, coachPeriod, selectedSeason)
      .filter((row) => teamChoice === 'all' || row.teamId === teamChoice)
      .sort((a, b) => b.wins - a.wins || b.championships - a.championships);
  }, [history, period, phase, selectedSeason, teamChoice]);
  const metricOptions = selectedColumns.filter(
    (column) => column.key !== 'games',
  );

  return (
    <div className='stats-workspace'>
      <section className='panel stats-panel'>
        <div
          className='stats-tab-bar'
          role='tablist'
          aria-label='Statistics section'>
          {STAT_TABS.map((item) => (
            <button
              key={item.id}
              type='button'
              role='tab'
              aria-selected={tab === item.id}
              className={`stats-tab ${tab === item.id ? 'stats-tab-active' : ''}`}
              onClick={() => {
                setTab(item.id);
                if (item.id === 'records') setSeasonChoice('all');
              }}>
              {item.label}
            </button>
          ))}
        </div>

        <div className='stats-controls'>
          <div className='stats-toggle-group' aria-label='Stat period'>
            {PERIODS.filter(
              (item) => tab !== 'coaches' || item.id !== 'game',
            ).map((item) => (
              <button
                type='button'
                key={item.id}
                className={period === item.id ? 'stats-toggle-active' : ''}
                onClick={() => setPeriod(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <label className='stats-filter'>
            <span>SEASON</span>
            <select
              value={seasonChoice}
              onChange={(event) => setSeasonChoice(event.target.value)}
              disabled={period === 'career'}>
              <option value='current'>Current · {history.currentSeason}</option>
              <option value='all'>All seasons</option>
              {seasons
                .filter((season) => season !== history.currentSeason)
                .map((season) => (
                  <option key={season} value={season}>
                    {season}
                  </option>
                ))}
            </select>
          </label>
          <label className='stats-filter'>
            <span>PHASE</span>
            <select
              value={phase}
              onChange={(event) => setPhase(event.target.value as StatPhase)}>
              <option value='regular'>Regular season</option>
              <option value='playoffs'>Playoffs</option>
            </select>
          </label>
          <label className='stats-filter'>
            <span>TEAM</span>
            <select
              value={teamChoice}
              onChange={(event) => setTeamChoice(event.target.value)}>
              <option value='all'>All franchises</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {tab === 'players' && (
          <>
            <div className='stats-section-heading'>
              <div>
                <div className='section-kicker'>
                  {phase === 'regular' ? 'REGULAR-SEASON' : 'POSTSEASON'}{' '}
                  LEADERS · {gameLabel(period).toUpperCase()}
                </div>
                <h3>Player leaders</h3>
              </div>
              <label className='stats-filter position-filter'>
                <span>STAT CATEGORY</span>
                <select
                  aria-label='Player statistics category'
                  value={category}
                  onChange={(event) => {
                    const nextCategory = event.target.value as StatsCategory;
                    onCategoryChange(nextCategory);
                    setSortKey(
                      (STAT_CATEGORY_GROUPS[nextCategory].columns.find(
                        (column) => column.key !== 'games',
                      )?.key ?? 'passYards') as StatMetric,
                    );
                  }}>
                  {STAT_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className='stats-leader-grid'>
              {leaderColumns.map((column) => {
                const leader = [...orderedRows].sort(
                  (a, b) =>
                    readStatMetric(b.stats, b.games, column.key) -
                    readStatMetric(a.stats, a.games, column.key),
                )[0];
                return (
                  <MetricCard
                    key={column.key}
                    label={`MOST ${column.label}`}
                    value={
                      leader
                        ? display(
                            readStatMetric(
                              leader.stats,
                              leader.games,
                              column.key,
                            ),
                            column.key,
                          )
                        : '—'
                    }
                    detail={
                      leader
                        ? `${leader.playerName} · ${leader.teamName}`
                        : 'No recorded stats yet'
                    }
                  />
                );
              })}
            </div>
            <div className='stats-table-heading'>
              <div>
                <div className='section-kicker'>PLAYER DATABASE</div>
                <h3>
                  All players{' '}
                  <span className='count-badge'>{orderedRows.length}</span>
                </h3>
              </div>
              <div className='stats-table-tools'>
                <label className='stats-search'>
                  <span aria-hidden='true'>⌕</span>
                  <input
                    aria-label='Search stat players'
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder='Find a player or team'
                  />
                </label>
                <label className='stats-filter sort-filter'>
                  <span>SORT BY</span>
                  <select
                    value={sortKey}
                    onChange={(event) =>
                      setSortKey(event.target.value as StatMetric)
                    }>
                    {metricOptions.map((column) => (
                      <option key={column.key} value={column.key}>
                        {column.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div className='roster-table-wrap stats-table-wrap'>
              <table className='data-table stats-data-table'>
                <thead>
                  <tr>
                    <th>PLAYER</th>
                    <th>POS</th>
                    <th>TEAM</th>
                    {selectedColumns.map((column) => (
                      <th key={column.key}>{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orderedRows.map((row) => (
                    <tr key={`${row.playerId}-${row.season}`}>
                      <td>
                        <div className='player-cell'>
                          <div className='player-avatar'>
                            {row.playerName
                              .split(' ')
                              .map((part) => part[0])
                              .join('')
                              .slice(0, 2)}
                          </div>
                          <button
                            className='stats-player-link'
                            type='button'
                            onClick={() => onOpenPlayer(row.playerId)}
                            aria-label={`View ${row.playerName} player card`}>
                            {row.playerName}
                          </button>
                        </div>
                      </td>
                      <td>
                        <span className='position-badge'>{row.position}</span>
                      </td>
                      <td>{row.teamName}</td>
                      {selectedColumns.map((column) => (
                        <td className='stat-number' key={column.key}>
                          {display(
                            readStatMetric(row.stats, row.games, column.key),
                            column.key,
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {orderedRows.length === 0 && (
                    <tr>
                      <td
                        className='empty-state'
                        colSpan={selectedColumns.length + 3}>
                        No player stats match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className='table-footer'>
              <span>
                Showing <strong>{orderedRows.length}</strong> players ·{' '}
                {gameLabel(period)} ·{' '}
                {phase === 'regular' ? 'Regular season' : 'Playoffs'}
              </span>
              <span>
                {period === 'game'
                  ? "Historical game leaders use each player's generated best game."
                  : 'Historical seasons are generated for this simulation.'}
              </span>
            </div>
          </>
        )}

        {tab === 'records' && (
          <>
            <div className='stats-section-heading'>
              <div>
                <div className='section-kicker'>
                  {phase === 'regular' ? 'REGULAR-SEASON' : 'POSTSEASON'}{' '}
                  RECORDS · {gameLabel(period).toUpperCase()}
                </div>
                <h3>Player record book</h3>
              </div>
              <label className='stats-filter position-filter'>
                <span>STAT CATEGORY</span>
                <select
                  aria-label='Player record stat category'
                  value={category}
                  onChange={(event) =>
                    onCategoryChange(event.target.value as StatsCategory)
                  }>
                  {STAT_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className='roster-table-wrap stats-table-wrap'>
              <table className='data-table stats-data-table player-record-table'>
                <thead>
                  <tr>
                    <th>STAT</th>
                    <th>RECORD HOLDER</th>
                    <th>POS</th>
                    <th>TEAM</th>
                    <th>SEASON</th>
                    <th>{period === 'game' ? 'GAME HIGH' : 'RECORD'}</th>
                  </tr>
                </thead>
                <tbody>
                  {playerRecordRows.map(({ column, leader }) => (
                    <tr key={column.key}>
                      <td>{column.label}</td>
                      <td>
                        {leader ? (
                          <button
                            className='stats-player-link'
                            type='button'
                            onClick={() => onOpenPlayer(leader.playerId)}
                            aria-label={`View ${leader.playerName} player card`}>
                            {leader.playerName}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{leader?.position ?? '—'}</td>
                      <td>{leader?.teamName ?? '—'}</td>
                      <td>
                        {leader
                          ? period === 'career'
                            ? 'Career'
                            : leader.season
                          : '—'}
                      </td>
                      <td className='stat-number'>
                        {leader
                          ? display(
                              readStatMetric(
                                leader.stats,
                                leader.games,
                                column.key,
                              ),
                              column.key,
                            )
                          : '—'}
                      </td>
                    </tr>
                  ))}
                  {playerRecordRows.length === 0 && (
                    <tr>
                      <td className='empty-state' colSpan={6}>
                        No tracked statistics are available for this category.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className='table-footer'>
              <span>
                {period === 'game'
                  ? 'Single-game highs include generated historical best games and simulated results.'
                  : period === 'season'
                    ? 'Season records compare player totals within the selected season range.'
                    : 'Career records combine every recorded season for each player.'}
              </span>
              <span>
                {phase === 'regular' ? 'Regular season' : 'Playoffs'} ·{' '}
                {groupInfo.label}
              </span>
            </div>
          </>
        )}

        {tab === 'teams' && (
          <>
            <div className='stats-section-heading'>
              <div>
                <div className='section-kicker'>
                  FRANCHISE RECORD BOOK · {phase.toUpperCase()}
                </div>
                <h3>Team records</h3>
              </div>
              <span className='settings-badge'>
                {teamChoice === 'all' ? 'LEAGUE-WIDE' : 'FRANCHISE'}
              </span>
            </div>
            <div className='stats-leader-grid team-record-cards'>
              {recordMetrics.map((metric) => {
                const leader = [...teamRows].sort(
                  (a, b) =>
                    readTeamMetric(b, metric.key) -
                    readTeamMetric(a, metric.key),
                )[0];
                const value = leader ? readTeamMetric(leader, metric.key) : 0;
                return (
                  <MetricCard
                    key={metric.key}
                    label={metric.label.toUpperCase()}
                    value={leader ? display(value, metric.key) : '—'}
                    detail={
                      leader
                        ? `${leader.teamName} · ${leader.season}`
                        : 'No records yet'
                    }
                  />
                );
              })}
            </div>
            <div className='stats-table-heading'>
              <div>
                <div className='section-kicker'>FRANCHISE LEDGER</div>
                <h3>
                  {teamChoice === 'all'
                    ? 'League history'
                    : (teams.find((team) => team.id === teamChoice)?.name ??
                      'Franchise history')}{' '}
                  <span className='count-badge'>{teamRows.length}</span>
                </h3>
              </div>
              <span className='muted-copy'>
                {period === 'game'
                  ? 'Single-game results'
                  : period === 'season'
                    ? 'Season-by-season records'
                    : 'All-time franchise totals'}
              </span>
            </div>
            <div className='roster-table-wrap stats-table-wrap'>
              <table className='data-table stats-data-table team-record-table'>
                <thead>
                  <tr>
                    <th>FRANCHISE</th>
                    <th>SEASON</th>
                    <th>W</th>
                    <th>L</th>
                    <th>T</th>
                    <th>WIN %</th>
                    <th>POINTS</th>
                    <th>POINTS ALLOWED</th>
                    <th>TOTAL YDS</th>
                    <th>PASS YDS</th>
                    <th>RUSH YDS</th>
                    <th>TO</th>
                    <th>SACKS</th>
                    <th>TITLES</th>
                    <th>PLAYOFFS</th>
                  </tr>
                </thead>
                <tbody>
                  {teamRows.map((row, index) => {
                    const percentage = row.games
                      ? (row.wins + row.ties * 0.5) / row.games
                      : 0;
                    return (
                      <tr key={`${row.teamId}-${row.season}-${index}`}>
                        <td>
                          <strong>{row.teamName}</strong>
                        </td>
                        <td>{row.season}</td>
                        <td className='stat-number'>{row.wins}</td>
                        <td className='stat-number'>{row.losses}</td>
                        <td className='stat-number'>{row.ties}</td>
                        <td className='stat-number'>
                          {percentage.toFixed(3).replace(/^0/, '')}
                        </td>
                        <td className='stat-number'>
                          {row.stats.pointsFor.toLocaleString('en-US')}
                        </td>
                        <td className='stat-number'>
                          {row.stats.pointsAgainst.toLocaleString('en-US')}
                        </td>
                        <td className='stat-number'>
                          {row.stats.totalYards.toLocaleString('en-US')}
                        </td>
                        <td className='stat-number'>
                          {row.stats.passingYards.toLocaleString('en-US')}
                        </td>
                        <td className='stat-number'>
                          {row.stats.rushingYards.toLocaleString('en-US')}
                        </td>
                        <td className='stat-number'>{row.stats.turnovers}</td>
                        <td className='stat-number'>{row.stats.sacks}</td>
                        <td className='stat-number'>{row.championships}</td>
                        <td className='stat-number'>
                          {row.playoffAppearances}
                        </td>
                      </tr>
                    );
                  })}
                  {teamRows.length === 0 && (
                    <tr>
                      <td className='empty-state' colSpan={15}>
                        No team records match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className='table-footer'>
              <span>
                Game, season, career, and playoff records are maintained
                separately.
              </span>
              <span>{teamRows.length} record rows</span>
            </div>
          </>
        )}

        {tab === 'coaches' && (
          <>
            <div className='stats-section-heading'>
              <div>
                <div className='section-kicker'>
                  SIDELINE LEDGER · {phase.toUpperCase()}
                </div>
                <h3>Head coach records</h3>
              </div>
              <span className='settings-badge'>
                {period === 'career'
                  ? 'CAREER TOTALS'
                  : `SEASON ${selectedSeason === 'all' ? history.currentSeason : selectedSeason}`}
              </span>
            </div>
            <div className='stats-leader-grid coach-record-cards'>
              {[
                {
                  label: 'MOST CAREER WINS',
                  value: Math.max(0, ...coachRows.map((row) => row.wins)),
                  key: 'wins' as const,
                },
                {
                  label: 'MOST CHAMPIONSHIPS',
                  value: Math.max(
                    0,
                    ...coachRows.map((row) => row.championships),
                  ),
                  key: 'championships' as const,
                },
                {
                  label: 'MOST PLAYOFF APPEARANCES',
                  value: Math.max(
                    0,
                    ...coachRows.map((row) => row.playoffAppearances),
                  ),
                  key: 'playoffAppearances' as const,
                },
              ].map((metric) => {
                const leader = coachRows.find(
                  (row) => row[metric.key] === metric.value,
                );
                return (
                  <MetricCard
                    key={metric.key}
                    label={metric.label}
                    value={String(metric.value)}
                    detail={
                      leader
                        ? `${leader.coachName} · ${leader.teamName}`
                        : 'No coach records yet'
                    }
                  />
                );
              })}
            </div>
            <div className='roster-table-wrap stats-table-wrap'>
              <table className='data-table stats-data-table coach-table'>
                <thead>
                  <tr>
                    <th>HEAD COACH</th>
                    <th>FRANCHISE</th>
                    <th>SEASONS</th>
                    <th>W</th>
                    <th>L</th>
                    <th>T</th>
                    <th>WIN %</th>
                    <th>PLAYOFF W</th>
                    <th>PLAYOFF L</th>
                    <th>PLAYOFF APPS</th>
                    <th>CHAMPIONSHIPS</th>
                  </tr>
                </thead>
                <tbody>
                  {coachRows.map((coach) => {
                    const games = coach.wins + coach.losses + coach.ties;
                    const percentage = games
                      ? (coach.wins + coach.ties * 0.5) / games
                      : 0;
                    return (
                      <tr key={coach.coachId}>
                        <td>
                          <strong>{coach.coachName}</strong>
                        </td>
                        <td>{coach.teamName}</td>
                        <td className='stat-number'>{coach.seasons}</td>
                        <td className='stat-number'>{coach.wins}</td>
                        <td className='stat-number'>{coach.losses}</td>
                        <td className='stat-number'>{coach.ties}</td>
                        <td className='stat-number'>
                          {percentage.toFixed(3).replace(/^0/, '')}
                        </td>
                        <td className='stat-number'>{coach.playoffWins}</td>
                        <td className='stat-number'>{coach.playoffLosses}</td>
                        <td className='stat-number'>
                          {coach.playoffAppearances}
                        </td>
                        <td className='stat-number'>{coach.championships}</td>
                      </tr>
                    );
                  })}
                  {coachRows.length === 0 && (
                    <tr>
                      <td className='empty-state' colSpan={11}>
                        No coaching records match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className='table-footer'>
              <span>
                Regular-season and playoff coaching records are tracked
                independently.
              </span>
              <span>{coachRows.length} head coaches</span>
            </div>
          </>
        )}
      </section>

      <footer className='stats-methodology'>
        <span>
          Stat categories modeled after public ESPN NFL stat tables and Pro
          Football Reference record books. All figures and historical seasons in
          this prototype are generated locally, not official league data.
        </span>
        <span>
          <a
            href='https://www.espn.com/nfl/stats'
            target='_blank'
            rel='noreferrer'>
            ESPN stats
          </a>
          <a
            href='https://www.pro-football-reference.com/years/'
            target='_blank'
            rel='noreferrer'>
            Pro Football Reference
          </a>
        </span>
      </footer>
    </div>
  );
}
