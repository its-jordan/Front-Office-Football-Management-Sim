import type { ScheduledGame } from './schedule-model';
import type { StatTeam } from './stats-model';

export type StandingsGameResult = {
  week: number;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  season?: number;
  phase?: 'regular' | 'playoffs';
};

export type StandingsTeam = StatTeam & {
  colors?: { primary: string; secondary: string };
  shortName?: string;
  logoDataUrl?: string;
};

export type StandingsRecord = {
  wins: number;
  losses: number;
  ties: number;
  games: number;
};

export type AdvancedStanding = {
  team: StandingsTeam;
  record: StandingsRecord;
  winPercentage: number;
  streak: string;
  home: StandingsRecord;
  away: StandingsRecord;
  division: StandingsRecord;
  conference: StandingsRecord;
  otherConference: StandingsRecord;
  day: StandingsRecord;
  night: StandingsRecord;
  primetime: StandingsRecord;
  pointsFor: number;
  pointsAgainst: number;
};

export type StandingsClinchStatus = 'Z' | 'Y' | 'X' | 'e';

function emptyRecord(): StandingsRecord {
  return { wins: 0, losses: 0, ties: 0, games: 0 };
}

function addResult(record: StandingsRecord, outcome: 'W' | 'L' | 'T') {
  record.games += 1;
  if (outcome === 'W') record.wins += 1;
  else if (outcome === 'L') record.losses += 1;
  else record.ties += 1;
}

function outcomeForTeam(
  result: StandingsGameResult,
  teamId: string,
): 'W' | 'L' | 'T' {
  if (result.homeScore === result.awayScore) return 'T';
  const teamWon =
    result.homeTeamId === teamId
      ? result.homeScore > result.awayScore
      : result.awayScore > result.homeScore;
  return teamWon ? 'W' : 'L';
}

function winPercentage(record: StandingsRecord) {
  return record.games
    ? (record.wins + record.ties * 0.5) / record.games
    : 0;
}

function gameKey(week: number, homeTeamId: string, awayTeamId: string) {
  return `${week}:${homeTeamId}:${awayTeamId}`;
}

function isNightGame(game?: ScheduledGame) {
  return [
    'Thursday Night',
    'Sunday Night',
    'Monday Night',
    'Thanksgiving Eve',
  ].includes(game?.primetimeType ?? '');
}

