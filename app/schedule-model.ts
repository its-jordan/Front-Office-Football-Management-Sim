export type ScheduleTeam = {
  id: string;
  name: string;
  conference: string;
  division: string;
  wins: number;
  losses: number;
  ties: number;
  previousFinishPosition?: number;
};

export type ScheduleSettings = {
  regularSeasonGames: number;
  seasonLength: number;
  startWeek: number;
  preseasonWeeks: number;
  hallOfFameGame: boolean;
  byeStartWeek: number;
  byeEndWeek: number;
  maxByesPerWeek: number;
  maxPrimetimeGamesPerTeam: number;
  gameDays: string[];
  detroitDallasThanksgivingHosts: boolean;
  otherConferenceOpponents: number;
  divisionGamesEnabled: boolean;
  divisionMeetings: number;
  conferenceRotationEnabled: boolean;
  interConferenceRotationEnabled: boolean;
  conferencePlacementEnabled: boolean;
  interConferencePlacementEnabled: boolean;
};

export const DEFAULT_SCHEDULE_SETTINGS: ScheduleSettings = {
  regularSeasonGames: 17,
  seasonLength: 18,
  startWeek: 1,
  preseasonWeeks: 3,
  hallOfFameGame: true,
  byeStartWeek: 6,
  byeEndWeek: 12,
  maxByesPerWeek: 6,
  maxPrimetimeGamesPerTeam: 4,
  gameDays: ["Sunday"],
  detroitDallasThanksgivingHosts: true,
  otherConferenceOpponents: 5,
  divisionGamesEnabled: true,
  divisionMeetings: 2,
  conferenceRotationEnabled: true,
  interConferenceRotationEnabled: true,
  conferencePlacementEnabled: true,
  interConferencePlacementEnabled: true,
};

export type ScheduledGame = {
  id: string;
  week: number;
  homeTeamId: string;
  awayTeamId: string;
  gameDay: string;
  internationalLocation?: string;
  primetimeType?: PrimetimeType;
};

export type PrimetimeType =
  | "Thursday Night"
  | "Sunday Night"
  | "Monday Night"
  | "Thanksgiving"
  | "Thanksgiving Eve"
  | "Black Friday"
  | "Christmas";

export type GeneratedSchedule = {
  games: ScheduledGame[];
  teamByeWeeks: Record<string, number[]>;
};

type Division = {
  conference: string;
  name: string;
  teams: ScheduleTeam[];
};

type Pair = {
  first: ScheduleTeam;
  second: ScheduleTeam;
  games: number;
};

const LATE_SEASON_ONLY_GAME_DAYS = new Set(["Wednesday", "Friday", "Saturday"]);

function getThanksgivingWeek(settings: ScheduleSettings) {
  return settings.startWeek +
    Math.floor(Math.max(0, settings.seasonLength - 1) * 0.64);
}

