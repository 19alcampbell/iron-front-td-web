import towersJson from "../data/towers.json";
import enemiesJson from "../data/enemies.json";
import mapsJson from "../data/maps-and-modes.json";
import heroesJson from "../data/heroes-and-meta.json";
import balanceJson from "../data/tower-balance.json";
import wavesJson from "../data/waves-1-85.json";
import economyJson from "../data/economy-config.json";
import metaJson from "../data/meta-economy.json";
import { MAP_COORDS, MAP_COORDS_INDEX } from "../data/mapCoords";
import type { DamageType, DifficultyId, TowerStats, TraitId } from "./types";

export const towersDesign = towersJson;
export const enemiesDesign = enemiesJson;
export const mapsDesign = mapsJson;
export const heroesDesign = heroesJson;
export const balance = balanceJson;
export const wavesData = wavesJson;
export const economy = economyJson;
export const meta = metaJson;
export const mapCoords = MAP_COORDS;
export const mapCoordsIndex = MAP_COORDS_INDEX;

export const MVP_TOWERS = [
  "rifle_squad",
  "sniper_nest",
  "bazooka_team",
  "flak_cannon",
  "mortar_battery",
  "radar_command_post",
  "flamethrower_bunker",
  "supply_depot",
  "combat_engineer",
  "attack_helicopter",
  "airstrike_hangar",
  "naval_gunboat",
  "cryo_emp_tower",
  "railgun_emplacement",
  "heavy_mg_nest",
  "drone_operator_squad",
  "ranger_barracks",
  "javelin_atgm_team",
] as const;

export const TILE = 40;
export const MAP_W = 1280;
export const MAP_H = 720;

const bootBalance = economy.mapBalance.maps.find((m) => m.mapId === "boot_camp_proving_grounds");
export const MAP_SPEED_MULTIPLIER = bootBalance?.mapSpeedMultiplier ?? 1.75;
export const MAP_ENEMY_SPEED_MODIFIER = bootBalance?.mapEnemySpeedModifier ?? 1;

export function mapSpeedMultiplier(mapId?: string): number {
  const row = economy.mapBalance.maps.find((m) => m.mapId === (mapId ?? "boot_camp_proving_grounds"));
  return row?.mapSpeedMultiplier ?? MAP_SPEED_MULTIPLIER;
}

export function mapEnemySpeedModifier(mapId?: string): number {
  const row = economy.mapBalance.maps.find((m) => m.mapId === (mapId ?? "boot_camp_proving_grounds"));
  return row?.mapEnemySpeedModifier ?? MAP_ENEMY_SPEED_MODIFIER;
}

export type BalanceTower = (typeof balanceJson.towers)[number];
export type WaveDef = (typeof wavesJson.waves)[number];
export type EnemyDef = (typeof wavesJson.enemies)[number];
export type HeroDef = (typeof heroesJson.heroes)[number];
export type MapDef = (typeof mapsJson.maps)[number];

export const towerById = Object.fromEntries(balance.towers.map((t) => [t.id, t]));
export const designTowerById = Object.fromEntries(towersDesign.map((t) => [t.id, t]));
export const enemyById = Object.fromEntries(wavesData.enemies.map((e) => [e.id, e]));
export const enemyDesignById = Object.fromEntries(enemiesDesign.enemies.map((e) => [e.id, e]));
export const heroById = Object.fromEntries(heroesDesign.heroes.map((h) => [h.id, h]));
export const mapById = Object.fromEntries(mapsDesign.maps.map((m) => [m.id, m]));

export function normalizeDifficulty(raw: string | null | undefined): DifficultyId {
  if (raw === "ironman" || raw === "black_ops" || raw === "impoppable") return "ironman";
  if (raw === "medium" || raw === "hard" || raw === "easy") return raw;
  return "easy";
}

export function difficultyValue<T>(table: object | undefined, difficulty: DifficultyId, fallback: T): T {
  if (!table) return fallback;
  const rec = table as Record<string, T | undefined>;
  if (rec[difficulty] !== undefined) return rec[difficulty] as T;
  if (difficulty === "ironman") {
    if (rec.black_ops !== undefined) return rec.black_ops as T;
    if (rec.impoppable !== undefined) return rec.impoppable as T;
  }
  return fallback;
}

export const DIFFICULTIES = economy.difficulty_modes.map((mode) => {
  const id = normalizeDifficulty(mode.id);
  return {
    ...mode,
    id,
    label: id === "ironman" ? "Ironman" : mode.label,
  };
});
export const difficultyById = Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d])) as Record<
  DifficultyId,
  (typeof DIFFICULTIES)[number]
>;

export function difficultyLabel(raw: string): string {
  return difficultyById[normalizeDifficulty(raw)]?.label ?? raw;
}

