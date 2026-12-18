import { createSeededRandom } from './schedule-model';

type Random = () => number;

export type SimulationPlayer = {
  overall: number;
  position: string;
  depthRole?: string;
  participationShare?: number;
};

export type SimulationTeam = {
  id: string;
  roster: SimulationPlayer[];
  wins: number;
  losses: number;
  ties: number;
  preseason?: boolean;
};

export type SimulatedGameScore = {
  homeScore: number;
  awayScore: number;
  overtime: boolean;
  homeQuarterScores: number[];
  awayQuarterScores: number[];
};

function seedForGame(
  homeTeamId: string,
  awayTeamId: string,
  season: number,
  week: number,
) {
  const seed = `${season}:${week}:${homeTeamId}:${awayTeamId}`;
  let hash = 2166136261;
  for (const character of seed) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}

const OFFENSE_POSITIONS = new Set([
  'QB', 'RB', 'FB', 'WR', 'TE', 'T', 'OT', 'G', 'OG', 'C',
]);
const DEFENSE_POSITIONS = new Set(['DE', 'DT', 'NT', 'LB', 'CB', 'S']);
const SPECIAL_TEAMS_POSITIONS = new Set(['K', 'P']);

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

function averageOverall(
  roster: SimulationPlayer[],
  positions: Set<string>,
  fallbackCount: number,
  fallback: number,
  useParticipationShares = false,
) {
  const players = roster.filter((player) => positions.has(player.position));
  if (!players.length) return fallback;
  if (useParticipationShares) {
    const totalShare = players.reduce(
      (total, player) => total + Math.max(0, player.participationShare ?? 0),
      0,
    );
    return totalShare
      ? players.reduce(
          (total, player) =>
            total +
            player.overall * Math.max(0, player.participationShare ?? 0),
          0,
        ) / totalShare
      : fallback;
  }
  const starters = players.filter((player) => player.depthRole === 'starter');
  const selected = starters.length
    ? starters
    : [...players]
        .sort((first, second) => second.overall - first.overall)
        .slice(0, fallbackCount);
  return selected.reduce((total, player) => total + player.overall, 0) /
    selected.length;
}

function teamProfile(team: SimulationTeam) {
  const ratings = calculateTeamRatings(team.roster, team.preseason);
  const gamesPlayed = team.wins + team.losses + team.ties;
  const winPercentage = gamesPlayed
    ? (team.wins + team.ties * 0.5) / gamesPlayed
    : 0.5;
  return {
    ...ratings,
    form: clamp((winPercentage - 0.5) * 5, -2.5, 2.5),
  };
}

export function calculateTeamRatings(
  roster: SimulationPlayer[],
  useParticipationShares = false,
) {
  const rosterOverall = roster.length
    ? roster.reduce((total, player) => total + player.overall, 0) /
      roster.length
    : 75;
  const offense = averageOverall(
    roster,
    OFFENSE_POSITIONS,
    12,
    rosterOverall,
    useParticipationShares,
  );
  const defense = averageOverall(
    roster,
    DEFENSE_POSITIONS,
    11,
    rosterOverall,
    useParticipationShares,
  );
  const specialTeams = averageOverall(
    roster,
    SPECIAL_TEAMS_POSITIONS,
    2,
    rosterOverall,
    useParticipationShares,
  );
  return {
    overall: offense * 0.4 + defense * 0.4 + specialTeams * 0.2,
    offense,
    defense,
    specialTeams,
  };
}

function simulateRegulationScore(
  random: Random,
  scoringEdge: number,
  gameDurationMultiplier: number,
) {
  const quarterScores = [0, 0, 0, 0];
  const possessions = Math.max(
    1,
    Math.round((10 + Math.floor(random() * 4)) * gameDurationMultiplier),
  );
  const efficiency = clamp(scoringEdge / 18, -1.8, 1.8);
  const touchdownChance = clamp(0.24 + efficiency * 0.06, 0.08, 0.38);
  const fieldGoalChance = clamp(0.16 - efficiency * 0.01, 0.08, 0.22);
  for (let possession = 0; possession < possessions; possession += 1) {
    const outcome = random();
    const quarter = Math.min(3, Math.floor((possession / possessions) * 4));
    if (outcome < touchdownChance) quarterScores[quarter] += 7;
    else if (outcome < touchdownChance + fieldGoalChance)
      quarterScores[quarter] += 3;
  }
  return quarterScores;
}

