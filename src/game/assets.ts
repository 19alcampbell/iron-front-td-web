const cache = new Map<string, HTMLImageElement>();
let ready: Promise<void> | null = null;

export function artUrl(path: string): string {
  const clean = path.replace(/^\/+/, "");
  return `${import.meta.env.BASE_URL}art/${clean}`;
}

export function publicUrl(path: string): string {
  const clean = path.replace(/^\/+/, "");
  return `${import.meta.env.BASE_URL}${clean}`;
}

export function getArt(path: string): HTMLImageElement | null {
  const img = cache.get(path);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

function loadOne(path: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = artUrl(path);
    cache.set(path, img);
  });
}

const TOWERS = [
  "rifle_squad",
  "sniper_nest",
  "bazooka_team",
  "flak_cannon",
  "mortar_battery",
  "radar_command_post",
  "flamethrower_bunker",
  "cryo_emp_tower",
  "naval_gunboat",
  "supply_depot",
  "combat_engineer",
  "attack_helicopter",
  "airstrike_hangar",
  "railgun_emplacement",
  "heavy_mg_nest",
  "drone_operator_squad",
  "ranger_barracks",
  "javelin_atgm_team",
];
const TIERS = ["t0", "a1", "a2", "a3", "a4", "b1", "b2", "b3", "b4"];
const ENEMIES = [
  "rifleman",
  "shock_trooper",
  "ghillie_stealth_scout",
  "field_medic",
  "armored_crew",
  "recon_humvee",
  "rocket_buggy",
  "armored_apc",
  "main_battle_tank",
  "reactive_armor_tank",
  "shielded_siege_walker",
  "recon_drone",
  "attack_chopper",
  "cargo_transport",
];
const BOSSES = [
  "m1_titan_heavy_dropship",
  "valkyrie_gunship_fortress",
  "phantom_stealth_bomber",
  "leviathan_mobile_command_landship",
];
const HEROES = [
  "sgt_vance_ironclad",
  "maj_elena_valkyrie_rostova",
  "capt_marcus_voltaic_cole",
  "col_ghost_mercer",
  "gen_quartermaster_brooks",
];
const SKINS = ["default", "common", "winter", "mastery"];

export function towerTierKey(pathA: number, pathB: number): string {
  if (pathA <= 0 && pathB <= 0) return "t0";
  if (pathA >= pathB) return `a${pathA}`;
  return `b${pathB}`;
}

export const PAINTED_ANCHOR = { x: 0.5, y: 0.58 };

const PAINTED_UNITS = new Set([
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
  "rifleman",
  "recon_humvee",
  "armored_apc",
  "main_battle_tank",
  "attack_chopper",
  "leviathan_mobile_command_landship",
  "field_medic",
  "ghillie_stealth_scout",
  "rocket_buggy",
  "reactive_armor_tank",
  "shielded_siege_walker",
  "m1_titan_heavy_dropship",
  "valkyrie_gunship_fortress",
  "phantom_stealth_bomber",
  "shock_sprinter",
  "riot_shield_trooper",
  "technical_gun_truck",
  "airborne_commando",
]);

export function paintedSprite(id: string): string | null {
  return PAINTED_UNITS.has(id) ? `painted-sprites-v2/${id}.png` : null;
}

export function towerIconPath(id: string): string {
  return `tower-icons/${id}.png`;
}

export function towerIconUrl(id: string): string {
  return publicUrl(`assets/tower-icons/${id}.png`);
}

export function enemyIconPath(id: string): string {
  return paintedSprite(id) ?? `Enemies.atlas/${id}.png`;
}

export function bossSprite(typeId: string, hp: number, maxHp: number): string {
  const painted = paintedSprite(typeId);
  if (painted) return painted;
  const ratio = maxHp <= 0 ? 1 : hp / maxHp;
  if (ratio > 0.75) return `Enemies.atlas/${typeId}.png`;
  if (ratio > 0.5) return `Enemies.atlas/${typeId}_dmg75.png`;
  if (ratio > 0.25) return `Enemies.atlas/${typeId}_dmg50.png`;
  return `Enemies.atlas/${typeId}_dmg25.png`;
}

export const PAINTED_BOOT_CAMP_MAP = "painted-sprites-v2/maps/boot_camp_proving_grounds_bg_web.jpg";
export const PAINTED_MAPS: Record<string, string> = {
  boot_camp_proving_grounds: PAINTED_BOOT_CAMP_MAP,
  coastal_airbase: "painted-sprites-v2/maps/coastal_airbase_bg_web.jpg",
  desert_highway: "painted-sprites-v2/maps/desert_highway_bg_web.jpg",
  river_crossing: "painted-sprites-v2/maps/river_crossing_bg_web.jpg",
  alpine_pass: "painted-sprites-v2/maps/alpine_pass_bg_web.jpg",
  refinery_complex: "painted-sprites-v2/maps/refinery_complex_bg_web.jpg",
  urban_gridlock: "painted-sprites-v2/maps/urban_gridlock_bg_web.jpg",
  carrier_strike_group: "painted-sprites-v2/maps/carrier_strike_group_bg_web.jpg",
  forward_operating_base: "painted-sprites-v2/maps/forward_operating_base_bg_web.jpg",
  frozen_missile_silo: "painted-sprites-v2/maps/frozen_missile_silo_bg_web.jpg",
};

export const PLAYABLE_MAPS = new Set(Object.keys(PAINTED_MAPS));

export function paintedMapPath(mapId: string): string | null {
  return PAINTED_MAPS[mapId] ?? null;
}