function shuffle<T>(values: T[], random: () => number): T[] {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function divisionKey(division: Division) {
  return `${division.conference}\u0000${division.name}`;
}

function pairKey(firstId: string, secondId: string) {
  return [firstId, secondId].sort().join("\u0000");
}

function primetimeMarketWeight(team: ScheduleTeam) {
  const majorMarkets = new Set([
    "nyg", "nyj", "chi", "lar", "lac", "dal", "gb", "sf", "ne", "phi",
    "mia", "was", "bal", "sea",
  ]);
  return majorMarkets.has(team.id) ? 0.65 : 0;
}

export function assignPrimetimeGames(
  games: ScheduledGame[],
  teams: ScheduleTeam[],
  settings: ScheduleSettings,
  random: () => number,
  season: number,
) {
  const cap = settings.maxPrimetimeGamesPerTeam;
  const rankedTeams = [...teams].sort((first, second) => {
    const firstGames = first.wins + first.losses + first.ties;
    const secondGames = second.wins + second.losses + second.ties;
    const firstRank = firstGames
      ? (first.wins + first.ties / 2) / firstGames
      : 1 - ((first.previousFinishPosition ?? 2) - 1) / 4;
    const secondRank = secondGames
      ? (second.wins + second.ties / 2) / secondGames
      : 1 - ((second.previousFinishPosition ?? 2) - 1) / 4;
    return secondRank - firstRank;
  });
  const bottomTeams = new Set(
    rankedTeams.slice(Math.floor(rankedTeams.length * 0.7)).map((team) => team.id),
  );
  const teamLimits = new Map(
    teams.map((team) => [
      team.id,
      Math.max(
        0,
        cap -
          (bottomTeams.has(team.id) && primetimeMarketWeight(team) === 0 ? 1 : 0),
      ),
    ]),
  );
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const appearances = new Map(teams.map((team) => [team.id, 0]));
  const scheduled = games.map((game) => ({ ...game }));

  const assignSlot = (
    week: number,
    type: PrimetimeType,
    gameDay: string,
    preferredTeamIds: string[] = [],
    ignoreTeamLimits = false,
  ) => {
    const available = scheduled.filter((game) =>
      game.week === week &&
      !game.primetimeType &&
      !game.internationalLocation &&
      (ignoreTeamLimits ||
        [game.homeTeamId, game.awayTeamId].every((teamId) =>
          (appearances.get(teamId) ?? 0) < (teamLimits.get(teamId) ?? cap),
        )),
    );
    if (!available.length) return false;
    const selected = available
      .map((game) => {
        const home = teamById.get(game.homeTeamId)!;
        const away = teamById.get(game.awayTeamId)!;
        const preferenceScore =
          Number(preferredTeamIds.includes(home.id)) +
          Number(preferredTeamIds.includes(away.id));
        const standingsScore =
          (rankedTeams.length - rankedTeams.findIndex((team) => team.id === home.id)) /
            rankedTeams.length +
          (rankedTeams.length - rankedTeams.findIndex((team) => team.id === away.id)) /
            rankedTeams.length;
        const marketScore =
          primetimeMarketWeight(home) + primetimeMarketWeight(away);
        return {
          game,
          score: preferenceScore * 2 + standingsScore + marketScore + random() * 0.8,
        };
      })
      .sort((first, second) => second.score - first.score)[0]?.game;
    if (!selected) return false;
    selected.primetimeType = type;
    selected.gameDay = gameDay;
    appearances.set(selected.homeTeamId, (appearances.get(selected.homeTeamId) ?? 0) + 1);
    appearances.set(selected.awayTeamId, (appearances.get(selected.awayTeamId) ?? 0) + 1);
    return true;
  };

  const lastWeek = settings.startWeek + settings.seasonLength - 1;
  const holidayWeek = getThanksgivingWeek(settings);
  const christmasWeek = settings.startWeek +
    Math.floor(Math.max(0, settings.seasonLength - 1) * 0.9);
  let thanksgivingGames = 0;
  const thanksgivingHostIds = settings.detroitDallasThanksgivingHosts
    ? ["det", "dal"].filter((teamId) => teamById.has(teamId))
    : [];
  const assignHostGame = (teamId: string) => {
    const available = scheduled.filter(
      (game) =>
        game.week === holidayWeek &&
        !game.primetimeType &&
        (game.homeTeamId === teamId || game.awayTeamId === teamId) &&
        !thanksgivingHostIds.includes(
          game.homeTeamId === teamId ? game.awayTeamId : game.homeTeamId,
        ),
    );
    if (!available.length) return false;
    const selected = available[Math.floor(random() * available.length)];
    if (selected.awayTeamId === teamId) {
      [selected.homeTeamId, selected.awayTeamId] = [
        selected.awayTeamId,
        selected.homeTeamId,
      ];
    }
    selected.primetimeType = "Thanksgiving";
    selected.gameDay = "Thursday";
    appearances.set(selected.homeTeamId, (appearances.get(selected.homeTeamId) ?? 0) + 1);
    appearances.set(selected.awayTeamId, (appearances.get(selected.awayTeamId) ?? 0) + 1);
    return true;
  };
  if (settings.detroitDallasThanksgivingHosts) {
    for (const teamId of thanksgivingHostIds) {
      if (!assignHostGame(teamId)) {
        throw new Error(`Could not schedule ${teamById.get(teamId)!.name} at home on Thanksgiving.`);
      }
      thanksgivingGames += 1;
    }
  }
  while (
    thanksgivingGames < 3 &&
    assignSlot(holidayWeek, "Thanksgiving", "Thursday", [], true)
  ) {
    thanksgivingGames += 1;
  }
  if (thanksgivingGames < 3) {
    throw new Error("The schedule needs at least three games for Thanksgiving.");
  }
  if (!assignSlot(holidayWeek, "Black Friday", "Friday", [], true)) {
    throw new Error("The schedule needs one additional game for the day after Thanksgiving.");
  }

  if (!assignSlot(holidayWeek, "Thanksgiving Eve", "Wednesday", [], true)) {
    throw new Error("The schedule needs one additional game before Thanksgiving.");
  }

  const weekdays = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const christmasDay = weekdays[new Date(Date.UTC(season, 11, 25)).getUTCDay()];
  if (!assignSlot(christmasWeek, "Christmas", christmasDay, [], true)) {
    throw new Error("The schedule needs one game on Christmas.");
  }

  if (cap > 0) {
    const doubleHeaderCount = Math.min(3, settings.seasonLength);
    const firstDoubleHeaderWeek =
      settings.startWeek + Math.floor((settings.seasonLength - doubleHeaderCount) / 2);
    const mondayDoubleHeaderWeeks = new Set(
      Array.from(
        { length: doubleHeaderCount },
        (_, index) => firstDoubleHeaderWeek + index,
      ),
    );
    for (let week = settings.startWeek; week <= lastWeek; week += 1) {
      if (
        week !== settings.startWeek &&
        week !== lastWeek &&
        week !== holidayWeek &&
        !(week === christmasWeek && christmasDay === "Thursday")
      ) {
        assignSlot(week, "Thursday Night", "Thursday");
      }
      assignSlot(week, "Sunday Night", "Sunday");
      const mondayGames =
        (mondayDoubleHeaderWeeks.has(week) ? 2 : 1) -
        Number(week === christmasWeek && christmasDay === "Monday");
      for (let index = 0; index < mondayGames; index += 1) {
        assignSlot(week, "Monday Night", "Monday");
      }
    }
  }

  const saturdayStartWeek = lastWeek - Math.min(4, settings.seasonLength) + 1;
  const assignGameDay = (week: number, gameDay: string) => {
    const available = scheduled.filter(
      (game) =>
        game.week === week &&
        !game.primetimeType &&
        game.gameDay !== gameDay,
    );
    if (!available.length) return false;
    const selected = available[Math.floor(random() * available.length)];
    selected.gameDay = gameDay;
    return true;
  };
  for (let week = saturdayStartWeek; week <= lastWeek; week += 1) {
    let saturdayGames = scheduled.filter(
      (game) => game.week === week && game.gameDay === "Saturday",
    ).length;
    while (saturdayGames < 3 && assignGameDay(week, "Saturday")) {
      saturdayGames += 1;
    }
    if (saturdayGames < 3) {
      throw new Error("Each of the final four weeks needs three Saturday games.");
    }
  }
  return scheduled;
}

function standingsRank(team: ScheduleTeam, division: Division) {
  const ordered = [...division.teams].sort((first, second) => {
    if (first.previousFinishPosition !== undefined &&
      second.previousFinishPosition !== undefined &&
      first.previousFinishPosition !== second.previousFinishPosition) {
      return first.previousFinishPosition - second.previousFinishPosition;
    }
    const firstGames = first.wins + first.losses + first.ties;
    const secondGames = second.wins + second.losses + second.ties;
    const firstPercentage = firstGames ? (first.wins + first.ties / 2) / firstGames : 0;
    const secondPercentage = secondGames ? (second.wins + second.ties / 2) / secondGames : 0;
    return secondPercentage - firstPercentage ||
      second.wins - first.wins ||
      first.name.localeCompare(second.name);
  });
  return ordered.findIndex((entry) => entry.id === team.id);
}

function teamAtStandingRank(division: Division, rank: number) {
  return division.teams.find(
    (team) => standingsRank(team, division) === rank,
  );
}

function roundRobinDivisionPairs(divisions: Division[], season: number) {
  if (divisions.length < 2) return [];
  const rotating = [...divisions];
  if (rotating.length % 2 === 1) rotating.push({ conference: "", name: "", teams: [] });
  const fixed = rotating[0];
  const moving = rotating.slice(1);
  const rounds = rotating.length - 1;
  const round = ((season % rounds) + rounds) % rounds;
  for (let index = 0; index < round; index += 1) {
    moving.unshift(moving.pop()!);
  }

  const pairs: [Division, Division][] = [];
  const currentRound = [fixed, ...moving];
  for (let index = 0; index < currentRound.length / 2; index += 1) {
    const first = currentRound[index];
    const second = currentRound[currentRound.length - 1 - index];
    if (first.teams.length && second.teams.length) pairs.push([first, second]);
  }
  return pairs;
}

function createOpponentPairs(
  teams: ScheduleTeam[],
  settings: ScheduleSettings,
  season: number,
  targets: Map<string, number>,
  random: () => number,
) {
  const divisionsByConference = new Map<string, Division[]>();
  const divisionByTeam = new Map<string, Division>();
  for (const team of teams) {
    const conferenceDivisions = divisionsByConference.get(team.conference) ?? [];
    let division = conferenceDivisions.find((entry) => entry.name === team.division);
    if (!division) {
      division = { conference: team.conference, name: team.division, teams: [] };
      conferenceDivisions.push(division);
      divisionsByConference.set(team.conference, conferenceDivisions);
    }
    division.teams.push(team);
    divisionByTeam.set(team.id, division);
  }
  for (const divisions of divisionsByConference.values()) {
    divisions.sort((first, second) => first.name.localeCompare(second.name));
  }

  const pairCounts = new Map<string, Pair>();
  const degrees = new Map(teams.map((team) => [team.id, 0]));
  const interConferenceOpponents = new Map(teams.map((team) => [team.id, new Set<string>()]));
  const addPair = (first: ScheduleTeam, second: ScheduleTeam, count: number) => {
    if (first.id === second.id || count < 1) return;
    const key = pairKey(first.id, second.id);
    const existing = pairCounts.get(key);
    const availableCount = Math.min(
      count,
      (targets.get(first.id) ?? 0) - (degrees.get(first.id) ?? 0),
      (targets.get(second.id) ?? 0) - (degrees.get(second.id) ?? 0),
    );
    if (availableCount < 1) return;

    if (first.conference !== second.conference) {
      const firstOpponents = interConferenceOpponents.get(first.id)!;
      const secondOpponents = interConferenceOpponents.get(second.id)!;
      const alreadyPaired = firstOpponents.has(second.id);
      if (!alreadyPaired && (firstOpponents.size >= settings.otherConferenceOpponents ||
        secondOpponents.size >= settings.otherConferenceOpponents)) return;
      firstOpponents.add(second.id);
      secondOpponents.add(first.id);
    }

    if (existing) {
      existing.games += availableCount;
    } else {
      pairCounts.set(key, { first, second, games: availableCount });
    }
    degrees.set(first.id, (degrees.get(first.id) ?? 0) + availableCount);
    degrees.set(second.id, (degrees.get(second.id) ?? 0) + availableCount);
  };

  if (settings.divisionGamesEnabled) {
    for (const divisions of divisionsByConference.values()) {
      for (const division of divisions) {
        for (let firstIndex = 0; firstIndex < division.teams.length; firstIndex += 1) {
          for (let secondIndex = firstIndex + 1; secondIndex < division.teams.length; secondIndex += 1) {
            addPair(division.teams[firstIndex], division.teams[secondIndex], settings.divisionMeetings);
          }
        }
      }
    }
  }

  const intraConferencePairs = new Map<string, Set<string>>();
  if (settings.conferenceRotationEnabled) {
    for (const divisions of divisionsByConference.values()) {
      for (const [first, second] of roundRobinDivisionPairs(divisions, season - 2026)) {
        intraConferencePairs.set(divisionKey(first), new Set([divisionKey(second)]));
        intraConferencePairs.set(divisionKey(second), new Set([divisionKey(first)]));
        for (const firstTeam of first.teams) {
          for (const secondTeam of second.teams) addPair(firstTeam, secondTeam, 1);
        }
      }
    }
  }

  const interConferencePairs = new Map<string, Set<string>>();
  const conferenceNames = [...divisionsByConference.keys()].sort();
  if (settings.interConferenceRotationEnabled && conferenceNames.length > 1) {
    for (let firstIndex = 0; firstIndex < conferenceNames.length; firstIndex += 1) {
      const firstConference = conferenceNames[firstIndex];
      const secondConference = conferenceNames[(firstIndex + 1) % conferenceNames.length];
      if (firstConference >= secondConference) continue;
      const firstDivisions = divisionsByConference.get(firstConference) ?? [];
      const secondDivisions = divisionsByConference.get(secondConference) ?? [];
      if (!firstDivisions.length || !secondDivisions.length) continue;
      const rotation = ((season - 2026) % secondDivisions.length + secondDivisions.length) % secondDivisions.length;
      for (let index = 0; index < firstDivisions.length; index += 1) {
        const first = firstDivisions[index];
        const second = secondDivisions[(index + rotation) % secondDivisions.length];
        const firstKey = divisionKey(first);
        const secondKey = divisionKey(second);
        const firstSet = interConferencePairs.get(firstKey) ?? new Set<string>();
        const secondSet = interConferencePairs.get(secondKey) ?? new Set<string>();
        firstSet.add(secondKey);
        secondSet.add(firstKey);
        interConferencePairs.set(firstKey, firstSet);
        interConferencePairs.set(secondKey, secondSet);
        for (const firstTeam of first.teams) {
          for (const secondTeam of second.teams) addPair(firstTeam, secondTeam, 1);
        }
      }
    }
  }

  if (settings.conferencePlacementEnabled) {
    for (const divisions of divisionsByConference.values()) {
      for (let firstIndex = 0; firstIndex < divisions.length; firstIndex += 1) {
        for (let secondIndex = firstIndex + 1; secondIndex < divisions.length; secondIndex += 1) {
          const first = divisions[firstIndex];
          const second = divisions[secondIndex];
          if (intraConferencePairs.get(divisionKey(first))?.has(divisionKey(second))) continue;
          for (const firstTeam of first.teams) {
            const rank = standingsRank(firstTeam, first);
            const secondTeam = teamAtStandingRank(second, rank);
            if (secondTeam) addPair(firstTeam, secondTeam, 1);
          }
        }
      }
    }
  }

  if (settings.interConferencePlacementEnabled && conferenceNames.length > 1) {
    const placementPairs = new Set<string>();
    for (const [teamId, division] of divisionByTeam) {
      const team = teams.find((entry) => entry.id === teamId)!;
      const otherConferences = conferenceNames.filter((name) => name !== team.conference);
      const otherDivisions = otherConferences.flatMap((name) => divisionsByConference.get(name) ?? []);
      const availableDivisions = otherDivisions.filter(
        (candidate) => !interConferencePairs.get(divisionKey(division))?.has(divisionKey(candidate)),
      );
      if (!availableDivisions.length) continue;
      const offset = ((season - 2026) % availableDivisions.length + availableDivisions.length) % availableDivisions.length;
      const ownDivisions = divisionsByConference.get(team.conference) ?? [];
      const ownIndex = ownDivisions.findIndex((entry) => entry.name === division.name);
      const opponentDivision = availableDivisions[(ownIndex + offset) % availableDivisions.length];
      const opponent = teamAtStandingRank(
        opponentDivision,
        standingsRank(team, division),
      );
      if (!opponent) continue;
      const key = pairKey(team.id, opponent.id);
      if (placementPairs.has(key)) continue;
      placementPairs.add(key);
      addPair(team, opponent, 1);
    }
  }

  const fillRemainingGames = () => {
    while (true) {
      const needingGames = shuffle(
        teams.filter((team) => (degrees.get(team.id) ?? 0) < (targets.get(team.id) ?? 0)),
        random,
      ).sort((first, second) =>
        (targets.get(second.id)! - degrees.get(second.id)!) -
        (targets.get(first.id)! - degrees.get(first.id)!),
      );
      if (needingGames.length === 0) return true;

      let addedGame = false;
      for (const first of needingGames) {
        const opponents = needingGames.filter((second) => {
          if (first.id === second.id) return false;
          if (first.conference === second.conference) return true;
          const alreadyPaired = pairCounts.has(pairKey(first.id, second.id));
          return alreadyPaired ||
            (interConferenceOpponents.get(first.id)!.size < settings.otherConferenceOpponents &&
              interConferenceOpponents.get(second.id)!.size < settings.otherConferenceOpponents);
        });
        if (opponents.length === 0) continue;
        opponents.sort((firstOpponent, secondOpponent) => {
          const firstPairGames = pairCounts.get(pairKey(first.id, firstOpponent.id))?.games ?? 0;
          const secondPairGames = pairCounts.get(pairKey(first.id, secondOpponent.id))?.games ?? 0;
          return firstPairGames - secondPairGames ||
            (targets.get(secondOpponent.id)! - degrees.get(secondOpponent.id)!) -
            (targets.get(firstOpponent.id)! - degrees.get(firstOpponent.id)!);
        });
        addPair(first, opponents[0], 1);
        addedGame = true;
        break;
      }
      if (!addedGame) return false;
    }
  };

  if (!fillRemainingGames()) {
    pairCounts.clear();
    for (const team of teams) {
      degrees.set(team.id, 0);
      interConferenceOpponents.get(team.id)!.clear();
    }
    const conferenceTeams = [...divisionsByConference.values()].map((divisions) =>
      divisions.flatMap((division) => division.teams),
    );
    const targetCrossRounds = Math.min(
      settings.otherConferenceOpponents,
      ...teams.map((team) => targets.get(team.id) ?? 0),
    );
    let crossRounds = targetCrossRounds;
    if (conferenceTeams.some((group) =>
      group.length % 2 === 1 && (targets.get(group[0].id) ?? 0) % 2 === 1,
    ) && crossRounds % 2 === 0) {
      crossRounds -= 1;
    }

    for (let round = 0; round < crossRounds; round += 1) {
      let visitedNodes = 0;
      const findMatching = (unmatched: ScheduleTeam[]): [ScheduleTeam, ScheduleTeam][] | null => {
        if (unmatched.length === 0) return [];
        visitedNodes += 1;
        if (visitedNodes > 30000) return null;

        let selected = unmatched[0];
        let opponents: ScheduleTeam[] = [];
        for (const team of unmatched) {
          const candidates = unmatched.filter((opponent) =>
            team.conference !== opponent.conference &&
            !interConferenceOpponents.get(team.id)!.has(opponent.id) &&
            interConferenceOpponents.get(team.id)!.size < settings.otherConferenceOpponents &&
            interConferenceOpponents.get(opponent.id)!.size < settings.otherConferenceOpponents,
          );
          if (candidates.length < opponents.length || team === unmatched[0]) {
            selected = team;
            opponents = candidates;
          }
          if (candidates.length === 0) return null;
        }

        for (const opponent of shuffle(opponents, random)) {
          const result = findMatching(unmatched.filter(
            (team) => team.id !== selected.id && team.id !== opponent.id,
          ));
          if (result) return [[selected, opponent], ...result];
        }
        return null;
      };
      const matching = findMatching(shuffle(teams, random));
      if (!matching) {
        crossRounds = round;
        break;
      }
      for (const [first, second] of matching) addPair(first, second, 1);
    }

    const oddGroups = conferenceTeams.filter((group) => {
      const internalTarget = (targets.get(group[0].id) ?? 0) - crossRounds;
      return group.length % 2 === 1 && internalTarget % 2 === 1;
    });
    const exceptionalTeams = new Map<string, ScheduleTeam>();
    for (let index = 0; index < oddGroups.length; index += 2) {
      const firstGroup = oddGroups[index];
      const secondGroup = oddGroups[index + 1];
      if (!secondGroup) break;
      const first = shuffle(firstGroup, random)[0];
      const second = shuffle(secondGroup, random)[0];
      exceptionalTeams.set(first.conference, first);
      exceptionalTeams.set(second.conference, second);
      addPair(first, second, 1);
    }

    const addEvenDegreePairs = (group: ScheduleTeam[], degree: number) => {
      const roundRobinDegree = group.length - 1;
      if (group.length < 2) return;
      const roundRobinCycles = Math.floor(degree / roundRobinDegree);
      for (let firstIndex = 0; firstIndex < group.length; firstIndex += 1) {
        for (let secondIndex = firstIndex + 1; secondIndex < group.length; secondIndex += 1) {
          addPair(group[firstIndex], group[secondIndex], roundRobinCycles);
        }
      }

      const remainingDegree = degree % roundRobinDegree;
      const cycleDegree = remainingDegree - (remainingDegree % 2);
      for (let offset = 1; offset <= cycleDegree / 2; offset += 1) {
        for (let index = 0; index < group.length; index += 1) {
          addPair(group[index], group[(index + offset) % group.length], 1);
        }
      }
      if (remainingDegree % 2 === 1) {
        const matching = shuffle(group, random);
        for (let index = 0; index + 1 < matching.length; index += 2) {
          addPair(matching[index], matching[index + 1], 1);
        }
      }
    };

    for (const group of conferenceTeams) {
      const target = (targets.get(group[0].id) ?? 0) - crossRounds;
      const exceptional = exceptionalTeams.get(group[0].conference);
      if (group.length % 2 === 1 && target % 2 === 1 && exceptional) {
        addEvenDegreePairs(group, target - 1);
        const matching = shuffle(
          group.filter((team) => team.id !== exceptional.id),
          random,
        );
        for (let index = 0; index + 1 < matching.length; index += 2) {
          addPair(matching[index], matching[index + 1], 1);
        }
      } else {
        addEvenDegreePairs(group, target);
      }
    }
  }

  return { pairCounts, degrees };
}

function assignByes(
  teams: ScheduleTeam[],
  targets: Map<string, number>,
  settings: ScheduleSettings,
  random: () => number,
  preserveConferenceParity = false,
  crossConferencePartners = new Map<string, Set<string>>(),
) {
  const window = Array.from(
    { length: settings.byeEndWeek - settings.byeStartWeek + 1 },
    (_, index) => settings.byeStartWeek + index,
  ).filter((week) => week !== getThanksgivingWeek(settings));
  const totalByes = teams.reduce(
    (total, team) => total + settings.seasonLength - (targets.get(team.id) ?? 0),
    0,
  );
  if (totalByes === 0) return Object.fromEntries(teams.map((team) => [team.id, []]));

  const parity = teams.length % 2;
  const minimumPerWeek = parity || 2;
  const maximumPerWeek = settings.maxByesPerWeek - ((settings.maxByesPerWeek - parity) % 2);
  if (maximumPerWeek < minimumPerWeek) {
    throw new Error("The weekly bye limit is too low to make the schedule playable.");
  }

  let weeksUsed = Math.ceil(totalByes / maximumPerWeek);
  while (weeksUsed <= window.length) {
    if (weeksUsed * minimumPerWeek <= totalByes &&
      (totalByes - weeksUsed * minimumPerWeek) % 2 === 0 &&
      (!preserveConferenceParity || [...new Set(teams.map((team) => team.conference))].every(
        (conference) => {
          const conferenceTeams = teams.filter((team) => team.conference === conference);
          const conferenceByes = conferenceTeams.reduce(
            (total, team) => total + settings.seasonLength - (targets.get(team.id) ?? 0),
            0,
          );
          return conferenceByes % 2 ===
            ((weeksUsed * (conferenceTeams.length % 2)) % 2);
        },
      ))) break;
    weeksUsed += 1;
  }
  if (weeksUsed > window.length) {
    throw new Error("The selected bye window is too short for the number of teams and weekly bye limit.");
  }

  const weekCounts = Array(weeksUsed).fill(minimumPerWeek) as number[];
  let unassigned = totalByes - weeksUsed * minimumPerWeek;
  for (let index = 0; index < weekCounts.length && unassigned > 0; index += 1) {
    const addition = Math.min(maximumPerWeek - minimumPerWeek, unassigned);
    const evenAddition = addition - (addition % 2);
    weekCounts[index] += evenAddition;
    unassigned -= evenAddition;
  }
  if (unassigned !== 0) {
    throw new Error("The selected bye settings cannot be evenly distributed across the season.");
  }

  const selectedWeeks = shuffle(window, random).slice(0, weeksUsed);
  const teamsByConference = [...new Set(teams.map((team) => team.conference))].map((conference) => ({
    conference,
    teams: teams.filter((team) => team.conference === conference),
  }));
  let conferenceWeekCounts: Map<string, number[]> | undefined;
  if (preserveConferenceParity) {
    const remainingByConference = new Map(teamsByConference.map(({ conference, teams: conferenceTeams }) => [
      conference,
      conferenceTeams.reduce(
        (total, team) => total + settings.seasonLength - (targets.get(team.id) ?? 0),
        0,
      ),
    ]));
    const allocated: number[][] = [];
    const allocateConferenceCounts = (weekIndex: number): number[][] | null => {
      if (weekIndex === weeksUsed) {
        return [...remainingByConference.values()].every((count) => count === 0) ? allocated : null;
      }

      const futureWeeks = weeksUsed - weekIndex - 1;
      const weekAllocation: number[] = [];
      const chooseConferenceCounts = (conferenceIndex: number, unassigned: number): number[][] | null => {
        if (conferenceIndex === teamsByConference.length) {
          if (unassigned !== 0) return null;
          allocated.push([...weekAllocation]);
          const result = allocateConferenceCounts(weekIndex + 1);
          if (result) return result;
          allocated.pop();
          return null;
        }

        const { conference, teams: conferenceTeams } = teamsByConference[conferenceIndex];
        const remaining = remainingByConference.get(conference) ?? 0;
        const parity = conferenceTeams.length % 2;
        const maximum = Math.min(conferenceTeams.length, remaining, unassigned);
        for (let count = parity; count <= maximum; count += 2) {
          const after = remaining - count;
          if (after < futureWeeks * parity || after > futureWeeks * conferenceTeams.length) continue;
          remainingByConference.set(conference, after);
          weekAllocation.push(count);
          const result = chooseConferenceCounts(conferenceIndex + 1, unassigned - count);
          if (result) return result;
          weekAllocation.pop();
          remainingByConference.set(conference, remaining);
        }
        return null;
      };

      return chooseConferenceCounts(0, weekCounts[weekIndex]);
    };

    const allocation = allocateConferenceCounts(0);
    if (!allocation) {
      throw new Error("The bye settings cannot keep conference matchups playable each week.");
    }
    conferenceWeekCounts = new Map(teamsByConference.map(({ conference }, index) => [
      conference,
      allocation.map((week) => week[index]),
    ]));
  }

  const byeWeeksByTeam = new Map(teams.map((team) => [team.id, [] as number[]]));
  const byeCountsLeft = new Map(
    teams.map((team) => [team.id, settings.seasonLength - (targets.get(team.id) ?? 0)]),
  );

  let assignedAll = false;
  for (let attempt = 0; attempt < 100 && !assignedAll; attempt += 1) {
    for (const weeks of byeWeeksByTeam.values()) weeks.length = 0;
    for (const team of teams) {
      byeCountsLeft.set(team.id, settings.seasonLength - (targets.get(team.id) ?? 0));
    }

    assignedAll = true;
    for (let index = 0; index < selectedWeeks.length; index += 1) {
      const week = selectedWeeks[index];
      if (conferenceWeekCounts) {
        for (const { conference, teams: conferenceTeams } of teamsByConference) {
          let teamsNeeded = conferenceWeekCounts.get(conference)![index];
          const candidates = shuffle(
            conferenceTeams.filter((team) =>
              (byeCountsLeft.get(team.id) ?? 0) > 0 &&
              [...(crossConferencePartners.get(team.id) ?? [])].every((opponentId) =>
                !byeWeeksByTeam.get(opponentId)!.includes(week),
              ),
            ),
            random,
          ).sort((first, second) =>
            (byeCountsLeft.get(second.id) ?? 0) - (byeCountsLeft.get(first.id) ?? 0),
          );
          for (const team of candidates) {
            if (teamsNeeded === 0) break;
            const weeks = byeWeeksByTeam.get(team.id)!;
            if (weeks.includes(week)) continue;
            weeks.push(week);
            byeCountsLeft.set(team.id, (byeCountsLeft.get(team.id) ?? 0) - 1);
            teamsNeeded -= 1;
          }
          if (teamsNeeded !== 0) {
            assignedAll = false;
            break;
          }
        }
      } else {
        let teamsNeeded = weekCounts[index];
        const candidates = shuffle(
          teams.filter((team) =>
            (byeCountsLeft.get(team.id) ?? 0) > 0 &&
            [...(crossConferencePartners.get(team.id) ?? [])].every((opponentId) =>
              !byeWeeksByTeam.get(opponentId)!.includes(week),
            ),
          ),
          random,
        ).sort((first, second) =>
          (byeCountsLeft.get(second.id) ?? 0) - (byeCountsLeft.get(first.id) ?? 0),
        );
        for (const team of candidates) {
          if (teamsNeeded === 0) break;
          const weeks = byeWeeksByTeam.get(team.id)!;
          if (weeks.includes(week)) continue;
          weeks.push(week);
          byeCountsLeft.set(team.id, (byeCountsLeft.get(team.id) ?? 0) - 1);
          teamsNeeded -= 1;
        }
        if (teamsNeeded !== 0) {
          assignedAll = false;
          break;
        }
      }
    }
  }

  if (!assignedAll || [...byeCountsLeft.values()].some((count) => count !== 0)) {
    throw new Error("Could not assign all required bye weeks.");
  }
  return Object.fromEntries(
    [...byeWeeksByTeam].map(([teamId, weeks]) => [
      teamId,
      weeks.sort((first, second) => first - second),
    ]),
  );
}

function findPerfectMatching(
  activeTeams: ScheduleTeam[],
  remainingPairs: Map<string, Pair>,
  random: () => number,
  requireDivisionalMatchups = false,
  preferDivisionalMatchups = false,
  nodeLimit = 30000,
) {
  let visitedNodes = 0;
  const match = (unmatched: ScheduleTeam[]): [ScheduleTeam, ScheduleTeam][] | null => {
    if (unmatched.length === 0) return [];
    visitedNodes += 1;
    if (visitedNodes > nodeLimit) return null;

    let selectedTeam: ScheduleTeam | undefined;
    let opponents: ScheduleTeam[] = [];
    for (const team of unmatched) {
      const available = unmatched.filter(
        (opponent) =>
          opponent.id !== team.id &&
          (remainingPairs.get(pairKey(team.id, opponent.id))?.games ?? 0) > 0 &&
          (!requireDivisionalMatchups ||
            (opponent.conference === team.conference && opponent.division === team.division)),
      ).sort((first, second) => {
        if (!preferDivisionalMatchups) return 0;
        const firstIsDivisional = first.conference === team.conference && first.division === team.division;
        const secondIsDivisional = second.conference === team.conference && second.division === team.division;
        return Number(secondIsDivisional) - Number(firstIsDivisional);
      });
      if (!selectedTeam || available.length < opponents.length) {
        selectedTeam = team;
        opponents = available;
      }
      if (available.length === 0) return null;
    }
    if (!selectedTeam) return [];

    const candidateOpponents = shuffle(opponents, random);
    if (preferDivisionalMatchups) {
      candidateOpponents.sort((first, second) => {
        const firstIsDivisional = first.conference === selectedTeam.conference &&
          first.division === selectedTeam.division;
        const secondIsDivisional = second.conference === selectedTeam.conference &&
          second.division === selectedTeam.division;
        return Number(secondIsDivisional) - Number(firstIsDivisional);
      });
    }
    for (const opponent of candidateOpponents) {
      const result = match(unmatched.filter(
        (team) => team.id !== selectedTeam!.id && team.id !== opponent.id,
      ));
      if (result) return [[selectedTeam, opponent], ...result];
    }
    return null;
  };
  return match(activeTeams);
}

function orientScheduleHomeAway(
  games: ScheduledGame[],
  teams: ScheduleTeam[],
  settings: ScheduleSettings,
  random: () => number,
) {
  const divisionsByConference = new Map<string, Division[]>();
  const divisionByTeam = new Map<string, Division>();
  const teamIndexById = new Map<string, number>();
  const rankByTeamId = new Map<string, number>();
  const teamsById = new Map(teams.map((team) => [team.id, team]));
  for (const team of teams) {
    let divisions = divisionsByConference.get(team.conference);
    if (!divisions) {
      divisions = [];
      divisionsByConference.set(team.conference, divisions);
    }
    let division = divisions.find((entry) => entry.name === team.division);
    if (!division) {
      division = { conference: team.conference, name: team.division, teams: [] };
      divisions.push(division);
    }
    teamIndexById.set(team.id, division.teams.length);
    division.teams.push(team);
    divisionByTeam.set(team.id, division);
  }
  for (const divisions of divisionsByConference.values()) {
    for (const division of divisions) {
      for (const team of division.teams) {
        const rank = standingsRank(team, division);
        rankByTeamId.set(team.id, rank);
      }
    }
  }

  const divisionPairGames = new Map<string, ScheduledGame[]>();
  for (const game of games) {
    const homeDivision = divisionByTeam.get(game.homeTeamId)!;
    const awayDivision = divisionByTeam.get(game.awayTeamId)!;
    if (divisionKey(homeDivision) === divisionKey(awayDivision)) continue;
    const key = pairKey(divisionKey(homeDivision), divisionKey(awayDivision));
    divisionPairGames.set(key, [...(divisionPairGames.get(key) ?? []), game]);
  }

  const rotatingDivisionPairs = new Set<string>();
  for (const divisions of divisionsByConference.values()) {
    for (let firstIndex = 0; firstIndex < divisions.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < divisions.length; secondIndex += 1) {
        const first = divisions[firstIndex];
        const second = divisions[secondIndex];
        const gamesForPair = divisionPairGames.get(
          pairKey(divisionKey(first), divisionKey(second)),
        ) ?? [];
        const uniqueMatchups = new Set(
          gamesForPair.map((game) =>
            pairKey(game.homeTeamId, game.awayTeamId),
          ),
        );
        if (
          settings.conferenceRotationEnabled &&
          gamesForPair.length === first.teams.length * second.teams.length &&
          uniqueMatchups.size === gamesForPair.length
        ) {
          rotatingDivisionPairs.add(
            pairKey(divisionKey(first), divisionKey(second)),
          );
        }
      }
    }
  }
  const conferences = [...divisionsByConference.values()];
  if (settings.interConferenceRotationEnabled) {
    for (let firstConference = 0; firstConference < conferences.length; firstConference += 1) {
      for (let secondConference = firstConference + 1; secondConference < conferences.length; secondConference += 1) {
        for (const first of conferences[firstConference]) {
          for (const second of conferences[secondConference]) {
            const gamesForPair = divisionPairGames.get(
              pairKey(divisionKey(first), divisionKey(second)),
            ) ?? [];
            const uniqueMatchups = new Set(
              gamesForPair.map((game) =>
                pairKey(game.homeTeamId, game.awayTeamId),
              ),
            );
            if (
              gamesForPair.length === first.teams.length * second.teams.length &&
              uniqueMatchups.size === gamesForPair.length
            ) {
              rotatingDivisionPairs.add(
                pairKey(divisionKey(first), divisionKey(second)),
              );
            }
          }
        }
      }
    }
  }

  const placementHomeDivision = new Map<string, string>();
  if (settings.conferencePlacementEnabled) {
    for (const divisions of divisionsByConference.values()) {
      const adjacency = new Map<string, string[]>(
        divisions.map((division) => [divisionKey(division), []]),
      );
      for (let firstIndex = 0; firstIndex < divisions.length; firstIndex += 1) {
        for (let secondIndex = firstIndex + 1; secondIndex < divisions.length; secondIndex += 1) {
          const firstKey = divisionKey(divisions[firstIndex]);
          const secondKey = divisionKey(divisions[secondIndex]);
          if (rotatingDivisionPairs.has(pairKey(firstKey, secondKey))) continue;
          adjacency.get(firstKey)!.push(secondKey);
          adjacency.get(secondKey)!.push(firstKey);
        }
      }
      const edges = [...adjacency.entries()].flatMap(([first, neighbors]) =>
        neighbors
          .filter((second) => first < second)
          .map((second) => [first, second] as const),
      );
      const isCycle = divisions.length > 2 &&
        edges.length === divisions.length &&
        [...adjacency.values()].every((neighbors) => neighbors.length === 2);
      if (isCycle) {
        const start = [...adjacency.keys()].sort()[0];
        let current = start;
        let previous: string | undefined;
        for (let step = 0; step < edges.length; step += 1) {
          const next = adjacency
            .get(current)!
            .filter((neighbor) => neighbor !== previous)
            .sort()[0];
          if (!next) break;
          placementHomeDivision.set(pairKey(current, next), current);
          previous = current;
          current = next;
          if (current === start) break;
        }
      } else {
        const homeCounts = new Map(divisions.map((division) => [divisionKey(division), 0]));
        for (const [first, second] of shuffle(edges, random)) {
          const firstHomes = homeCounts.get(first)!;
          const secondHomes = homeCounts.get(second)!;
          const home = firstHomes === secondHomes
            ? (random() < 0.5 ? first : second)
            : firstHomes < secondHomes ? first : second;
          placementHomeDivision.set(pairKey(first, second), home);
          homeCounts.set(home, homeCounts.get(home)! + 1);
        }
      }
    }
  }

  const teamPairGames = new Map<string, ScheduledGame[]>();
  for (const game of games) {
    const key = pairKey(game.homeTeamId, game.awayTeamId);
    teamPairGames.set(key, [...(teamPairGames.get(key) ?? []), game]);
  }
  const homeByGameId = new Map<string, string>();
  for (const meetings of teamPairGames.values()) {
    const firstTeam = teamsById.get(meetings[0].homeTeamId)!;
    const secondTeam = teamsById.get(meetings[0].awayTeamId)!;
    const firstDivision = divisionByTeam.get(firstTeam.id)!;
    const secondDivision = divisionByTeam.get(secondTeam.id)!;
    const firstDivisionKey = divisionKey(firstDivision);
    const secondDivisionKey = divisionKey(secondDivision);
    const divisionPair = pairKey(firstDivisionKey, secondDivisionKey);

    if (
      settings.divisionGamesEnabled &&
      firstDivisionKey === secondDivisionKey
    ) {
      const firstMeetingHome = random() < 0.5;
      meetings.forEach((game, index) => {
        homeByGameId.set(
          game.id,
          (index % 2 === 0) === firstMeetingHome ? firstTeam.id : secondTeam.id,
        );
      });
    } else if (rotatingDivisionPairs.has(divisionPair)) {
      const firstIsCanonical = firstDivisionKey < secondDivisionKey;
      const canonicalFirstTeam = firstIsCanonical ? firstTeam : secondTeam;
      const canonicalSecondTeam = firstIsCanonical ? secondTeam : firstTeam;
      const firstIndex = teamIndexById.get(canonicalFirstTeam.id) ?? 0;
      const secondIndex = teamIndexById.get(canonicalSecondTeam.id) ?? 0;
      const homeTeamId = (firstIndex + secondIndex) % 2 === 0
        ? canonicalFirstTeam.id
        : canonicalSecondTeam.id;
      for (const game of meetings) {
        homeByGameId.set(game.id, homeTeamId);
      }
    } else if (
      settings.conferencePlacementEnabled &&
      firstTeam.conference === secondTeam.conference &&
      rankByTeamId.get(firstTeam.id) === rankByTeamId.get(secondTeam.id)
    ) {
      const homeDivision = placementHomeDivision.get(divisionPair);
      if (homeDivision) {
        for (const game of meetings) {
          homeByGameId.set(
            game.id,
            homeDivision === firstDivisionKey ? firstTeam.id : secondTeam.id,
          );
        }
      }
    }
  }

  return games.map((game) => {
    const homeTeamId = homeByGameId.get(game.id);
    if (!homeTeamId || homeTeamId === game.homeTeamId) return game;
    return {
      ...game,
      homeTeamId: game.awayTeamId,
      awayTeamId: game.homeTeamId,
    };
  });
}

