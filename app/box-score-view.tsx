'use client';

import { useState } from 'react';
import type {
  PlayerGameStat,
  StatLine,
  StatPhase,
  TeamGameStat,
} from './stats-model';

export type BoxScoreGame = {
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

export type BoxScoreTeam = {
  id: string;
  name: string;
  shortName?: string;
  logoDataUrl?: string;
  colors?: { primary?: string };
};

type Props = {
  game: BoxScoreGame;
  teams: BoxScoreTeam[];
  currentSeason: number;
  playerGames: PlayerGameStat[];
  teamGames: TeamGameStat[];
  onClose: () => void;
};

type StatColumn = {
  label: string;
  value: (stats: StatLine) => string | number;
  keys: (keyof StatLine)[];
};

const statCategories: {
  label: string;
  columns: StatColumn[];
}[] = [
  {
    label: 'Passing',
    columns: [
      {
        label: 'C/ATT',
        value: (stats) =>
          `${stats.passCompletions ?? 0}/${stats.passAttempts ?? 0}`,
        keys: ['passCompletions', 'passAttempts'],
      },
      { label: 'YDS', value: (stats) => stats.passYards ?? 0, keys: ['passYards'] },
      {
        label: 'AVG',
        value: (stats) =>
          stats.passAttempts
            ? ((stats.passYards ?? 0) / stats.passAttempts).toFixed(1)
            : '—',
        keys: ['passAttempts'],
      },
      {
        label: 'TD',
        value: (stats) => stats.passTouchdowns ?? 0,
        keys: ['passTouchdowns'],
      },
      {
        label: 'INT',
        value: (stats) => stats.interceptionsThrown ?? 0,
        keys: ['interceptionsThrown'],
      },
      { label: 'SACKS', value: (stats) => stats.sacksTaken ?? 0, keys: ['sacksTaken'] },
    ],
  },
  {
    label: 'Rushing',
    columns: [
      { label: 'CAR', value: (stats) => stats.rushAttempts ?? 0, keys: ['rushAttempts'] },
      { label: 'YDS', value: (stats) => stats.rushYards ?? 0, keys: ['rushYards'] },
      {
        label: 'AVG',
        value: (stats) =>
          stats.rushAttempts
            ? ((stats.rushYards ?? 0) / stats.rushAttempts).toFixed(1)
            : '—',
        keys: ['rushAttempts'],
      },
      {
        label: 'TD',
        value: (stats) => stats.rushTouchdowns ?? 0,
        keys: ['rushTouchdowns'],
      },
    ],
  },
  {
    label: 'Receiving',
    columns: [
      { label: 'REC', value: (stats) => stats.receptions ?? 0, keys: ['receptions'] },
      { label: 'YDS', value: (stats) => stats.receivingYards ?? 0, keys: ['receivingYards'] },
      {
        label: 'AVG',
        value: (stats) =>
          stats.receptions
            ? ((stats.receivingYards ?? 0) / stats.receptions).toFixed(1)
            : '—',
        keys: ['receptions'],
      },
      {
        label: 'TD',
        value: (stats) => stats.receivingTouchdowns ?? 0,
        keys: ['receivingTouchdowns'],
      },
      { label: 'TGT', value: (stats) => stats.targets ?? 0, keys: ['targets'] },
    ],
  },
  {
    label: 'Defense',
    columns: [
      { label: 'TOT', value: (stats) => stats.tackles ?? 0, keys: ['tackles'] },
      { label: 'SOLO', value: (stats) => stats.soloTackles ?? 0, keys: ['soloTackles'] },
      { label: 'SACKS', value: (stats) => stats.defensiveSacks ?? 0, keys: ['defensiveSacks'] },
      { label: 'TFL', value: (stats) => stats.tacklesForLoss ?? 0, keys: ['tacklesForLoss'] },
      { label: 'INT', value: (stats) => stats.interceptions ?? 0, keys: ['interceptions'] },
      { label: 'PD', value: (stats) => stats.passDeflections ?? 0, keys: ['passDeflections'] },
      { label: 'FF', value: (stats) => stats.forcedFumbles ?? 0, keys: ['forcedFumbles'] },
      { label: 'FR', value: (stats) => stats.fumbleRecoveries ?? 0, keys: ['fumbleRecoveries'] },
    ],
  },
  {
    label: 'Kicking',
    columns: [
      {
        label: 'FG',
        value: (stats) =>
          `${stats.fieldGoalsMade ?? 0}/${stats.fieldGoalsAttempted ?? 0}`,
        keys: ['fieldGoalsMade', 'fieldGoalsAttempted'],
      },
      {
        label: 'XP',
        value: (stats) =>
          `${stats.extraPointsMade ?? 0}/${stats.extraPointsAttempted ?? 0}`,
        keys: ['extraPointsMade', 'extraPointsAttempted'],
      },
      {
        label: 'LONG FG',
        value: (stats) => stats.longestFieldGoal ?? 0,
        keys: ['longestFieldGoal'],
      },
      { label: 'PUNTS', value: (stats) => stats.punts ?? 0, keys: ['punts'] },
      { label: 'PUNT YDS', value: (stats) => stats.puntYards ?? 0, keys: ['puntYards'] },
    ],
  },
  {
    label: 'Returns',
    columns: [
      { label: 'KR', value: (stats) => stats.kickReturns ?? 0, keys: ['kickReturns'] },
      { label: 'KR YDS', value: (stats) => stats.kickReturnYards ?? 0, keys: ['kickReturnYards'] },
      { label: 'PR', value: (stats) => stats.puntReturns ?? 0, keys: ['puntReturns'] },
      { label: 'PR YDS', value: (stats) => stats.puntReturnYards ?? 0, keys: ['puntReturnYards'] },
    ],
  },
  {
    label: 'Fumbles',
    columns: [
      { label: 'FUM', value: (stats) => stats.fumbles ?? 0, keys: ['fumbles'] },
      { label: 'LOST', value: (stats) => stats.fumblesLost ?? 0, keys: ['fumblesLost'] },
    ],
  },
];

function formatRecord(score: number | undefined) {
  return score ?? 0;
}

export function BoxScoreView({
  game,
  teams,
  currentSeason,
  playerGames,
  teamGames,
  onClose,
}: Props) {
  const [activeTab, setActiveTab] = useState<'team' | 'player'>('team');
  const homeTeam = teams.find((team) => team.id === game.homeTeamId);
  const awayTeam = teams.find((team) => team.id === game.awayTeamId);
  const season = game.season ?? currentSeason;
  const phase = game.phase ?? 'regular';
  const homeQuarterScores = game.homeQuarterScores ?? [];
  const awayQuarterScores = game.awayQuarterScores ?? [];
  const showOvertime =
    game.overtime ||
    homeQuarterScores.length > 4 ||
    awayQuarterScores.length > 4;
  const teamRows = teamGames.filter(
    (entry) =>
      entry.season === season &&
      entry.week === game.week &&
      entry.phase === phase &&
      [game.homeTeamId, game.awayTeamId].includes(entry.teamId) &&
      [game.homeTeamId, game.awayTeamId].includes(entry.opponentId),
  );
  const homeStats = teamRows.find((entry) => entry.teamId === game.homeTeamId);
  const awayStats = teamRows.find((entry) => entry.teamId === game.awayTeamId);
  const teamStats = [
    ['First downs', homeStats?.stats.firstDowns, awayStats?.stats.firstDowns],
    ['Passing yards', homeStats?.stats.passingYards, awayStats?.stats.passingYards],
    ['Rushing yards', homeStats?.stats.rushingYards, awayStats?.stats.rushingYards],
    ['Total yards', homeStats?.stats.totalYards, awayStats?.stats.totalYards],
    ['Turnovers', homeStats?.stats.turnovers, awayStats?.stats.turnovers],
    ['Sacks', homeStats?.stats.sacks, awayStats?.stats.sacks],
    ['Points for', homeStats?.stats.pointsFor, awayStats?.stats.pointsFor],
  ];

  const playerRows = playerGames.filter(
    (entry) =>
      entry.season === season &&
      entry.week === game.week &&
      entry.phase === phase &&
      [game.homeTeamId, game.awayTeamId].includes(entry.teamId) &&
      [game.homeTeamId, game.awayTeamId].includes(entry.opponentId),
  );

  return (
    <div
      className='box-score-backdrop'
      role='presentation'
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <section
        className='box-score-modal'
        role='dialog'
        aria-modal='true'
        aria-labelledby='box-score-title'>
        <header className='box-score-header'>
          <div>
            <div className='section-kicker'>
              {phase === 'playoffs'
                ? `PLAYOFFS · ROUND ${game.round ?? 1}`
                : 'REGULAR SEASON'}{' '}
              · WEEK {game.week}
            </div>
            <h2 id='box-score-title'>Box score</h2>
          </div>
          <button
            className='icon-button'
            type='button'
            aria-label='Close box score'
            onClick={onClose}>
            ×
          </button>
        </header>
        <div className='box-score-table-wrap'>
          <table className='box-score-scoreboard'>
            <thead>
              <tr>
                <th scope='col'>TEAM</th>
                <th scope='col'>1</th>
                <th scope='col'>2</th>
                <th scope='col'>3</th>
                <th scope='col'>4</th>
                {showOvertime && <th scope='col'>OT</th>}
                <th scope='col'>T</th>
              </tr>
            </thead>
            <tbody>
              {[
                {
                  team: homeTeam,
                  scores: homeQuarterScores,
                  total: game.homeScore,
                },
                {
                  team: awayTeam,
                  scores: awayQuarterScores,
                  total: game.awayScore,
                },
              ].map(({ team, scores, total }, row) => (
                <tr key={team?.id ?? row}>
                  <th scope='row'>
                    <span
                      className='box-score-team-badge'
                      style={{
                        backgroundColor: team?.colors?.primary ?? '#34445c',
                        backgroundImage: team?.logoDataUrl
                          ? `url("${team.logoDataUrl}")`
                          : undefined,
                      }}>
                      {team?.shortName ?? team?.id.toUpperCase() ?? '—'}
                    </span>
                    <span>{team?.name ?? 'Unknown team'}</span>
                  </th>
                  {[0, 1, 2, 3].map((quarter) => (
                    <td key={quarter}>
                      {scores.length >= 4 ? formatRecord(scores[quarter]) : '—'}
                    </td>
                  ))}
                  {showOvertime && (
                    <td>{scores.length > 4 ? formatRecord(scores[4]) : '—'}</td>
                  )}
                  <td className='box-score-total'>{total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(!homeQuarterScores.length || !awayQuarterScores.length) && (
          <p className='box-score-note'>
            Quarter-by-quarter scoring is available for games simulated after
            this feature was added.
          </p>
        )}
        <nav className='box-score-tabs' role='tablist' aria-label='Box score details'>
          <button
            type='button'
            role='tab'
            id='box-score-team-tab'
            aria-controls='box-score-team-panel'
            aria-selected={activeTab === 'team'}
            className={activeTab === 'team' ? 'active' : ''}
            onClick={() => setActiveTab('team')}>
            Team stats
          </button>
          <button
            type='button'
            role='tab'
            id='box-score-player-tab'
            aria-controls='box-score-player-panel'
            aria-selected={activeTab === 'player'}
            className={activeTab === 'player' ? 'active' : ''}
            onClick={() => setActiveTab('player')}>
            Player stats
          </button>
        </nav>
        {activeTab === 'team' ? (
          <div
            id='box-score-team-panel'
            className='box-score-tab-panel'
            role='tabpanel'
            aria-labelledby='box-score-team-tab'>
            {homeStats && awayStats ? (
              <div className='box-score-table-wrap'>
                <table className='box-score-detail-table'>
                  <thead>
                    <tr>
                      <th scope='col'>TEAM STAT</th>
                      <th scope='col'>{homeTeam?.shortName ?? homeTeam?.name}</th>
                      <th scope='col'>{awayTeam?.shortName ?? awayTeam?.name}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamStats.map(([label, home, away]) => (
                      <tr key={label}>
                        <th scope='row'>{label}</th>
                        <td>{home ?? '—'}</td>
                        <td>{away ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className='box-score-note'>
                Team statistics are unavailable for this game.
              </p>
            )}
          </div>
        ) : (
          <div
            id='box-score-player-panel'
            className='box-score-tab-panel'
            role='tabpanel'
            aria-labelledby='box-score-player-tab'>
            <div className='box-score-player-teams'>
              {[game.homeTeamId, game.awayTeamId].map((teamId) => {
                const team = teams.find((entry) => entry.id === teamId);
                const rows = playerRows.filter((entry) => entry.teamId === teamId);
                return (
                  <section className='box-score-player-team' key={teamId}>
                    <h3>{team?.name ?? teamId}</h3>
                    {rows.length ? (
                      statCategories.map((category) => {
                        const activePlayers = rows.filter((player) =>
                          category.columns.some((column) =>
                            column.keys.some(
                              (key) => (player.stats[key] ?? 0) !== 0,
                            ),
                          ),
                        );
                        if (!activePlayers.length) return null;
                        return (
                          <section
                            className='box-score-player-category'
                            key={category.label}>
                            <h4>{category.label}</h4>
                            <div className='box-score-table-wrap'>
                              <table className='box-score-detail-table box-score-player-table'>
                                <thead>
                                  <tr>
                                    <th scope='col'>PLAYER</th>
                                    {category.columns.map((column) => (
                                      <th scope='col' key={column.label}>
                                        {column.label}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {activePlayers.map((player) => (
                                    <tr key={player.id}>
                                      <th scope='row'>
                                        <strong>{player.playerName}</strong>
                                        <small>{player.position}</small>
                                      </th>
                                      {category.columns.map((column) => (
                                        <td key={column.label}>
                                          {column.value(player.stats)}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        );
                      })
                    ) : (
                      <p className='box-score-note'>
                        Player statistics are unavailable for this team.
                      </p>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