export function calculateStandings(
  teams: StandingsTeam[],
  results: StandingsGameResult[],
  schedule: ScheduledGame[],
  season: number,
): AdvancedStanding[] {
  const currentResults = results
    .filter(
      (result) =>
        (result.season ?? season) === season &&
        (result.phase ?? 'regular') === 'regular',
    )
    .sort((first, second) => first.week - second.week);
  const teamsById = new Map(teams.map((team) => [team.id, team]));
  const gamesByKey = new Map(
    schedule.map((game) => [
      gameKey(game.week, game.homeTeamId, game.awayTeamId),
      game,
    ]),
  );
  const teamGames = new Map<string, StandingsGameResult[]>();
  const stats = new Map<
    string,
    Omit<AdvancedStanding, 'team' | 'record' | 'winPercentage' | 'streak'>
  >();

  for (const team of teams) {
    stats.set(team.id, {
      home: emptyRecord(),
      away: emptyRecord(),
      division: emptyRecord(),
      conference: emptyRecord(),
      otherConference: emptyRecord(),
      day: emptyRecord(),
      night: emptyRecord(),
      primetime: emptyRecord(),
      pointsFor: 0,
      pointsAgainst: 0,
    });
  }

  for (const result of currentResults) {
    const home = teamsById.get(result.homeTeamId);
    const away = teamsById.get(result.awayTeamId);
    const homeStats = stats.get(result.homeTeamId);
    const awayStats = stats.get(result.awayTeamId);
    if (!home || !away || !homeStats || !awayStats) continue;

    teamGames.set(home.id, [...(teamGames.get(home.id) ?? []), result]);
    teamGames.set(away.id, [...(teamGames.get(away.id) ?? []), result]);
    const homeOutcome = outcomeForTeam(result, home.id);
    const awayOutcome = outcomeForTeam(result, away.id);
    addResult(homeStats.home, homeOutcome);
    addResult(awayStats.away, awayOutcome);

    if (home.conference === away.conference) {
      addResult(homeStats.conference, homeOutcome);
      addResult(awayStats.conference, awayOutcome);
      if (home.division === away.division) {
        addResult(homeStats.division, homeOutcome);
        addResult(awayStats.division, awayOutcome);
      }
    } else {
      addResult(homeStats.otherConference, homeOutcome);
      addResult(awayStats.otherConference, awayOutcome);
    }

    const scheduledGame = gamesByKey.get(
      gameKey(result.week, result.homeTeamId, result.awayTeamId),
    );
    const nightGame = isNightGame(scheduledGame);
    addResult(
      homeStats[nightGame ? 'night' : 'day'],
      homeOutcome,
    );
    addResult(
      awayStats[nightGame ? 'night' : 'day'],
      awayOutcome,
    );
    if (scheduledGame?.primetimeType) {
      addResult(homeStats.primetime, homeOutcome);
      addResult(awayStats.primetime, awayOutcome);
    }
    homeStats.pointsFor += result.homeScore;
    homeStats.pointsAgainst += result.awayScore;
    awayStats.pointsFor += result.awayScore;
    awayStats.pointsAgainst += result.homeScore;
  }

  return teams
    .map((team) => {
      const teamResults = teamGames.get(team.id) ?? [];
      const record = teamResults.length
        ? teamResults.reduce((total, result) => {
            addResult(total, outcomeForTeam(result, team.id));
            return total;
          }, emptyRecord())
        : {
            wins: team.wins,
            losses: team.losses,
            ties: team.ties,
            games: team.wins + team.losses + team.ties,
          };
      let streak = '—';
      if (teamResults.length) {
        const latestFirst = [...teamResults].reverse();
        const currentOutcome = outcomeForTeam(latestFirst[0], team.id);
        let length = 0;
        for (const result of latestFirst) {
          if (outcomeForTeam(result, team.id) !== currentOutcome) break;
          length += 1;
        }
        streak = `${currentOutcome}${length}`;
      }
      const teamStats = stats.get(team.id)!;
      return {
        team,
        record,
        winPercentage: winPercentage(record),
        streak,
        ...teamStats,
      };
    })
    .sort(
      (first, second) =>
        second.winPercentage - first.winPercentage ||
        second.record.wins - first.record.wins ||
        second.pointsFor -
          second.pointsAgainst -
          (first.pointsFor - first.pointsAgainst) ||
        first.team.name.localeCompare(second.team.name),
    );
}

type StandingsTiebreakScope = 'conference' | 'division';

function headToHeadPercentage(
  first: AdvancedStanding,
  second: AdvancedStanding,
  results: StandingsGameResult[],
) {
  const games = results.filter(
    (result) =>
      (result.homeTeamId === first.team.id &&
        result.awayTeamId === second.team.id) ||
      (result.homeTeamId === second.team.id &&
        result.awayTeamId === first.team.id),
  );
  if (!games.length) return null;

  const points = games.reduce((total, result) => {
    if (result.homeScore === result.awayScore) return total + 0.5;
    const firstTeamWon = result.homeTeamId === first.team.id
      ? result.homeScore > result.awayScore
      : result.awayScore > result.homeScore;
    return total + Number(firstTeamWon);
  }, 0);
  return points / games.length;
}