type InternationalVenue = {
  country: string;
  location: string;
};

type InternationalAssignment = {
  week: number;
  first: ScheduleTeam;
  second: ScheduleTeam;
  venue: InternationalVenue;
  gameDay: string;
};

function selectInternationalAssignments(
  pairCounts: Map<string, Pair>,
  teamByeWeeks: Record<string, number[]>,
  settings: ScheduleSettings,
  season: number,
  random: () => number,
): InternationalAssignment[] | null {
  const firstWeekVenues: InternationalVenue[] = [
    { country: "Brazil", location: "Sao Paulo, Brazil" },
    { country: "Australia", location: "Melbourne, Australia" },
    { country: "Spain", location: "Madrid, Spain" },
    { country: "Mexico", location: "Mexico City, Mexico" },
    { country: "Canada", location: "Toronto, Canada" },
    { country: "Italy", location: "Milan, Italy" },
    { country: "Japan", location: "Tokyo, Japan" },
    { country: "China", location: "Shanghai, China" },
  ];
  const seasonOffset =
    ((season - 2026) % firstWeekVenues.length + firstWeekVenues.length) %
    firstWeekVenues.length;
  const firstVenue = firstWeekVenues[seasonOffset];
  const selectedLaterVenues = shuffle(
    [
      ...shuffle(
        [
          { country: "England", location: "London, England" },
          { country: "England", location: "Tottenham, England" },
          { country: "England", location: "Manchester, England" },
        ],
        random,
      ),
      ...shuffle(
        [
          { country: "Spain", location: "Barcelona, Spain" },
          { country: "Germany", location: "Munich, Germany" },
          { country: "France", location: "Paris, France" },
          { country: "Italy", location: "Rome, Italy" },
          { country: "Portugal", location: "Lisbon, Portugal" },
          { country: "Mexico", location: "Monterrey, Mexico" },
          { country: "Ireland", location: "Dublin, Ireland" },
        ].filter((venue) => venue.country !== firstVenue.country),
        random,
      ).slice(0, 2),
    ],
    random,
  );

  const remainingGames = new Map(
    [...pairCounts].map(([key, pair]) => [key, pair.games]),
  );
  const usedTeams = new Set<string>();
  const laterAssignments: InternationalAssignment[] = [];
  const firstWeek = settings.startWeek;

  const placeLaterGames = (index: number): InternationalAssignment[] | null => {
    if (index === 5) {
      const candidates = shuffle(
        [...pairCounts.entries()].filter(([key, pair]) =>
          (remainingGames.get(key) ?? 0) > 0 &&
          !usedTeams.has(pair.first.id) &&
          !usedTeams.has(pair.second.id) &&
          !(teamByeWeeks[pair.first.id] ?? []).includes(firstWeek) &&
          !(teamByeWeeks[pair.second.id] ?? []).includes(firstWeek),
        ),
        random,
      );
      const pair = candidates[0]?.[1];
      if (!pair) return null;
      return [
        {
          week: firstWeek,
          first: pair.first,
          second: pair.second,
          venue: firstVenue,
          gameDay: random() < 0.5 ? "Friday" : "Wednesday",
        },
        ...laterAssignments,
      ];
    }

    const week = firstWeek + 4 + index;
    const requiredByeWeek = week + 1;
    const candidates = shuffle(
      [...pairCounts.entries()].filter(([key, pair]) =>
        (remainingGames.get(key) ?? 0) > 0 &&
        !usedTeams.has(pair.first.id) &&
        !usedTeams.has(pair.second.id) &&
        (teamByeWeeks[pair.first.id] ?? []).includes(requiredByeWeek) &&
        (teamByeWeeks[pair.second.id] ?? []).includes(requiredByeWeek) &&
        !(teamByeWeeks[pair.first.id] ?? []).includes(week) &&
        !(teamByeWeeks[pair.second.id] ?? []).includes(week),
      ),
      random,
    );

    for (const [key, pair] of candidates) {
      usedTeams.add(pair.first.id);
      usedTeams.add(pair.second.id);
      remainingGames.set(key, (remainingGames.get(key) ?? 0) - 1);
      laterAssignments.push({
        week,
        first: pair.first,
        second: pair.second,
        venue: selectedLaterVenues[index],
        gameDay: "Sunday",
      });
      const result = placeLaterGames(index + 1);
      if (result) return result;
      laterAssignments.pop();
      remainingGames.set(key, (remainingGames.get(key) ?? 0) + 1);
      usedTeams.delete(pair.first.id);
      usedTeams.delete(pair.second.id);
    }
    return null;
  };

  return placeLaterGames(0);
}