export function resolveOvertime(
  homeScore: number,
  awayScore: number,
  random: Random,
  homeQuarterScores = [homeScore, 0, 0, 0],
  awayQuarterScores = [awayScore, 0, 0, 0],
): SimulatedGameScore {
  if (homeScore !== awayScore) {
    return {
      homeScore,
      awayScore,
      overtime: false,
      homeQuarterScores,
      awayQuarterScores,
    };
  }

  const possessionCounts = [0, 0];
  const scores = [homeScore, awayScore];
  const quarterScores = [
    [...homeQuarterScores, 0],
    [...awayQuarterScores, 0],
  ];
  let elapsedMinutes = 0;
  let possession = Math.floor(random() * 2);

  while (true) {
    const bothTeamsHadPossession =
      possessionCounts[0] > 0 && possessionCounts[1] > 0;
    if (bothTeamsHadPossession && elapsedMinutes >= 10) {
      return {
        homeScore: scores[0],
        awayScore: scores[1],
        overtime: true,
        homeQuarterScores: quarterScores[0],
        awayQuarterScores: quarterScores[1],
      };
    }

    elapsedMinutes += 0.5 + random() * 2.5;
    const outcome = random();
    if (outcome < 0.24) {
      scores[possession] += 7;
      quarterScores[possession][4] += 7;
    } else if (outcome < 0.4) {
      scores[possession] += 3;
      quarterScores[possession][4] += 3;
    }
    possessionCounts[possession] += 1;

    const bothHadPossession =
      possessionCounts[0] > 0 && possessionCounts[1] > 0;
    if (bothHadPossession && scores[0] !== scores[1]) {
      return {
        homeScore: scores[0],
        awayScore: scores[1],
        overtime: true,
        homeQuarterScores: quarterScores[0],
        awayQuarterScores: quarterScores[1],
      };
    }
    if (bothHadPossession && elapsedMinutes >= 10) {
      return {
        homeScore: scores[0],
        awayScore: scores[1],
        overtime: true,
        homeQuarterScores: quarterScores[0],
        awayQuarterScores: quarterScores[1],
      };
    }
    possession = 1 - possession;
  }
}

export function simulateGameScore(
  homeTeam: SimulationTeam,
  awayTeam: SimulationTeam,
  season: number,
  week: number,
  gameDurationMultiplier = 1,
): SimulatedGameScore {
  const random = createSeededRandom(
    seedForGame(homeTeam.id, awayTeam.id, season, week),
  );
  const home = teamProfile(homeTeam);
  const away = teamProfile(awayTeam);
  const homeLuck = (random() + random() - 1) * 12;
  const awayLuck = (random() + random() - 1) * 12;
  const durationMultiplier = clamp(gameDurationMultiplier, 1 / 6, 2);
  const homeQuarterScores = simulateRegulationScore(
    random,
    home.offense -
      away.defense +
      (home.specialTeams - away.specialTeams) * 0.1 +
      2.5 +
      home.form +
      homeLuck,
    durationMultiplier,
  );
  const awayQuarterScores = simulateRegulationScore(
    random,
    away.offense -
      home.defense +
      (away.specialTeams - home.specialTeams) * 0.1 +
      away.form +
      awayLuck,
    durationMultiplier,
  );
  return resolveOvertime(
    homeQuarterScores.reduce((total, score) => total + score, 0),
    awayQuarterScores.reduce((total, score) => total + score, 0),
    random,
    homeQuarterScores,
    awayQuarterScores,
  );
}