function compareByTiebreakers(
  first: AdvancedStanding,
  second: AdvancedStanding,
  results: StandingsGameResult[],
  scope: StandingsTiebreakScope,
) {
  const firstHeadToHead = headToHeadPercentage(first, second, results);
  const secondHeadToHead = firstHeadToHead === null
    ? null
    : 1 - firstHeadToHead;
  const headToHeadDifference =
    (secondHeadToHead ?? 0) - (firstHeadToHead ?? 0);
  if (firstHeadToHead !== null && headToHeadDifference) {
    return headToHeadDifference;
  }

  const firstPrimaryRecord =
    scope === 'division' ? first.division : first.conference;
  const secondPrimaryRecord =
    scope === 'division' ? second.division : second.conference;
  const primaryRecordDifference =
    winPercentage(secondPrimaryRecord) - winPercentage(firstPrimaryRecord);
  if (primaryRecordDifference) return primaryRecordDifference;

  const otherConferenceDifference =
    winPercentage(second.otherConference) -
    winPercentage(first.otherConference);
  if (otherConferenceDifference) return otherConferenceDifference;
  return (
    second.pointsFor - first.pointsFor ||
    first.pointsAgainst - second.pointsAgainst ||
    first.team.name.localeCompare(second.team.name)
  );
}

export function orderStandings(
  rows: AdvancedStanding[],
  results: StandingsGameResult[],
  scope: StandingsTiebreakScope,
  season: number,
) {
  const currentResults = results.filter(
    (result) =>
      (result.season ?? season) === season &&
      (result.phase ?? 'regular') === 'regular',
  );
  const sortedByRecord = (
    entries: AdvancedStanding[],
    tiebreakScope = scope,
  ) =>
    [...entries].sort(
      (first, second) =>
        second.winPercentage - first.winPercentage ||
        compareByTiebreakers(
          first,
          second,
          currentResults,
          tiebreakScope,
        ),
    );

  if (scope === 'division') return sortedByRecord(rows);

  const divisionGroups = new Map<string, AdvancedStanding[]>();
  for (const row of rows) {
    const divisionKey = row.team.division;
    divisionGroups.set(divisionKey, [
      ...(divisionGroups.get(divisionKey) ?? []),
      row,
    ]);
  }
  const divisionLeaders = [...divisionGroups.values()]
    .map((divisionRows) => sortedByRecord(divisionRows, 'division')[0])
    .filter((leader): leader is AdvancedStanding => Boolean(leader));
  const leaderIds = new Set(divisionLeaders.map((leader) => leader.team.id));
  return [
    ...sortedByRecord(divisionLeaders),
    ...sortedByRecord(rows.filter((row) => !leaderIds.has(row.team.id))),
  ];
}

