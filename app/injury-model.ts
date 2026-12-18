import { createSeededRandom } from './schedule-model';

export type InjuryRating =
  | 'injury-proof'
  | 'injury-resistant'
  | 'normal'
  | 'low'
  | 'medium'
  | 'high'
  | 'extreme';

export type InjurySeverity = 'minor' | 'moderate' | 'severe' | 'critical';
export type InjuryStatus =
  | 'out'
  | 'injured-reserve'
  | 'season-ending'
  | 'recovered'
  | 'reinjured';

export type PlayerInjury = {
  id: string;
  playerId: string;
  playerName: string;
  position: string;
  teamId: string;
  season: number;
  week: number;
  type: string;
  bodyPart: string;
  severity: InjurySeverity;
  weeksOut: number;
  returnWeek: number;
  status: InjuryStatus;
  returnDesignation: boolean;
  playingThrough: boolean;
  activatedWeek?: number;
  reinjuryOf?: string;
};

export type InjuryParticipant = {
  id: string;
  name: string;
  position: string;
  teamId: string;
  injuryRating?: InjuryRating;
};

export const INJURY_RETURN_DESIGNATIONS_PER_TEAM = 8;

const INJURY_RATING_CHANCES: Record<InjuryRating, number> = {
  'injury-proof': 0,
  'injury-resistant': 0,
  low: 0.01,
  normal: 0.02,
  medium: 0.03,
  high: 0.05,
  extreme: 0.07,
};

const INJURY_SEVERITY_ORDER: InjurySeverity[] = [
  'minor',
  'moderate',
  'severe',
  'critical',
];

const REINJURY_RECOVERY_WEEKS: Record<
  InjurySeverity,
  [minimum: number, maximum: number]
> = {
  minor: [1, 3],
  moderate: [3, 7],
  severe: [6, 14],
  critical: [16, 40],
};

const INJURY_TYPES: {
  type: string;
  bodyPart: string;
  severity: InjurySeverity;
  minimumWeeks: number;
  maximumWeeks: number;
  weight: number;
}[] = [
  { type: 'Ankle sprain', bodyPart: 'Ankle', severity: 'minor', minimumWeeks: 1, maximumWeeks: 3, weight: 12 },
  { type: 'Hamstring strain', bodyPart: 'Hamstring', severity: 'moderate', minimumWeeks: 2, maximumWeeks: 5, weight: 9 },
  { type: 'Concussion', bodyPart: 'Head', severity: 'moderate', minimumWeeks: 1, maximumWeeks: 3, weight: 8 },
  { type: 'Calf strain', bodyPart: 'Calf', severity: 'minor', minimumWeeks: 1, maximumWeeks: 3, weight: 7 },
  { type: 'Knee contusion', bodyPart: 'Knee', severity: 'minor', minimumWeeks: 1, maximumWeeks: 2, weight: 7 },
  { type: 'MCL sprain', bodyPart: 'Knee', severity: 'moderate', minimumWeeks: 2, maximumWeeks: 6, weight: 6 },
  { type: 'Quad strain', bodyPart: 'Quadriceps', severity: 'minor', minimumWeeks: 1, maximumWeeks: 3, weight: 6 },
  { type: 'Groin strain', bodyPart: 'Groin', severity: 'moderate', minimumWeeks: 1, maximumWeeks: 4, weight: 6 },
  { type: 'Back strain', bodyPart: 'Back', severity: 'minor', minimumWeeks: 1, maximumWeeks: 3, weight: 6 },
  { type: 'High ankle sprain', bodyPart: 'Ankle', severity: 'severe', minimumWeeks: 4, maximumWeeks: 8, weight: 6 },
  { type: 'Hand fracture', bodyPart: 'Hand', severity: 'moderate', minimumWeeks: 3, maximumWeeks: 6, weight: 5 },
  { type: 'Meniscus tear', bodyPart: 'Knee', severity: 'severe', minimumWeeks: 4, maximumWeeks: 12, weight: 4 },
  { type: 'Shoulder dislocation', bodyPart: 'Shoulder', severity: 'severe', minimumWeeks: 4, maximumWeeks: 10, weight: 4 },
  { type: 'Broken collarbone', bodyPart: 'Shoulder', severity: 'severe', minimumWeeks: 6, maximumWeeks: 10, weight: 3 },
  { type: 'Foot fracture', bodyPart: 'Foot', severity: 'severe', minimumWeeks: 6, maximumWeeks: 12, weight: 3 },
  { type: 'ACL tear', bodyPart: 'Knee', severity: 'critical', minimumWeeks: 32, maximumWeeks: 52, weight: 3 },
  { type: 'Lisfranc injury', bodyPart: 'Foot', severity: 'critical', minimumWeeks: 20, maximumWeeks: 40, weight: 2 },
  { type: 'Achilles tear', bodyPart: 'Achilles', severity: 'critical', minimumWeeks: 32, maximumWeeks: 52, weight: 2 },
  { type: 'Pectoral tear', bodyPart: 'Chest', severity: 'severe', minimumWeeks: 8, maximumWeeks: 16, weight: 2 },
];

