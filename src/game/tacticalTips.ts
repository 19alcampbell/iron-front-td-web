export type ThreatTag = "ARMOR" | "HEAVY ARMOR" | "STEALTH" | "AIR" | "SHIELD" | "MEDIC" | "BOSS";

export interface TacticalTip {
  enemyId: string;
  name: string;
  tags: ThreatTag[];
  danger: string;
  counter: string;
}

export const TACTICAL_TIPS: Record<string, TacticalTip> = {
  armored_apc: {
    enemyId: "armored_apc",
    name: "Armored APC",
    tags: ["ARMOR"],
    danger: "Light armor shrugs off small-arms fire, and the APC drops Riflemen when it is destroyed.",
    counter: "Deploy Bazooka Team, Mortar Battery, Javelin ATGM, or AP/Explosive upgrades.",
  },
  main_battle_tank: {
    enemyId: "main_battle_tank",
    name: "Main Battle Tank",
    tags: ["HEAVY ARMOR"],
    danger: "Heavy armor cuts ballistic damage hard and the tank soaks a long stretch of the track.",
    counter: "Deploy Bazooka Team, Mortar Battery, Javelin ATGM, or AP/Explosive upgrades.",
  },
  reactive_armor_tank: {
    enemyId: "reactive_armor_tank",
    name: "Reactive Armor Tank",
    tags: ["HEAVY ARMOR"],
    danger: "ERA plates absorb the first explosive hits, so a single rocket volley will not finish it.",
    counter: "Use Javelin ATGM Team — top-attack ignores ERA — or a Railgun Emplacement.",
  },
  ghillie_stealth_scout: {
    enemyId: "ghillie_stealth_scout",
    name: "Ghillie Stealth Scout",
    tags: ["STEALTH"],
    danger: "Camouflage makes this scout invisible to standard towers until something reveals it.",
    counter: "Place a Radar Command Post, or counter with Drone Operator Squad or Flamethrower Bunker.",
  },
  airborne_commando: {
    enemyId: "airborne_commando",
    name: "Airborne Commando",
    tags: ["STEALTH"],
    danger: "Commandos drop in under stealth and slip past towers that cannot see camouflage.",
    counter: "Place a Radar Command Post, or counter with Drone Operator Squad or Flamethrower Bunker.",
  },
  phantom_stealth_bomber: {
    enemyId: "phantom_stealth_bomber",
    name: "Phantom Stealth Bomber",
    tags: ["STEALTH", "AIR"],
    danger: "This bomber is both airborne and stealthed, so ground guns and unrevealed fire miss it.",
    counter: "Reveal it with Radar Command Post, then hit it with Flak Cannon or Attack Helicopter.",
  },
  attack_chopper: {
    enemyId: "attack_chopper",
    name: "Attack Chopper",
    tags: ["AIR"],
    danger: "Ground-only towers cannot target aircraft, so choppers fly the lane untouched.",
    counter: "Build Flak Cannon, Attack Helicopter, or AA upgrades.",
  },
  recon_drone: {
    enemyId: "recon_drone",
    name: "Recon Drone",
    tags: ["STEALTH", "AIR"],
    danger: "These stealthed aircraft slip past towers that cannot see camouflage, and ground guns cannot target them.",
    counter: "Use Radar or Tier 2+ AA, then finish them with Flak Cannon or Attack Helicopter.",
  },
  riot_shield_trooper: {
    enemyId: "riot_shield_trooper",
    name: "Riot Shield Trooper",
    tags: ["SHIELD", "ARMOR"],
    danger: "The ballistic shield blocks the opening hits and lets the column push through rifle fire.",
    counter: "Shred shields with Heavy MG Nest, or blast through with Mortar or Bazooka.",
  },
  field_medic: {
    enemyId: "field_medic",
    name: "Field Medic",
    tags: ["MEDIC"],
    danger: "Medics heal nearby enemies on the track and undo damage your line just dealt.",
    counter: "Set a Sniper Nest to Strong targeting so Medics are picked off first.",
  },
  technical_gun_truck: {
    enemyId: "technical_gun_truck",
    name: "Technical Gun Truck",
    tags: ["ARMOR"],
    danger: "This fast truck deploys two Riflemen when destroyed, so a clean kill still leaves infantry.",
    counter: "Pair anti-vehicle towers with splash damage or Heavy MG cleanup.",
  },
  shielded_siege_walker: {
    enemyId: "shielded_siege_walker",
    name: "Shielded Siege Walker",
    tags: ["SHIELD"],
    danger: "Its energy shield regenerates, so slow fire never reaches the walker underneath.",
    counter: "Strip shields fast with Cryo/EMP Tower and heavy AP fire.",
  },
  m1_titan_heavy_dropship: {
    enemyId: "m1_titan_heavy_dropship",
    name: "M1-Titan Heavy Dropship",
    tags: ["BOSS", "AIR", "HEAVY ARMOR"],
    danger: "Boss Intel: the Titan is a heavy-armor aircraft that shrugs off ordinary ground fire.",
    counter: "Stack Flak, AA upgrades, and AP damage, and save a General Active Ability for the dropship.",
  },
  valkyrie_gunship_fortress: {
    enemyId: "valkyrie_gunship_fortress",
    name: "Valkyrie Gunship Fortress",
    tags: ["BOSS", "AIR"],
    danger: "Boss Intel: the Valkyrie is an airborne fortress that ground-only towers cannot touch.",
    counter: "Bring Flak Cannon, Attack Helicopter, and AA upgrades, and hold a General Active Ability for the boss.",
  },
  leviathan_mobile_command_landship: {
    enemyId: "leviathan_mobile_command_landship",
    name: "Leviathan Mobile Command Landship",
    tags: ["BOSS", "HEAVY ARMOR"],
    danger: "Boss Intel: the Leviathan is a heavy-armor landship that outlasts ordinary anti-armor fire.",
    counter: "Focus Javelin, Railgun, and explosive upgrades, and trigger a General Active Ability on the landship.",
  },
};

export const PREVIEW_TAGS: ThreatTag[] = ["ARMOR", "STEALTH", "AIR", "BOSS"];

export function tipForEnemy(enemyId: string): TacticalTip | null {
  return TACTICAL_TIPS[enemyId] ?? null;
}

export function previewTagsForEnemies(enemyIds: string[]): ThreatTag[] {
  const found = new Set<ThreatTag>();
  for (const id of enemyIds) {
    const tip = TACTICAL_TIPS[id];
    if (!tip) continue;
    for (const tag of tip.tags) {
      if (tag === "HEAVY ARMOR") found.add("ARMOR");
      else if (PREVIEW_TAGS.includes(tag)) found.add(tag);
    }
  }
  return PREVIEW_TAGS.filter((tag) => found.has(tag));
}

export function enemyForPreviewTag(enemyIds: string[], tag: ThreatTag): string | null {
  for (const id of enemyIds) {
    const tip = TACTICAL_TIPS[id];
    if (!tip) continue;
    if (tip.tags.includes(tag) || (tag === "ARMOR" && tip.tags.includes("HEAVY ARMOR"))) return id;
  }
  return null;
}
