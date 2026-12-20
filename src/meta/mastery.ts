import type { TowerStats } from "../game/types";

export interface MasteryUpgrade {
  id: string;
  name: string;
  effect: string;
  cost: number;
  kind: "damage" | "fireRate" | "range" | "ability";
}

export const TOWER_MASTERY: Record<string, MasteryUpgrade[]> = {
  rifle_squad: [
    { id: "damage", name: "Hardened Drill", effect: "+10% Rifle Squad damage", cost: 8, kind: "damage" },
    { id: "fireRate", name: "Rapid Cycle", effect: "+10% Rifle Squad fire rate", cost: 12, kind: "fireRate" },
    { id: "range", name: "Extended Optics", effect: "+8% Rifle Squad range", cost: 10, kind: "range" },
    { id: "ability", name: "Rapid Deployment Doctrine", effect: "Path B Tier 4 ability cooldown -15%", cost: 16, kind: "ability" },
  ],
  sniper_nest: [
    { id: "damage", name: "Match-Grade Loads", effect: "+10% Sniper Nest damage", cost: 8, kind: "damage" },
    { id: "fireRate", name: "Spotter Cadence", effect: "+10% Sniper Nest fire rate", cost: 12, kind: "fireRate" },
    { id: "range", name: "Horizon Glass", effect: "+8% Sniper Nest range", cost: 10, kind: "range" },
    { id: "ability", name: "Supply Drop Relay", effect: "Path B Tier 4 ability cooldown -15%", cost: 16, kind: "ability" },
  ],
  bazooka_team: [
    { id: "damage", name: "Shaped Charge Drill", effect: "+10% Bazooka Team damage", cost: 8, kind: "damage" },
    { id: "fireRate", name: "Fast Hands", effect: "+10% Bazooka Team fire rate", cost: 12, kind: "fireRate" },
    { id: "range", name: "Launcher Sights", effect: "+8% Bazooka Team range", cost: 10, kind: "range" },
    { id: "ability", name: "Rocket Barrage Prep", effect: "Path B Tier 4 ability cooldown -15%", cost: 16, kind: "ability" },
  ],
  flak_cannon: [
    { id: "damage", name: "Proximity Fusing", effect: "+10% Flak Cannon damage", cost: 8, kind: "damage" },
    { id: "fireRate", name: "Belt Feed", effect: "+10% Flak Cannon fire rate", cost: 12, kind: "fireRate" },
    { id: "range", name: "Air-Search Horizon", effect: "+8% Flak Cannon range", cost: 10, kind: "range" },
    { id: "ability", name: "Airspace Control", effect: "Path B Tier 4 ability cooldown -15%", cost: 16, kind: "ability" },
  ],
  mortar_battery: [
    { id: "damage", name: "Heavier Charges", effect: "+10% Mortar Battery damage", cost: 8, kind: "damage" },
    { id: "fireRate", name: "Quick Loader Crew", effect: "+10% Mortar Battery fire rate", cost: 12, kind: "fireRate" },
    { id: "range", name: "Plotting Tables", effect: "+8% Mortar Battery range", cost: 10, kind: "range" },
    { id: "ability", name: "Fire Mission Net", effect: "Path B Tier 4 ability cooldown -15%", cost: 16, kind: "ability" },
  ],
  radar_command_post: [
    { id: "damage", name: "Fire Correction", effect: "+10% Radar support damage bonus", cost: 8, kind: "damage" },
    { id: "fireRate", name: "Uplink Tempo", effect: "+10% Radar aura fire-rate support", cost: 12, kind: "fireRate" },
    { id: "range", name: "Wideband Sweep", effect: "+8% Radar Command Post range", cost: 10, kind: "range" },
    { id: "ability", name: "Orbital Scan Prep", effect: "Path B Tier 4 ability cooldown -15%", cost: 16, kind: "ability" },
  ],
};

export function masteryFor(towerId: string): MasteryUpgrade[] {
  return (
    TOWER_MASTERY[towerId] ?? [
      { id: "damage", name: "Field Hardening", effect: "+10% damage", cost: 8, kind: "damage" },
      { id: "fireRate", name: "Crew Tempo", effect: "+10% fire rate", cost: 12, kind: "fireRate" },
      { id: "range", name: "Optics Kit", effect: "+8% range", cost: 10, kind: "range" },
      { id: "ability", name: "Ability Doctrine", effect: "Ability cooldown -15%", cost: 16, kind: "ability" },
    ]
  );
}

export function hasMastery(owned: Record<string, string[]> | undefined, towerId: string, upgradeId: string): boolean {
  return Boolean(owned?.[towerId]?.includes(upgradeId));
}

export function applyTowerMastery(stats: TowerStats, towerId: string, owned: Record<string, string[]> | undefined): TowerStats {
  const next = { ...stats };
  if (hasMastery(owned, towerId, "damage")) {
    next.damage *= 1.1;
    next.supportBonusDamage *= 1.1;
  }
  if (hasMastery(owned, towerId, "fireRate")) {
    next.fireRate *= 1.1;
    next.supportFireRatePct *= 1.1;
  }
  if (hasMastery(owned, towerId, "range")) next.range *= 1.08;
  return next;
}

export function masteryAbilityCooldown(base: number, towerId: string, owned: Record<string, string[]> | undefined): number {
  return hasMastery(owned, towerId, "ability") ? base * 0.85 : base;
}