type HomeAwayStreak = {
  side: "home" | "away" | null;
  count: number;
  week: number;
};

function orientScheduleWithStreakLimits(
  games: ScheduledGame[],
  teams: ScheduleTeam[],
  settings: ScheduleSettings,
  random: () => number,
): ScheduledGame[] | null {
  const weeks = Array.from(
    { length: settings.seasonLength },
    (_, index) => settings.startWeek + index,
  );
  const gamesByWeek = new Map(
    weeks.map((week) => [
      week,
      games.filter((game) => game.week === week),
    ]),
  );
  const firstWeek = weeks[0];
  const secondWeek = weeks[1];
  const firstTwoGames = gamesByWeek.get(firstWeek) ?? [];
  const secondTwoGames = gamesByWeek.get(secondWeek) ?? [];
  if (weeks.length < 2) return null;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const preferred = orientScheduleHomeAway(games, teams, settings, random);
    const preferredHome = new Map(
      preferred.map((game) => [game.id, game.homeTeamId]),
    );
    let firstWeekHomes: Map<string, string> | undefined;
    for (let orientationAttempt = 0; orientationAttempt < 300; orientationAttempt += 1) {
      const candidate = new Map<string, string>();
      const homeTeams = new Set<string>();
      for (const game of firstTwoGames) {
        const home = orientationAttempt === 0
          ? preferredHome.get(game.id) ?? game.homeTeamId
          : random() < 0.5
            ? game.homeTeamId
            : game.awayTeamId;
        candidate.set(game.id, home);
        homeTeams.add(home);
      }

      const meetsFirstTwoWeekRule = teams.every((team) => {
        if (homeTeams.has(team.id)) return true;
        const game = secondTwoGames.find(
          (entry) =>
            entry.homeTeamId === team.id || entry.awayTeamId === team.id,
        );
        if (!game) return false;
        const opponent =
          game.homeTeamId === team.id ? game.awayTeamId : game.homeTeamId;
        return homeTeams.has(opponent);
      });
      if (meetsFirstTwoWeekRule) {
        firstWeekHomes = candidate;
        break;
      }
    }
    if (!firstWeekHomes) continue;

    const streaks = new Map<string, HomeAwayStreak>(
      teams.map((team) => [
        team.id,
        { side: null, count: 0, week: firstWeek - 1 },
      ]),
    );
    const homeCounts = new Map(teams.map((team) => [team.id, 0]));
    const awayCounts = new Map(teams.map((team) => [team.id, 0]));
    const orientedById = new Map<string, ScheduledGame>();

    const applyWeek = (
      week: number,
      weekGames: ScheduledGame[],
      chosenHomes: Map<string, string>,
    ) => {
      const activeIds = new Set(
        weekGames.flatMap((game) => [game.homeTeamId, game.awayTeamId]),
      );
      for (const team of teams) {
        if (!activeIds.has(team.id)) {
          streaks.set(team.id, { side: null, count: 0, week });
        }
      }
      for (const game of weekGames) {
        const homeTeamId = chosenHomes.get(game.id);
        if (!homeTeamId) return false;
        const awayTeamId =
          homeTeamId === game.homeTeamId ? game.awayTeamId : game.homeTeamId;
        for (const [teamId, side] of [
          [homeTeamId, "home"],
          [awayTeamId, "away"],
        ] as const) {
          const previous = streaks.get(teamId)!;
          const count =
            previous.week === week - 1 && previous.side === side
              ? previous.count + 1
              : 1;
          if (count > 3) return false;
          streaks.set(teamId, { side, count, week });
        }
        homeCounts.set(homeTeamId, (homeCounts.get(homeTeamId) ?? 0) + 1);
        awayCounts.set(awayTeamId, (awayCounts.get(awayTeamId) ?? 0) + 1);
        orientedById.set(game.id, {
          ...game,
          homeTeamId,
          awayTeamId,
        });
      }
      return true;
    };

    if (!applyWeek(firstWeek, firstTwoGames, firstWeekHomes)) continue;
    const firstWeekHomeTeams = new Set(firstWeekHomes.values());
    let secondWeekValid = true;
    const secondWeekHomes = new Map<string, string>();
    for (const game of secondTwoGames) {
      const firstNeedsHome = !firstWeekHomeTeams.has(game.homeTeamId);
      const secondNeedsHome = !firstWeekHomeTeams.has(game.awayTeamId);
      if (firstNeedsHome && secondNeedsHome) {
        secondWeekValid = false;
        break;
      }
      if (firstNeedsHome) {
        secondWeekHomes.set(game.id, game.homeTeamId);
      } else if (secondNeedsHome) {
        secondWeekHomes.set(game.id, game.awayTeamId);
      } else {
        const preferredHomeId =
          preferredHome.get(game.id) ?? game.homeTeamId;
        const firstCost = orientationCost(
          game.homeTeamId,
          game.awayTeamId,
          secondWeek,
          streaks,
          homeCounts,
          awayCounts,
          preferredHomeId,
          random,
        );
        const secondCost = orientationCost(
          game.awayTeamId,
          game.homeTeamId,
          secondWeek,
          streaks,
          homeCounts,
          awayCounts,
          preferredHomeId,
          random,
        );
        if (firstCost === Number.POSITIVE_INFINITY &&
          secondCost === Number.POSITIVE_INFINITY) {
          secondWeekValid = false;
          break;
        }
        secondWeekHomes.set(
          game.id,
          firstCost <= secondCost ? game.homeTeamId : game.awayTeamId,
        );
      }
    }
    if (
      !secondWeekValid ||
      !applyWeek(secondWeek, secondTwoGames, secondWeekHomes)
    ) continue;

    let failed = false;
    for (const week of weeks.slice(2)) {
      const weekGames = gamesByWeek.get(week) ?? [];
      const chosenHomes = new Map<string, string>();
      for (const game of weekGames) {
        const preferredHomeId =
          preferredHome.get(game.id) ?? game.homeTeamId;
        const firstCost = orientationCost(
          game.homeTeamId,
          game.awayTeamId,
          week,
          streaks,
          homeCounts,
          awayCounts,
          preferredHomeId,
          random,
        );
        const secondCost = orientationCost(
          game.awayTeamId,
          game.homeTeamId,
          week,
          streaks,
          homeCounts,
          awayCounts,
          preferredHomeId,
          random,
        );
        if (
          firstCost === Number.POSITIVE_INFINITY &&
          secondCost === Number.POSITIVE_INFINITY
        ) {
          failed = true;
          break;
        }
        chosenHomes.set(
          game.id,
          firstCost <= secondCost ? game.homeTeamId : game.awayTeamId,
        );
      }
      if (failed || !applyWeek(week, weekGames, chosenHomes)) {
        failed = true;
        break;
      }
    }
    if (failed) continue;

    const firstTwoHomeTeams = new Set(
      [...(gamesByWeek.get(firstWeek) ?? []), ...(gamesByWeek.get(secondWeek) ?? [])]
        .map((game) => orientedById.get(game.id)?.homeTeamId)
        .filter((teamId): teamId is string => Boolean(teamId)),
    );
    if (!teams.every((team) => firstTwoHomeTeams.has(team.id))) continue;
    return games.map((game) => orientedById.get(game.id) ?? game);
  }
  return null;
}

