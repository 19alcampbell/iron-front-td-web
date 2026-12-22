export interface ArmoryTechDef {
  id: string;
  name: string;
  blurb: string;
  ranks: { cost: number; label: string }[];
}

export const ARMORY_TECH: ArmoryTechDef[] = [
  {
    id: "logistics",
    name: "Logistics",
    blurb: "Starting Cash",
    ranks: [
      { cost: 150, label: "+10% starting cash" },
      { cost: 350, label: "+20% starting cash" },
      { cost: 700, label: "+30% starting cash" },
    ],
  },
  {
    id: "ordnance",
    name: "Heavy Ordnance",
    blurb: "Tower Damage",
    ranks: [
      { cost: 200, label: "+5% all tower damage" },
      { cost: 450, label: "+10% all tower damage" },
      { cost: 900, label: "+15% all tower damage" },
    ],
  },
  {
    id: "optics",
    name: "Optics Network",
    blurb: "Tower Range",
    ranks: [
      { cost: 180, label: "+5% all tower range" },
      { cost: 400, label: "+10% all tower range" },
      { cost: 800, label: "+15% all tower range" },
    ],
  },
  {
    id: "academy",
    name: "Officer Academy",
    blurb: "Hero Auto-XP",
    ranks: [
      { cost: 160, label: "+15% Hero XP" },
      { cost: 380, label: "+30% Hero XP" },
      { cost: 750, label: "+50% Hero XP" },
    ],
  },
  {
    id: "salvage",
    name: "Salvage Crews",
    blurb: "Tower Sell Refund",
    ranks: [
      { cost: 150, label: "78% sell refund" },
      { cost: 350, label: "85% sell refund" },
    ],
  },
  {
    id: "perimeter",
    name: "Fortified Perimeter",
    blurb: "Starting Lives",
    ranks: [
      { cost: 200, label: "+25 starting lives" },
      { cost: 450, label: "+50 starting lives" },
    ],
  },
];

export function armoryRank(ranks: Record<string, number> | undefined, id: string): number {
  return Math.max(0, ranks?.[id] ?? 0);
}
