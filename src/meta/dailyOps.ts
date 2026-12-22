import { PLAYABLE_MAPS } from "../game/assets";
import type { DifficultyId } from "../game/types";

export interface DailyOp {
  date: string;
  mapId: string;
  difficulty: DifficultyId;
  modifier: string;
  modifierId: "armored" | "air" | "fast" | "hvt";
  rewardWc: number;
  rewardGs: number;
}

const MODS = [
  { id: "armored" as const, name: "Armored Assault" },
  { id: "air" as const, name: "Air Superiority" },
  { id: "fast" as const, name: "Fast Front" },
  { id: "hvt" as const, name: "High-Value Targets" },
];

const DIFFS: DifficultyId[] = ["easy", "medium", "hard"];

export function todayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hashDate(date: string): number {
  let h = 2166136261;
  for (let i = 0; i < date.length; i++) {
    h ^= date.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailyOpFor(date = todayKey()): DailyOp {
  const maps = [...PLAYABLE_MAPS];
  const h = hashDate(date);
  const mod = MODS[h % MODS.length];
  return {
    date,
    mapId: maps[h % maps.length] ?? "boot_camp_proving_grounds",
    difficulty: DIFFS[(h >>> 3) % DIFFS.length],
    modifier: mod.name,
    modifierId: mod.id,
    rewardWc: 350,
    rewardGs: 25,
  };
}

export function msUntilTomorrow(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

export function formatCountdown(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
