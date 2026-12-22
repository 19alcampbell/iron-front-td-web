export type PowerId = "road_landmines" | "emp_stun" | "supply_drop" | "a10_carpet_bomb";

export interface PowerDef {
  id: PowerId;
  name: string;
  short: string;
  starter: number;
  warCredits: number;
  goldStars: number;
  hint: string;
  targeted: boolean;
}

export const POWER_CAP = 20;

export const POWERS: PowerDef[] = [
  {
    id: "road_landmines",
    name: "Road Landmines",
    short: "MINES",
    starter: 2,
    warCredits: 120,
    goldStars: 8,
    hint: "Tap a road segment to plant 5 armor-piercing mines.",
    targeted: true,
  },
  {
    id: "emp_stun",
    name: "EMP Stun",
    short: "EMP",
    starter: 1,
    warCredits: 150,
    goldStars: 10,
    hint: "Global pulse: stun troops, slow bosses, strip shields.",
    targeted: false,
  },
  {
    id: "supply_drop",
    name: "Supply Drop",
    short: "DROP",
    starter: 2,
    warCredits: 100,
    goldStars: 6,
    hint: "Instant +$500 tactical cash.",
    targeted: false,
  },
  {
    id: "a10_carpet_bomb",
    name: "A-10 Carpet Bomb",
    short: "A-10",
    starter: 1,
    warCredits: 220,
    goldStars: 15,
    hint: "A-10 sweep deals heavy explosive damage along the road.",
    targeted: false,
  },
];

export const powerById = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<PowerId, PowerDef>;

export function starterPowers(): Record<PowerId, number> {
  return {
    road_landmines: 2,
    emp_stun: 1,
    supply_drop: 2,
    a10_carpet_bomb: 1,
  };
}

export function emptyPowers(): Record<PowerId, number> {
  return {
    road_landmines: 0,
    emp_stun: 0,
    supply_drop: 0,
    a10_carpet_bomb: 0,
  };
}
