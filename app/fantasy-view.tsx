'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  addStatLines,
  calculatePlayerFantasyPoints,
  calculateTeamDefenseFantasyPoints,
  getPlayerFantasyBreakdown,
  getTeamDefenseFantasyBreakdown,
  isDefensiveFantasyPosition,
  type FantasyBreakdownLine,
  type PlayerGameStat,
  type StatLine,
  type TeamGameStat,
} from './stats-model';

type FantasyTeam = {
  id: string;
  name: string;
};

type FantasyViewProps = {
  teams: FantasyTeam[];
  playerGames: PlayerGameStat[];
  teamGames: TeamGameStat[];
  season: number;
  week: number;
  weeks: number[];
  onWeekChange: (week: number) => void;
  onOpenPlayer: (playerId: string) => void;
};

type FantasyPlayerEntry = {
  kind: 'player';
  game: PlayerGameStat;
  stats: StatLine;
  fantasyPoints: number;
  breakdown?: FantasyBreakdownLine[];
  gamesPlayed?: number;
  averageFantasyPoints?: number;
  teamDisplayName?: string;
};

type FantasyDefenseEntry = {
  kind: 'defense';
  game: TeamGameStat;
  teamName: string;
  teamPlayers: PlayerGameStat[];
  fantasyPoints: number;
};

type FantasyDefenseSeasonGame = {
  game: TeamGameStat;
  teamPlayers: PlayerGameStat[];
};

type FantasyDefenseSeasonEntry = {
  kind: 'defense-season';
  teamId: string;
  teamName: string;
  games: FantasyDefenseSeasonGame[];
  gamesPlayed: number;
  averageFantasyPoints: number;
  fantasyPoints: number;
};

type FantasyEntry =
  | FantasyPlayerEntry
  | FantasyDefenseEntry
  | FantasyDefenseSeasonEntry;

const PLAYER_ACTIVITY_KEYS: (keyof PlayerGameStat['stats'])[] = [
  'passAttempts',
  'passYards',
  'passTouchdowns',
  'interceptionsThrown',
  'rushAttempts',
  'rushYards',
  'rushTouchdowns',
  'targets',
  'receptions',
  'receivingYards',
  'receivingTouchdowns',
  'fumblesLost',
  'passingTwoPointConversions',
  'rushingTwoPointConversions',
  'receivingTwoPointConversions',
  'offensiveFumbleRecoveryTouchdowns',
  'fieldGoalsAttempted',
  'extraPointsAttempted',
  'kickReturnTouchdowns',
  'puntReturnTouchdowns',
];

function formatFantasyPoints(points: number) {
  return points.toFixed(2);
}

