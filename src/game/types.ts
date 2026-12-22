export type DifficultyId = "easy" | "medium" | "hard" | "ironman";
export type SpecialOpsId = "reverse" | "half_cash" | "air_assault" | "apopalypse";
export type PowerId = "road_landmines" | "emp_stun" | "supply_drop" | "a10_carpet_bomb";
export type TargetingMode = "first" | "last" | "close" | "strong" | "target_zone";
export type DamageType =
  | "ballistic"
  | "explosive"
  | "ap_thermal"
  | "thermal"
  | "anti_air"
  | "emp_cryo"
  | "support"
  | "ballistic+explosive";

export type TraitId =
  | "heavy_armor"
  | "light_armor"
  | "era_armor"
  | "air"
  | "stealth"
  | "field_repair"
  | "energy_shield";

export interface Vec2 {
  x: number;
  y: number;
}

export interface TowerStats {
  cost: number;
  damage: number;
  fireRate: number;
  pierce: number;
  range: number;
  splash: number;
  damageType: DamageType;
  canHitAir: boolean;
  stealthDetect: boolean;
  hitsStealthIndirect: boolean;
  stripsStealth: boolean;
  hitsHeavyArmor: boolean;
  bossDamageMult: number;
  supportRangePct: number;
  supportFireRatePct: number;
  supportStealthAura: boolean;
  supportBonusDamage: number;
  combinedArmsExtra: number;
  auraRadiusPct: number;
}

export interface PlacedTower {
  id: number;
  typeId: string;
  x: number;
  y: number;
  pathA: number;
  pathB: number;
  targeting: TargetingMode;
  cooldown: number;
  spent: number;
  damageDealt: number;
  kills: number;
  angle: number;
  recoil: number;
  shotCount: number;
  abilityCd: number;
  abilityMax: number;
  targetZone: Vec2 | null;
  onHighGround: boolean;
  isHero: boolean;
  heroId?: string;
  fireteamUntil: number;
  jammed: boolean;
}

export interface Enemy {
  id: number;
  typeId: string;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  dist: number;
  x: number;
  y: number;
  speed: number;
  traits: TraitId[];
  revealedUntil: number;
  slowedUntil: number;
  slowFactor: number;
  disabledUntil: number;
  lastDamagedAt: number;
  lastHitTowerId: number | null;
  shieldLockUntil: number;
  markedUntil: number;
  eraStrippedUntil: number;
  armorShred: number;
  parentId: number | null;
  spawnedAt: number;
  isBoss: boolean;
  leakValue: number;
  cash: number;
  radius: number;
  domain: "ground" | "air";
  angle: number;
  rbe: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetId: number | null;
  speed: number;
  damage: number;
  damageType: DamageType;
  splash: number;
  pierce: number;
  hitsLeft: number;
  hitIds: number[];
  towerId: number;
  towerType: string;
  color: string;
  kind: "bullet" | "shell" | "rocket" | "flak" | "sniper" | "missile" | "emp" | "drone" | "cryo" | "flame";
  life: number;
  aoeStealth: boolean;
  stripsStealth: boolean;
  flareRadius: number;
  revealSec: number;
  bossMult: number;
  canHitAir: boolean;
  canHitGround: boolean;
  homing: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  kind: "spark" | "smoke" | "flash" | "ring" | "text" | "sprite";
  angle?: number;
  text?: string;
  sprite?: string;
  frames?: number;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

export interface AbilityButton {
  id: string;
  name: string;
  source: "tower" | "hero" | "consumable";
  towerId?: number;
  cooldown: number;
  maxCooldown: number;
  ready: boolean;
  targeted: boolean;
  locked: boolean;
  hint: string;
}

export interface MatchConfig {
  difficulty: DifficultyId;
  mapId?: string;
  heroId: string | null;
  heroSkin: string;
  consumables: string[];
  perks: string[];
  autoStart: boolean;
  reducedVfx: boolean;
  sound: boolean;
  towerMastery?: Record<string, string[]>;
  armoryRanks?: Record<string, number>;
  dailyModifier?: "armored" | "air" | "fast" | "hvt" | null;
  isDailyOp?: boolean;
  specialOps?: SpecialOpsId | null;
  sandbox?: boolean;
  weeklyBoss?: boolean;
  powers?: Partial<Record<PowerId, number>>;
}

export interface MatchSnapshot {
  cash: number;
  lives: number;
  maxLives: number;
  wave: number;
  endWave: number;
  waveActive: boolean;
  paused: boolean;
  speed: 1 | 2 | 3;
  freeplay: boolean;
  weather: string | null;
  selectedTowerId: number | null;
  placingType: string | null;
  ghost: { x: number; y: number; valid: boolean } | null;
  targetingAbility: string | null;
  boss: { name: string; hp: number; maxHp: number; shield: number; maxShield: number; typeId: string } | null;
  bossIncoming: boolean;
  siren: string | null;
  threatBanner: string | null;
  radioCallout: string | null;
  pendingObstacle: { id: number; cost: number } | null;
  abilities: AbilityButton[];
  heroLevel: number;
  heroXp: number;
  heroXpNext: number;
  canStartWave: boolean;
  autoStart: boolean;
  autoStartIn: number;
  message: string | null;
  victory: boolean;
  defeat: boolean;
  lastStandOpen: boolean;
  continueUsed: boolean;
  enemiesAlive: number;
  obstacles: { id: number; cleared: boolean; cost: number }[];
  sandbox: boolean;
  specialOps: SpecialOpsId | null;
  weeklyBoss: boolean;
  powers: Record<PowerId, number>;
  powersDisabled: boolean;
}

export interface MatchResult {
  victory: boolean;
  wave: number;
  endWave: number;
  lives: number;
  maxLives: number;
  difficulty: DifficultyId;
  mapId: string;
  durationSec: number;
  enemiesDestroyed: number;
  stealthDestroyed: number;
  heavyDestroyed: number;
  airDestroyed: number;
  bossesDefeated: number;
  titanDefeated: boolean;
  abilitiesUsed: number;
  bailoutsQuick: number;
  damageByTower: Record<string, number>;
  cashSpentByTower: Record<string, number>;
  towersPlaced: number;
  heroId: string | null;
  heroLevel: number;
  leaks: number;
  mvpTower: string | null;
  mvp: { typeId: string; pathA: number; pathB: number; damage: number; kills: number } | null;
  killsByTower: Record<string, number>;
  continueUsed: boolean;
  isDailyOp: boolean;
  sandbox: boolean;
  specialOps: SpecialOpsId | null;
  weeklyBoss: boolean;
  weeklyPhasesBroken: number;
  weeklyKilled: boolean;
}
