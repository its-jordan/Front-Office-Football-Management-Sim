'use client';

import {
  getActiveInjury,
  injuryRatingLabel,
  type InjuryRating,
  type PlayerInjury,
} from './injury-model';

type InjuryPlayer = {
  id: string;
  name: string;
  position: string;
  number: number;
  overall: number;
  injuryRating?: InjuryRating;
};

type InjuriesViewProps = {
  teamName: string;
  players: InjuryPlayer[];
  injuries: PlayerInjury[];
  season: number;
  week: number;
  lastWeek: number;
  returnDesignationsUsed: number;
  canManage: boolean;
  onViewPlayer: (playerId: string) => void;
  onSetPlayingThrough: (injuryId: string, playingThrough: boolean) => void;
  onPlaceOnInjuredReserve: (injuryId: string) => void;
  onDesignateReturn: (injuryId: string) => void;
  onSetSeasonEnding: (injuryId: string) => void;
  onActivateFromReserve: (injuryId: string) => void;
};

function statusLabel(injury: PlayerInjury) {
  if (injury.status === 'season-ending') return 'Season-ending IR';
  if (injury.status === 'injured-reserve') return 'Injured reserve';
  if (injury.playingThrough) return 'Playing through';
  if (injury.status === 'out') return 'Out';
  return 'Recovered';
}

export default function InjuriesView({
  teamName,
  players,
  injuries,
  season,
  week,
  lastWeek,
  returnDesignationsUsed,
  canManage,
  onViewPlayer,
  onSetPlayingThrough,
  onPlaceOnInjuredReserve,
  onDesignateReturn,
  onSetSeasonEnding,
  onActivateFromReserve,
}: InjuriesViewProps) {
  const activePlayers = players
    .map((player) => ({
      player,
      injury: getActiveInjury(injuries, player.id, season),
    }))
    .filter(
      (
        entry,
      ): entry is {
        player: InjuryPlayer;
        injury: PlayerInjury;
      } => !!entry.injury,
    )
    .sort(
      (first, second) =>
        first.injury.week - second.injury.week ||
        first.player.name.localeCompare(second.player.name),
    );
  const reserveCount = activePlayers.filter(
    ({ injury }) => injury.status === 'injured-reserve',
  ).length;
  const seasonEndingCount = activePlayers.filter(
    ({ injury }) => injury.status === 'season-ending',
  ).length;

  return (
    <div className='injuries-view'>
      <section className='metric-grid compact-metrics'>
        <div className='injury-summary-card'>
          <span>PLAYERS OUT</span>
          <strong>
            {
              activePlayers.filter(
                ({ injury }) =>
                  injury.status === 'out' && !injury.playingThrough,
              ).length
            }
          </strong>
        </div>
        <div className='injury-summary-card'>
          <span>INJURED RESERVE</span>
          <strong>{reserveCount}</strong>
        </div>
        <div className='injury-summary-card'>
          <span>SEASON-ENDING IR</span>
          <strong>{seasonEndingCount}</strong>
        </div>
        <div className='injury-summary-card'>
          <span>RETURN DESIGNATIONS</span>
          <strong>{returnDesignationsUsed} / 8</strong>
        </div>
      </section>

      <section className='panel injuries-panel'>
        <div className='panel-heading'>
          <div>
            <div className='section-kicker'>
              MEDICAL REPORT · WEEK {week}
            </div>
            <h3>{teamName} injuries</h3>
          </div>
          <span className='settings-badge'>
            {activePlayers.length} active case
            {activePlayers.length === 1 ? '' : 's'}
          </span>
        </div>
        {activePlayers.length ? (
          <div className='roster-table-wrap'>
            <table className='data-table injuries-table'>
              <thead>
                <tr>
                  <th>PLAYER</th>
                  <th>INJURY</th>
                  <th>SEVERITY</th>
                  <th>STATUS</th>
                  <th>EST. RETURN</th>
                  <th>RISK</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {activePlayers.map(({ player, injury }) => (
                  <tr key={injury.id}>
                    <td>
                      <button
                        className='injury-player-link'
                        type='button'
                        onClick={() => onViewPlayer(player.id)}>
                        <strong>{player.name}</strong>
                        <span>
                          #{player.number} · {player.position} · {player.overall}{' '}
                          OVR
                        </span>
                      </button>
                    </td>
                    <td>
                      <strong>{injury.type}</strong>
                      <small>{injury.bodyPart}</small>
                    </td>
                    <td className='injury-severity'>
                      {injury.severity.toUpperCase()}
                    </td>
                    <td>
                      <span className={`injury-status injury-status-${injury.status}`}>
                        {statusLabel(injury)}
                      </span>
                    </td>
                    <td>
                      {injury.status === 'season-ending'
                        ? 'Next season'
                        : injury.status === 'injured-reserve' &&
                            !injury.returnDesignation
                          ? 'No return designated'
                          : `Week ${injury.returnWeek}`}
                    </td>
                    <td>{injuryRatingLabel(player.injuryRating)}</td>
                    <td>
                      <div className='injury-actions'>
                        {canManage &&
                          injury.status === 'out' &&
                          (injury.severity === 'minor' ||
                            injury.severity === 'moderate') && (
                            <button
                              className='button button-subtle'
                              type='button'
                              onClick={() =>
                                onSetPlayingThrough(
                                  injury.id,
                                  !injury.playingThrough,
                                )
                              }>
                              {injury.playingThrough
                                ? 'Sit out'
                                : 'Play through'}
                            </button>
                          )}
                        {canManage &&
                          injury.status === 'out' &&
                          injury.weeksOut >= 4 && (
                            <button
                              className='button button-subtle'
                              type='button'
                              onClick={() =>
                                onPlaceOnInjuredReserve(injury.id)
                              }>
                              Place on IR
                            </button>
                          )}
                        {canManage &&
                          injury.status === 'injured-reserve' &&
                          !injury.returnDesignation &&
                          injury.returnWeek <= lastWeek && (
                            <button
                              className='button button-subtle'
                              type='button'
                              disabled={returnDesignationsUsed >= 8}
                              onClick={() => onDesignateReturn(injury.id)}>
                              Designate return
                            </button>
                          )}
                        {canManage &&
                          injury.status === 'injured-reserve' &&
                          injury.returnDesignation &&
                          week >= injury.returnWeek && (
                            <button
                              className='button button-primary'
                              type='button'
                              onClick={() =>
                                onActivateFromReserve(injury.id)
                              }>
                              Activate
                            </button>
                          )}
                        {canManage &&
                          (injury.status === 'out' ||
                            injury.status === 'injured-reserve') && (
                            <button
                              className='text-button injury-season-ending'
                              type='button'
                              onClick={() => onSetSeasonEnding(injury.id)}>
                              Season-ending IR
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className='profile-empty injuries-empty'>
            No active injuries. Player injury histories remain available in
            their cards.
          </p>
        )}
      </section>
    </div>
  );
}
