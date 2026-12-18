import { createSeededRandom } from "./schedule-model";
import type { StatLine } from "./stats-model";

export type ContractStyle = "even" | "front-loaded" | "back-loaded";

export type FreeAgentPreferences = {
  homeRegion: string;
  preferredWeather: string;
  preferredYears: number;
  weights: {
    geography: number;
    weather: number;
    recentSuccess: number;
    franchiseHistory: number;
    finances: number;
    contractLength: number;
  };
};

export type ContractOffer = {
  years: number;
  annualSalary: number;
  signingBonus: number;
  performanceBonus: number;
  style: ContractStyle;
  teamOptionYears?: number;
  playerOptionYears?: number;
};

export type FreeAgentTeamProfile = {
  region: string;
  weather: string;
  recentSuccess: number;
  franchiseHistory: number;
};

const REGIONS = ["Northeast", "Midwest", "South", "West"];
const WEATHER = ["cold", "mild", "warm"];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function createFreeAgentPreferences(seed: number): FreeAgentPreferences {
  const random = createSeededRandom(seed);
  const rawWeights = Array.from({ length: 6 }, () => 0.1 + random());
  const total = rawWeights.reduce((sum, weight) => sum + weight, 0);
  const weights = rawWeights.map((weight) => weight / total);
  return {
    homeRegion: REGIONS[Math.floor(random() * REGIONS.length)],
    preferredWeather: WEATHER[Math.floor(random() * WEATHER.length)],
    preferredYears: 1 + Math.floor(random() * 6),
    weights: {
      geography: weights[0],
      weather: weights[1],
      recentSuccess: weights[2],
      franchiseHistory: weights[3],
      finances: weights[4],
      contractLength: weights[5],
    },
  };
}

export function getPerformanceBonusTarget(position: string) {
  if (position === "QB") return "4,000 passing yards or 30 passing touchdowns";
  if (position === "RB") return "1,000 rushing yards";
  if (["WR", "TE"].includes(position)) return "1,000 receiving yards";
  if (["DE", "DT", "NT", "LB", "OLB", "ILB", "MLB"].includes(position)) {
    return "10 sacks or 100 tackles";
  }
  if (["CB", "FS", "SS", "S"].includes(position)) return "5 interceptions or 80 tackles";
  return "position-specific statistical milestone";
}

export function earnedPerformanceBonus(position: string, stats: StatLine) {
  if (position === "QB") {
    return (stats.passYards ?? 0) >= 4000 || (stats.passTouchdowns ?? 0) >= 30;
  }
  if (position === "RB") return (stats.rushYards ?? 0) >= 1000;
  if (["WR", "TE"].includes(position)) return (stats.receivingYards ?? 0) >= 1000;
  if (["DE", "DT", "NT", "LB", "OLB", "ILB", "MLB"].includes(position)) {
    return (stats.defensiveSacks ?? 0) >= 10 || (stats.tackles ?? 0) >= 100;
  }
  if (["CB", "FS", "SS", "S"].includes(position)) {
    return (stats.interceptions ?? 0) >= 5 || (stats.tackles ?? 0) >= 80;
  }
  return false;
}

export function calculateSalarySchedule(
  annualSalary: number,
  years: number,
  style: ContractStyle,
) {
  if (style === "even" || years <= 1) return Array.from({ length: years }, () => annualSalary);
  const weights = Array.from({ length: years }, (_, index) =>
    style === "front-loaded" ? years - index : index + 1,
  );
  const averageWeight = weights.reduce((sum, weight) => sum + weight, 0) / years;
  return weights.map((weight) => Number((annualSalary * weight / averageWeight).toFixed(2)));
}

export function freeAgentDemand(
  player: { overall: number; age: number; salary: number },
  stats: StatLine[],
) {
  const recent = stats.slice(-3);
  const production = recent.reduce((total, line) => {
    const yards = (line.passYards ?? 0) + (line.rushYards ?? 0) + (line.receivingYards ?? 0);
    const touchdowns = (line.passTouchdowns ?? 0) + (line.rushTouchdowns ?? 0) +
      (line.receivingTouchdowns ?? 0);
    const impact = Math.min(1, yards / 5000) * 0.65 +
      Math.min(1, touchdowns / 40) * 0.25 +
      Math.min(1, (line.defensiveSacks ?? 0) / 20) * 0.1;
    return total + impact / Math.max(1, recent.length);
  }, 0);
  const ageFactor = player.age <= 27 ? 1.12
    : player.age <= 31 ? 1
      : Math.max(0.58, 1 - (player.age - 31) * 0.055);
  const ratingValue = Math.max(0.75, player.salary * 0.85 + Math.max(0, player.overall - 65) * 0.34);
  return Number(clamp(ratingValue * ageFactor * (1 + production * 0.45), 0.75, 55).toFixed(2));
}

export function evaluateFreeAgentOffer(
  demand: number,
  preferences: FreeAgentPreferences,
  team: FreeAgentTeamProfile,
  offer: ContractOffer,
) {
  const locationFit = preferences.homeRegion === team.region ? 1 : 0.25;
  const weatherFit = preferences.preferredWeather === team.weather ? 1 : 0.3;
  const recentSuccess = clamp(team.recentSuccess, 0, 1);
  const franchiseHistory = clamp(team.franchiseHistory, 0, 1);
  const weights = preferences.weights;
  const teamFit = locationFit * weights.geography +
    weatherFit * weights.weather +
    recentSuccess * weights.recentSuccess +
    franchiseHistory * weights.franchiseHistory;
  const compensation = offer.annualSalary +
    (offer.signingBonus / Math.max(1, offer.years)) * 0.7 +
    offer.performanceBonus * 0.15;
  const salaryRatio = compensation / Math.max(0.01, demand);
  const financialThreshold = 1.08 + (weights.finances - 1 / 6) * 0.55 - teamFit * 0.2;
  const lengthThreshold = offer.years >= preferences.preferredYears
    ? 0.94
    : 1 + (preferences.preferredYears - offer.years) * weights.contractLength * 0.12;
  const requiredRatio = financialThreshold * lengthThreshold;
  return {
    accepted: salaryRatio >= requiredRatio,
    requiredAnnualSalary: Number(Math.max(0, demand * requiredRatio).toFixed(2)),
  };
}
