import { POWER_CAP, type PowerId } from "./powers";

export interface LoginReward {
  day: number;
  label: string;
  warCredits?: number;
  goldStars?: number;
  powers?: Partial<Record<PowerId, number>>;
}

export const LOGIN_TRACK: LoginReward[] = [
  { day: 1, label: "+100 WC", warCredits: 100 },
  { day: 2, label: "+15 GS", goldStars: 15 },
  { day: 3, label: "2× Road Landmines +100 WC", warCredits: 100, powers: { road_landmines: 2 } },
  { day: 4, label: "+200 WC +10 GS", warCredits: 200, goldStars: 10 },
  { day: 5, label: "1× EMP Stun + 1× Supply Drop", powers: { emp_stun: 1, supply_drop: 1 } },
  { day: 6, label: "+300 WC +20 GS", warCredits: 300, goldStars: 20 },
  { day: 7, label: "Command Supply Chest", warCredits: 500, goldStars: 40, powers: { a10_carpet_bomb: 1 } },
];

export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function calendarDayDiff(from: string, to: string): number {
  const parse = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1).getTime();
  };
  return Math.round((parse(to) - parse(from)) / 86400000);
}

export function grantPowers(stock: Record<string, number>, add: Partial<Record<PowerId, number>>): Record<string, number> {
  const next = { ...stock };
  for (const [id, count] of Object.entries(add)) {
    next[id] = Math.min(POWER_CAP, (next[id] ?? 0) + (count ?? 0));
  }
  return next;
}