function orientationCost(
  homeTeamId: string,
  awayTeamId: string,
  week: number,
  streaks: Map<string, HomeAwayStreak>,
  homeCounts: Map<string, number>,
  awayCounts: Map<string, number>,
  preferredHomeId: string,
  random: () => number,
) {
  let cost = 0;
  for (const [teamId, side] of [
    [homeTeamId, "home"],
    [awayTeamId, "away"],
  ] as const) {
    const previous = streaks.get(teamId)!;
    const nextCount =
      previous.week === week - 1 && previous.side === side
        ? previous.count + 1
        : 1;
    if (nextCount > 3) return Number.POSITIVE_INFINITY;
    if (nextCount === 3) cost += 8;
    else if (nextCount === 2) cost += 0.35;
    const homeAfter =
      (homeCounts.get(teamId) ?? 0) + Number(side === "home");
    const awayAfter =
      (awayCounts.get(teamId) ?? 0) + Number(side === "away");
    cost += Math.abs(homeAfter - awayAfter) * 0.15;
  }
  if (homeTeamId !== preferredHomeId) cost += 0.03;
  return cost + random() * 0.005;
}

export function generateSchedule(
  teams: ScheduleTeam[],
  settings: ScheduleSettings,
  season: number,
  random: () => number = Math.random,
): GeneratedSchedule {
  if (teams.length < 2 || teams.length % 2 !== 0) {
    throw new Error("Schedule generation currently requires an even number of teams.");
  }
  if (settings.seasonLength < 10) {
    throw new Error("Six international games and their post-game bye weeks require at least ten schedule weeks.");
  }
  if (new Set(teams.map((team) => team.id)).size !== teams.length) {
    throw new Error("Every team must have a unique ID before generating a schedule.");
  }
  if (settings.seasonLength < 1 ||
    settings.regularSeasonGames < 1 ||
    settings.regularSeasonGames > settings.seasonLength ||
  settings.startWeek < 1 ||
  settings.byeStartWeek < settings.startWeek ||
  settings.byeEndWeek > settings.startWeek + settings.seasonLength - 1 ||
    settings.byeEndWeek < settings.byeStartWeek ||
    settings.maxByesPerWeek < 2 ||
    settings.maxPrimetimeGamesPerTeam < 0 ||
    settings.maxPrimetimeGamesPerTeam > teams.length ||
    settings.otherConferenceOpponents > teams.length - 1 ||
    settings.otherConferenceOpponents < 0 ||
    settings.gameDays.length === 0) {
    throw new Error("Review the season, bye week, opponent, and game-day settings.");
  }
  if (
    settings.byeStartWeek > settings.startWeek + 5 ||
    settings.byeEndWeek < settings.startWeek + 9
  ) {
    throw new Error(
      "The bye window must include the weeks after the five international games (season weeks 6–10).",
    );
  }

  const targets = new Map(teams.map((team) => [team.id, settings.regularSeasonGames]));
  const totalTarget = teams.length * settings.regularSeasonGames;
  if (totalTarget % 2 !== 0) {
    const teamToRest = shuffle(teams, random)[0];
    targets.set(teamToRest.id, settings.regularSeasonGames - 1);
  }
  const { pairCounts, degrees } = createOpponentPairs(teams, settings, season, targets, random);
  if (teams.some((team) => degrees.get(team.id) !== targets.get(team.id))) {
    throw new Error("The selected matchup rules cannot fill each team's regular-season schedule.");
  }

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const crossConferencePartners = new Map(
      teams.map((team) => [team.id, new Set<string>()]),
    );
    for (const pair of pairCounts.values()) {
      if (pair.first.conference === pair.second.conference) continue;
      crossConferencePartners.get(pair.first.id)!.add(pair.second.id);
      crossConferencePartners.get(pair.second.id)!.add(pair.first.id);
    }
    const teamByeWeeks = assignByes(
      teams,
      targets,
      settings,
      random,
      settings.otherConferenceOpponents <= 1 &&
        new Set(teams.map((team) => team.conference)).size < teams.length,
      crossConferencePartners,
    );
    const internationalAssignments = selectInternationalAssignments(
      pairCounts,
      teamByeWeeks,
      settings,
      season,
      random,
    );
    if (!internationalAssignments) continue;
    const remainingPairs = new Map(
      [...pairCounts].map(([key, pair]) => [key, { ...pair }]),
    );
    const games: ScheduledGame[] = [];
    const internationalTeamsByWeek = new Map<number, Set<string>>();
    let scheduleFailed = false;
    for (const assignment of internationalAssignments) {
      const key = pairKey(assignment.first.id, assignment.second.id);
      const pair = remainingPairs.get(key);
      if (!pair || pair.games < 1) {
        scheduleFailed = true;
        break;
      }
      pair.games -= 1;
      if (pair.games === 0) remainingPairs.delete(key);
      const homeTeamId =
        random() < 0.5 ? assignment.first.id : assignment.second.id;
      games.push({
        id: `${season}-${assignment.week}-${key}`,
        week: assignment.week,
        homeTeamId,
        awayTeamId:
          homeTeamId === assignment.first.id
            ? assignment.second.id
            : assignment.first.id,
        gameDay: assignment.gameDay,
        internationalLocation: assignment.venue.location,
      });
      const teamsInWeek =
        internationalTeamsByWeek.get(assignment.week) ?? new Set<string>();
      teamsInWeek.add(assignment.first.id);
      teamsInWeek.add(assignment.second.id);
      internationalTeamsByWeek.set(assignment.week, teamsInWeek);
    }
    if (scheduleFailed) continue;
    const lastScheduleWeek = settings.startWeek + settings.seasonLength - 1;
    const holidayWeek = getThanksgivingWeek(settings);
    const saturdayStartWeek =
      lastScheduleWeek - Math.min(4, settings.seasonLength) + 1;
    const scheduleWeeks = Array.from(
      { length: settings.seasonLength },
      (_, index) => settings.startWeek + index,
    );
    const scheduleOrder = [
      lastScheduleWeek,
      ...scheduleWeeks.filter((week) => week !== lastScheduleWeek),
    ];

    for (const week of scheduleOrder) {
      const activeTeams = teams.filter(
        (team) =>
          !teamByeWeeks[team.id].includes(week) &&
          !internationalTeamsByWeek.get(week)?.has(team.id),
      );
      const lastWeek = week === lastScheduleWeek;
      const divisionSizes = new Map<string, number>();
      for (const team of activeTeams) {
        const key = `${team.conference}\u0000${team.division}`;
        divisionSizes.set(key, (divisionSizes.get(key) ?? 0) + 1);
      }
      const canCloseWithDivisionGames = lastWeek &&
        settings.divisionGamesEnabled &&
        [...divisionSizes.values()].every((count) => count % 2 === 0);
      const matchups = findPerfectMatching(
        activeTeams,
        remainingPairs,
        random,
        canCloseWithDivisionGames,
        lastWeek && settings.divisionGamesEnabled,
      );
      if (!matchups) {
        scheduleFailed = true;
        break;
      }
      for (const [first, second] of matchups) {
        const key = pairKey(first.id, second.id);
        const pair = remainingPairs.get(key)!;
        const home = random() < 0.5 ? first : second;
        const away = home.id === first.id ? second : first;
        pair.games -= 1;
        if (pair.games === 0) remainingPairs.delete(key);
        const lateSeasonStartWeek =
          settings.startWeek + Math.max(0, settings.seasonLength - 6);
        const allowedGameDays = settings.gameDays.filter(
          (day) => {
            if (day === "Thursday" || day === "Monday") return false;
            if (
              LATE_SEASON_ONLY_GAME_DAYS.has(day) &&
              week < lateSeasonStartWeek
            ) {
              return false;
            }
            if (
              week === holidayWeek &&
              ["Wednesday", "Thursday", "Friday"].includes(day)
            ) {
              return false;
            }
            return !(day === "Saturday" && week >= saturdayStartWeek);
          },
        );
        const gameDays = allowedGameDays.length ? allowedGameDays : ["Sunday"];
        games.push({
          id: `${season}-${week}-${pairKey(home.id, away.id)}`,
          week,
          homeTeamId: home.id,
          awayTeamId: away.id,
          gameDay: gameDays[Math.floor(random() * gameDays.length)],
        });
      }
    }

    if (!scheduleFailed && remainingPairs.size === 0) {
      const oriented = orientScheduleWithStreakLimits(
        games,
        teams,
        settings,
        random,
      );
      if (!oriented) continue;
      return {
        games: assignPrimetimeGames(
          oriented,
          teams,
          settings,
          random,
          season,
        ),
        teamByeWeeks,
      };
    }
  }

  throw new Error("Could not fit the requested matchups into the season weeks and bye window. Adjust the settings and try again.");
}

