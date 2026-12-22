import type { DifficultyId, Enemy, PlacedTower, SpecialOpsId } from "../game/types";

const RUN_KEY = "iron-front-td-run-v1";

export interface ActiveRunSave {
  version: 1;
  mapId: string;
  difficulty: DifficultyId;
  isDailyOp?: boolean;
  continueUsed?: boolean;
  freeplay?: boolean;
  specialOps?: SpecialOpsId | null;
  sandbox?: boolean;
  weeklyBoss?: boolean;
  heroId: string | null;
  consumables: string[];
  cash: number;
  lives: number;
  maxLives: number;
  wave: number;
  endWave: number;
  waveActive: boolean;
  time: number;
  towers: PlacedTower[];
  enemies: Enemy[];
  spawnQueue: { at: number; typeId: string; stealthInherit: boolean }[];
  obstacles: { id: number; cleared: boolean; cost: number }[];
  heroXp: number;
  heroLevel: number;
  autoStart: boolean;
  consumableUses: Record<string, number>;
  enemiesDestroyed: number;
  stealthDestroyed: number;
  heavyDestroyed: number;
  airDestroyed: number;
  bossesDefeated: number;
  titanDefeated: boolean;
  abilitiesUsed: number;
  bailoutsQuick: number;
  damageByTower: Record<string, number>;
  cashSpentByTower: Record<string, number>;
  leaks: number;
  discovered: string[];
  firstTowerOfType: string[];
  nextId: number;
  awardedWaves: number[];
  timestamp: number;
}

export function loadActiveRun(): ActiveRunSave | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRunSave;
    if (!parsed || parsed.version !== 1 || !parsed.mapId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function persistActiveRun(run: ActiveRunSave): void {
  localStorage.setItem(RUN_KEY, JSON.stringify(run));
}

export function clearActiveRun(): void {
  localStorage.removeItem(RUN_KEY);
}