function hash(value: string) {
  let result = 2166136261;
  for (const character of value) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

export function generateInjuryRating(playerId: string): InjuryRating {
  const roll = hash(playerId) % 100;
  if (roll < 5) return 'injury-proof';
  if (roll < 15) return 'low';
  if (roll < 35) return 'normal';
  if (roll < 80) return 'medium';
  if (roll < 95) return 'high';
  return 'extreme';
}

export function ensurePlayerInjuryRating<
  T extends { id: string; injuryRating?: InjuryRating },
>(player: T): T & { injuryRating: InjuryRating } {
  return {
    ...player,
    injuryRating: player.injuryRating ?? generateInjuryRating(player.id),
  };
}

export function injuryChance(rating: InjuryRating | undefined) {
  return INJURY_RATING_CHANCES[rating ?? 'normal'];
}

export function injuryRatingLabel(rating: InjuryRating | undefined) {
  switch (rating ?? 'normal') {
    case 'injury-proof':
    case 'injury-resistant':
      return 'Injury-proof';
    case 'low':
      return 'Low risk';
    case 'normal':
      return 'Normal risk';
    case 'medium':
      return 'Medium risk';
    case 'high':
      return 'High risk';
    case 'extreme':
      return 'Extremely high risk';
  }
}

export function getActiveInjury(
  injuries: PlayerInjury[],
  playerId: string,
  season: number,
) {
  return injuries
    .filter(
      (injury) =>
        injury.playerId === playerId &&
        injury.season === season &&
        (injury.status === 'out' ||
          injury.status === 'injured-reserve' ||
          injury.status === 'season-ending'),
    )
    .sort((first, second) => second.week - first.week)[0];
}

export function isAvailableWithInjury(
  injuries: PlayerInjury[],
  playerId: string,
  season: number,
) {
  const injury = getActiveInjury(injuries, playerId, season);
  return !injury || (injury.status === 'out' && injury.playingThrough);
}

export function recoverDueInjuries(
  injuries: PlayerInjury[],
  season: number,
  week: number,
): PlayerInjury[] {
  return injuries.map((injury) => {
    const isActive =
      injury.status === 'out' ||
      injury.status === 'injured-reserve' ||
      injury.status === 'season-ending';
    if (!isActive) return injury;
    if (injury.season < season) {
      return { ...injury, status: 'recovered', playingThrough: false };
    }
    if (
      injury.season === season &&
      injury.status === 'out' &&
      week >= injury.returnWeek
    ) {
      return { ...injury, status: 'recovered', playingThrough: false };
    }
    return injury;
  });
}

function nextSeverity(severity: InjurySeverity): InjurySeverity {
  const index = INJURY_SEVERITY_ORDER.indexOf(severity);
  return INJURY_SEVERITY_ORDER[
    Math.min(index + 1, INJURY_SEVERITY_ORDER.length - 1)
  ];
}

function selectedInjuryType(random: () => number) {
  const totalWeight = INJURY_TYPES.reduce(
    (total, injury) => total + injury.weight,
    0,
  );
  let target = random() * totalWeight;
  for (const injury of INJURY_TYPES) {
    target -= injury.weight;
    if (target < 0) return injury;
  }
  return INJURY_TYPES[INJURY_TYPES.length - 1];
}

function injuryReturnDetails(
  injuries: PlayerInjury[],
  participant: InjuryParticipant,
  season: number,
  week: number,
  lastWeek: number,
  type: string,
  bodyPart: string,
  severity: InjurySeverity,
  weeksOut: number,
  reinjuryOf?: string,
  injuryReserveMinimumWeeks = 4,
): PlayerInjury {
  let returnWeek = week + weeksOut + 1;
  let status: InjuryStatus = 'out';
  let returnDesignation = false;
  if (returnWeek > lastWeek) {
    status = 'season-ending';
  } else if (weeksOut >= injuryReserveMinimumWeeks) {
    returnWeek = Math.max(returnWeek, week + injuryReserveMinimumWeeks + 1);
    if (returnWeek > lastWeek) {
      status = 'season-ending';
    } else {
      status = 'injured-reserve';
      const designationsUsed = injuries.filter(
        (injury) =>
          injury.teamId === participant.teamId &&
          injury.season === season &&
          injury.returnDesignation,
      ).length;
      returnDesignation =
        designationsUsed < INJURY_RETURN_DESIGNATIONS_PER_TEAM;
    }
  }

  return {
    id: `${participant.id}-injury-${season}-${week}`,
    playerId: participant.id,
    playerName: participant.name,
    position: participant.position,
    teamId: participant.teamId,
    season,
    week,
    type,
    bodyPart,
    severity,
    weeksOut,
    returnWeek,
    status,
    returnDesignation,
    playingThrough: false,
    reinjuryOf,
  };
}

export function simulateWeekInjuries(
  priorInjuries: PlayerInjury[],
  participants: InjuryParticipant[],
  season: number,
  week: number,
  lastWeek: number,
  injuryReserveMinimumWeeks = 4,
): PlayerInjury[] {
  let injuries = recoverDueInjuries(priorInjuries, season, week);
  for (const participant of participants) {
    const existing = getActiveInjury(injuries, participant.id, season);
    if (
      existing &&
      (existing.status !== 'out' || !existing.playingThrough)
    ) {
      continue;
    }
    const seed = hash(`${participant.id}:${season}:${week}`);
    const random = createSeededRandom(seed);
    const ratingChance = injuryChance(participant.injuryRating);
    const reinjuryChance =
      existing && existing.playingThrough
        ? Math.min(
            0.8,
            ratingChance +
              (existing.severity === 'minor' ? 0.08 : 0.18),
          )
        : ratingChance;
    if (random() >= reinjuryChance) continue;

    let type: string;
    let bodyPart: string;
    let severity: InjurySeverity;
    let weeksOut: number;
    let reinjuryOf: string | undefined;
    if (existing?.playingThrough) {
      injuries = injuries.map((injury) =>
        injury.id === existing.id
          ? { ...injury, status: 'reinjured', playingThrough: false }
          : injury,
      );
      severity = nextSeverity(existing.severity);
      const [minimum, maximum] = REINJURY_RECOVERY_WEEKS[severity];
      weeksOut =
        Math.max(existing.returnWeek - week, minimum) +
        Math.floor(random() * (maximum - minimum + 1));
      type = `${existing.type} worsened`;
      bodyPart = existing.bodyPart;
      reinjuryOf = existing.id;
    } else {
      const catalogEntry = selectedInjuryType(random);
      type = catalogEntry.type;
      bodyPart = catalogEntry.bodyPart;
      severity = catalogEntry.severity;
      weeksOut =
        catalogEntry.minimumWeeks +
        Math.floor(
          random() *
            (catalogEntry.maximumWeeks - catalogEntry.minimumWeeks + 1),
        );
    }

    injuries.push(
      injuryReturnDetails(
        injuries,
        participant,
        season,
        week,
        lastWeek,
        type,
        bodyPart,
        severity,
        weeksOut,
        reinjuryOf,
        injuryReserveMinimumWeeks,
      ),
    );
  }
  return injuries;
}

export function isPlayerInjury(value: unknown): value is PlayerInjury {
  if (!value || typeof value !== 'object') return false;
  const injury = value as Record<string, unknown>;
  return (
    typeof injury.id === 'string' &&
    typeof injury.playerId === 'string' &&
    typeof injury.playerName === 'string' &&
    typeof injury.position === 'string' &&
    typeof injury.teamId === 'string' &&
    typeof injury.season === 'number' &&
    typeof injury.week === 'number' &&
    typeof injury.type === 'string' &&
    typeof injury.bodyPart === 'string' &&
    ['minor', 'moderate', 'severe', 'critical'].includes(
      String(injury.severity),
    ) &&
    typeof injury.weeksOut === 'number' &&
    typeof injury.returnWeek === 'number' &&
    [
      'out',
      'injured-reserve',
      'season-ending',
      'recovered',
      'reinjured',
    ].includes(String(injury.status)) &&
    typeof injury.returnDesignation === 'boolean' &&
    typeof injury.playingThrough === 'boolean' &&
    (injury.activatedWeek === undefined ||
      typeof injury.activatedWeek === 'number') &&
    (injury.reinjuryOf === undefined ||
      typeof injury.reinjuryOf === 'string')
  );
}