export function xpToNext(rank: number): number {
  return Math.round(100 * Math.pow(rank, 1.35));
}

export function rankTitle(rank: number): string {
  const titles = meta.commandRank.titles;
  for (const t of titles) {
    if (rank >= t.ranks[0] && rank <= t.ranks[1]) return t.title;
  }
  return "Recruit";
}

export function round5(value: number): number {
  return Math.floor(value / 5 + 0.5) * 5;
}

export function priceOf(base: number, difficulty: DifficultyId | string): number {
  const id = normalizeDifficulty(difficulty);
  const scaled = base * difficultyById[id].price_multiplier;
  return round5(scaled);
}

export function obstacleClearCost(difficulty: DifficultyId | string): number {
  const id = normalizeDifficulty(difficulty);
  const row = economy.mapBalance.maps.find((m) => m.mapId === "boot_camp_proving_grounds");
  const costs = row?.obstacleRemoval.obstacles[0]?.costByDifficulty as Record<string, number> | undefined;
  return difficultyValue<number>(costs, id, priceOf(150, id));
}

function asStats(raw: Record<string, unknown>, fallbackCost = 0): TowerStats {
  const support = (raw.support_buff ?? {}) as Record<string, number | boolean>;
  return {
    cost: Number(raw.cost ?? fallbackCost),
    damage: Number(raw.damage ?? 0),
    fireRate: Number(raw.fire_rate ?? 0),
    pierce: Number(raw.pierce ?? 1),
    range: Number(raw.range ?? 4),
    splash: Number(raw.splash_radius ?? 0),
    damageType: (raw.damage_type as DamageType) ?? "ballistic",
    canHitAir: Boolean(raw.can_hit_air),
    stealthDetect: Boolean(raw.stealth_detect),
    hitsStealthIndirect: Boolean(raw.hits_stealth_indirect),
    stripsStealth: Boolean(raw.strips_stealth),
    hitsHeavyArmor: Boolean(raw.hits_heavy_armor),
    bossDamageMult: Number(raw.boss_damage_mult ?? 1),
    supportRangePct: Number(support.range_pct ?? 0),
    supportFireRatePct: Number(support.fire_rate_pct ?? 0),
    supportStealthAura: Boolean(support.stealth_aura),
    supportBonusDamage: Number(support.bonus_damage ?? 0),
    combinedArmsExtra: Number(support.combined_arms_extra_fire_rate_pct ?? 0),
    auraRadiusPct: Number(support.aura_radius_pct ?? 0),
  };
}

export function pathStats(towerId: string, path: "A" | "B", tier: number): TowerStats {
  const tower = towerById[towerId];
  if (!tower) throw new Error(`Unknown tower ${towerId}`);
  if (tier <= 0) return asStats(tower.base as unknown as Record<string, unknown>);
  const list = path === "A" ? tower.pathA : tower.pathB;
  const row = list[Math.min(tier, 4) - 1];
  return asStats(row as unknown as Record<string, unknown>);
}

export function upgradeCost(towerId: string, path: "A" | "B", nextTier: number): number {
  const tower = towerById[towerId];
  const list = path === "A" ? tower.pathA : tower.pathB;
  return list[nextTier - 1]?.cost ?? 0;
}

export function canUpgrade(pathA: number, pathB: number, path: "A" | "B"): boolean {
  const nextA = path === "A" ? pathA + 1 : pathA;
  const nextB = path === "B" ? pathB + 1 : pathB;
  if (path === "A" && pathA >= 4) return false;
  if (path === "B" && pathB >= 4) return false;
  if (nextA >= 3 && nextB >= 3) return false;
  return true;
}

