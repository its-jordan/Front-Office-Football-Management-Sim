'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  claimFantasyWaiver,
  dropFantasyAsset,
  getAvailableFantasyAssets,
  getFantasyAssetName,
  getFantasyProjection,
  getFantasyRealOpponent,
  getFantasyRating,
  getFantasyRosterSize,
  getFantasyTeamStarterIds,
  getFantasyPlayerWeeklyPoints,
  isDraftEligiblePlayer,
  makeFantasyDraftPick,
  orderFantasyStandings,
  replaceFantasyPlayers,
  replaceFantasyRealTeams,
  setFantasyTeamStarterIds,
  simulateFantasyOffseason,
  simulateFantasyWeek,
  startFantasyDraft,
  toggleFantasyIR,
  updateFantasySettings,
  type FantasyAsset,
  type FantasyMatchup,
  type FantasyPlayer,
  type FantasyPlayerGameLog,
  type FantasySave,
  type FantasyScoringSettings,
  type FantasySeasonHistory,
  type FantasySettings,
  type FantasyStartingSlots,
  type FantasyTeam,
  importFantasyPlayersCsv,
  importFantasyTeamsCsv,
} from './fantasy-mode-model';
import { addStatLines, type StatLine } from './stats-model';

const SCORING_FIELDS: {
  key: keyof FantasyScoringSettings;
  label: string;
  step: number;
}[] = [
  { key: 'passYard', label: 'Passing yards · per yard', step: 0.01 },
  { key: 'passTouchdown', label: 'Passing touchdowns', step: 0.5 },
  { key: 'interceptionThrown', label: 'Interceptions thrown', step: 0.5 },
  { key: 'rushYard', label: 'Rushing yards · per yard', step: 0.01 },
  { key: 'rushTouchdown', label: 'Rushing touchdowns', step: 0.5 },
  { key: 'reception', label: 'Receptions · PPR', step: 0.25 },
  { key: 'receivingYard', label: 'Receiving yards · per yard', step: 0.01 },
  { key: 'receivingTouchdown', label: 'Receiving touchdowns', step: 0.5 },
  { key: 'fumbleLost', label: 'Fumbles lost', step: 0.5 },
  {
    key: 'offensiveFumbleTouchdown',
    label: 'Offensive fumble recovery TDs',
    step: 0.5,
  },
  { key: 'returnTouchdown', label: 'Return touchdowns', step: 0.5 },
  { key: 'twoPointConversion', label: 'Two-point conversions', step: 0.5 },
  { key: 'fieldGoal0To39', label: 'Field goals · 0–39 yards', step: 0.5 },
  { key: 'fieldGoal40To49', label: 'Field goals · 40–49 yards', step: 0.5 },
  { key: 'fieldGoal50Plus', label: 'Field goals · 50+ yards', step: 0.5 },
  { key: 'extraPoint', label: 'Extra points made', step: 0.5 },
  { key: 'missedExtraPoint', label: 'Extra points missed', step: 0.5 },
  { key: 'defensiveSack', label: 'D/ST sacks', step: 0.5 },
  { key: 'defensiveInterception', label: 'D/ST interceptions', step: 0.5 },
  { key: 'forcedFumble', label: 'D/ST forced fumbles', step: 0.5 },
  { key: 'fumbleRecovery', label: 'D/ST fumble recoveries', step: 0.5 },
  { key: 'safety', label: 'D/ST safeties', step: 0.5 },
  { key: 'blockedKick', label: 'D/ST blocked kicks', step: 0.5 },
  { key: 'defensiveTouchdown', label: 'D/ST touchdowns', step: 0.5 },
  { key: 'pointsAllowed0', label: 'D/ST points allowed · 0', step: 0.5 },
  { key: 'pointsAllowed1To6', label: 'D/ST points allowed · 1–6', step: 0.5 },
  { key: 'pointsAllowed7To13', label: 'D/ST points allowed · 7–13', step: 0.5 },
  {
    key: 'pointsAllowed14To20',
    label: 'D/ST points allowed · 14–20',
    step: 0.5,
  },
  {
    key: 'pointsAllowed21To27',
    label: 'D/ST points allowed · 21–27',
    step: 0.5,
  },
  {
    key: 'pointsAllowed28To34',
    label: 'D/ST points allowed · 28–34',
    step: 0.5,
  },
  { key: 'pointsAllowed35Plus', label: 'D/ST points allowed · 35+', step: 0.5 },
];

const STARTING_SLOT_FIELDS: {
  key: keyof FantasyStartingSlots;
  label: string;
}[] = [
  { key: 'QB', label: 'Quarterback' },
  { key: 'RB', label: 'Running back' },
  { key: 'WR', label: 'Wide receiver' },
  { key: 'TE', label: 'Tight end' },
  { key: 'FLEX', label: 'Flex · RB/WR/TE' },
  { key: 'K', label: 'Kicker' },
  { key: 'DEF', label: 'Team defense' },
];

function points(value: number) {
  return value.toFixed(2);
}

function rookieBadge(player: FantasyPlayer | undefined) {
  return player?.isRookie ? (
    <span className='fantasy-rookie-mark' title='Rookie'>
      R
    </span>
  ) : null;
}

const PLAYER_CARD_STAT_FIELDS: Record<
  string,
  Array<{ key: keyof StatLine; label: string }>
> = {
  QB: [
    { key: 'passYards', label: 'Pass Yds' },
    { key: 'passTouchdowns', label: 'Pass TD' },
    { key: 'interceptionsThrown', label: 'INT' },
    { key: 'rushYards', label: 'Rush Yds' },
    { key: 'rushTouchdowns', label: 'Rush TD' },
  ],
  RB: [
    { key: 'rushYards', label: 'Rush Yds' },
    { key: 'rushTouchdowns', label: 'Rush TD' },
    { key: 'receptions', label: 'REC' },
    { key: 'receivingYards', label: 'Rec Yds' },
    { key: 'receivingTouchdowns', label: 'Rec TD' },
  ],
  WR: [
    { key: 'targets', label: 'TGT' },
    { key: 'receptions', label: 'REC' },
    { key: 'receivingYards', label: 'Rec Yds' },
    { key: 'receivingTouchdowns', label: 'Rec TD' },
    { key: 'kickReturnYards', label: 'KR Yds' },
  ],
  TE: [
    { key: 'targets', label: 'TGT' },
    { key: 'receptions', label: 'REC' },
    { key: 'receivingYards', label: 'Rec Yds' },
    { key: 'receivingTouchdowns', label: 'Rec TD' },
    { key: 'rushYards', label: 'Rush Yds' },
  ],
  K: [
    { key: 'fieldGoalsMade', label: 'FGM' },
    { key: 'fieldGoalsAttempted', label: 'FGA' },
    { key: 'extraPointsMade', label: 'XPM' },
    { key: 'extraPointsAttempted', label: 'XPA' },
  ],
};