function getTeamAbbreviation(teamName: string) {
  return teamName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

function FantasyBreakdownTable({
  lines,
}: {
  lines: FantasyBreakdownLine[];
}) {
  if (!lines.length) {
    return (
      <p className='fantasy-breakdown-empty'>
        No fantasy scoring stats were recorded for this player.
      </p>
    );
  }

  return (
    <div className='fantasy-breakdown-table-wrap'>
      <table className='fantasy-breakdown-table'>
        <thead>
          <tr>
            <th scope='col'>SCORING CATEGORY</th>
            <th scope='col'>PERFORMANCE</th>
            <th scope='col'>FPTS</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={`${line.label}-${line.detail}`}>
              <th scope='row'>{line.label}</th>
              <td>{line.detail}</td>
              <td className={line.points < 0 ? 'fantasy-negative-points' : ''}>
                {line.points > 0 ? '+' : ''}
                {formatFantasyPoints(line.points)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope='row' colSpan={2}>
              TOTAL
            </th>
            <td>
              {formatFantasyPoints(
                lines.reduce((total, line) => total + line.points, 0),
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function FantasyView({
  teams,
  playerGames,
  teamGames,
  season,
  week,
  weeks,
  onWeekChange,
  onOpenPlayer,
}: FantasyViewProps) {
  const [selectedEntry, setSelectedEntry] = useState<FantasyEntry | null>(null);
  const [positionFilter, setPositionFilter] = useState('All positions');
  const [fantasyView, setFantasyView] = useState<'week' | 'season'>('week');
  const teamsById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams],
  );
  const weeklyPlayerGames = useMemo(
    () =>
      playerGames.filter(
        (game) =>
          game.season === season &&
          game.week === week &&
          game.phase === 'regular',
      ),
    [playerGames, season, week],
  );
  const availablePositions = useMemo(
    () =>
      [
        ...new Set(
          playerGames
            .filter(
              (game) =>
                game.season === season &&
                game.phase === 'regular' &&
                !isDefensiveFantasyPosition(game.position) &&
                game.position.toUpperCase() !== 'P',
            )
            .map((game) => game.position),
        ),
      ].sort((first, second) => first.localeCompare(second)),
    [playerGames, season],
  );
  const playerEntries = useMemo(
    () =>
      weeklyPlayerGames
        .filter(
          (game) =>
            !isDefensiveFantasyPosition(game.position) &&
            game.position.toUpperCase() !== 'P' &&
            PLAYER_ACTIVITY_KEYS.some((key) => (game.stats[key] ?? 0) !== 0),
        )
        .map((game): FantasyPlayerEntry => ({
          kind: 'player',
          game,
          stats: game.stats,
          fantasyPoints: calculatePlayerFantasyPoints(
            game.stats,
            game.position,
          ),
        }))
        .sort(
          (first, second) =>
            second.fantasyPoints - first.fantasyPoints ||
            first.game.playerName.localeCompare(second.game.playerName),
        ),
    [weeklyPlayerGames],
  );
  const filteredPlayerEntries = useMemo(
    () =>
      positionFilter === 'All positions'
        ? playerEntries
        : playerEntries.filter(
            (entry) => entry.game.position === positionFilter,
          ),
    [playerEntries, positionFilter],
  );
  const seasonPlayerEntries = useMemo(() => {
    type PlayerSeasonTotal = {
      game: PlayerGameStat;
      stats: StatLine;
      fantasyPoints: number;
      breakdown: FantasyBreakdownLine[];
      gamesPlayed: number;
      teamIds: Set<string>;
    };
    const players = new Map<string, PlayerSeasonTotal>();
    for (const game of playerGames) {
      if (
        game.season !== season ||
        game.phase !== 'regular' ||
        isDefensiveFantasyPosition(game.position) ||
        game.position.toUpperCase() === 'P' ||
        !PLAYER_ACTIVITY_KEYS.some((key) => (game.stats[key] ?? 0) !== 0)
      ) {
        continue;
      }
      const fantasyPoints = calculatePlayerFantasyPoints(
        game.stats,
        game.position,
      );
      const breakdown = getPlayerFantasyBreakdown(
        game.stats,
        game.position,
      ).map((line) => ({
        ...line,
        label: `Week ${String(game.week).padStart(2, '0')} · ${line.label}`,
      }));
      const existing = players.get(game.playerId);
      if (existing) {
        existing.stats = addStatLines(existing.stats, game.stats);
        existing.fantasyPoints += fantasyPoints;
        existing.breakdown.push(...breakdown);
        existing.gamesPlayed += 1;
        existing.teamIds.add(game.teamId);
        if (game.week > existing.game.week) existing.game = game;
      } else {
        players.set(game.playerId, {
          game,
          stats: game.stats,
          fantasyPoints,
          breakdown,
          gamesPlayed: 1,
          teamIds: new Set([game.teamId]),
        });
      }
    }

    return [...players.values()]
      .map(
        ({
          game,
          stats,
          fantasyPoints,
          breakdown,
          gamesPlayed,
          teamIds,
        }): FantasyPlayerEntry => ({
          kind: 'player',
          game,
          stats,
          breakdown,
          fantasyPoints: Math.round(fantasyPoints * 100) / 100,
          gamesPlayed,
          averageFantasyPoints:
            Math.round((fantasyPoints / gamesPlayed) * 100) / 100,
          teamDisplayName:
            teamIds.size > 1
              ? 'Multiple teams'
              : (teamsById.get(game.teamId)?.name ?? game.teamName),
        }),
      )
      .sort(
        (first, second) =>
          second.fantasyPoints - first.fantasyPoints ||
          first.game.playerName.localeCompare(second.game.playerName),
      );
  }, [playerGames, season, teamsById]);
  const seasonPlayerRanks = useMemo(() => {
    const ranks = new Map<
      string,
      { overall: number; position: number }
    >();
    const addRanks = (
      entries: FantasyPlayerEntry[],
      rankType: 'overall' | 'position',
    ) => {
      let previousPoints: number | undefined;
      let rank = 0;
      entries.forEach((entry, index) => {
        if (entry.fantasyPoints !== previousPoints) rank = index + 1;
        const previous = ranks.get(entry.game.playerId);
        ranks.set(entry.game.playerId, {
          overall: rankType === 'overall' ? rank : (previous?.overall ?? 0),
          position: rankType === 'position' ? rank : (previous?.position ?? 0),
        });
        previousPoints = entry.fantasyPoints;
      });
    };

    addRanks(seasonPlayerEntries, 'overall');
    const entriesByPosition = new Map<string, FantasyPlayerEntry[]>();
    for (const entry of seasonPlayerEntries) {
      const position = entry.game.position.toUpperCase();
      entriesByPosition.set(position, [
        ...(entriesByPosition.get(position) ?? []),
        entry,
      ]);
    }
    for (const entries of entriesByPosition.values()) {
      addRanks(entries, 'position');
    }
    return ranks;
  }, [seasonPlayerEntries]);
  const filteredSeasonPlayerEntries = useMemo(
    () =>
      positionFilter === 'All positions'
        ? seasonPlayerEntries
        : seasonPlayerEntries.filter(
            (entry) => entry.game.position === positionFilter,
          ),
    [positionFilter, seasonPlayerEntries],
  );
  const displayedPlayerEntries =
    fantasyView === 'week'
      ? filteredPlayerEntries
      : filteredSeasonPlayerEntries;
  const defenseEntries = useMemo(() => {
    const playersByTeam = new Map<string, PlayerGameStat[]>();
    for (const game of weeklyPlayerGames) {
      playersByTeam.set(game.teamId, [
        ...(playersByTeam.get(game.teamId) ?? []),
        game,
      ]);
    }

    return teamGames
      .filter(
        (game) =>
          game.season === season &&
          game.week === week &&
          game.phase === 'regular',
      )
      .map((game): FantasyDefenseEntry => {
        const teamPlayers = playersByTeam.get(game.teamId) ?? [];
        return {
          kind: 'defense',
          game,
          teamName: teamsById.get(game.teamId)?.name ?? game.teamName,
          teamPlayers,
          fantasyPoints:
            game.fantasyPoints ??
            calculateTeamDefenseFantasyPoints(
              teamPlayers,
              game.stats.pointsAgainst,
            ),
        };
      })
      .sort(
        (first, second) =>
          second.fantasyPoints - first.fantasyPoints ||
          first.teamName.localeCompare(second.teamName),
      );
  }, [season, teamGames, teamsById, week, weeklyPlayerGames]);
  const seasonDefenseEntries = useMemo(() => {
    const playersByTeamWeek = new Map<string, PlayerGameStat[]>();
    for (const game of playerGames) {
      if (game.season !== season || game.phase !== 'regular') continue;
      const key = `${game.teamId}:${game.week}`;
      playersByTeamWeek.set(key, [
        ...(playersByTeamWeek.get(key) ?? []),
        game,
      ]);
    }

    const defenses = new Map<
      string,
      { teamName: string; games: FantasyDefenseSeasonGame[]; total: number }
    >();
    for (const game of teamGames) {
      if (
        game.season !== season ||
        game.phase !== 'regular'
      ) {
        continue;
      }
      const teamPlayers =
        playersByTeamWeek.get(`${game.teamId}:${game.week}`) ?? [];
      const points =
        game.fantasyPoints ??
        calculateTeamDefenseFantasyPoints(
          teamPlayers,
          game.stats.pointsAgainst,
        );
      const defense = defenses.get(game.teamId) ?? {
        teamName: teamsById.get(game.teamId)?.name ?? game.teamName,
        games: [],
        total: 0,
      };
      defense.games.push({ game, teamPlayers });
      defense.total += points;
      defenses.set(game.teamId, defense);
    }

    return [...defenses.entries()]
      .map(([teamId, defense]): FantasyDefenseSeasonEntry => ({
        kind: 'defense-season',
        teamId,
        teamName: defense.teamName,
        games: defense.games.sort(
          (first, second) => first.game.week - second.game.week,
        ),
        gamesPlayed: defense.games.length,
        averageFantasyPoints:
          Math.round((defense.total / defense.games.length) * 100) / 100,
        fantasyPoints: Math.round(defense.total * 100) / 100,
      }))
      .sort(
        (first, second) =>
          second.fantasyPoints - first.fantasyPoints ||
          first.teamName.localeCompare(second.teamName),
      );
  }, [playerGames, season, teamGames, teamsById]);
  const selectedBreakdown = selectedEntry
    ? selectedEntry.kind === 'player'
      ? selectedEntry.breakdown ??
        getPlayerFantasyBreakdown(
          selectedEntry.stats,
          selectedEntry.game.position,
        )
      : selectedEntry.kind === 'defense'
        ? getTeamDefenseFantasyBreakdown(
            selectedEntry.teamPlayers,
            selectedEntry.game.stats.pointsAgainst,
          )
        : selectedEntry.games.flatMap(({ game, teamPlayers }) =>
            getTeamDefenseFantasyBreakdown(
              teamPlayers,
              game.stats.pointsAgainst,
            ).map((line) => ({
              ...line,
              label: `Week ${String(game.week).padStart(2, '0')} · ${line.label}`,
            })),
          )
    : [];

  useEffect(() => {
    if (!selectedEntry) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedEntry(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedEntry]);

  return (
    <section className='panel fantasy-page'>
      <div className='panel-heading fantasy-page-heading'>
        <div>
          <div className='section-kicker'>FANTASY SCOREBOARD</div>
          <h3>
            {fantasyView === 'week'
              ? 'Weekly fantasy points'
              : 'Season fantasy points'}
          </h3>
        </div>
        <div className='fantasy-heading-controls'>
          <div className='fantasy-view-tabs' role='group' aria-label='Fantasy view'>
            <button
              className={fantasyView === 'week' ? 'active' : ''}
              type='button'
              aria-pressed={fantasyView === 'week'}
              onClick={() => {
                setSelectedEntry(null);
                setFantasyView('week');
              }}>
              Week
            </button>
            <button
              className={fantasyView === 'season' ? 'active' : ''}
              type='button'
              aria-pressed={fantasyView === 'season'}
              onClick={() => {
                setSelectedEntry(null);
                setFantasyView('season');
              }}>
              Season
            </button>
          </div>
          {fantasyView === 'week' && (
            <label className='filter-select week-select'>
              <span>WEEK</span>
              <select
                aria-label='Select fantasy week'
                value={week}
                onChange={(event) => {
                  setSelectedEntry(null);
                  onWeekChange(Number(event.target.value));
                }}>
                {weeks.map((seasonWeek) => (
                  <option key={seasonWeek} value={seasonWeek}>
                    {String(seasonWeek).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className='panel-description fantasy-page-description'>
        {fantasyView === 'week'
          ? `Week ${String(week).padStart(2, '0')} · `
          : `${season} regular season · `}
        Full PPR scoring. Defensive stats are scored by the team defense, not by
        individual defenders.
      </p>

      <div className='fantasy-leaderboard-grid'>
        <section className='fantasy-leaderboard fantasy-offense-leaderboard'>
          <header className='fantasy-leaderboard-heading'>
            <div>
              <div className='section-kicker'>PLAYER SCORES</div>
              <h4>Offensive players</h4>
            </div>
            <label className='fantasy-position-filter'>
              <span>POSITION</span>
              <select
                aria-label='Filter offensive players by position'
                value={positionFilter}
                onChange={(event) => setPositionFilter(event.target.value)}>
                <option>All positions</option>
                {availablePositions.map((position) => (
                  <option key={position} value={position}>
                    {position}
                  </option>
                ))}
              </select>
            </label>
          </header>
          {displayedPlayerEntries.length ? (
            <div className='fantasy-table-wrap'>
              <table className='fantasy-table'>
                <thead>
                  <tr>
                    <th scope='col'>RANK</th>
                    <th scope='col'>PLAYER</th>
                    <th scope='col'>POS</th>
                    <th scope='col'>TEAM</th>
                    {fantasyView === 'week' ? (
                      <th scope='col'>FPTS</th>
                    ) : (
                      <>
                        <th scope='col'>AVG FPTS</th>
                        <th scope='col'>TOTAL FPTS</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {displayedPlayerEntries.map((entry, index) => (
                    <tr key={entry.game.id}>
                      <td className='fantasy-rank'>
                        {fantasyView === 'week'
                          ? String(index + 1).padStart(2, '0')
                          : String(
                              seasonPlayerRanks.get(entry.game.playerId)
                                ?.overall ?? index + 1,
                            ).padStart(2, '0')}
                      </td>
                      <td>
                        <button
                          className='fantasy-row-link'
                          type='button'
                          onClick={() => setSelectedEntry(entry)}>
                          <span>
                            <strong>{entry.game.playerName}</strong>
                            <small>View scoring breakdown</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className='fantasy-position-pill'>
                          {entry.game.position}
                        </span>
                      </td>
                      <td>
                        {entry.teamDisplayName ??
                          teamsById.get(entry.game.teamId)?.name ??
                          entry.game.teamName}
                      </td>
                      {fantasyView === 'week' ? (
                        <td className='fantasy-points'>
                          {formatFantasyPoints(entry.fantasyPoints)}
                        </td>
                      ) : (
                        <>
                          <td className='fantasy-number'>
                            {formatFantasyPoints(
                              entry.averageFantasyPoints ?? 0,
                            )}
                          </td>
                          <td className='fantasy-points'>
                            {formatFantasyPoints(entry.fantasyPoints)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className='fantasy-empty-state'>
              {fantasyView === 'week'
                ? playerEntries.length
                  ? `No ${positionFilter} players scored in Week ${String(week).padStart(2, '0')}.`
                  : `No offensive player stats have been recorded for Week ${String(week).padStart(2, '0')}.`
                : seasonPlayerEntries.length
                  ? `No ${positionFilter} players have season stats.`
                  : `No offensive player stats have been recorded for the ${season} season.`}
            </p>
          )}
        </section>

        <section className='fantasy-leaderboard'>
          <header className='fantasy-leaderboard-heading'>
            <div>
              <div className='section-kicker'>UNIT SCORES</div>
              <h4>Team defenses</h4>
            </div>
            <span>
              {fantasyView === 'week'
                ? `${defenseEntries.length} teams`
                : `${seasonDefenseEntries.length} teams`}
            </span>
          </header>
          {fantasyView === 'week' ? (
            defenseEntries.length ? (
              <div className='fantasy-table-wrap'>
                <table className='fantasy-table'>
                  <thead>
                    <tr>
                      <th scope='col'>RANK</th>
                      <th scope='col'>TEAM DEFENSE</th>
                      <th scope='col'>OPPONENT</th>
                      <th scope='col'>PA</th>
                      <th scope='col'>FPTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {defenseEntries.map((entry, index) => (
                      <tr key={entry.game.id}>
                        <td className='fantasy-rank'>
                          {String(index + 1).padStart(2, '0')}
                        </td>
                        <td>
                          <button
                            className='fantasy-row-link'
                            type='button'
                            onClick={() => setSelectedEntry(entry)}>
                            <span
                              className='fantasy-team-mark'
                              aria-hidden='true'>
                              {getTeamAbbreviation(entry.teamName)}
                            </span>
                            <span>
                              <strong>{entry.teamName} D/ST</strong>
                              <small>View scoring breakdown</small>
                            </span>
                          </button>
                        </td>
                        <td>{entry.game.opponentName}</td>
                        <td className='fantasy-number fantasy-average'>
                          {entry.game.stats.pointsAgainst}
                        </td>
                        <td className='fantasy-points'>
                          {formatFantasyPoints(entry.fantasyPoints)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className='fantasy-empty-state'>
                No completed games have been recorded for Week{' '}
                {String(week).padStart(2, '0')}.
              </p>
            )
          ) : (
            seasonDefenseEntries.length ? (
              <div className='fantasy-table-wrap'>
                <table className='fantasy-table'>
                  <thead>
                    <tr>
                      <th scope='col'>RANK</th>
                      <th scope='col'>TEAM DEFENSE</th>
                      <th scope='col'>G</th>
                      <th scope='col'>AVG FPTS</th>
                      <th scope='col'>TOTAL FPTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasonDefenseEntries.map((entry, index) => (
                      <tr key={entry.teamId}>
                        <td className='fantasy-rank'>
                          {String(index + 1).padStart(2, '0')}
                        </td>
                        <td>
                          <button
                            className='fantasy-row-link'
                            type='button'
                            onClick={() => setSelectedEntry(entry)}>
                            <span className='fantasy-team-mark' aria-hidden='true'>
                              {getTeamAbbreviation(entry.teamName)}
                            </span>
                            <span>
                              <strong>{entry.teamName} D/ST</strong>
                              <small>View scoring breakdown</small>
                            </span>
                          </button>
                        </td>
                        <td className='fantasy-number'>{entry.gamesPlayed}</td>
                        <td className='fantasy-number fantasy-average'>
                          {formatFantasyPoints(entry.averageFantasyPoints)}
                        </td>
                        <td className='fantasy-points'>
                          {formatFantasyPoints(entry.fantasyPoints)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className='fantasy-empty-state'>
                No team defense games have been recorded for the {season} season.
              </p>
            )
          )}
        </section>
      </div>

      <p className='fantasy-scoring-note'>
        Sacks, turnovers, safeties, blocked kicks, defensive/return touchdowns,
        and points allowed contribute to team defense scoring only.
      </p>

      {selectedEntry && (
        <div
          className='box-score-backdrop fantasy-card-backdrop'
          role='presentation'
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedEntry(null);
          }}>
          <section
            className='player-profile-modal fantasy-card-modal'
            role='dialog'
            aria-modal='true'
            aria-labelledby='fantasy-card-title'>
            <header className='player-profile-header fantasy-card-header'>
              <div className='player-profile-identity'>
                <span className='player-profile-jersey fantasy-card-mark'>
                  {selectedEntry.kind === 'player'
                    ? selectedEntry.game.position
                    : getTeamAbbreviation(selectedEntry.teamName)}
                </span>
                <div>
                  <div className='section-kicker'>
                    {selectedEntry.kind === 'defense-season'
                      ? `${season} SEASON`
                      : `WEEK ${String(selectedEntry.game.week).padStart(2, '0')} · ${season}`}
                  </div>
                  <h2 id='fantasy-card-title'>
                    {selectedEntry.kind === 'player'
                      ? selectedEntry.game.playerName
                      : `${selectedEntry.teamName} D/ST`}
                  </h2>
                  <p>
                    {selectedEntry.kind === 'player'
                      ? `${selectedEntry.game.position} · ${teamsById.get(selectedEntry.game.teamId)?.name ?? selectedEntry.game.teamName}`
                      : selectedEntry.kind === 'defense'
                        ? `vs ${selectedEntry.game.opponentName}`
                        : `${selectedEntry.gamesPlayed} games played`}
                  </p>
                </div>
              </div>
              <div className='player-profile-rating fantasy-card-total'>
                <strong>
                  {formatFantasyPoints(selectedEntry.fantasyPoints)}
                </strong>
                <span>FPTS</span>
              </div>
              <button
                className='icon-button'
                type='button'
                aria-label='Close fantasy scoring breakdown'
                onClick={() => setSelectedEntry(null)}>
                ×
              </button>
            </header>
            <div className='player-profile-content fantasy-card-content'>
              <div className='fantasy-breakdown-heading'>
                <h3>Scoring breakdown</h3>
                <span>
                  {selectedEntry.kind === 'player'
                    ? 'PPR player scoring'
                    : selectedEntry.kind === 'defense'
                      ? `${selectedEntry.game.stats.pointsAgainst} points allowed`
                      : 'Season scoring by week'}
                </span>
              </div>
              {selectedEntry.kind === 'player' && (
                <div className='fantasy-season-ranks'>
                  <div>
                    <span>SEASON OVERALL RANK</span>
                    <strong>
                      #
                      {seasonPlayerRanks.get(selectedEntry.game.playerId)
                        ?.overall ?? '—'}
                    </strong>
                  </div>
                  <div>
                    <span>
                      {selectedEntry.game.position.toUpperCase()} SEASON RANK
                    </span>
                    <strong>
                      #
                      {seasonPlayerRanks.get(selectedEntry.game.playerId)
                        ?.position ?? '—'}
                    </strong>
                  </div>
                </div>
              )}
              <FantasyBreakdownTable lines={selectedBreakdown} />
              {selectedEntry.kind === 'player' && (
                <button
                  className='button button-subtle fantasy-full-profile-button'
                  type='button'
                  onClick={() => {
                    setSelectedEntry(null);
                    onOpenPlayer(selectedEntry.game.playerId);
                  }}>
                  Open full player card
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