export function generatePreseasonSchedule(
  teams: ScheduleTeam[],
  weeks: number,
  season: number,
  random: () => number = Math.random,
): ScheduledGame[] {
  if (teams.length < 2 || teams.length % 2 !== 0) {
    throw new Error("Preseason scheduling requires an even number of teams.");
  }
  if (!Number.isInteger(weeks) || weeks < 0 || weeks > 6) {
    throw new Error("Preseason weeks must be between zero and six.");
  }
  if (new Set(teams.map((team) => team.id)).size !== teams.length) {
    throw new Error("Every team must have a unique ID before generating a schedule.");
  }

  const rotation = shuffle(teams, random);
  const games: ScheduledGame[] = [];
  for (let weekIndex = 0; weekIndex < weeks; weekIndex += 1) {
    for (let index = 0; index < rotation.length / 2; index += 1) {
      const first = rotation[index];
      const second = rotation[rotation.length - index - 1];
      const home = random() < 0.5 ? first : second;
      const away = home.id === first.id ? second : first;
      games.push({
        id: `preseason-${season}-${weekIndex + 1}-${home.id}-${away.id}`,
        week: weekIndex + 1,
        homeTeamId: home.id,
        awayTeamId: away.id,
        gameDay: "Saturday",
      });
    }

    const last = rotation.pop();
    if (last) rotation.splice(1, 0, last);
  }
  return games;
}