export function calculateStandingsClinchStatuses(
  teams: StandingsTeam[],
  rows: AdvancedStanding[],
  results: StandingsGameResult[],
  schedule: ScheduledGame[],
  season: number,
  playoffTeams: number,
) {
  const currentResults = results.filter(
    (result) =>
      (result.season ?? season) === season &&
      (result.phase ?? 'regular') === 'regular',
  );
  const playedGames = new Set(
    currentResults.map((result) =>
      gameKey(result.week, result.homeTeamId, result.awayTeamId),
    ),
  );
  const records = new Map(
    teams.map((team) => [team.id, emptyRecord()]),
  );
  for (const result of currentResults) {
    const home = records.get(result.homeTeamId);
    const away = records.get(result.awayTeamId);
    if (!home || !away) continue;
    addResult(home, outcomeForTeam(result, result.homeTeamId));
    addResult(away, outcomeForTeam(result, result.awayTeamId));
  }

  const remainingGames = new Map(teams.map((team) => [team.id, 0]));
  for (const game of schedule) {
    if (playedGames.has(gameKey(game.week, game.homeTeamId, game.awayTeamId))) {
      continue;
    }
    remainingGames.set(
      game.homeTeamId,
      (remainingGames.get(game.homeTeamId) ?? 0) + 1,
    );
    remainingGames.set(
      game.awayTeamId,
      (remainingGames.get(game.awayTeamId) ?? 0) + 1,
    );
  }

  const bounds = new Map(
    teams.map((team) => {
      const record = records.get(team.id)!;
      const remaining = remainingGames.get(team.id) ?? 0;
      const totalGames = record.games + remaining;
      const currentPoints = record.wins + record.ties * 0.5;
      return [
        team.id,
        totalGames
          ? {
              minimum: currentPoints / totalGames,
              maximum: (currentPoints + remaining) / totalGames,
            }
          : { minimum: 0, maximum: 0 },
      ] as const;
    }),
  );

  const conferenceNames = [...new Set(teams.map((team) => team.conference))];
  const playoffSpotsPerConference = Math.ceil(
    playoffTeams / Math.max(1, conferenceNames.length),
  );
  const seasonComplete = schedule.length > 0 &&
    [...remainingGames.values()].every((remaining) => remaining === 0);
  const statuses = new Map<string, StandingsClinchStatus>();
  const rowsByConference = new Map<string, AdvancedStanding[]>();
  for (const row of rows) {
    rowsByConference.set(row.team.conference, [
      ...(rowsByConference.get(row.team.conference) ?? []),
      row,
    ]);
  }

  for (const conferenceRows of rowsByConference.values()) {
    const playoffSpots = Math.min(
      conferenceRows.length,
      playoffSpotsPerConference,
    );
    const orderedConference = orderStandings(
      conferenceRows,
      currentResults,
      'conference',
      season,
    );
    const divisionWinners = new Set<string>();
    const rowsByDivision = new Map<string, AdvancedStanding[]>();
    for (const row of conferenceRows) {
      rowsByDivision.set(row.team.division, [
        ...(rowsByDivision.get(row.team.division) ?? []),
        row,
      ]);
    }
    for (const divisionRows of rowsByDivision.values()) {
      const winner = orderStandings(
        divisionRows,
        currentResults,
        'division',
        season,
      )[0];
      if (winner) divisionWinners.add(winner.team.id);
    }

    if (seasonComplete) {
      orderedConference.forEach((row, index) => {
        if (index === 0) statuses.set(row.team.id, 'Z');
        else if (divisionWinners.has(row.team.id)) {
          statuses.set(row.team.id, 'Y');
        } else if (index < playoffSpots) {
          statuses.set(row.team.id, 'X');
        } else {
          statuses.set(row.team.id, 'e');
        }
      });
      continue;
    }

    const divisionByTeam = new Map(
      conferenceRows.map((row) => [row.team.id, row.team.division]),
    );
    for (const row of conferenceRows) {
      const teamBounds = bounds.get(row.team.id)!;
      const otherConferenceRows = conferenceRows.filter(
        (candidate) => candidate.team.id !== row.team.id,
      );
      const guaranteedAhead = otherConferenceRows.filter(
        (candidate) =>
          bounds.get(candidate.team.id)!.minimum > teamBounds.maximum,
      ).length;
      if (guaranteedAhead >= playoffSpots) {
        statuses.set(row.team.id, 'e');
        continue;
      }

      const couldFinishAhead = otherConferenceRows.filter(
        (candidate) =>
          bounds.get(candidate.team.id)!.maximum >= teamBounds.minimum,
      );
      if (couldFinishAhead.length === 0) {
        statuses.set(row.team.id, 'Z');
        continue;
      }

      const divisionOpponents = otherConferenceRows.filter(
        (candidate) =>
          divisionByTeam.get(candidate.team.id) === row.team.division,
      );
      if (
        divisionOpponents.every(
          (opponent) =>
            bounds.get(opponent.team.id)!.maximum < teamBounds.minimum,
        )
      ) {
        statuses.set(row.team.id, 'Y');
        continue;
      }

      if (couldFinishAhead.length < playoffSpots) {
        statuses.set(row.team.id, 'X');
      }
    }
  }

  return statuses;
}

export function formatStandingsRecord(record: StandingsRecord) {
  return record.games
    ? `${record.wins}-${record.losses}-${record.ties}`
    : '—';
}