export function paintedMapThumb(mapId: string): string | null {
  return PAINTED_MAPS[mapId] ? `painted-sprites-v2/maps/thumbs/${mapId}_thumb.jpg` : null;
}

export function heroPortraitPath(heroId: string): string {
  return `painted-sprites-v2/heroes/portrait_${heroId}.png`;
}

export function heroUnitSprite(heroId: string): string {
  return `painted-sprites-v2/heroes/hero_${heroId}.png`;
}

export function heroSkinSprite(heroId: string, skinName: string, skins: string[], skinIds: string[]): string {
  const idx = Math.max(0, skins.indexOf(skinName));
  const id = skinIds[idx] ?? `skin_${heroId}_default`;
  const suffix = SKINS.find((s) => id.endsWith(`_${s}`)) ?? "default";
  return `Heroes.atlas/skin_${heroId}_${suffix}.png`;
}

export function loadArt(): Promise<void> {
  if (ready) return ready;
  const paths = [
    "Maps.atlas/boot_camp_proving_grounds_bg.png",
    PAINTED_BOOT_CAMP_MAP,
    PAINTED_MAPS.coastal_airbase,
    PAINTED_MAPS.desert_highway,
    PAINTED_MAPS.river_crossing,
    PAINTED_MAPS.alpine_pass,
    PAINTED_MAPS.refinery_complex,
    PAINTED_MAPS.urban_gridlock,
    PAINTED_MAPS.carrier_strike_group,
    PAINTED_MAPS.forward_operating_base,
    PAINTED_MAPS.frozen_missile_silo,
    ...Object.keys(PAINTED_MAPS).map((id) => `painted-sprites-v2/maps/thumbs/${id}_thumb.jpg`),
    "VFX.atlas/prop_sandbag_light_intact.png",
    "VFX.atlas/prop_sandbag_light_cleared.png",
    "VFX.atlas/proj_bullet_tracer.png",
    "VFX.atlas/proj_sniper_ap.png",
    "VFX.atlas/proj_rocket.png",
    "VFX.atlas/proj_mortar_shell.png",
    "VFX.atlas/proj_flak_shell.png",
    "VFX.atlas/vfx_muzzle_flash.png",
    "VFX.atlas/vfx_flak_burst.png",
    "VFX.atlas/vfx_radar_pulse.png",
    "VFX.atlas/vfx_stealth_strip.png",
    "VFX.atlas/vfx_crater_decal.png",
    "UI.atlas/badge_stealth.png",
    "UI.atlas/badge_air.png",
    "UI.atlas/badge_heavy_armor.png",
    "UI.atlas/badge_light_armor.png",
    "UI.atlas/badge_era_armor.png",
    "UI.atlas/badge_field_repair.png",
    "UI.atlas/badge_energy_shield.png",
    "UI.atlas/ui_confirm_check.png",
    "UI.atlas/ui_cancel_x.png",
    "UI.atlas/ui_range_valid.png",
    "UI.atlas/ui_range_invalid.png",
    "UI.atlas/ui_war_credit.png",
    "UI.atlas/ui_gold_star.png",
    "UI.atlas/ui_streak_shield.png",
    "Shop.atlas/shop_gold_stars_100.png",
    "Shop.atlas/shop_gold_stars_550.png",
    "Shop.atlas/shop_gold_stars_1200.png",
    "Shop.atlas/shop_gold_stars_2500.png",
    "Shop.atlas/shop_goldstars_tier5.png",
    "Shop.atlas/shop_recruit_starter_pack.png",
    "Shop.atlas/shop_supporter_pack.png",
  ];
  for (let i = 0; i < 4; i++) paths.push(`VFX.atlas/vfx_explosion_${i}.png`);
  for (let i = 0; i < 3; i++) paths.push(`VFX.atlas/vfx_hatch_open_${i}.png`);
  for (let i = 0; i < 4; i++) paths.push(`VFX.atlas/vfx_parachute_drop_${i}.png`);
  const paintedOnlyTowers = new Set(["heavy_mg_nest", "drone_operator_squad", "ranger_barracks", "javelin_atgm_team"]);
  for (const tower of TOWERS) {
    const painted = paintedSprite(tower);
    if (painted) paths.push(painted);
    if (paintedOnlyTowers.has(tower)) continue;
    for (const tier of TIERS) {
      paths.push(`Towers.atlas/${tower}_base_${tier}.png`);
      paths.push(`Towers.atlas/${tower}_turret_${tier}.png`);
    }
  }
  for (const id of PAINTED_UNITS) {
    const painted = paintedSprite(id);
    if (painted) paths.push(painted);
  }
  for (const enemy of ENEMIES) paths.push(`Enemies.atlas/${enemy}.png`);
  for (const boss of BOSSES) {
    paths.push(`Enemies.atlas/${boss}.png`);
    paths.push(`Enemies.atlas/${boss}_dmg75.png`);
    paths.push(`Enemies.atlas/${boss}_dmg50.png`);
    paths.push(`Enemies.atlas/${boss}_dmg25.png`);
  }
  for (const hero of HEROES) {
    paths.push(heroPortraitPath(hero));
    paths.push(heroUnitSprite(hero));
    paths.push(`Heroes.atlas/portrait_${hero}.png`);
    for (const skin of SKINS) paths.push(`Heroes.atlas/skin_${hero}_${skin}.png`);
  }
  ready = Promise.all(paths.map(loadOne)).then(() => undefined);
  return ready;
}
