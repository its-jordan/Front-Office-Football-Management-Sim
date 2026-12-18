'use client';

import { Fragment, useMemo, useState } from 'react';
import {
  calculateStandingsClinchStatuses,
  calculateStandings,
  formatStandingsRecord,
  orderStandings,
  type AdvancedStanding,
  type StandingsClinchStatus,
  type StandingsGameResult,
  type StandingsTeam,
} from './standings-model';
import type { ScheduledGame } from './schedule-model';

type StandingsGrouping = 'league' | 'conference' | 'division';

type StandingsViewProps = {
  teams: StandingsTeam[];
  results: StandingsGameResult[];
  schedule: ScheduledGame[];
  season: number;
  selectedTeamId: string;
  playoffTeams: number;
};

function percentage(value: number) {
  return value.toFixed(3).replace(/^0/, '');
}

function clinchDescription(status: StandingsClinchStatus) {
  switch (status) {
    case 'Z':
      return 'Clinched the conference first seed';
    case 'Y':
      return 'Clinched the division';
    case 'X':
      return 'Clinched a playoff spot';
    case 'e':
      return 'Eliminated from playoff contention';
  }
}

function StandingsTable({
  rows,
  selectedTeamId,
  clinchStatuses,
  playoffCutoff,
  conferenceName,
  otherConferenceName,
}: {
  rows: AdvancedStanding[];
  selectedTeamId: string;
  clinchStatuses: Map<string, StandingsClinchStatus>;
  playoffCutoff?: number;
  conferenceName?: string;
  otherConferenceName?: string;
}) {
  return (
    <div className='roster-table-wrap advanced-standings-wrap'>
      <table className='data-table advanced-standings-table'>
        <thead>
          <tr>
            <th>POS</th>
            <th>TEAM</th>
            <th>W-L-T</th>
            <th>PCT</th>
            <th>STK</th>
            <th>HOME</th>
            <th>AWAY</th>
            <th>DIV</th>
            <th>
              {conferenceName
                ? `VS ${conferenceName.toUpperCase()}`
                : 'VS CONFERENCE'}
            </th>
            <th>
              {otherConferenceName
                ? `VS ${otherConferenceName.toUpperCase()}`
                : 'VS OTHER CONF.'}
            </th>
            <th>DAY</th>
            <th>PRIME</th>
            <th>PF</th>
            <th>PA</th>
            <th>NET</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const clinchStatus = clinchStatuses.get(row.team.id);
            return (
              <Fragment key={row.team.id}>
                <tr
                  className={
                    row.team.id === selectedTeamId
                      ? 'advanced-standing-user'
                      : ''
                  }>
                  <td>
                    <span
                      className={`rank-number ${
                        index === 0 ? 'rank-first' : ''
                      }`}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </td>
                  <td>
                    <span className='advanced-standing-team'>
                      <span
                        className={`mini-team-mark${row.team.logoDataUrl ? ' has-team-logo' : ''}`}
                        style={{
                          color: row.team.logoDataUrl ? undefined : '#F3F4F6',
                          ...(row.team.logoDataUrl
                            ? {
                                backgroundImage: `url("${row.team.logoDataUrl}")`,
                              }
                            : {}),
                        }}
                        aria-hidden='true'>
                        {row.team.logoDataUrl
                          ? null
                          : row.team.shortName ?? row.team.id.toUpperCase()}
                      </span>
                      <strong>{row.team.name}</strong>
                      {clinchStatus && (
                        <sup
                          className={`standings-clinch-mark standings-clinch-${clinchStatus.toLowerCase()}`}
                          title={clinchDescription(clinchStatus)}
                          aria-label={clinchDescription(clinchStatus)}>
                          {clinchStatus}
                        </sup>
                      )}
                      {row.team.id === selectedTeamId && (
                        <em className='you-tag'>YOU</em>
                      )}
                    </span>
                  </td>
                  <td>{formatStandingsRecord(row.record)}</td>
                  <td>{percentage(row.winPercentage)}</td>
                  <td>{row.streak}</td>
                  <td>{formatStandingsRecord(row.home)}</td>
                  <td>{formatStandingsRecord(row.away)}</td>
                  <td>{formatStandingsRecord(row.division)}</td>
                  <td>{formatStandingsRecord(row.conference)}</td>
                  <td>{formatStandingsRecord(row.otherConference)}</td>
                  <td>{formatStandingsRecord(row.day)}</td>
                  <td>{formatStandingsRecord(row.primetime)}</td>
                  <td>{row.pointsFor}</td>
                  <td>{row.pointsAgainst}</td>
                  <td
                    className={`standings-net-points ${
                      row.pointsFor > row.pointsAgainst
                        ? 'standings-net-positive'
                        : row.pointsFor < row.pointsAgainst
                          ? 'standings-net-negative'
                          : ''
                    }`}>
                    {row.pointsFor > row.pointsAgainst
                      ? `+${row.pointsFor - row.pointsAgainst}`
                      : row.pointsFor - row.pointsAgainst}
                  </td>
                </tr>
                {playoffCutoff === index + 1 && index < rows.length - 1 && (
                  <tr className='standings-playoff-cutoff'>
                    <td
                      colSpan={15}
                      aria-label='Playoff qualification cutoff'
                    />
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function StandingsView({
  teams,
  results,
  schedule,
  season,
  selectedTeamId,
  playoffTeams,
}: StandingsViewProps) {
  const [grouping, setGrouping] = useState<StandingsGrouping>('league');
  const standings = useMemo(
    () => calculateStandings(teams, results, schedule, season),
    [teams, results, schedule, season],
  );
  const clinchStatuses = useMemo(
    () =>
      calculateStandingsClinchStatuses(
        teams,
        standings,
        results,
        schedule,
        season,
        playoffTeams,
      ),
    [teams, standings, results, schedule, season, playoffTeams],
  );
  const conferenceNames = [...new Set(teams.map((team) => team.conference))];
  const playoffSpotsPerConference = Math.ceil(
    playoffTeams / Math.max(1, conferenceNames.length),
  );
  const groups = useMemo<
    {
      id: string;
      title: string;
      subtitle?: string;
      conferenceName?: string;
      rows: AdvancedStanding[];
    }[]
  >(() => {
    if (grouping === 'league') {
      return [{ id: 'league', title: 'League standings', rows: standings }];
    }

    if (grouping === 'conference') {
      return [...new Set(standings.map((row) => row.team.conference))]
        .sort((first, second) => first.localeCompare(second))
        .map((conference) => ({
          id: `conference-${conference}`,
          title: `${conference} Conference`,
          conferenceName: conference,
          rows: orderStandings(
            standings.filter((row) => row.team.conference === conference),
            results,
            'conference',
            season,
          ),
        }));
    }

    const divisions = new Map<string, AdvancedStanding[]>();
    for (const row of standings) {
      const key = `${row.team.conference}\u0000${row.team.division}`;
      divisions.set(key, [...(divisions.get(key) ?? []), row]);
    }
    return [...divisions.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([key, rows]) => {
        const [conference, division] = key.split('\u0000');
        return {
          id: `division-${key}`,
          title: division,
          subtitle: `${conference} Conference`,
          conferenceName: conference,
          rows: orderStandings(rows, results, 'division', season),
        };
      });
  }, [grouping, results, season, standings]);

  return (
    <section className='standings-view'>
      <div className='panel standings-view-heading'>
        <div>
          <div className='section-kicker'>LEAGUE RACE · {season}</div>
          <h2>Advanced standings</h2>
          <p>
            Current-season records and scoring, with splits for venue,
            divisional, conference, and game-time performance.
          </p>
        </div>
        <label className='standings-group-control'>
          <span>Group standings</span>
          <select
            aria-label='Standings grouping'
            value={grouping}
            onChange={(event) =>
              setGrouping(event.target.value as StandingsGrouping)
            }>
            <option value='league'>Full league</option>
            <option value='conference'>By conference</option>
            <option value='division'>By division</option>
          </select>
        </label>
      </div>

      <div className={`standings-groups standings-grouping-${grouping}`}>
        {groups.map((group) => (
          <section className='panel standings-group-panel' key={group.id}>
            <div className='panel-heading'>
              <div>
                <div className='section-kicker'>
                  {group.subtitle ?? `${group.rows.length} franchises`}
                </div>
                <h3>{group.title}</h3>
              </div>
              {grouping === 'league' && (
                <span className='muted-copy'>Sorted by win percentage</span>
              )}
            </div>
            <StandingsTable
              rows={group.rows}
              selectedTeamId={selectedTeamId}
              clinchStatuses={clinchStatuses}
              conferenceName={group.conferenceName}
              otherConferenceName={
                conferenceNames.length === 2 && group.conferenceName
                  ? conferenceNames.find(
                      (conference) => conference !== group.conferenceName,
                    )
                  : undefined
              }
              playoffCutoff={
                grouping === 'conference'
                  ? Math.min(playoffSpotsPerConference, group.rows.length)
                  : undefined
              }
            />
          </section>
        ))}
        {!groups.length && (
          <div className='panel standings-empty'>
            No teams are available in this league.
          </div>
        )}
      </div>

      <p className='standings-footnote'>
        W-L-T splits are based on completed regular-season games. Primetime
        records include every featured game.
      </p>
    </section>
  );
}
