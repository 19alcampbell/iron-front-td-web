export interface WeeklyBossDef {
  id: string;
  name: string;
  role: string;
  typeId: string;
  hp: number;
}

export const WEEKLY_BOSSES: WeeklyBossDef[] = [
  { id: "iron_leviathan", name: "Iron Leviathan", role: "Armored Siege", typeId: "leviathan_mobile_command_landship", hp: 52000 },
  { id: "phantom_dreadnought", name: "Phantom Dreadnought", role: "Stealth Air", typeId: "phantom_stealth_bomber", hp: 45000 },
  { id: "valkyrie_prime", name: "Valkyrie Prime", role: "Shielded Gunship", typeId: "valkyrie_gunship_fortress", hp: 60000 },
];

export function isoWeekNumber(d = new Date()): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function weeklyBossKey(d = new Date()): string {
  return `${d.getFullYear()}-W${String(isoWeekNumber(d)).padStart(2, "0")}`;
}

export function weeklyBossFor(d = new Date()): WeeklyBossDef {
  return WEEKLY_BOSSES[isoWeekNumber(d) % 3];
}

export const WEEKLY_TIERS = [
  { tier: 1, label: "Break Phase 1", warCredits: 150, goldStars: 0, a10: 0 },
  { tier: 2, label: "Break Phase 2", warCredits: 250, goldStars: 10, a10: 0 },
  { tier: 3, label: "Full Kill", warCredits: 500, goldStars: 30, a10: 1 },
] as const;