function fantasyStatValue(stats: StatLine, key: keyof StatLine) {
  const value = stats[key] ?? 0;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function FantasyPlayerCard({
  player,
  save,
  onClose,
}: {
  player: FantasyPlayer;
  save: FantasySave;
  onClose: () => void;
}) {
  const fields =
    PLAYER_CARD_STAT_FIELDS[player.position.toUpperCase()] ??
    PLAYER_CARD_STAT_FIELDS.WR;
  const logs = [...(save.playerGameLogs[player.id] ?? [])].sort(
    (first, second) => second.season - first.season || second.week - first.week,
  );
  const seasonStats = new Map<number, FantasyPlayerGameLog[]>();
  for (const log of logs) {
    seasonStats.set(log.season, [...(seasonStats.get(log.season) ?? []), log]);
  }
  const rankedPositions = new Set(['QB', 'RB', 'WR', 'TE', 'K']);
  const playerPositions = new Map(
    save.players.map((entry) => [entry.id, entry.position.toUpperCase()]),
  );
  const seasonRankings = new Map<
    number,
    Array<{ playerId: string; position: string; points: number }>
  >();
  const weeklyRankings = new Map<
    string,
    Array<{ playerId: string; points: number }>
  >();
  for (const [playerId, playerLogs] of Object.entries(save.playerGameLogs)) {
    const logsBySeason = new Map<number, FantasyPlayerGameLog[]>();
    for (const log of playerLogs) {
      const position = (
        log.position ??
        playerPositions.get(playerId) ??
        ''
      ).toUpperCase();
      if (!rankedPositions.has(position)) continue;
      logsBySeason.set(log.season, [
        ...(logsBySeason.get(log.season) ?? []),
        { ...log, position },
      ]);
      const weekKey = `${log.season}-${log.week}-${position}`;
      weeklyRankings.set(weekKey, [
        ...(weeklyRankings.get(weekKey) ?? []),
        { playerId, points: log.fantasyPoints },
      ]);
    }
    for (const [season, seasonLogs] of logsBySeason) {
      const position = seasonLogs[0].position ?? '';
      seasonRankings.set(season, [
        ...(seasonRankings.get(season) ?? []),
        {
          playerId,
          position,
          points: seasonLogs.reduce(
            (total, entry) => total + entry.fantasyPoints,
            0,
          ),
        },
      ]);
    }
  }
  const getSeasonRanks = (
    season: number,
    fantasyPoints: number,
    position: string,
  ) => {
    const entries = seasonRankings.get(season) ?? [];
    return {
      overall:
        1 + entries.filter((entry) => entry.points > fantasyPoints).length,
      position:
        1 +
        entries.filter(
          (entry) =>
            entry.position === position.toUpperCase() &&
            entry.points > fantasyPoints,
        ).length,
    };
  };
  const getWeeklyPositionRank = (log: FantasyPlayerGameLog) => {
    const position = (log.position ?? player.position).toUpperCase();
    const peers =
      weeklyRankings.get(`${log.season}-${log.week}-${position}`) ?? [];
    return 1 + peers.filter((entry) => entry.points > log.fantasyPoints).length;
  };
  const depthChart = save.players
    .filter(
      (entry) =>
        entry.teamId === player.teamId &&
        entry.position.toUpperCase() === player.position.toUpperCase(),
    )
    .sort(
      (first, second) =>
        (first.depthChartOrder ?? Number.MAX_SAFE_INTEGER) -
          (second.depthChartOrder ?? Number.MAX_SAFE_INTEGER) ||
        (first.depthRole === 'starter' ? -1 : 1) -
          (second.depthRole === 'starter' ? -1 : 1) ||
        first.name.localeCompare(second.name),
    );
  const ownership = save.playerOwnershipHistory
    .filter((entry) => entry.playerId === player.id)
    .sort(
      (first, second) =>
        second.season - first.season ||
        second.acquiredWeek - first.acquiredWeek,
    );
  const playerAssetId = save.assets.find(
    (asset) => asset.kind === 'player' && asset.playerId === player.id,
  )?.id;
  const currentFantasyOwner = playerAssetId
    ? save.fantasyTeams.find((team) => team.rosterIds.includes(playerAssetId))
    : undefined;

  return (
    <div
      className='fantasy-player-card-backdrop'
      role='presentation'
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <section
        className='fantasy-player-card'
        role='dialog'
        aria-modal='true'
        aria-labelledby='fantasy-player-card-title'
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}>
        <header className='fantasy-player-card-header'>
          <div className='fantasy-player-card-player-info'>
            <span className='section-kicker'>PLAYER CARD</span>
            <h2 id='fantasy-player-card-title'>{player.name}</h2>
            <p>
              {player.position} · {player.teamName}
            </p>
          </div>
          <div className='fantasy-player-card-header-side'>
            <div className='fantasy-player-card-current-team'>
              <small>CURRENT FANTASY TEAM</small>
              <strong>{currentFantasyOwner?.name ?? 'Free agent'}</strong>
            </div>
            <button
              className='icon-button'
              type='button'
              aria-label='Close player card'
              onClick={onClose}>
              ×
            </button>
          </div>
        </header>
        <div className='fantasy-player-card-content'>
          <section>
            <div className='fantasy-panel-heading'>
              <h3>Depth chart</h3>
              <span>
                {player.teamName} · {player.position}
              </span>
            </div>
            <div className='fantasy-player-depth-list'>
              {depthChart.map((entry, index) => (
                <div
                  className={entry.id === player.id ? 'selected' : ''}
                  key={entry.id}>
                  <span>
                    {entry.depthChartOrder
                      ? `#${entry.depthChartOrder}`
                      : `Listed ${index + 1}`}
                  </span>
                  <strong>{entry.name}</strong>
                  <small>{entry.depthRole ?? 'Role unassigned'}</small>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className='fantasy-panel-heading'>
              <h3>Season stats</h3>
              <span>Fantasy points and real-game totals</span>
            </div>
            {seasonStats.size ? (
              <div className='fantasy-player-card-table-wrap'>
                <table className='fantasy-table fantasy-player-card-table'>
                  <thead>
                    <tr>
                      <th>SEASON</th>
                      <th>G</th>
                      <th>OVR RANK</th>
                      <th>POS RANK</th>
                      {fields.map((field) => (
                        <th key={field.key}>{field.label.toUpperCase()}</th>
                      ))}
                      <th>FPTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...seasonStats.entries()]
                      .sort(([first], [second]) => second - first)
                      .map(([season, seasonLogs]) => {
                        const stats = addStatLines(
                          ...seasonLogs.map((entry) => entry.stats),
                        );
                        const fantasyPoints = seasonLogs.reduce(
                          (total, entry) => total + entry.fantasyPoints,
                          0,
                        );
                        const position =
                          seasonLogs.find((entry) => entry.position)
                            ?.position ?? player.position;
                        const ranks = getSeasonRanks(
                          season,
                          fantasyPoints,
                          position,
                        );
                        return (
                          <tr key={season}>
                            <td>{season}</td>
                            <td>{seasonLogs.length}</td>
                            <td>{ranks.overall}</td>
                            <td>
                              {position.toUpperCase()}
                              {ranks.position}
                            </td>
                            {fields.map((field) => (
                              <td key={field.key}>
                                {fantasyStatValue(stats, field.key)}
                              </td>
                            ))}
                            <td>{points(fantasyPoints)}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className='fantasy-empty-state'>
                No player stats recorded yet.
              </p>
            )}
          </section>

          <section>
            <div className='fantasy-panel-heading'>
              <h3>Game log</h3>
              <span>{logs.length} games</span>
            </div>
            {logs.length ? (
              <div className='fantasy-player-card-table-wrap'>
                <table className='fantasy-table fantasy-player-card-table'>
                  <thead>
                    <tr>
                      <th>SEASON</th>
                      <th>WEEK</th>
                      <th>RANK</th>
                      {fields.map((field) => (
                        <th key={field.key}>{field.label.toUpperCase()}</th>
                      ))}
                      <th>FPTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={`${log.season}-${log.week}`}>
                        <td>{log.season}</td>
                        <td>{log.week}</td>
                        <td>
                          {(log.position ?? player.position).toUpperCase()}
                          {getWeeklyPositionRank(log)}
                        </td>
                        {fields.map((field) => (
                          <td key={field.key}>
                            {fantasyStatValue(log.stats, field.key)}
                          </td>
                        ))}
                        <td>{points(log.fantasyPoints)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className='fantasy-empty-state'>No game logs recorded yet.</p>
            )}
          </section>

          <section>
            <div className='fantasy-panel-heading'>
              <h3>Fantasy team history</h3>
              <span>Ownership by season</span>
            </div>
            {ownership.length ? (
              <div className='fantasy-player-ownership-list'>
                {ownership.map((entry, index) => (
                  <div
                    key={`${entry.season}-${entry.teamId}-${entry.acquiredWeek}-${index}`}>
                    <strong>{entry.season}</strong>
                    <span>{entry.teamName}</span>
                    <small>
                      {entry.acquiredWeek === 0
                        ? 'Drafted before Week 1'
                        : `Acquired Week ${entry.acquiredWeek}`}
                      {entry.releasedWeek !== undefined
                        ? ` · Released after Week ${entry.releasedWeek}`
                        : ' · Still rostered'}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <p className='fantasy-empty-state'>
                No fantasy team ownership recorded yet.
              </p>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}

function FantasyMatchupDialog({
  save,
  matchup,
  editable,
  onClose,
  onSave,
}: {
  save: FantasySave;
  matchup: FantasyMatchup;
  editable: boolean;
  onClose: () => void;
  onSave: (save: FantasySave) => void;
}) {
  const [lineupMessage, setLineupMessage] = useState('');
  const homeTeam = save.fantasyTeams.find(
    (team) => team.id === matchup.homeTeamId,
  );
  const awayTeam = save.fantasyTeams.find(
    (team) => team.id === matchup.awayTeamId,
  );
  if (!homeTeam || !awayTeam) return null;

  const getSide = (team: FantasyTeam, side: 'home' | 'away') => {
    const rosterIds =
      (side === 'home' ? matchup.homeRosterIds : matchup.awayRosterIds) ??
      team.rosterIds;
    const irIds =
      (side === 'home' ? matchup.homeIrIds : matchup.awayIrIds) ?? team.irIds;
    const starterIds =
      (side === 'home' ? matchup.homeStarterIds : matchup.awayStarterIds) ??
      getFantasyTeamStarterIds(save, team);
    return {
      team,
      rosterIds,
      irIds,
      starterIds: starterIds.filter(
        (id) => rosterIds.includes(id) && !irIds.includes(id),
      ),
      points: side === 'home' ? matchup.homePoints : matchup.awayPoints,
    };
  };
  const home = getSide(homeTeam, 'home');
  const away = getSide(awayTeam, 'away');
  const sides = homeTeam.isUser
    ? [home, away]
    : awayTeam.isUser
      ? [away, home]
      : [home, away];
  const slots = save.settings.startingSlots;
  const showProjections =
    matchup.homePoints === undefined && matchup.awayPoints === undefined;

  const renderAsset = (
    asset: FantasyAsset,
    isStarter: boolean,
    team: FantasyTeam,
    isOnIr = false,
  ) => {
    const player =
      asset.kind === 'player'
        ? save.players.find((entry) => entry.id === asset.playerId)
        : undefined;
    const realTeam =
      asset.kind === 'defense'
        ? save.realTeams.find((entry) => entry.id === asset.teamId)
        : save.realTeams.find((entry) => entry.id === player?.teamId);
    const realTeamId = asset.kind === 'defense' ? asset.teamId : player?.teamId;
    const realOpponent = realTeamId
      ? getFantasyRealOpponent(save, realTeamId, matchup.week)
      : undefined;
    const position =
      asset.kind === 'defense' ? 'D/ST' : (player?.position ?? '—');
    const canEdit = editable && team.id === save.userTeamId && !isOnIr;
    const weeklyPoints = showProjections
      ? !isOnIr
        ? getFantasyProjection(save, asset)
        : undefined
      : asset.kind === 'defense'
        ? (save.defenseWeekPoints[String(matchup.week)]?.[asset.teamId] ?? 0)
        : getFantasyPlayerWeeklyPoints(save, asset.playerId, matchup.week);
    return (
      <div
        className={
          showProjections
            ? 'fantasy-comparison-player'
            : 'fantasy-comparison-player has-points'
        }
        key={asset.id}>
        <span>
          <strong>{getFantasyAssetName(save, asset.id)}</strong>
          <small>
            {`${position} · ${realTeam?.shortName ?? realTeam?.name ?? '—'} · ${
              realOpponent
                ? `${realOpponent.isHome ? 'vs' : '@'} ${
                    realOpponent.team.shortName ?? realOpponent.team.name
                  }`
                : 'BYE'
            }`}
          </small>
        </span>
        {weeklyPoints !== undefined && (
          <span className='fantasy-comparison-player-projection'>
            <strong>{points(weeklyPoints)}</strong>
            <small>{showProjections ? 'PROJ' : 'FPTS'}</small>
          </span>
        )}
        {canEdit && (
          <button
            className='fantasy-text-button'
            type='button'
            onClick={() => {
              const current = getFantasyTeamStarterIds(save, team);
              const next = isStarter
                ? current.filter((id) => id !== asset.id)
                : [...current, asset.id];
              try {
                onSave(setFantasyTeamStarterIds(save, team.id, next));
                setLineupMessage('');
              } catch (error) {
                setLineupMessage(
                  error instanceof Error
                    ? error.message
                    : 'Could not update the starting lineup.',
                );
              }
            }}>
            {isStarter ? 'Bench' : 'Start'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      className='fantasy-matchup-dialog-backdrop'
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <section
        aria-labelledby='fantasy-matchup-dialog-title'
        aria-modal='true'
        className='fantasy-matchup-dialog'
        role='dialog'>
        <header className='fantasy-matchup-dialog-heading'>
          <div>
            <span className='section-kicker'>
              {matchup.week ? `WEEK ${matchup.week}` : 'PLAYOFF MATCHUP'}
            </span>
            <h2 id='fantasy-matchup-dialog-title'>{matchup.label}</h2>
          </div>
          <button
            aria-label='Close matchup comparison'
            className='fantasy-text-button'
            type='button'
            onClick={onClose}>
            Close
          </button>
        </header>
        <div className='fantasy-matchup-comparison'>
          {sides.map((side) => {
            const starters = new Set(side.starterIds);
            const positionCounts: Record<string, number> = {};
            const groupedStarters: Record<string, FantasyAsset[]> = {
              QB: [],
              RB: [],
              WR: [],
              TE: [],
              FLEX: [],
              K: [],
              DEF: [],
            };
            const starterAssets = side.starterIds
              .map((id) => save.assets.find((asset) => asset.id === id))
              .filter((asset): asset is FantasyAsset => Boolean(asset));
            for (const asset of starterAssets) {
              const position =
                asset.kind === 'defense'
                  ? 'DEF'
                  : (save.players
                      .find((player) => player.id === asset.playerId)
                      ?.position.toUpperCase() ?? '');
              const priorCount = positionCounts[position] ?? 0;
              positionCounts[position] = priorCount + 1;
              const isFlex =
                ['RB', 'WR', 'TE'].includes(position) &&
                priorCount >= slots[position as 'RB' | 'WR' | 'TE'];
              groupedStarters[isFlex ? 'FLEX' : position]?.push(asset);
            }
            const benchAssets = side.rosterIds
              .filter((id) => !starters.has(id) && !side.irIds.includes(id))
              .map((id) => save.assets.find((asset) => asset.id === id))
              .filter((asset): asset is FantasyAsset => Boolean(asset));
            const projectedPoints = showProjections
              ? starterAssets.reduce(
                  (total, asset) => total + getFantasyProjection(save, asset),
                  0,
                )
              : 0;
            const irAssets = side.irIds
              .filter((id) => side.rosterIds.includes(id))
              .map((id) => save.assets.find((asset) => asset.id === id))
              .filter((asset): asset is FantasyAsset => Boolean(asset));

            return (
              <article className='fantasy-comparison-team' key={side.team.id}>
                <header>
                  <div>
                    <h3>{side.team.name}</h3>
                    {side.team.isUser && (
                      <span className='fantasy-comparison-user-label'>
                        YOUR TEAM
                      </span>
                    )}
                    {showProjections &&
                      (homeTeam.isUser || awayTeam.isUser) &&
                      !side.team.isUser && (
                        <span className='fantasy-comparison-opponent-label'>
                          OPPONENT
                        </span>
                      )}
                    {showProjections && (
                      <small className='fantasy-comparison-record'>
                        {side.team.wins}-{side.team.losses}-{side.team.ties}{' '}
                        W-L-T
                      </small>
                    )}
                  </div>
                  {showProjections ? (
                    <strong className='fantasy-comparison-score'>
                      <span>{points(projectedPoints)}</span>
                      <small>PROJ FPTS</small>
                    </strong>
                  ) : side.points !== undefined ? (
                    <strong className='fantasy-comparison-score'>
                      {points(side.points)}
                    </strong>
                  ) : null}
                </header>
                {editable && side.team.id === save.userTeamId && (
                  <p className='fantasy-comparison-edit-note'>
                    {side.team.lineupIsCustom
                      ? 'Your custom lineup is saved for future weeks.'
                      : 'Your lineup starts the highest-projected players. Changes save for future weeks.'}
                  </p>
                )}
                <div className='fantasy-comparison-roster'>
                  <section>
                    <h4>STARTING LINEUP</h4>
                    {Object.entries(groupedStarters).map(
                      ([position, assets]) =>
                        assets.length ? (
                          <div
                            className='fantasy-comparison-group'
                            key={position}>
                            <h5>{position === 'DEF' ? 'D/ST' : position}</h5>
                            {assets.map((asset) =>
                              renderAsset(asset, true, side.team),
                            )}
                          </div>
                        ) : null,
                    )}
                    {!starterAssets.length && (
                      <p className='fantasy-empty-state'>
                        No starters selected.
                      </p>
                    )}
                  </section>
                  <section>
                    <h4>BENCH</h4>
                    {benchAssets.length ? (
                      benchAssets.map((asset) =>
                        renderAsset(asset, false, side.team),
                      )
                    ) : (
                      <p className='fantasy-empty-state'>No bench players.</p>
                    )}
                  </section>
                  {irAssets.length > 0 && (
                    <section>
                      <h4>INJURED RESERVE</h4>
                      {irAssets.map((asset) =>
                        renderAsset(asset, false, side.team, true),
                      )}
                    </section>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {lineupMessage && (
          <p className='fantasy-mode-message' role='alert'>
            {lineupMessage}
          </p>
        )}
      </section>
    </div>
  );
}

function FantasyLeagueHistory({
  seasons,
}: {
  seasons: FantasySeasonHistory[];
}) {
  const orderedSeasons = [...seasons].sort(
    (first, second) => second.season - first.season,
  );

  return (
    <section className='fantasy-mode-card fantasy-history-card'>
      <div className='fantasy-panel-heading'>
        <h2>League history</h2>
        <span>{orderedSeasons.length} completed seasons</span>
      </div>
      {orderedSeasons.length ? (
        <div className='fantasy-history-seasons'>
          {orderedSeasons.map((season) => {
            const teamNames = new Map(
              season.teams.map((team) => [team.id, team.name]),
            );
            const champion = season.teams.find(
              (team) => team.id === season.championTeamId,
            );
            const playoffWeeks = new Map<number, FantasyMatchup[]>();
            for (const matchup of season.playoffSchedule) {
              const weekMatchups = playoffWeeks.get(matchup.week) ?? [];
              weekMatchups.push(matchup);
              playoffWeeks.set(matchup.week, weekMatchups);
            }

            return (
              <article className='fantasy-history-season' key={season.season}>
                <header className='fantasy-history-season-heading'>
                  <div>
                    <span className='section-kicker'>
                      SEASON {season.season}
                    </span>
                    <h3>League results</h3>
                  </div>
                  <div className='fantasy-history-champion'>
                    <span>CHAMPION</span>
                    <strong>{champion?.name ?? 'Champion not recorded'}</strong>
                  </div>
                </header>

                <div className='fantasy-history-sections'>
                  <section className='fantasy-history-panel'>
                    <h4>Regular season standings</h4>
                    {season.standings.length ? (
                      <div className='fantasy-history-table-wrap'>
                        <table className='fantasy-history-table'>
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Team</th>
                              <th>W-L-T</th>
                              <th>PF</th>
                              <th>PA</th>
                            </tr>
                          </thead>
                          <tbody>
                            {season.standings.map((standing, index) => (
                              <tr key={standing.teamId}>
                                <td>{index + 1}</td>
                                <td>{standing.teamName}</td>
                                <td>
                                  {standing.wins}-{standing.losses}-
                                  {standing.ties}
                                </td>
                                <td>{points(standing.pointsFor)}</td>
                                <td>{points(standing.pointsAgainst)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className='fantasy-empty-state'>
                        No regular-season standings were recorded.
                      </p>
                    )}
                  </section>

                  <section className='fantasy-history-panel'>
                    <h4>Playoff bracket</h4>
                    {playoffWeeks.size ? (
                      <div className='fantasy-history-bracket'>
                        {[...playoffWeeks.entries()]
                          .sort(([first], [second]) => first - second)
                          .map(([week, matchups]) => (
                            <section
                              className='fantasy-history-bracket-week'
                              key={week}>
                              <h5>Week {week}</h5>
                              {matchups.map((matchup) => (
                                <div
                                  className='fantasy-history-game'
                                  key={matchup.id}>
                                  <span className='fantasy-history-game-label'>
                                    {matchup.label}
                                  </span>
                                  {[
                                    {
                                      teamId: matchup.homeTeamId,
                                      score: matchup.homePoints,
                                    },
                                    {
                                      teamId: matchup.awayTeamId,
                                      score: matchup.awayPoints,
                                    },
                                  ].map((team) => (
                                    <div
                                      className={
                                        matchup.winnerTeamId === team.teamId
                                          ? 'fantasy-history-game-team winner'
                                          : 'fantasy-history-game-team'
                                      }
                                      key={team.teamId}>
                                      <span>
                                        {teamNames.get(team.teamId) ??
                                          'Unknown team'}
                                      </span>
                                      <b>
                                        {team.score === undefined
                                          ? '—'
                                          : points(team.score)}
                                      </b>
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </section>
                          ))}
                      </div>
                    ) : (
                      <p className='fantasy-empty-state'>
                        No playoff matchups were recorded.
                      </p>
                    )}
                  </section>

                  <section className='fantasy-history-panel'>
                    <h4>Season fantasy points leaders</h4>
                    {season.positionLeaders.length ? (
                      <div className='fantasy-history-leaders'>
                        {season.positionLeaders.map((leader) => (
                          <div
                            className='fantasy-history-leader'
                            key={leader.position}>
                            <span>{leader.position}</span>
                            <div>
                              <strong>{leader.name}</strong>
                              <small>{leader.teamName}</small>
                            </div>
                            <b>{points(leader.points)}</b>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className='fantasy-empty-state'>
                        No player fantasy points were recorded.
                      </p>
                    )}
                  </section>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className='fantasy-empty-state'>
          Completed seasons will appear here with the champion, playoff bracket,
          standings, and position leaders.
        </p>
      )}
    </section>
  );
}

export default function FantasyModeView({
  initialSave,
  saveName,
  saveStatus,
  saveError,
  onSave,
  onExit,
}: {
  initialSave: FantasySave;
  saveName: string;
  saveStatus: 'saving' | 'saved' | 'error';
  saveError?: string;
  onSave: (save: FantasySave) => void;
  onExit: () => void;
}) {
  const [message, setMessage] = useState('');
  const [simulatingSeason, setSimulatingSeason] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedMatchupId, setSelectedMatchupId] = useState<string | null>(
    null,
  );
  const [playerQuery, setPlayerQuery] = useState('');
  const [draftFilter, setDraftFilter] = useState('All');
  const [seasonLeaderPositionFilter, setSeasonLeaderPositionFilter] =
    useState('All');
  const [activeSeasonTab, setActiveSeasonTab] = useState<
    'matchups' | 'stats' | 'team' | 'history'
  >('matchups');
  const [waiverAssetId, setWaiverAssetId] = useState('');
  const [dropAssetId, setDropAssetId] = useState('');
  const [playersFileName, setPlayersFileName] = useState('');
  const [teamsFileName, setTeamsFileName] = useState('');
  const updateRef = useRef<(next: FantasySave) => void>(() => {});
  const save = initialSave;
  const lastRegularWeek = Math.max(
    1,
    save.regularSchedule.reduce(
      (latest, matchup) => Math.max(latest, matchup.week),
      0,
    ),
  );

  const availableAssets = useMemo(
    () => (save ? getAvailableFantasyAssets(save) : []),
    [save],
  );
  const userTeam = save?.fantasyTeams.find(
    (team) => team.id === save.userTeamId,
  );
  const userRosterAssets = useMemo(
    () =>
      save && userTeam
        ? userTeam.rosterIds
            .map((id) => save.assets.find((asset) => asset.id === id))
            .filter((asset) => Boolean(asset))
        : [],
    [save, userTeam],
  );
  const userRosterPositionCounts = useMemo(() => {
    const counts: Record<
      Exclude<keyof FantasyStartingSlots, 'FLEX'>,
      number
    > = {
      QB: 0,
      RB: 0,
      WR: 0,
      TE: 0,
      K: 0,
      DEF: 0,
    };
    for (const asset of userRosterAssets) {
      if (!asset) continue;
      if (asset.kind === 'defense') {
        counts.DEF += 1;
        continue;
      }
      const position = save.players
        .find((player) => player.id === asset.playerId)
        ?.position.toUpperCase();
      if (position === 'QB') counts.QB += 1;
      else if (position === 'RB') counts.RB += 1;
      else if (position === 'WR') counts.WR += 1;
      else if (position === 'TE') counts.TE += 1;
      else if (position === 'K') counts.K += 1;
    }
    return counts;
  }, [save, userRosterAssets]);
  const eligibleAssets = useMemo(() => {
    if (!save) return [];
    return availableAssets
      .filter((asset) => {
        if (asset.kind === 'defense') {
          return (
            draftFilter === 'All' ||
            draftFilter === 'DEF' ||
            (draftFilter === 'All positions' && true)
          );
        }
        const player = save.players.find(
          (entry) => entry.id === asset.playerId,
        );
        if (!player || !isDraftEligiblePlayer(player)) return false;
        const matchesPosition =
          draftFilter === 'All' ||
          draftFilter === 'All positions' ||
          player.position.toUpperCase() === draftFilter;
        return (
          matchesPosition &&
          player.name.toLowerCase().includes(playerQuery.toLowerCase())
        );
      })
      .sort(
        (first, second) =>
          getFantasyProjection(save, second) -
          getFantasyProjection(save, first),
      );
  }, [availableAssets, draftFilter, playerQuery, save]);
  const previousSeasonPlayerStats = useMemo(() => {
    const previousSeason = save.season - 1;
    const playerStats = new Map<string, { position: string; points: number }>();
    const draftPositions = new Set(['QB', 'RB', 'WR', 'TE', 'K']);
    for (const [playerId, logs] of Object.entries(save.playerGameLogs)) {
      const seasonLogs = logs.filter((log) => log.season === previousSeason);
      if (!seasonLogs.length) continue;
      const position = (
        seasonLogs.find((log) => log.position)?.position ??
        save.players.find((player) => player.id === playerId)?.position ??
        ''
      ).toUpperCase();
      if (!draftPositions.has(position)) continue;
      playerStats.set(playerId, {
        position,
        points: seasonLogs.reduce((total, log) => total + log.fantasyPoints, 0),
      });
    }

    const positionGroups = new Map<
      string,
      Array<{ playerId: string; points: number }>
    >();
    for (const [playerId, stats] of playerStats) {
      positionGroups.set(stats.position, [
        ...(positionGroups.get(stats.position) ?? []),
        { playerId, points: stats.points },
      ]);
    }

    const rankings = new Map<
      string,
      { position: string; positionRank: number; points: number }
    >();
    for (const [position, entries] of positionGroups) {
      for (const entry of entries) {
        rankings.set(entry.playerId, {
          position,
          positionRank:
            1 +
            entries.filter((candidate) => candidate.points > entry.points)
              .length,
          points: entry.points,
        });
      }
    }
    return rankings;
  }, [save]);

  function update(next: FantasySave) {
    onSave(next);
    setMessage('');
  }

  useEffect(() => {
    updateRef.current = update;
  });

  useEffect(() => {
    if (!simulatingSeason) return;
    if (save.phase !== 'regular') {
      const timer = window.setTimeout(() => setSimulatingSeason(false), 0);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      try {
        const next = simulateFantasyWeek(save);
        updateRef.current(next);
        if (next.phase !== 'regular') {
          setSimulatingSeason(false);
          setMessage('Regular season complete. The playoffs are ready.');
        }
      } catch (error) {
        setSimulatingSeason(false);
        setMessage(
          error instanceof Error
            ? error.message
            : 'Could not simulate the fantasy season.',
        );
      }
    }, 75);
    return () => window.clearTimeout(timer);
  }, [save, simulatingSeason]);

  function patchSettings(patch: Partial<FantasySettings>) {
    try {
      update(
        updateFantasySettings(save, {
          ...save.settings,
          ...patch,
          startingSlots: patch.startingSlots ?? save.settings.startingSlots,
          scoring: patch.scoring ?? save.settings.scoring,
        }),
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not update settings.',
      );
    }
  }

  function handleScoringChange(
    key: keyof FantasyScoringSettings,
    value: string,
  ) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    patchSettings({
      scoring: { ...save.settings.scoring, [key]: parsed },
    });
  }

  function handleStartingSlotsChange(
    key: keyof FantasyStartingSlots,
    value: string,
  ) {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 8) return;
    patchSettings({
      startingSlots: { ...save.settings.startingSlots, [key]: parsed },
    });
  }

  async function handleTeamsFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    try {
      const teams = importFantasyTeamsCsv(await file.text(), save.realTeams);
      update(replaceFantasyRealTeams(save, teams));
      setTeamsFileName(file.name);
      setMessage(`Imported ${teams.length} teams from ${file.name}.`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not import teams.',
      );
    } finally {
      event.currentTarget.value = '';
    }
  }

  async function handlePlayersFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    try {
      const players = importFantasyPlayersCsv(
        await file.text(),
        save.realTeams,
      );
      update(replaceFantasyPlayers(save, players));
      setPlayersFileName(file.name);
      setMessage(
        `Imported ${players.length} players. Draft eligibility excludes defense, punters, and offensive linemen.`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not import players.',
      );
    } finally {
      event.currentTarget.value = '';
    }
  }

  function startDraft() {
    try {
      update(startFantasyDraft(save));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not start the draft.',
      );
    }
  }

  function makePick(assetId: string) {
    try {
      update(makeFantasyDraftPick(save, assetId));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not make that pick.',
      );
    }
  }

  function claimWaiver() {
    if (!waiverAssetId) {
      setMessage('Select an available player or team defense first.');
      return;
    }
    try {
      update(claimFantasyWaiver(save, waiverAssetId, dropAssetId || undefined));
      setWaiverAssetId('');
      setDropAssetId('');
      setMessage(
        'Waiver claim processed. Your team moved to the end of the order.',
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not process the claim.',
      );
    }
  }

  const standings = orderFantasyStandings(save);
  const currentMatchups =
    save.phase === 'regular'
      ? save.regularSchedule.filter((matchup) => matchup.week === save.week)
      : save.phase === 'playoffs'
        ? save.playoffSchedule.filter((matchup) => matchup.week === save.week)
        : [];
  const completedMatchups = [...save.regularSchedule, ...save.playoffSchedule]
    .filter((matchup) => matchup.homePoints !== undefined)
    .sort((first, second) => first.week - second.week);
  const selectedMatchup = selectedMatchupId
    ? [...save.regularSchedule, ...save.playoffSchedule].find(
        (matchup) => matchup.id === selectedMatchupId,
      )
    : undefined;
  const selectedMatchupEditable = Boolean(
    selectedMatchup &&
    selectedMatchup.week === save.week &&
    selectedMatchup.homePoints === undefined &&
    selectedMatchup.awayPoints === undefined &&
    (save.phase === 'regular' || save.phase === 'playoffs'),
  );
  const completedMatchupsByWeek = new Map<number, typeof completedMatchups>();
  for (const matchup of completedMatchups.slice(-20)) {
    completedMatchupsByWeek.set(matchup.week, [
      ...(completedMatchupsByWeek.get(matchup.week) ?? []),
      matchup,
    ]);
  }
  const userRosterIds = userTeam?.rosterIds ?? [];
  const userRosterPlayerIds = new Set(
    userRosterIds.flatMap((id) => {
      const asset = save.assets.find((entry) => entry.id === id);
      return asset?.kind === 'player' ? [asset.playerId] : [];
    }),
  );
  const lastPlayedWeek =
    save.phase === 'offseason' ? 17 : Math.max(0, save.week - 1);
  const weeklyLeaders = [...save.players]
    .map((player) => ({
      player,
      score: getFantasyPlayerWeeklyPoints(save, player.id, lastPlayedWeek),
    }))
    .filter((entry) => entry.score > 0)
    .sort((first, second) => second.score - first.score)
    .slice(0, 25);
  const seasonLeaderEntries: Array<{
    id: string;
    player: FantasyPlayer | undefined;
    name: string;
    position: string;
    teamName: string;
    score: number;
  }> = [
    ...save.players.filter(isDraftEligiblePlayer).flatMap((player) => {
      const seasonLogs = (save.playerGameLogs[player.id] ?? []).filter(
        (log) => log.season === save.season,
      );
      if (!seasonLogs.length) return [];
      return [
        {
          id: player.id,
          player,
          name: player.name,
          position: player.position.toUpperCase(),
          teamName: player.teamName,
          score: seasonLogs.reduce(
            (total, log) => total + log.fantasyPoints,
            0,
          ),
        },
      ];
    }),
    ...save.realTeams.flatMap((team) => {
      const defenseWeeks = Object.values(save.defenseWeekPoints).filter(
        (week) => week[team.id] !== undefined,
      );
      if (!defenseWeeks.length) return [];
      return [
        {
          id: `defense:${team.id}`,
          player: undefined,
          name: `${team.name} D/ST`,
          position: 'D/ST',
          teamName: team.name,
          score: defenseWeeks.reduce(
            (total, week) => total + (week[team.id] ?? 0),
            0,
          ),
        },
      ];
    }),
  ];
  const seasonLeaders = seasonLeaderEntries
    .filter(
      (leader) =>
        seasonLeaderPositionFilter === 'All' ||
        leader.position === seasonLeaderPositionFilter,
    )
    .sort(
      (first, second) =>
        second.score - first.score || first.name.localeCompare(second.name),
    );
  const selectedPlayer = save.players.find(
    (player) => player.id === selectedPlayerId,
  );

  return (
    <main className='fantasy-mode-shell'>
      <header className='fantasy-mode-topbar'>
        <div className='fantasy-mode-brand'>
          <span className='brand-mark'>
            <span>F</span>
          </span>
          <div>
            <span className='section-kicker'>FANTASY MODE · {save.season}</span>
            <strong>{saveName}</strong>
          </div>
        </div>
        <div className='fantasy-mode-top-actions'>
          <span
            className={`fantasy-save-state ${saveStatus === 'error' ? 'error' : ''}`}
            role={saveStatus === 'error' ? 'alert' : 'status'}>
            {saveStatus === 'saving'
              ? 'Saving…'
              : saveStatus === 'error'
                ? 'Save failed'
                : 'Saved to this slot'}
          </span>
          <button
            className='button button-subtle'
            type='button'
            onClick={onExit}>
            Main menu
          </button>
        </div>
      </header>

      <div className='fantasy-mode-content'>
        {saveStatus === 'error' && saveError && (
          <p className='fantasy-mode-message' role='alert'>
            {saveError}
          </p>
        )}
        {save.phase === 'setup' && (
          <>
            <div className='fantasy-mode-title'>
              <span className='section-kicker'>LEAGUE SETUP</span>
              <h1>Build your fantasy league</h1>
              <p>
                Customize your teams, scoring, roster, and playoff format before
                the draft.
              </p>
            </div>
            <div className='fantasy-setup-grid'>
              <section className='fantasy-setup-panel'>
                <h2>Fantasy teams</h2>
                <label className='fantasy-field'>
                  <span>Your team name</span>
                  <input
                    value={userTeam?.name ?? ''}
                    maxLength={40}
                    onChange={(event) => {
                      const nextName = event.target.value;
                      onSave({
                        ...save,
                        fantasyTeams: save.fantasyTeams.map((team) =>
                          team.id === save.userTeamId
                            ? { ...team, name: nextName }
                            : team,
                        ),
                      });
                    }}
                  />
                </label>
                <label className='fantasy-field'>
                  <span>CPU fantasy teams</span>
                  <input
                    type='number'
                    min={1}
                    max={15}
                    value={save.settings.cpuTeamCount}
                    onChange={(event) =>
                      patchSettings({
                        cpuTeamCount: Number(event.target.value),
                      })
                    }
                  />
                </label>
                <div className='fantasy-cpu-name-list'>
                  {save.fantasyTeams
                    .filter((team) => !team.isUser)
                    .map((team, index) => (
                      <label className='fantasy-field' key={team.id}>
                        <span>CPU team {index + 1}</span>
                        <input
                          value={team.name}
                          maxLength={40}
                          onChange={(event) => {
                            onSave({
                              ...save,
                              fantasyTeams: save.fantasyTeams.map((entry) =>
                                entry.id === team.id
                                  ? { ...entry, name: event.target.value }
                                  : entry,
                              ),
                            });
                          }}
                        />
                      </label>
                    ))}
                </div>
              </section>

              <section className='fantasy-setup-panel'>
                <h2>Import league data</h2>
                <p className='fantasy-setup-help'>
                  Import team and player CSV files. Player columns should
                  include playerId, name, position, teamId/teamShortName, and
                  overall.
                </p>
                <label className='fantasy-file-picker'>
                  <span>Teams CSV</span>
                  <input
                    type='file'
                    accept='.csv,text/csv'
                    onChange={handleTeamsFile}
                  />
                  <small>
                    {teamsFileName || `${save.realTeams.length} teams loaded`}
                  </small>
                </label>
                <label className='fantasy-file-picker'>
                  <span>Players CSV</span>
                  <input
                    type='file'
                    accept='.csv,text/csv'
                    onChange={handlePlayersFile}
                  />
                  <small>
                    {playersFileName || `${save.players.length} players loaded`}
                  </small>
                </label>
                <div className='fantasy-pool-summary'>
                  <span>{save.realTeams.length} Football teams</span>
                  <span>
                    {save.players.filter(isDraftEligiblePlayer).length} eligible
                    players
                  </span>
                  <span>{save.realTeams.length} team defenses</span>
                </div>
              </section>

              <section className='fantasy-setup-panel'>
                <h2>Roster & draft</h2>
                <div className='fantasy-settings-fields'>
                  {STARTING_SLOT_FIELDS.map(({ key, label }) => (
                    <label className='fantasy-field' key={key}>
                      <span>{label}</span>
                      <input
                        type='number'
                        min={0}
                        max={8}
                        value={save.settings.startingSlots[key]}
                        onChange={(event) =>
                          handleStartingSlotsChange(key, event.target.value)
                        }
                      />
                    </label>
                  ))}
                  <label className='fantasy-field'>
                    <span>Bench slots</span>
                    <input
                      type='number'
                      min={0}
                      max={20}
                      value={save.settings.benchSlots}
                      onChange={(event) =>
                        patchSettings({
                          benchSlots: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label className='fantasy-field'>
                    <span>Injured reserve slots</span>
                    <input
                      type='number'
                      min={0}
                      max={5}
                      value={save.settings.irSlots}
                      onChange={(event) =>
                        patchSettings({ irSlots: Number(event.target.value) })
                      }
                    />
                  </label>
                </div>
                <div className='fantasy-settings-summary'>
                  {getFantasyRosterSize(save.settings)} roster spots per team ·{' '}
                  {save.settings.irSlots} IR spots ·{' '}
                  {save.settings.draftOrder === 'snake' ? 'Snake' : 'Normal'}{' '}
                  draft
                </div>
                <label className='fantasy-field'>
                  <span>Draft order</span>
                  <select
                    value={save.settings.draftOrder}
                    onChange={(event) =>
                      patchSettings({
                        draftOrder: event.target.value as 'snake' | 'normal',
                      })
                    }>
                    <option value='snake'>Snake</option>
                    <option value='normal'>
                      Normal (same order every round)
                    </option>
                  </select>
                </label>
              </section>

              <section className='fantasy-setup-panel'>
                <h2>Playoff format</h2>
                <label className='fantasy-field'>
                  <span>Top bracket teams</span>
                  <select
                    value={save.settings.topBracketTeams}
                    onChange={(event) =>
                      patchSettings({
                        topBracketTeams: Number(event.target.value),
                      })
                    }>
                    <option value={4}>4 teams</option>
                    <option value={8}>8 teams</option>
                  </select>
                </label>
                <label className='fantasy-field'>
                  <span>Championship bracket name</span>
                  <input
                    value={save.settings.championshipBracketName}
                    maxLength={32}
                    onChange={(event) =>
                      patchSettings({
                        championshipBracketName: event.target.value,
                      })
                    }
                  />
                </label>
                <label className='fantasy-field'>
                  <span>Bottom bracket teams</span>
                  <input
                    type='number'
                    min={0}
                    max={10}
                    value={save.settings.bottomBracketTeams}
                    onChange={(event) =>
                      patchSettings({
                        bottomBracketTeams: Number(event.target.value),
                      })
                    }
                  />
                </label>
                <label className='fantasy-field'>
                  <span>Bottom bracket name</span>
                  <input
                    value={save.settings.bottomBracketName}
                    maxLength={32}
                    onChange={(event) =>
                      patchSettings({ bottomBracketName: event.target.value })
                    }
                  />
                </label>
                <label className='fantasy-check-field'>
                  <input
                    type='checkbox'
                    checked={save.settings.thirdPlaceGame}
                    onChange={(event) =>
                      patchSettings({ thirdPlaceGame: event.target.checked })
                    }
                  />
                  <span>Play a third-place game</span>
                </label>
                <label className='fantasy-check-field'>
                  <input
                    type='checkbox'
                    checked={save.settings.fifthPlaceGame}
                    onChange={(event) =>
                      patchSettings({ fifthPlaceGame: event.target.checked })
                    }
                  />
                  <span>Play a fifth-place game</span>
                </label>
              </section>
            </div>

            <section className='fantasy-setup-panel fantasy-scoring-settings'>
              <div className='fantasy-panel-heading'>
                <div>
                  <span className='section-kicker'>SCORING</span>
                  <h2>Customize points for every stat</h2>
                </div>
                <span>Full PPR defaults</span>
              </div>
              <div className='fantasy-scoring-grid'>
                {SCORING_FIELDS.map(({ key, label, step }) => (
                  <label className='fantasy-field' key={key}>
                    <span>{label}</span>
                    <input
                      type='number'
                      step={step}
                      value={save.settings.scoring[key]}
                      onChange={(event) =>
                        handleScoringChange(key, event.target.value)
                      }
                    />
                  </label>
                ))}
              </div>
            </section>

            {message && (
              <p className='fantasy-mode-message' role='status'>
                {message}
              </p>
            )}
            <div className='fantasy-mode-footer-actions'>
              <button
                className='button button-primary'
                type='button'
                onClick={startDraft}>
                Continue to fantasy draft
              </button>
            </div>
          </>
        )}

        {save.phase === 'draft' && (
          <>
            <div className='fantasy-mode-title'>
              <span className='section-kicker'>
                FANTASY DRAFT · {save.season}
              </span>
              <h1>
                {save.draftPickNumber + 1 < save.draftOrder.length
                  ? `Pick ${save.draftPickNumber + 1}`
                  : 'Draft complete'}
              </h1>
              <p>
                {save.draftOrder[save.draftPickNumber] === save.userTeamId
                  ? 'You are on the clock. Select one eligible Football player or team defense.'
                  : 'CPU teams are making their selections.'}
              </p>
            </div>
            <div className='fantasy-draft-layout'>
              <section className='fantasy-mode-card'>
                <div className='fantasy-panel-heading'>
                  <h2>Available players</h2>
                  <span>{eligibleAssets.length} available</span>
                </div>
                <div className='fantasy-draft-filters'>
                  <input
                    value={playerQuery}
                    placeholder='Search players...'
                    onChange={(event) => setPlayerQuery(event.target.value)}
                  />
                  <select
                    aria-label='Filter draft position'
                    value={draftFilter}
                    onChange={(event) => setDraftFilter(event.target.value)}>
                    <option value='All'>All positions</option>
                    <option value='QB'>QB</option>
                    <option value='RB'>RB</option>
                    <option value='WR'>WR</option>
                    <option value='TE'>TE</option>
                    <option value='K'>K</option>
                    <option value='DEF'>Team defense</option>
                  </select>
                </div>
                <div className='fantasy-draft-list'>
                  {eligibleAssets.slice(0, 100).map((asset) => {
                    const player =
                      asset.kind === 'player'
                        ? save.players.find(
                            (entry) => entry.id === asset.playerId,
                          )
                        : undefined;
                    const team =
                      asset.kind === 'defense'
                        ? save.realTeams.find(
                            (entry) => entry.id === asset.teamId,
                          )
                        : undefined;
                    const previousSeasonStats = player
                      ? previousSeasonPlayerStats.get(player.id)
                      : undefined;
                    return (
                      <div className='fantasy-draft-player' key={asset.id}>
                        <div>
                          <span className='fantasy-draft-player-name'>
                            {player ? (
                              <button
                                className='fantasy-player-link'
                                type='button'
                                onClick={() => setSelectedPlayerId(player.id)}>
                                <strong>{player.name}</strong>
                              </button>
                            ) : (
                              <strong>{`${team?.name ?? 'Unknown'} D/ST`}</strong>
                            )}
                            {rookieBadge(player)}
                          </span>
                          <small>
                            {player
                              ? `${player.position} · ${player.teamName} · OVR ${player.overall} · ${player.depthRole ?? 'backup'} · injury risk ${Math.round(player.injuryRisk * 100)}%`
                              : `${team?.conference ?? ''} team defense`}
                          </small>
                          {player && (
                            <small>
                              {previousSeasonStats
                                ? `PREVIOUS SEASON (${save.season - 1}) · ${previousSeasonStats.position}${previousSeasonStats.positionRank} · ${points(previousSeasonStats.points)} FPTS`
                                : 'NO PREVIOUS-SEASON STATS'}
                            </small>
                          )}
                        </div>
                        <div className='fantasy-projection'>
                          <strong>
                            {points(getFantasyProjection(save, asset))}
                          </strong>
                          <span>
                            PROJ FPTS · FPR {getFantasyRating(save, asset)}
                          </span>
                        </div>
                        <button
                          className='button button-subtle'
                          type='button'
                          disabled={
                            save.draftOrder[save.draftPickNumber] !==
                            save.userTeamId
                          }
                          onClick={() => makePick(asset.id)}>
                          Draft
                        </button>
                      </div>
                    );
                  })}
                  {!eligibleAssets.length && (
                    <p className='fantasy-empty-state'>
                      No eligible players match those filters.
                    </p>
                  )}
                </div>
              </section>
              <section className='fantasy-mode-card'>
                <div className='fantasy-panel-heading'>
                  <h2>{userTeam?.name ?? 'Your team'}</h2>
                  <span>
                    {userRosterIds.length}/{getFantasyRosterSize(save.settings)}
                  </span>
                </div>
                <div className='fantasy-roster-requirements'>
                  {(['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const).map(
                    (position) => (
                      <span key={position}>
                        <strong>{position}</strong>
                        {userRosterPositionCounts[position]}/
                        {save.settings.startingSlots[position]}
                      </span>
                    ),
                  )}
                </div>
                <ol className='fantasy-roster-list'>
                  {userRosterAssets.map((asset) => {
                    if (!asset) return null;
                    const player =
                      asset.kind === 'player'
                        ? save.players.find(
                            (entry) => entry.id === asset.playerId,
                          )
                        : undefined;
                    const position =
                      asset.kind === 'defense'
                        ? 'DEF'
                        : (player?.position.toUpperCase() ?? '—');
                    return (
                      <li className='fantasy-roster-item' key={asset.id}>
                        <div className='fantasy-roster-item-copy'>
                          <span>
                            {getFantasyAssetName(save, asset.id)}
                            {player && rookieBadge(player)}
                          </span>
                          <small>{position}</small>
                        </div>
                        <div className='fantasy-projection'>
                          <strong>
                            {points(getFantasyProjection(save, asset))}
                          </strong>
                          <span>PROJ FPTS/WK</span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className='fantasy-draft-order-note'>
                  {save.settings.draftOrder === 'snake'
                    ? 'Snake draft · CPU teams automatically fill their picks.'
                    : 'Normal draft · order stays the same each round.'}
                </div>
              </section>
            </div>
            {message && (
              <p className='fantasy-mode-message' role='status'>
                {message}
              </p>
            )}
          </>
        )}

        {(save.phase === 'regular' || save.phase === 'playoffs') && (
          <>
            <div className='fantasy-season-heading'>
              <div className='fantasy-mode-title'>
                <span className='section-kicker'>
                  {save.phase === 'regular'
                    ? `REGULAR SEASON · WEEK ${String(save.week).padStart(2, '0')}`
                    : `${save.settings.championshipBracketName.toUpperCase()} · WEEK ${save.week}`}
                </span>
                <h1>{userTeam?.name ?? 'Fantasy season'}</h1>
                <p>
                  {save.phase === 'regular'
                    ? 'Face each fantasy team in order, then repeat the schedule through Week 14.'
                    : 'Fantasy playoffs run during real-season Weeks 15–17.'}
                </p>
              </div>
              <div className='fantasy-season-actions'>
                <button
                  className='button button-primary'
                  type='button'
                  disabled={simulatingSeason}
                  onClick={() => {
                    try {
                      update(simulateFantasyWeek(save));
                    } catch (error) {
                      setMessage(
                        error instanceof Error
                          ? error.message
                          : 'Could not simulate this fantasy week.',
                      );
                    }
                  }}>
                  {simulatingSeason
                    ? `Simulating Week ${save.week}…`
                    : `Simulate Week ${save.week}`}
                </button>
                {save.phase === 'regular' && (
                  <button
                    className='button button-subtle'
                    type='button'
                    disabled={simulatingSeason}
                    onClick={() => setSimulatingSeason(true)}>
                    {simulatingSeason ? 'Simulating…' : 'Sim Season'}
                  </button>
                )}
              </div>
            </div>
            {simulatingSeason && (
              <div
                aria-live='polite'
                className='season-simulation-status fantasy-season-simulation-status'
                role='status'>
                <span
                  aria-hidden='true'
                  className='season-simulation-spinner'
                />
                <div className='season-simulation-copy'>
                  <strong>Simulating fantasy regular season</strong>
                  <small>
                    Week {save.week} of {lastRegularWeek}
                  </small>
                </div>
                <div
                  aria-label='Fantasy season simulation progress'
                  aria-valuemax={lastRegularWeek}
                  aria-valuemin={0}
                  aria-valuenow={Math.min(
                    lastRegularWeek,
                    Math.max(0, save.week - 1),
                  )}
                  className='season-simulation-progress'
                  role='progressbar'>
                  <span
                    style={{
                      width: `${Math.min(
                        100,
                        (Math.max(0, save.week - 1) / lastRegularWeek) * 100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <nav className='fantasy-season-tabs' aria-label='Fantasy sections'>
              {(
                [
                  ['matchups', 'Matchups'],
                  ['stats', 'Stats'],
                  ['team', 'Team'],
                  ['history', 'League history'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  aria-pressed={activeSeasonTab === tab}
                  className={
                    activeSeasonTab === tab
                      ? 'fantasy-season-tab active'
                      : 'fantasy-season-tab'
                  }
                  key={tab}
                  onClick={() => setActiveSeasonTab(tab)}
                  type='button'>
                  {label}
                </button>
              ))}
            </nav>

            <div
              aria-label={`${activeSeasonTab} section`}
              className='fantasy-season-grid'
              role='region'>
              {activeSeasonTab === 'history' && (
                <FantasyLeagueHistory seasons={save.seasonHistory} />
              )}

              {activeSeasonTab === 'matchups' && (
                <section className='fantasy-mode-card fantasy-current-matchups-card'>
                  <div className='fantasy-panel-heading'>
                    <h2>
                      {save.phase === 'regular'
                        ? 'This week’s matchup'
                        : 'Playoff bracket'}
                    </h2>
                    <span>{currentMatchups.length} games</span>
                  </div>
                  {currentMatchups.length ? (
                    <div className='fantasy-matchup-list fantasy-current-matchups-list'>
                      {currentMatchups.map((matchup) => {
                        const matchupTeams = [
                          save.fantasyTeams.find(
                            (team) => team.id === matchup.homeTeamId,
                          ),
                          save.fantasyTeams.find(
                            (team) => team.id === matchup.awayTeamId,
                          ),
                        ];
                        return (
                          <button
                            className='fantasy-matchup current'
                            key={matchup.id}
                            onClick={() => setSelectedMatchupId(matchup.id)}
                            type='button'>
                            <span className='fantasy-matchup-label'>
                              {matchup.bracket === 'bottom'
                                ? `${save.settings.bottomBracketName} · loser advances`
                                : matchup.label}
                            </span>
                            <span className='fantasy-matchup-teams'>
                              {matchupTeams.map((team, index) => (
                                <span
                                  className='fantasy-current-matchup-team'
                                  key={team?.id ?? `${matchup.id}-${index}`}>
                                  <strong>{team?.name ?? 'Team'}</strong>
                                  {team && (
                                    <small>
                                      {team.wins}-{team.losses}-{team.ties}{' '}
                                      W-L-T
                                    </small>
                                  )}
                                </span>
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className='fantasy-empty-state'>
                      Playoff matchups begin after the Week 14 regular season.
                    </p>
                  )}
                </section>
              )}

              {activeSeasonTab === 'matchups' && (
                <section className='fantasy-mode-card'>
                  <div className='fantasy-panel-heading'>
                    <h2>Standings</h2>
                    <span>{standings.length} teams</span>
                  </div>
                  <div className='fantasy-standings-wrap'>
                    <table className='fantasy-table'>
                      <thead>
                        <tr>
                          <th>RANK</th>
                          <th>TEAM</th>
                          <th>W-L-T</th>
                          <th>PF</th>
                          <th>PA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {standings.map((team, index) => (
                          <tr
                            className={
                              team.id === save.userTeamId
                                ? 'fantasy-user-team-row'
                                : undefined
                            }
                            key={team.id}>
                            <td className='fantasy-rank'>{index + 1}</td>
                            <td>{team.name}</td>
                            <td>
                              {team.wins}-{team.losses}-{team.ties}
                            </td>
                            <td>{points(team.pointsFor)}</td>
                            <td>{points(team.pointsAgainst)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {activeSeasonTab === 'team' && (
                <section className='fantasy-mode-card'>
                  <div className='fantasy-panel-heading'>
                    <h2>Your roster</h2>
                    <span>
                      {userRosterIds.length}/
                      {getFantasyRosterSize(save.settings)}
                    </span>
                  </div>
                  <p className='fantasy-setup-help'>
                    {userTeam?.lineupIsCustom
                      ? 'Your custom starting lineup is saved for future weeks.'
                      : 'Your lineup starts the highest-projected players and updates each week until you edit it.'}
                  </p>
                  <div className='fantasy-season-roster'>
                    {userRosterIds.map((id) => {
                      const asset = save.assets.find(
                        (entry) => entry.id === id,
                      );
                      if (!asset) return null;
                      const player =
                        asset.kind === 'player'
                          ? save.players.find(
                              (entry) => entry.id === asset.playerId,
                            )
                          : undefined;
                      const onIR = userTeam?.irIds.includes(id) ?? false;
                      const weekPoints =
                        asset.kind === 'player'
                          ? getFantasyPlayerWeeklyPoints(
                              save,
                              asset.playerId,
                              lastPlayedWeek,
                            )
                          : (save.defenseWeekPoints[String(lastPlayedWeek)]?.[
                              asset.teamId
                            ] ?? 0);
                      const isStarter =
                        userTeam !== undefined &&
                        getFantasyTeamStarterIds(save, userTeam).includes(id);
                      return (
                        <div className='fantasy-roster-row' key={id}>
                          <span>
                            {player ? (
                              <button
                                className='fantasy-player-link'
                                type='button'
                                onClick={() => setSelectedPlayerId(player.id)}>
                                <strong>
                                  {player.name}
                                  {rookieBadge(player)}
                                </strong>
                                <small>
                                  {player.position} · {player.teamName}
                                  {onIR ? ' · IR' : ''}
                                </small>
                              </button>
                            ) : (
                              <>
                                <strong>{getFantasyAssetName(save, id)}</strong>
                                <small>Team defense</small>
                              </>
                            )}
                          </span>
                          <b>{points(weekPoints)}</b>
                          <button
                            type='button'
                            className='fantasy-text-button'
                            disabled={onIR}
                            onClick={() => {
                              if (!userTeam) return;
                              const current = getFantasyTeamStarterIds(
                                save,
                                userTeam,
                              );
                              const next = isStarter
                                ? current.filter(
                                    (starterId) => starterId !== id,
                                  )
                                : [...current, id];
                              try {
                                update(
                                  setFantasyTeamStarterIds(
                                    save,
                                    userTeam.id,
                                    next,
                                  ),
                                );
                              } catch (error) {
                                setMessage(
                                  error instanceof Error
                                    ? error.message
                                    : 'Could not update the starting lineup.',
                                );
                              }
                            }}>
                            {isStarter ? 'Bench' : 'Start'}
                          </button>
                          <button
                            type='button'
                            className='fantasy-text-button'
                            onClick={() => {
                              try {
                                update(toggleFantasyIR(save, id));
                              } catch (error) {
                                setMessage(
                                  error instanceof Error
                                    ? error.message
                                    : 'Could not update IR.',
                                );
                              }
                            }}>
                            {onIR ? 'Activate' : 'IR'}
                          </button>
                          <button
                            type='button'
                            className='fantasy-text-button danger'
                            onClick={() => update(dropFantasyAsset(save, id))}>
                            Drop
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {activeSeasonTab === 'team' && (
                <section className='fantasy-mode-card'>
                  <div className='fantasy-panel-heading'>
                    <h2>Waiver wire</h2>
                    <span>Reverse standings priority</span>
                  </div>
                  <p className='fantasy-setup-help'>
                    A successful claim sends your team to the end of the waiver
                    order. Players remain on their real Football teams.
                  </p>
                  <label className='fantasy-field'>
                    <span>Available player or D/ST</span>
                    <select
                      value={waiverAssetId}
                      onChange={(event) =>
                        setWaiverAssetId(event.target.value)
                      }>
                      <option value=''>Select an available asset</option>
                      {availableAssets.map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          {getFantasyAssetName(save, asset.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {userRosterIds.length >=
                    getFantasyRosterSize(save.settings) && (
                    <label className='fantasy-field'>
                      <span>Drop from roster</span>
                      <select
                        value={dropAssetId}
                        onChange={(event) =>
                          setDropAssetId(event.target.value)
                        }>
                        <option value=''>Select a player to drop</option>
                        {userRosterIds.map((id) => (
                          <option key={id} value={id}>
                            {getFantasyAssetName(save, id)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    className='button button-subtle'
                    type='button'
                    onClick={claimWaiver}>
                    Submit waiver claim
                  </button>
                  <div className='fantasy-waiver-order'>
                    {save.waiverOrder.map((teamId, index) => (
                      <span
                        className={teamId === save.userTeamId ? 'user' : ''}
                        key={teamId}>
                        {index + 1}.{' '}
                        {
                          save.fantasyTeams.find((team) => team.id === teamId)
                            ?.name
                        }
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {activeSeasonTab === 'stats' && (
                <section className='fantasy-mode-card'>
                  <div className='fantasy-panel-heading'>
                    <h2>Week {lastPlayedWeek} leaders</h2>
                    <span>Fantasy points</span>
                  </div>
                  {weeklyLeaders.map(({ player, score }, index) => (
                    <div
                      className={
                        userRosterPlayerIds.has(player.id)
                          ? 'fantasy-weekly-leader fantasy-user-player-row'
                          : 'fantasy-weekly-leader'
                      }
                      key={player.id}>
                      <span>{index + 1}</span>
                      <button
                        className='fantasy-player-link'
                        type='button'
                        onClick={() => setSelectedPlayerId(player.id)}>
                        <strong>
                          {player.name}
                          {rookieBadge(player)}
                        </strong>
                      </button>
                      <small>
                        {player.position} · {player.teamName}
                      </small>
                      <b>{points(score)}</b>
                    </div>
                  ))}
                </section>
              )}

              {activeSeasonTab === 'stats' && (
                <section className='fantasy-mode-card fantasy-season-leaderboard-card'>
                  <div className='fantasy-panel-heading'>
                    <h2>Season fantasy points</h2>
                    <div className='fantasy-leaderboard-tools'>
                      <span>{seasonLeaders.length} players</span>
                      <select
                        aria-label='Filter season players by position'
                        value={seasonLeaderPositionFilter}
                        onChange={(event) =>
                          setSeasonLeaderPositionFilter(event.target.value)
                        }>
                        <option value='All'>All positions</option>
                        <option value='QB'>QB</option>
                        <option value='RB'>RB</option>
                        <option value='WR'>WR</option>
                        <option value='TE'>TE</option>
                        <option value='K'>K</option>
                        <option value='D/ST'>D/ST</option>
                      </select>
                    </div>
                  </div>
                  {seasonLeaders.length ? (
                    <div className='fantasy-leaderboard-list'>
                      {seasonLeaders.map((leader, index) => {
                        const player = leader.player;
                        return (
                          <div
                            className={
                              (player && userRosterPlayerIds.has(player.id)) ||
                              (!player && userRosterIds.includes(leader.id))
                                ? 'fantasy-leaderboard-row fantasy-user-player-row'
                                : 'fantasy-leaderboard-row'
                            }
                            key={leader.id}>
                            <span>{index + 1}</span>
                            {player ? (
                              <button
                                className='fantasy-player-link'
                                type='button'
                                onClick={() => setSelectedPlayerId(player.id)}>
                                <strong>
                                  {player.name}
                                  {rookieBadge(player)}
                                </strong>
                              </button>
                            ) : (
                              <strong>{leader.name}</strong>
                            )}
                            <small>
                              {leader.position} · {leader.teamName}
                            </small>
                            <b>{points(leader.score)}</b>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className='fantasy-empty-state'>
                      No players have recorded fantasy points this season.
                    </p>
                  )}
                </section>
              )}

              {activeSeasonTab === 'matchups' &&
                completedMatchups.length > 0 && (
                  <section className='fantasy-mode-card fantasy-results-card'>
                    <div className='fantasy-panel-heading'>
                      <h2>Completed matchups</h2>
                      <span>{completedMatchups.length} games</span>
                    </div>
                    <div className='fantasy-matchup-weeks'>
                      {[...completedMatchupsByWeek.entries()]
                        .sort(
                          ([firstWeek], [secondWeek]) => secondWeek - firstWeek,
                        )
                        .map(([week, matchups]) => (
                          <section className='fantasy-matchup-week' key={week}>
                            <h3>Week {week}</h3>
                            <div className='fantasy-matchup-list fantasy-completed-matchups-list'>
                              {matchups.map((matchup) => (
                                <button
                                  className='fantasy-matchup compact'
                                  key={matchup.id}
                                  onClick={() =>
                                    setSelectedMatchupId(matchup.id)
                                  }
                                  type='button'>
                                  <span className='fantasy-matchup-label'>
                                    {matchup.label}
                                  </span>
                                  <span>
                                    <strong>
                                      {
                                        save.fantasyTeams.find(
                                          (team) =>
                                            team.id === matchup.homeTeamId,
                                        )?.name
                                      }
                                    </strong>
                                    <b>{points(matchup.homePoints ?? 0)}</b>
                                  </span>
                                  <span>
                                    <strong>
                                      {
                                        save.fantasyTeams.find(
                                          (team) =>
                                            team.id === matchup.awayTeamId,
                                        )?.name
                                      }
                                    </strong>
                                    <b>{points(matchup.awayPoints ?? 0)}</b>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </section>
                        ))}
                    </div>
                  </section>
                )}
            </div>
            {message && (
              <p className='fantasy-mode-message' role='status'>
                {message}
              </p>
            )}
          </>
        )}

        {save.phase === 'offseason' && (
          <>
            <section className='fantasy-offseason-card'>
              <span className='section-kicker'>SEASON COMPLETE</span>
              <h1>Fantasy playoffs are complete.</h1>
              <p>
                Run the offseason to age players, add a new rookie class, and
                prepare a fresh fantasy draft for {save.season + 1}.
              </p>
              <button
                className='button button-primary'
                type='button'
                onClick={() => {
                  try {
                    update(simulateFantasyOffseason(save));
                  } catch (error) {
                    setMessage(
                      error instanceof Error
                        ? error.message
                        : 'Could not simulate the offseason.',
                    );
                  }
                }}>
                Simulate offseason & new Football draft
              </button>
              <button
                className='button button-secondary'
                type='button'
                onClick={() => setActiveSeasonTab('history')}>
                View league history
              </button>
              {message && (
                <p className='fantasy-mode-message' role='status'>
                  {message}
                </p>
              )}
            </section>
            {activeSeasonTab === 'history' && (
              <FantasyLeagueHistory seasons={save.seasonHistory} />
            )}
          </>
        )}
      </div>
      {selectedMatchup && (
        <FantasyMatchupDialog
          editable={selectedMatchupEditable}
          matchup={selectedMatchup}
          onClose={() => setSelectedMatchupId(null)}
          onSave={update}
          save={save}
        />
      )}
      {selectedPlayer && (
        <FantasyPlayerCard
          player={selectedPlayer}
          save={save}
          onClose={() => setSelectedPlayerId(null)}
        />
      )}
    </main>
  );
}
