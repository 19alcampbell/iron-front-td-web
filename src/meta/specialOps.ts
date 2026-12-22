export type SpecialOpsId = "reverse" | "half_cash" | "air_assault" | "apopalypse";

export interface SpecialOpsDef {
  id: SpecialOpsId;
  name: string;
  blurb: string;
  ribbon: string;
  warCredits: number;
  goldStars: number;
  waves?: number;
}

export const SPECIAL_OPS: SpecialOpsDef[] = [
  {
    id: "reverse",
    name: "Reverse Path",
    blurb: "Enemies spawn at the exit and march backward.",
    ribbon: "reverse",
    warCredits: 150,
    goldStars: 10,
  },
  {
    id: "half_cash",
    name: "Half Cash",
    blurb: "60 waves. Starting cash, bounties, and wave bonuses are halved.",
    ribbon: "half_cash",
    warCredits: 250,
    goldStars: 15,
    waves: 60,
  },
  {
    id: "air_assault",
    name: "Air Assault",
    blurb: "Air-heavy waves. +25% starting cash.",
    ribbon: "air_superiority",
    warCredits: 200,
    goldStars: 12,
  },
  {
    id: "apopalypse",
    name: "Apopalypse",
    blurb: "60 waves, no pause, random pressure, +20% bounties.",
    ribbon: "apopalypse",
    warCredits: 300,
    goldStars: 20,
    waves: 60,
  },
];

export const specialOpsById = Object.fromEntries(SPECIAL_OPS.map((m) => [m.id, m])) as Record<SpecialOpsId, SpecialOpsDef>;

export const SPECIAL_OPS_RIBBONS = [
  { id: "reverse", label: "Reverse" },
  { id: "half_cash", label: "Half Cash" },
  { id: "air_superiority", label: "Air Superiority" },
  { id: "apopalypse", label: "Apopalypse" },
] as const;