export function mergeStats(towerId: string, pathA: number, pathB: number): TowerStats {
  const a = pathStats(towerId, "A", pathA);
  const b = pathStats(towerId, "B", pathB);
  const base = pathStats(towerId, "A", 0);
  const pickMax = (x: number, y: number, z: number) => Math.max(x, y, z);
  const dmgType =
    a.damageType === "ap_thermal" || b.damageType === "ap_thermal"
      ? "ap_thermal"
      : a.damageType === "ballistic+explosive" || b.damageType === "ballistic+explosive"
        ? "ballistic+explosive"
        : pathA >= pathB
          ? a.damageType
          : b.damageType;
  return {
    cost: base.cost,
    damage: pickMax(a.damage, b.damage, base.damage),
    fireRate: pickMax(a.fireRate, b.fireRate, base.fireRate),
    pierce: pickMax(a.pierce, b.pierce, base.pierce),
    range: pickMax(a.range, b.range, base.range),
    splash: pickMax(a.splash, b.splash, base.splash),
    damageType: dmgType,
    canHitAir: a.canHitAir || b.canHitAir || base.canHitAir,
    stealthDetect: a.stealthDetect || b.stealthDetect || base.stealthDetect,
    hitsStealthIndirect: a.hitsStealthIndirect || b.hitsStealthIndirect || base.hitsStealthIndirect,
    stripsStealth: a.stripsStealth || b.stripsStealth,
    hitsHeavyArmor: a.hitsHeavyArmor || b.hitsHeavyArmor || base.hitsHeavyArmor,
    bossDamageMult: Math.max(a.bossDamageMult, b.bossDamageMult, 1),
    supportRangePct: Math.max(a.supportRangePct, b.supportRangePct),
    supportFireRatePct: Math.max(a.supportFireRatePct, b.supportFireRatePct),
    supportStealthAura: a.supportStealthAura || b.supportStealthAura,
    supportBonusDamage: Math.max(a.supportBonusDamage, b.supportBonusDamage),
    combinedArmsExtra: Math.max(a.combinedArmsExtra, b.combinedArmsExtra),
    auraRadiusPct: Math.max(a.auraRadiusPct, b.auraRadiusPct),
  };
}

export function waveDef(wave: number): WaveDef {
  if (wave <= 85) {
    const found = wavesData.waves.find((w) => w.wave === wave);
    if (found) return found;
  }
  const base = wavesData.waves[wavesData.waves.length - 1];
  const extra = wave - 85;
  return {
    ...base,
    wave,
    pop_cash_multiplier: 0.1,
    groups: [
      { enemy_id: "leviathan_mobile_command_landship", count: wave % 10 === 0 ? 1 : 0, spacing_sec: 8, start_delay_sec: 0 },
      { enemy_id: "valkyrie_gunship_fortress", count: wave % 5 === 0 ? 1 : 0, spacing_sec: 6, start_delay_sec: 2 },
      { enemy_id: "phantom_stealth_bomber", count: wave >= 90 ? 2 + Math.floor(extra / 3) : 0, spacing_sec: 2.4, start_delay_sec: 1 },
      { enemy_id: "m1_titan_heavy_dropship", count: 1 + Math.floor(extra / 4), spacing_sec: 5, start_delay_sec: 0 },
      { enemy_id: "shielded_siege_walker", count: 8 + extra, spacing_sec: 1.1, start_delay_sec: 3 },
      { enemy_id: "reactive_armor_tank", count: 10 + extra, spacing_sec: 0.9, start_delay_sec: 2 },
      { enemy_id: "main_battle_tank", count: 6 + extra, spacing_sec: 1.2, start_delay_sec: 1 },
    ].filter((g) => g.count > 0),
    milestone_note: wave === 100 ? "BLACK OPS FINALE" : `Freeplay Wave ${wave}`,
  };
}

export function hpScaleForWave(wave: number): number {
  if (wave <= 85) return 1;
  return Math.pow(1.055, wave - 85);
}

export function speedScaleForWave(wave: number): number {
  if (wave <= 85) return 1;
  return Math.min(1.45, 1 + 0.02 * (wave - 85));
}

export function popCashMultiplier(wave: number): number {
  if (wave <= 15) return 1;
  if (wave <= 25) return 0.85;
  if (wave <= 40) return 0.72;
  if (wave <= 60) return 0.62;
  if (wave <= 85) return 0.55;
  return 1;
}

export function midgameHpMultiplier(wave: number, stealthAir: boolean): number {
  if (stealthAir || wave < 20 || wave > 35) return 1;
  return 1.12;
}

export function traitLabel(trait: TraitId | string): string {
  const map: Record<string, string> = {
    heavy_armor: "Heavy Armor",
    light_armor: "Light Armor",
    era_armor: "ERA",
    air: "Air",
    stealth: "Stealth",
    field_repair: "Field-Repair",
    energy_shield: "Energy Shield",
  };
  return map[trait] ?? trait;
}

export const HERO_LEVEL_XP: Record<number, number> = heroesDesign.heroSystem.levelCurveCumulativeXp as unknown as Record<
  number,
  number
>;

export function heroLevelFromXp(xp: number): number {
  let level = 1;
  for (let i = 1; i <= 20; i++) {
    if (xp >= (HERO_LEVEL_XP[i] ?? 0)) level = i;
  }
  return level;
}

export const CONSUMABLES = meta.shop.consumables;
export const ACHIEVEMENTS = meta.achievements.list;
export const DAILY_TRACK = meta.dailyRewards.sevenDayTrack;
export const PERK_BRANCHES = heroesDesign.commandPerks.branches;
export const MATCH_REWARDS = meta.matchRewards;
export const COMMAND_XP = meta.commandRank;
