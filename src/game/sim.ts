import {
  CONSUMABLES,
  difficultyById,
  enemyById,
  enemyDesignById,
  heroById,
  heroLevelFromXp,
  HERO_LEVEL_XP,
  hpScaleForWave,
  mapEnemySpeedModifier,
  MAP_H,
  mapSpeedMultiplier,
  MAP_W,
  mergeStats,
  MVP_TOWERS,
  normalizeDifficulty,
  obstacleClearCost,
  midgameHpMultiplier,
  popCashMultiplier,
  priceOf,
  round5,
  speedScaleForWave,
  TILE,
  towerById,
  upgradeCost,
  canUpgrade,
  waveDef,
} from "./catalog";
import { applyTowerMastery, masteryAbilityCooldown } from "../meta/mastery";
import type { ActiveRunSave } from "../meta/runSave";
import {
  BOOT_PATH,
  makeObstacles,
  onHighGround,
  setActiveMap,
  pathAngle,
  placementValid,
  pointOnPath,
  nearestPathDistance,
  snapPlacement,
  tilesToPx,
  TOWER_RADIUS,
} from "./map";
import { pulseShake, sfx } from "./audio";
import { enemyPayout } from "./enemyEconomy";
import { emptyPowers, type PowerId } from "../meta/powers";
import { weeklyBossFor } from "../meta/weeklyBoss";
import type {
  AbilityButton,
  DamageType,
  Enemy,
  Floater,
  MatchConfig,
  MatchResult,
  MatchSnapshot,
  Particle,
  PlacedTower,
  Projectile,
  TargetingMode,
  TowerStats,
  TraitId,
  Vec2,
} from "./types";

const STEP = 1 / 60;

function heroRadioLine(heroId: string | null, slot: number): string {
  if (heroId === "sgt_vance_ironclad") return slot === 1 ? "VANCE: SUPPRESSIVE FIRE — PIN THEM DOWN" : "VANCE: ARMOR VOLLEY — HIT THE HEAVIES";
  if (heroId === "maj_elena_valkyrie_rostova") return slot === 1 ? "ROSTOVA: RECON SWEEP — STEALTH MARKED" : "ROSTOVA: AIRSTRIKE INBOUND — CLEAR THE ROAD";
  if (heroId === "capt_marcus_voltaic_cole") return slot === 1 ? "COLE: SHIELD BREAKER — STRIP THEIR SHIELDS" : "COLE: CAPACITOR SURGE — WEAPONS HOT";
  if (heroId === "col_ghost_mercer") return slot === 1 ? "MERCER: EXPOSE — NO COVER LEFT" : "MERCER: DESIGNATOR LIVE — MARK THE BOSS";
  if (heroId === "gen_quartermaster_brooks") return slot === 1 ? "BROOKS: SUPPLY DROP — CASH INBOUND" : "BROOKS: LOGISTICS PUSH — KEEP FIRING";
  return slot === 1 ? "HERO: ABILITY ACTIVE" : "HERO: SECOND ABILITY ACTIVE";
}

function bossRole(typeId: string): string {
  if (typeId === "m1_titan_heavy_dropship") return "Heavy Dropship";
  if (typeId === "valkyrie_gunship_fortress") return "Gunship Fortress";
  if (typeId === "phantom_stealth_bomber") return "Stealth Bomber";
  if (typeId === "leviathan_mobile_command_landship") return "Armored Siege";
  return "Boss Threat";
}

function bossShortName(typeId: string): string {
  if (typeId === "m1_titan_heavy_dropship") return "M1-Titan";
  if (typeId === "valkyrie_gunship_fortress") return "Valkyrie";
  if (typeId === "phantom_stealth_bomber") return "Phantom";
  if (typeId === "leviathan_mobile_command_landship") return "Leviathan";
  return enemyDesignById[typeId]?.name ?? enemyById[typeId]?.name ?? "Boss";
}


function hasTrait(e: Enemy, t: TraitId): boolean {
  return e.traits.includes(t);
}

function isRevealed(e: Enemy, now: number): boolean {
  return !hasTrait(e, "stealth") || e.revealedUntil > now;
}

export class MatchSim {
  config: MatchConfig;
  cash: number;
  lives: number;
  maxLives: number;
  wave = 0;
  endWave: number;
  waveActive = false;
  paused = false;
  speed: 1 | 2 | 3 = 1;
  freeplay = false;
  weatherUntil = 0;
  weatherWave = 0;
  time = 0;
  towers: PlacedTower[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  particles: Particle[] = [];
  floaters: Floater[] = [];
  selectedTowerId: number | null = null;
  placingType: string | null = null;
  ghost: { x: number; y: number; valid: boolean } | null = null;
  targetingAbility: string | null = null;
  obstacles = makeObstacles(150);
  pendingObstacleId: number | null = null;
  sirenUntil = 0;
  sirenText: string | null = null;
  bossIncoming = false;
  threatBanner: string | null = null;
  threatUntil = 0;
  radioCallout: string | null = null;
  radioCalloutUntil = 0;
  spiritCalloutAt = -99;
  stealthAirWarned = false;
  bombRuns: Array<{
    x: number;
    y: number;
    angle: number;
    speed: number;
    life: number;
    nextDrop: number;
    dropsLeft: number;
    damage: number;
    splash: number;
    bossMult: number;
    towerId: number;
  }> = [];
  spawnQueue: { at: number; typeId: string; stealthInherit: boolean }[] = [];
  idSeq = 1;
  heroXp = 0;
  heroLevel = 1;
  message: string | null = null;
  messageUntil = 0;
  autoStart = false;
  autoStartAt = 0;
  victory = false;
  defeat = false;
  continueUsed = false;
  lastStandOpen = false;
  replayPending = false;
  startedAt = 0;
  enemiesDestroyed = 0;
  stealthDestroyed = 0;
  heavyDestroyed = 0;
  airDestroyed = 0;
  bossesDefeated = 0;
  titanDefeated = false;
  abilitiesUsed = 0;
  bailoutsQuick = 0;
  damageByTower: Record<string, number> = {};
  cashSpentByTower: Record<string, number> = {};
  leaks = 0;
  orbitalScanUntil = 0;
  bossMarkUntil = 0;
  lockdownUntil = 0;
  overclockUntil = 0;
  suppressUntil = 0;
  eraBypassUntil = 0;
  warEconomyWaves = 0;
  sapperUntilWave = 0;
  sapperCd = 0;
  consumableUses: Record<string, number> = {};
  mines: { x: number; y: number; armed: boolean; damage?: number; pierceArmor?: boolean }[] = [];
  scorches: { x: number; y: number; life: number; maxLife: number }[] = [];
  powers: Record<PowerId, number> = emptyPowers();
  weeklyBossId: number | null = null;
  weeklyPhasesBroken = 0;
  weeklyKilled = false;
  weeklyPhaseMask = 0;
  weeklyShieldPhase = 0;
  weeklyShieldPaid = 0;
  a10Until = 0;
  a10Started = 0;
  a10Hit = new Set<number>();
  discovered = new Set<string>();
  firstTowerOfType = new Set<string>();
  sellRatio = 0.7;
  acc = 0;
  lastHud = 0;

  constructor(config: MatchConfig) {
    const difficulty = normalizeDifficulty(config.difficulty);
    this.config = { ...config, difficulty, mapId: config.mapId ?? "boot_camp_proving_grounds" };
    setActiveMap(this.config.mapId ?? "boot_camp_proving_grounds", this.config.specialOps === "reverse");
    const diff = difficultyById[difficulty];
    this.endWave = this.config.weeklyBoss ? 1 : this.config.specialOps === "half_cash" || this.config.specialOps === "apopalypse" ? 60 : diff.end_wave;
    this.powers = { ...emptyPowers(), ...(config.powers ?? {}) };
    const ranks = config.armoryRanks ?? {};
    const logistics = ranks.logistics ?? 0;
    const perimeter = ranks.perimeter ?? 0;
    const salvage = ranks.salvage ?? 0;
    this.cash = Math.round(diff.starting_cash * (1 + 0.1 * logistics));
    this.lives = diff.starting_lives + perimeter * 25;
    this.maxLives = this.lives;
    this.autoStart = config.autoStart;
    this.sellRatio = salvage >= 2 ? 0.85 : salvage >= 1 ? 0.78 : diff.sellback_ratio;
    if (config.perks.includes("starting_supplies")) this.cash += 50;
    if (config.perks.includes("better_salvage")) this.sellRatio += 0.03;
    if (config.perks.includes("reinforced_base") && difficulty !== "ironman") {
      this.lives += 10;
      this.maxLives += 10;
    }
    if (this.config.specialOps === "half_cash") this.cash = Math.round(this.cash * 0.5);
    if (this.config.specialOps === "air_assault") this.cash = Math.round(this.cash * 1.25);
    if (this.config.sandbox) {
      this.cash = 999999;
      this.lives = 999;
      this.maxLives = 999;
    }
    if (this.config.specialOps === "apopalypse") this.autoStart = true;
    if (this.config.weeklyBoss) {
      this.cash = 18000;
    }
    let light = obstacleClearCost(difficulty);
    if (config.perks.includes("demolition_permit")) light = round5(light * 0.85);
    this.obstacles = makeObstacles(200);
    for (const c of config.consumables) this.consumableUses[c] = 0;
    this.startedAt = performance.now();
  }

  allocId(): number {
    const id = this.idSeq;
    this.idSeq += 1;
    return id;
  }

  snapshot(): MatchSnapshot {
    const selected = this.towers.find((t) => t.id === this.selectedTowerId) ?? null;
    void selected;
    const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
    return {
      cash: Math.floor(this.cash),
      lives: this.lives,
      maxLives: this.maxLives,
      wave: this.wave,
      endWave: this.endWave,
      waveActive: this.waveActive,
      paused: this.paused,
      speed: this.speed,
      freeplay: this.freeplay,
      weather: this.weatherLabel(),
      selectedTowerId: this.selectedTowerId,
      placingType: this.placingType,
      ghost: this.ghost,
      targetingAbility: this.targetingAbility,
      boss: boss
        ? {
            name: this.config.weeklyBoss ? weeklyBossFor().name : (enemyById[boss.typeId]?.name ?? "Boss"),
            hp: boss.hp,
            maxHp: boss.maxHp,
            shield: boss.shield,
            maxShield: boss.maxShield,
            typeId: boss.typeId,
          }
        : null,
      bossIncoming: this.bossIncoming,
      siren: this.time < this.sirenUntil ? this.sirenText : null,
      threatBanner: Date.now() < this.threatUntil ? this.threatBanner : null,
      radioCallout: Date.now() < this.radioCalloutUntil ? this.radioCallout : null,
      pendingObstacle: this.pendingObstacleId
        ? {
            id: this.pendingObstacleId,
            cost: this.obstacles.find((o) => o.id === this.pendingObstacleId)?.cost ?? 0,
          }
        : null,
      abilities: this.abilityButtons(),
      heroLevel: this.heroLevel,
      heroXp: this.heroXp,
      heroXpNext: HERO_LEVEL_XP[Math.min(20, this.heroLevel + 1)] ?? HERO_LEVEL_XP[20],
      canStartWave: !this.config.sandbox && !this.waveActive && !this.victory && !this.defeat && (this.freeplay || this.wave < this.endWave),
      autoStart: this.autoStart,
      autoStartIn: this.autoStart && this.autoStartAt > this.time ? this.autoStartAt - this.time : 0,
      message: this.time < this.messageUntil ? this.message : null,
      victory: this.victory,
      defeat: this.defeat,
      lastStandOpen: this.lastStandOpen,
      continueUsed: this.continueUsed,
      enemiesAlive: this.enemies.length,
      obstacles: this.obstacles.map((o) => ({ id: o.id, cleared: o.cleared, cost: o.cost })),
      sandbox: Boolean(this.config.sandbox),
      specialOps: this.config.specialOps ?? null,
      weeklyBoss: Boolean(this.config.weeklyBoss),
      powers: { ...this.powers },
      powersDisabled: this.config.difficulty === "ironman",
    };
  }

  result(): MatchResult {
    let mvp: string | null = null;
    let best = -1;
    let mvpTowerStats: MatchResult["mvp"] = null;
    for (const tower of this.towers) {
      if (tower.isHero) continue;
      if (tower.damageDealt > best) {
        best = tower.damageDealt;
        mvp = tower.typeId;
        mvpTowerStats = {
          typeId: tower.typeId,
          pathA: tower.pathA,
          pathB: tower.pathB,
          damage: tower.damageDealt,
          kills: tower.kills,
        };
      }
    }
    if (!mvp) {
      for (const [k, v] of Object.entries(this.damageByTower)) {
        if (v > best) {
          best = v;
          mvp = k;
        }
      }
    }
    const killsByTower: Record<string, number> = {};
    for (const tower of this.towers) {
      if (tower.isHero) continue;
      killsByTower[tower.typeId] = (killsByTower[tower.typeId] ?? 0) + tower.kills;
    }
    return {
      victory: this.victory,
      wave: this.wave,
      endWave: this.endWave,
      lives: this.lives,
      maxLives: this.maxLives,
      difficulty: this.config.difficulty,
      mapId: this.config.mapId ?? "boot_camp_proving_grounds",
      durationSec: (performance.now() - this.startedAt) / 1000,
      enemiesDestroyed: this.enemiesDestroyed,
      stealthDestroyed: this.stealthDestroyed,
      heavyDestroyed: this.heavyDestroyed,
      airDestroyed: this.airDestroyed,
      bossesDefeated: this.bossesDefeated,
      titanDefeated: this.titanDefeated,
      abilitiesUsed: this.abilitiesUsed,
      bailoutsQuick: this.bailoutsQuick,
      damageByTower: { ...this.damageByTower },
      cashSpentByTower: { ...this.cashSpentByTower },
      towersPlaced: this.towers.filter((t) => !t.isHero).length,
      heroId: this.config.heroId,
      heroLevel: this.heroLevel,
      leaks: this.leaks,
      mvpTower: mvp,
      mvp: mvpTowerStats,
      killsByTower,
      continueUsed: this.continueUsed,
      isDailyOp: Boolean(this.config.isDailyOp),
      sandbox: Boolean(this.config.sandbox),
      specialOps: this.config.specialOps ?? null,
      weeklyBoss: Boolean(this.config.weeklyBoss),
      weeklyPhasesBroken: this.weeklyPhasesBroken,
      weeklyKilled: this.weeklyKilled,
    };
  }

  note(text: string, dur = 2.2): void {
    this.message = text;
    this.messageUntil = this.time + dur;
  }

  setPaused(p: boolean): void {
    if (this.lastStandOpen && !p) return;
    this.paused = p;
  }

  acceptDefeat(): void {
    this.lastStandOpen = false;
    this.defeat = true;
    this.paused = false;
    sfx.defeat();
  }

  applyContinue(kind: "gold" | "ad"): void {
    if (!this.lastStandOpen || this.continueUsed) return;
    const startLives = this.maxLives;
    this.continueUsed = true;
    this.lastStandOpen = false;
    this.defeat = false;
    this.lives = kind === "gold" ? startLives : Math.round(startLives * 0.5);
    if (kind === "gold") this.cash += 500;
    this.enemies = [];
    this.spawnQueue = [];
    this.projectiles = [];
    this.waveActive = false;
    this.wave = Math.max(0, this.wave - 1);
    this.autoStartAt = 0;
    this.paused = false;
    this.note(kind === "gold" ? "Last Stand: full lives restored" : "Last Stand: half lives restored", 2.5);
  }

  toggleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1;
  }

  setSpeed(speed: 1 | 2 | 3): void {
    this.speed = speed;
  }

  enterFreeplay(): void {
    this.freeplay = true;
    this.victory = false;
    this.paused = false;
    this.note("Freeplay unlocked — endless waves ahead", 3);
  }

  weatherLabel(): string | null {
    if (this.time >= this.weatherUntil) return null;
    const mapId = this.config.mapId ?? "";
    if (mapId === "desert_highway") return "SANDSTORM: -15% Range (Radar Immune)";
    if (mapId === "frozen_missile_silo") return "BLIZZARD: -15% Range (Radar Immune)";
    return null;
  }

  setAutoStart(v: boolean): void {
    this.autoStart = v;
  }

  beginPlace(typeId: string): void {
    this.placingType = typeId;
    this.selectedTowerId = null;
    this.targetingAbility = null;
    this.ghost = null;
  }

  cancelPlace(): void {
    this.placingType = null;
    this.ghost = null;
  }

  moveGhost(x: number, y: number, fingerOffset: boolean): void {
    if (!this.placingType) return;
    const gy = fingerOffset ? y - 56 : y;
    const others = this.towers.map((t) => ({ x: t.x, y: t.y }));
    this.ghost = snapPlacement(x, gy, others, this.obstacles, this.placingType);
  }

  confirmPlace(): boolean {
    if (!this.placingType || !this.ghost?.valid) {
      sfx.deny();
      return false;
    }
    return this.placeAt(this.placingType, this.ghost.x, this.ghost.y);
  }

  placeAt(typeId: string, x: number, y: number): boolean {
    const isHero = typeId === "hero";
    if (isHero) {
      if (!this.config.heroId || this.towers.some((t) => t.isHero)) {
        sfx.deny();
        return false;
      }
    } else if (!MVP_TOWERS.includes(typeId as (typeof MVP_TOWERS)[number])) {
      sfx.deny();
      return false;
    }
    const others = this.towers.map((t) => ({ x: t.x, y: t.y }));
    if (!placementValid(x, y, others, this.obstacles, typeId)) {
      sfx.deny();
      return false;
    }
    const cost = this.placeCost(typeId);
    if (this.cash < cost) {
      this.note("Not enough Match Cash");
      sfx.deny();
      return false;
    }
    this.cash -= cost;
    const tower: PlacedTower = {
      id: this.allocId(),
      typeId: isHero ? "hero" : typeId,
      x,
      y,
      pathA: 0,
      pathB: 0,
      targeting: typeId === "mortar_battery" ? "target_zone" : typeId === "hero" && this.config.heroId === "col_ghost_mercer" ? "strong" : "first",
      cooldown: 0,
      spent: cost,
      damageDealt: 0,
      kills: 0,
      angle: -Math.PI / 2,
      recoil: 0,
      shotCount: 0,
      abilityCd: 0,
      abilityMax: 1,
      targetZone: typeId === "mortar_battery" ? this.defaultMortarZone() : null,
      onHighGround: onHighGround(x, y),
      isHero,
      heroId: isHero ? this.config.heroId ?? undefined : undefined,
      fireteamUntil: 0,
      jammed: false,
    };
    this.towers.push(tower);
    this.cashSpentByTower[tower.typeId] = (this.cashSpentByTower[tower.typeId] ?? 0) + cost;
    this.firstTowerOfType.add(typeId);
    this.placingType = null;
    this.ghost = null;
    this.selectedTowerId = tower.id;
    sfx.place();
    return true;
  }

  placeCost(typeId: string): number {
    if (typeId === "hero") {
      const hero = this.config.heroId ? heroById[this.config.heroId] : null;
      return priceOf(hero?.deployCostCash ?? 300, this.config.difficulty);
    }
    let cost = priceOf(towerById[typeId].base.cost, this.config.difficulty);
    if (this.config.perks.includes("cheap_foundations") && !this.firstTowerOfType.has(typeId)) cost *= 0.95;
    cost *= this.brooksDiscount();
    return round5(cost);
  }

  brooksDiscount(): number {
    const hero = this.towers.find((t) => t.isHero && t.heroId === "gen_quartermaster_brooks");
    if (!hero) return 1;
    const scale = 0.03 + (0.03 * (this.heroLevel - 1)) / 19;
    return 1 - Math.min(0.06, scale);
  }

  defaultMortarZone(): Vec2 {
    return pointOnPath(BOOT_PATH, BOOT_PATH.total * 0.5);
  }

  selectAt(x: number, y: number): void {
    if (this.targetingAbility) return;
    for (const o of this.obstacles) {
      if (!o.cleared && Math.abs(x - o.x) < o.w / 2 + 8 && Math.abs(y - o.y) < o.h / 2 + 8) {
        this.pendingObstacleId = o.id;
        this.selectedTowerId = null;
        return;
      }
    }
    this.pendingObstacleId = null;
    let hit: PlacedTower | null = null;
    for (const t of this.towers) {
      if (Math.hypot(x - t.x, y - t.y) < TOWER_RADIUS + 8) hit = t;
    }
    this.selectedTowerId = hit && hit.id === this.selectedTowerId ? null : (hit?.id ?? null);
    if (this.selectedTowerId && hit?.typeId === "mortar_battery") {
      this.note("Tap the map to set the mortar target zone");
    }
  }

  setMortarZone(x: number, y: number): void {
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId);
    if (t?.typeId === "mortar_battery") {
      t.targetZone = { x, y };
    }
  }

  confirmClearObstacle(): void {
    const o = this.obstacles.find((ob) => ob.id === this.pendingObstacleId);
    this.pendingObstacleId = null;
    if (!o || o.cleared || o.clearingUntil > this.time) return;
    if (this.cash < o.cost) {
      this.note("Need more cash to clear sandbags");
      sfx.deny();
      return;
    }
    this.cash -= o.cost;
    o.cleared = true;
    o.clearingUntil = 0;
    this.burst(o.x, o.y, "#C4A46A", 16);
    this.note("Obstacle cleared");
    sfx.place();
  }

  cancelClearObstacle(): void {
    this.pendingObstacleId = null;
  }

  finishClearing(): void {
    for (const o of this.obstacles) {
      if (!o.cleared && o.clearingUntil > 0 && this.time >= o.clearingUntil) {
        o.cleared = true;
        o.clearingUntil = 0;
        this.burst(o.x, o.y, "#C2B280", 10);
        sfx.explosion();
        this.note("Sandbags cleared");
      }
    }
  }

  selected(): PlacedTower | null {
    return this.towers.find((t) => t.id === this.selectedTowerId) ?? null;
  }

  upgrade(path: "A" | "B"): boolean {
    const t = this.selected();
    if (!t || t.isHero) return false;
    if (!canUpgrade(t.pathA, t.pathB, path)) {
      this.note("4/2 lock: the other path is capped at Tier 2");
      sfx.deny();
      return false;
    }
    const next = (path === "A" ? t.pathA : t.pathB) + 1;
    let cost = priceOf(upgradeCost(t.typeId, path, next), this.config.difficulty);
    if (this.config.perks.includes("big_magazines") && t.typeId === "rifle_squad" && next <= 2) cost *= 0.9;
    cost = round5(cost * this.brooksDiscount());
    if (this.cash < cost) {
      this.note("Not enough Match Cash");
      sfx.deny();
      return false;
    }
    this.cash -= cost;
    t.spent += cost;
    if (path === "A") t.pathA = next;
    else t.pathB = next;
    this.cashSpentByTower[t.typeId] = (this.cashSpentByTower[t.typeId] ?? 0) + cost;
    sfx.upgrade();
    return true;
  }

  sellSelected(): void {
    const t = this.selected();
    if (!t || t.isHero) return;
    const refund = Math.floor(t.spent * this.sellRatio);
    this.cash += refund;
    this.towers = this.towers.filter((tw) => tw.id !== t.id);
    this.selectedTowerId = null;
    sfx.sell();
  }

  cycleTargeting(): void {
    const t = this.selected();
    if (!t) return;
    const modes: TargetingMode[] = ["first", "strong", "close", "last"];
    const i = modes.indexOf(t.targeting);
    t.targeting = modes[(i + 1) % modes.length];
  }

  setTargeting(mode: TargetingMode): void {
    const t = this.selected();
    if (!t) return;
    t.targeting = mode;
  }

  killCash(typeId: string, fallbackLeak: number, fallbackBounty: number): number {
    const base = enemyPayout(typeId, fallbackLeak, fallbackBounty).bounty;
    let cash = Math.round(base * (this.config.dailyModifier === "hvt" ? 1.25 : 1) * this.cashMul() * popCashMultiplier(this.wave));
    if (this.freeplay && this.wave >= 86) cash = Math.max(cash, Math.round(base * 0.35));
    return cash;
  }

  cashMul(): number {
    if (this.config.specialOps === "half_cash") return 0.5;
    if (this.config.specialOps === "apopalypse") return 1.2;
    return 1;
  }

  waveGroups(wave: number): { enemy_id: string; count: number; spacing_sec: number; start_delay_sec: number }[] {
    if (this.config.specialOps === "air_assault") {
      const groups = [
        { enemy_id: "recon_drone", count: Math.max(1, Math.round((8 + wave) * 0.72)), spacing_sec: 0.74, start_delay_sec: 0 },
        { enemy_id: "attack_chopper", count: 2 + Math.floor(wave / 3), spacing_sec: 1.1, start_delay_sec: 1.2 },
      ];
      if (wave >= 8) groups.push({ enemy_id: "phantom_stealth_bomber", count: wave >= 30 ? 2 : 1, spacing_sec: 2.2, start_delay_sec: 2 });
      if (wave % 10 === 0) groups.push({ enemy_id: "valkyrie_gunship_fortress", count: 1, spacing_sec: 4, start_delay_sec: 0.4 });
      return groups;
    }
    if (this.config.specialOps === "apopalypse") {
      const pool = ["rifleman", "shock_trooper", "recon_humvee", "armored_apc", "recon_drone", "attack_chopper", "main_battle_tank", "ghillie_stealth_scout"];
      const groups = [];
      const picks = 2 + (wave % 3);
      for (let i = 0; i < picks; i++) {
        const enemy_id = pool[(wave * 3 + i * 5) % pool.length];
        const stealthAir = enemy_id === "recon_drone";
        groups.push({
          enemy_id,
          count: stealthAir ? Math.max(1, Math.round((4 + Math.floor(wave / 4) + i) * 0.72)) : 4 + Math.floor(wave / 4) + i,
          spacing_sec: stealthAir ? (0.45 + (i % 3) * 0.15) * 1.35 : 0.45 + (i % 3) * 0.15,
          start_delay_sec: i * 0.4,
        });
      }
      if (wave % 10 === 0) groups.push({ enemy_id: "m1_titan_heavy_dropship", count: 1, spacing_sec: 3, start_delay_sec: 1 });
      return groups;
    }
    return waveDef(wave).groups;
  }

  startWave(): void {
    if (this.config.sandbox) return;
    if (this.waveActive || this.victory || this.defeat) return;
    if (this.wave >= this.endWave && !this.replayPending && !this.freeplay) return;
    if (this.waveActive === false && this.enemies.length > 0) {
      const bonus = Math.min(60, 10 + this.wave + 1);
      this.cash += bonus;
      this.floatCash(MAP_W / 2, 40, `+$${bonus} early`);
    }
    if (this.replayPending) this.replayPending = false;
    else this.wave += 1;
    this.waveActive = true;
    const mapId = this.config.mapId ?? "";
    if ((mapId === "desert_highway" || mapId === "frozen_missile_silo") && this.wave % 8 === 0) {
      this.weatherUntil = this.time + 10;
      this.weatherWave = this.wave;
    }
    sfx.wave();
    this.selectedTowerId = null;
    this.autoStartAt = 0;
    const def = waveDef(this.wave);
    const hpMul = hpScaleForWave(this.wave);
    void hpMul;
    let t = this.time;
    for (const g of this.waveGroups(this.wave)) {
      t = this.time + g.start_delay_sec;
      for (let i = 0; i < g.count; i++) {
        this.spawnQueue.push({ at: t, typeId: g.enemy_id, stealthInherit: false });
        t += g.spacing_sec;
      }
    }
    if (def.milestone_note) this.note(def.milestone_note, 3);
    if (!this.stealthAirWarned && this.waveGroups(this.wave).some((g) => g.enemy_id === "recon_drone")) {
      this.stealthAirWarned = true;
      this.radio("INTEL: STEALTH AIRCRAFT INBOUND — USE RADAR OR TIER 2+ AA");
    }
    if (this.wave === 40 || def.groups.some((g) => enemyById[g.enemy_id]?.class === "boss")) {
      this.bossIncoming = true;
      this.sirenText = "⚠ M1-TITAN HEAVY DROPSHIP INBOUND";
      this.sirenUntil = this.time + 3;
      sfx.siren();
      sfx.bossWarning();
    }
    if (this.config.difficulty !== "easy" && this.wave % 10 === 0) {
      this.note("Supply crate inbound — tap it!", 3);
    }
  }

  crate: { x: number; y: number; until: number } | null = null;

  tapCrate(x: number, y: number): boolean {
    if (!this.crate) return false;
    if (Math.hypot(x - this.crate.x, y - this.crate.y) < 28) {
      this.cash += 300;
      this.floatCash(this.crate.x, this.crate.y, "+$300");
      this.crate = null;
      sfx.cash();
      return true;
    }
    return false;
  }

  fireAbility(id: string, at?: Vec2): void {
    if (this.paused || this.victory || this.defeat) return;
    if (id.startsWith("tower:")) {
      const tid = Number(id.split(":")[1]);
      const tower = this.towers.find((t) => t.id === tid);
      if (!tower || tower.pathB < 4 || tower.abilityCd > 0) return;
      const targeted = ["rifle_squad", "bazooka_team", "mortar_battery"].includes(tower.typeId);
      if (targeted && !at) {
        this.targetingAbility = id;
        this.note("Tap a target location");
        return;
      }
      this.activateTowerAbility(tower, at);
      return;
    }
    if (id.startsWith("hero:")) {
      this.activateHeroAbility(Number(id.split(":")[1]), at);
      return;
    }
    if (id.startsWith("item:")) {
      this.useConsumable(id.slice(5), at);
    }
    if (id.startsWith("power:")) {
      this.usePower(id.slice(6) as PowerId, at);
    }
  }

  confirmAbilityTarget(x: number, y: number): void {
    if (!this.targetingAbility) return;
    const id = this.targetingAbility;
    this.targetingAbility = null;
    this.fireAbility(id, { x, y });
  }

  cancelAbilityTarget(): void {
    this.targetingAbility = null;
  }

  abilityButtons(): AbilityButton[] {
    const buttons: AbilityButton[] = [];
    for (const t of this.towers) {
      if (!t.isHero && t.pathB >= 4) {
        const bal = towerById[t.typeId];
        buttons.push({
          id: `tower:${t.id}`,
          name: bal.active_ability?.name ?? "Ability",
          source: "tower",
          towerId: t.id,
          cooldown: t.abilityCd,
          maxCooldown: t.abilityMax || bal.active_ability?.cooldown_sec || 40,
          ready: t.abilityCd <= 0,
          targeted: ["rifle_squad", "bazooka_team", "mortar_battery"].includes(t.typeId),
          locked: false,
          hint: bal.active_ability?.effect_summary ?? "",
        });
      }
    }
    const hero = this.towers.find((t) => t.isHero);
    if (hero && this.config.heroId) {
      const def = heroById[this.config.heroId];
      def.abilities.forEach((ab, idx) => {
        const unlocked = this.heroLevel >= ab.unlockLevel;
        const cd = idx === 0 ? hero.abilityCd : hero.fireteamUntil;
        buttons.push({
          id: `hero:${idx + 1}`,
          name: ab.name,
          source: "hero",
          cooldown: unlocked ? Math.max(0, cd) : 0,
          maxCooldown: ab.cooldownSec,
          ready: unlocked && cd <= 0,
          targeted: ab.name === "Expose" || ab.name === "Close Air Support Run",
          locked: !unlocked,
          hint: unlocked ? ab.effect : `Unlocks at Hero Level ${ab.unlockLevel}`,
        });
      });
    }
    for (const cid of this.config.consumables) {
      const item = CONSUMABLES.find((c) => c.id === cid);
      if (!item) continue;
      const used = this.consumableUses[cid] ?? 0;
      buttons.push({
        id: `item:${cid}`,
        name: item.name,
        source: "consumable",
        cooldown: 0,
        maxCooldown: 1,
        ready: used < item.usesPerMatch,
        targeted: cid === "anti_tank_minefield" || cid === "precision_airstrike_flare" || cid === "sapper_agent",
        locked: used >= item.usesPerMatch,
        hint: item.effect,
      });
    }
    return buttons;
  }

  activateTowerAbility(tower: PlacedTower, at?: Vec2): void {
    const bal = towerById[tower.typeId];
    let cd = bal.active_ability?.cooldown_sec ?? 40;
    if (tower.typeId === "rifle_squad" && this.config.perks.includes("rapid_deploy_doctrine")) cd *= 0.85;
    if (tower.typeId === "flak_cannon" && this.config.perks.includes("airspace_control")) cd *= 0.85;
    cd = masteryAbilityCooldown(cd, tower.typeId, this.config.towerMastery);
    tower.abilityMax = cd;
    tower.abilityCd = cd;
    this.abilitiesUsed += 1;
    sfx.ability();
    if (tower.typeId === "rifle_squad" && at) {
      tower.fireteamUntil = this.time + 15;
      this.spawnFireteam(at.x, at.y, tower.id);
      this.note("Spec-Ops fireteam deployed");
    } else if (tower.typeId === "sniper_nest") {
      const payout = 600 + 10 * this.wave;
      this.cash += payout;
      this.floatCash(tower.x, tower.y - 20, `+$${payout}`);
      tower.fireteamUntil = this.time + 10;
      sfx.cash();
    } else if (tower.typeId === "bazooka_team" && at) {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const tx = at.x + Math.cos(ang) * 36;
        const ty = at.y + Math.sin(ang) * 36;
        this.projectiles.push(this.makeProj(tower, tx, ty, null, "rocket", this.towerStats(tower)));
      }
    } else if (tower.typeId === "flak_cannon") {
      this.lockdownUntil = this.time + 8;
      this.note("Airspace Lockdown");
    } else if (tower.typeId === "mortar_battery" && at) {
      for (let i = 0; i < 10; i++) {
        const tx = at.x + (Math.random() - 0.5) * 70;
        const ty = at.y + (Math.random() - 0.5) * 70;
        const stats = this.towerStats(tower);
        const p = this.makeProj(tower, tx, ty, null, "shell", stats);
        p.damage = stats.damage + 6;
        p.stripsStealth = true;
        p.aoeStealth = true;
        p.revealSec = 4;
        this.projectiles.push(p);
      }
    } else if (tower.typeId === "radar_command_post") {
      this.orbitalScanUntil = this.time + 12;
      this.bossMarkUntil = this.time + 12;
      for (const e of this.enemies) {
        if (hasTrait(e, "stealth")) e.revealedUntil = Math.max(e.revealedUntil, this.time + 12);
        if (e.isBoss) e.markedUntil = this.time + 12;
      }
      this.note("Orbital Scan");
    }
  }

  fireteams: { x: number; y: number; until: number; towerId: number; cd: number }[] = [];

  spawnFireteam(x: number, y: number, towerId: number): void {
    this.fireteams = this.fireteams.filter((f) => f.towerId !== towerId);
    this.fireteams.push({ x, y, until: this.time + 15, towerId, cd: 0 });
  }

  heroAbility2Cd = 0;

  activateHeroAbility(slot: number, at?: Vec2): void {
    const hero = this.towers.find((t) => t.isHero);
    if (!hero || !this.config.heroId) return;
    const def = heroById[this.config.heroId];
    const ab = def.abilities[slot - 1];
    if (!ab || this.heroLevel < ab.unlockLevel) return;
    if (slot === 1 && hero.abilityCd > 0) return;
    if (slot === 2 && this.heroAbility2Cd > 0) return;
    if ((ab.name === "Expose" || ab.name === "Close Air Support Run") && !at) {
      this.targetingAbility = `hero:${slot}`;
      return;
    }
    if (slot === 1) hero.abilityCd = ab.cooldownSec;
    else this.heroAbility2Cd = ab.cooldownSec * (this.heroLevel >= 20 && this.config.heroId === "col_ghost_mercer" ? 0.7 : this.heroLevel >= 20 && this.config.heroId === "maj_elena_valkyrie_rostova" ? 0.75 : 1);
    this.abilitiesUsed += 1;
    sfx.ability();
    this.radio(heroRadioLine(this.config.heroId, slot));
    const id = this.config.heroId;
    if (id === "sgt_vance_ironclad") {
      if (slot === 1) {
        this.suppressUntil = this.time + 8;
        this.note("Suppressive Fire");
      } else {
        this.eraBypassUntil = this.time + 6;
        const armored = this.enemies.filter((e) => hasTrait(e, "heavy_armor") || hasTrait(e, "light_armor") || hasTrait(e, "era_armor"));
        armored.sort((a, b) => b.maxHp - a.maxHp);
        for (const e of armored.slice(0, 8)) {
          this.applyDamage(e, 18, "explosive", "bazooka_team", true, true);
        }
        this.note("Armor-Piercing Volley");
      }
    } else if (id === "maj_elena_valkyrie_rostova") {
      if (slot === 1) {
        for (const e of this.enemies) if (hasTrait(e, "stealth")) e.revealedUntil = this.time + 10;
        this.note("Recon Sweep");
      } else {
        for (const e of this.enemies) {
          if (e.domain === "air") this.applyDamage(e, 40, "anti_air", "hero", true, true);
          else this.applyDamage(e, 12, "explosive", "hero", true, true);
        }
        this.burst(MAP_W / 2, MAP_H / 2, "#F2B705", 18);
        this.note("Close Air Support");
      }
    } else if (id === "capt_marcus_voltaic_cole") {
      if (slot === 1) {
        for (const e of this.enemies) {
          if (hasTrait(e, "energy_shield")) {
            e.shield = 0;
            e.shieldLockUntil = this.time + 5;
          }
        }
        this.note("Shield Breaker Pulse");
      } else {
        for (const e of this.enemies) {
          e.disabledUntil = this.time + (this.heroLevel >= 20 ? 3 : 2);
          e.armorShred = Math.max(e.armorShred, 1);
          if (hasTrait(e, "energy_shield")) e.shield = 0;
        }
        this.note("Grid Overload");
      }
    } else if (id === "col_ghost_mercer") {
      if (slot === 1 && at) {
        for (const e of this.enemies) {
          if (Math.hypot(e.x - at.x, e.y - at.y) < 160) {
            e.revealedUntil = this.time + 8;
            e.eraStrippedUntil = this.time + 8;
          }
        }
        this.note("Expose");
      } else if (slot === 2) {
        const target = [...this.enemies].sort((a, b) => b.maxHp + b.shield - (a.maxHp + a.shield))[0];
        if (target) {
          let dmg = 80 + this.heroLevel * 6;
          if (target.isBoss) dmg += Math.min(target.maxHp * 0.04, 120);
          this.applyDamage(target, dmg, "ap_thermal", "hero", true, true);
        }
        this.note("Kill Shot");
      }
    } else if (id === "gen_quartermaster_brooks") {
      if (slot === 1) {
        const payout = 250 + this.heroLevel * 12;
        this.cash += payout;
        this.floatCash(hero.x, hero.y - 24, `+$${payout}`);
        sfx.cash();
      } else {
        this.warEconomyWaves = 3;
        this.note("War Economy");
      }
    }
  }

  useConsumable(id: string, at?: Vec2): void {
    const item = CONSUMABLES.find((c) => c.id === id);
    if (!item) return;
    const used = this.consumableUses[id] ?? 0;
    if (used >= item.usesPerMatch) return;
    if ((id === "anti_tank_minefield" || id === "precision_airstrike_flare" || id === "sapper_agent") && !at) {
      this.targetingAbility = `item:${id}`;
      this.note("Tap a location");
      return;
    }
    if (id === "base_repair_kit" && this.config.difficulty === "ironman") {
      this.note("No life gain in Ironman");
      return;
    }
    this.consumableUses[id] = used + 1;
    this.abilitiesUsed += 1;
    sfx.ability();
    if (id === "emergency_supply_crate") {
      this.cash += 600;
      this.floatCash(MAP_W / 2, 80, "+$600");
      sfx.cash();
    } else if (id === "base_repair_kit") {
      this.lives = Math.min(this.maxLives, this.lives + 25);
    } else if (id === "overclock_stim") {
      this.overclockUntil = this.time + 10;
    } else if (id === "anti_tank_minefield" && at) {
      for (let i = 0; i < 6; i++) {
        this.mines.push({ x: at.x + (i - 2.5) * 16, y: at.y, armed: true });
      }
    } else if (id === "precision_airstrike_flare" && at) {
      for (const e of this.enemies) {
        if (Math.hypot(e.x - at.x, e.y - at.y) < 90) this.applyDamage(e, 70, "explosive", "airstrike", true, true);
      }
      this.burst(at.x, at.y, "#F26419", 22);
      sfx.explosion();
    } else if (id === "sapper_agent") {
      this.sapperUntilWave = this.wave + 3;
      this.note("Sapper deployed for 3 waves");
    }
  }

  update(dtReal: number): void {
    if (this.paused || this.victory || this.defeat) return;
    this.acc += dtReal * this.speed;
    let steps = 0;
    while (this.acc >= STEP && steps < 24) {
      this.step(STEP);
      this.acc -= STEP;
      steps++;
    }
  }

  step(dt: number): void {
    this.time += dt;
    if (this.heroAbility2Cd > 0) this.heroAbility2Cd -= dt;
    for (const t of this.towers) {
      if (t.abilityCd > 0) t.abilityCd -= dt;
      if (t.cooldown > 0) t.cooldown -= dt;
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 22);
    }
    if (this.crate && this.time > this.crate.until) this.crate = null;
    this.finishClearing();
    this.spawnDue();
    this.moveEnemies(dt);
    this.updateWeeklyBoss();
    this.updateA10();
    this.updateBombRuns(dt);
    this.updateScorches(dt);
    this.supportAuras();
    this.deployRangers();
    this.aimUnits(dt);
    this.fireTowers(dt);
    this.fireHero(dt);
    this.fireFireteams(dt);
    this.updateMines();
    this.updateSapper(dt);
    this.updateProjectiles(dt);
    this.regenAndMedic(dt);
    this.updateFx(dt);
    this.checkWaveEnd();
    if (this.lives <= 0) {
      this.lives = 0;
      const ironman = this.config.difficulty === "ironman";
      if (!ironman && !this.continueUsed && !this.lastStandOpen) {
        this.lastStandOpen = true;
        this.paused = true;
        sfx.siren();
      } else if (!this.lastStandOpen) {
        this.defeat = true;
        sfx.defeat();
      }
    }
  }

  spawnDue(): void {
    const due = this.spawnQueue.filter((s) => s.at <= this.time);
    this.spawnQueue = this.spawnQueue.filter((s) => s.at > this.time);
    for (const s of due) this.spawnEnemy(s.typeId, 0, s.stealthInherit, null);
  }

  spawnEnemy(typeId: string, dist: number, stealthInherit: boolean, parentId: number | null): Enemy {
    const def = enemyById[typeId];
    if (!this.stealthAirWarned && typeId === "recon_drone") {
      this.stealthAirWarned = true;
      this.radio("INTEL: STEALTH AIRCRAFT INBOUND — USE RADAR OR TIER 2+ AA");
    }
    const design = enemyDesignById[typeId];
    const hpMul = hpScaleForWave(this.wave);
    const spdMul =
      speedScaleForWave(this.wave) *
      difficultyById[this.config.difficulty].enemy_speed_multiplier *
      mapSpeedMultiplier(this.config.mapId) *
      mapEnemySpeedModifier(this.config.mapId);
    const traits = [...(def.traits as TraitId[])];
    if (stealthInherit && !traits.includes("stealth") && (def.class === "infantry" || typeId === "recon_drone")) traits.push("stealth");
    const stealthAir = traits.includes("stealth") && traits.includes("air");
    const rawHp = def.hp * hpMul * midgameHpMultiplier(this.wave, stealthAir);
    const hp = Math.max(1, Number.isInteger(def.hp) ? Math.round(rawHp) : Math.round(rawHp * 10) / 10);
    if (typeId === "airborne_commando" && dist <= 0 && parentId == null) {
      dist = BOOT_PATH.total * (0.3 + Math.random() * 0.2);
    }
    const shield =
      typeId === "shielded_siege_walker"
        ? Math.round(120 * hpMul)
        : typeId === "riot_shield_trooper"
          ? Math.round(6 * hpMul)
          : 0;
    const pos = pointOnPath(BOOT_PATH, dist);
    const enemy: Enemy = {
      id: this.allocId(),
      typeId,
      hp,
      maxHp: hp,
      shield,
      maxShield: shield,
      dist,
      x: pos.x,
      y: pos.y,
      speed: def.speed_tiles_per_sec * TILE * spdMul * (this.config.dailyModifier === "fast" ? 1.15 : 1),
      traits,
      revealedUntil: 0,
      slowedUntil: 0,
      slowFactor: 1,
      disabledUntil: 0,
      lastDamagedAt: this.time,
      lastHitTowerId: null,
      shieldLockUntil: 0,
      markedUntil: 0,
      eraStrippedUntil: 0,
      armorShred: 0,
      parentId,
      spawnedAt: this.time,
      isBoss: def.class === "boss",
      leakValue: enemyPayout(typeId, def.leak_damage ?? def.total_leak_value, def.layer_pop_cash).leak,
      cash: this.killCash(typeId, def.leak_damage ?? def.total_leak_value, def.layer_pop_cash),
      radius: def.class === "boss" ? 28 : def.class === "heavy_armor" ? 16 : def.class === "infantry" ? 9 : 13,
      domain: def.domain as "ground" | "air",
      angle: pathAngle(BOOT_PATH, dist),
      rbe: def.total_rbe,
    };
    if (design && this.discovered) this.discovered.add(typeId);
    this.enemies.push(enemy);
    this.discovered.add(typeId);
    if (enemy.isBoss) this.announceBoss(typeId);
    return enemy;
  }

  announceBoss(typeId: string): void {
    const weekly = this.config.weeklyBoss ? weeklyBossFor() : null;
    const name = (weekly && weekly.typeId === typeId ? weekly.name : bossShortName(typeId)).toUpperCase();
    const role = (weekly && weekly.typeId === typeId ? weekly.role : bossRole(typeId)).toUpperCase();
    this.threatBanner = `⚠ BOSS INBOUND · ${name} — ${role}`;
    this.threatUntil = Date.now() + 2200;
    sfx.bossWarning();
    this.radio(`${name}: ON THE FIELD — HOLD THE LINE`);
  }

  radio(text: string): void {
    this.radioCallout = text;
    this.radioCalloutUntil = Date.now() + 2400;
    sfx.radioChirp();
  }

  moveEnemies(dt: number): void {
    const remain: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      let spd = e.speed;
      if (e.disabledUntil > this.time) spd = 0;
      else if (e.slowedUntil > this.time) spd *= e.slowFactor;
      if (this.lockdownUntil > this.time && e.domain === "air") spd *= 0.5;
      e.dist += spd * dt;
      const pos = pointOnPath(BOOT_PATH, e.dist);
      e.x = pos.x;
      e.y = pos.y + (e.domain === "air" ? -10 : 0);
      e.angle = pathAngle(BOOT_PATH, e.dist);
      if (!this.config.reducedVfx && e.hp < e.maxHp * 0.4 && (e.isBoss || hasTrait(e, "heavy_armor") || e.radius >= 16) && Math.random() < 0.18) {
        this.particles.push({
          x: e.x,
          y: e.y - 6,
          vx: (Math.random() - 0.5) * 8,
          vy: -18 - Math.random() * 10,
          life: 0.7,
          maxLife: 0.7,
          color: "rgba(40,44,48,0.7)",
          size: 4 + Math.random() * 3,
          kind: "smoke",
        });
      }
      if (e.dist >= BOOT_PATH.total) {
        this.lives -= e.leakValue;
        this.leaks += 1;
        sfx.leak();
        this.floatCash(MAP_W - 40, 70, `-${e.leakValue} ♥`, "#D9383A");
        continue;
      }
      remain.push(e);
    }
    this.enemies = remain;
  }

  towerStats(t: PlacedTower): TowerStats {
    if (t.isHero) {
      return {
        cost: 0,
        damage: 2 + Math.floor(this.heroLevel / 4),
        fireRate: 1.8,
        pierce: 1,
        range: t.heroId === "col_ghost_mercer" ? 99 : 5.2,
        splash: 0,
        damageType: this.heroLevel >= 15 && t.heroId === "sgt_vance_ironclad" ? "ap_thermal" : t.heroId === "capt_marcus_voltaic_cole" ? "emp_cryo" : "ballistic",
        canHitAir: t.heroId !== "gen_quartermaster_brooks",
        stealthDetect: t.heroId === "col_ghost_mercer",
        hitsStealthIndirect: false,
        stripsStealth: false,
        hitsHeavyArmor: t.heroId === "col_ghost_mercer" || (t.heroId === "sgt_vance_ironclad" && this.heroLevel >= 15) || t.heroId === "capt_marcus_voltaic_cole",
        bossDamageMult: 1,
        supportRangePct: 0,
        supportFireRatePct: 0,
        supportStealthAura: false,
        supportBonusDamage: 0,
        combinedArmsExtra: 0,
        auraRadiusPct: 0,
      };
    }
    const stats = applyTowerMastery(mergeStats(t.typeId, t.pathA, t.pathB), t.typeId, this.config.towerMastery);
    if (t.onHighGround && stats.range < 90) stats.range *= 1.15;
    if (this.weatherLabel() && !stats.stealthDetect && t.typeId !== "radar_command_post" && stats.range < 90) stats.range *= 0.85;
    if (t.onHighGround && t.typeId === "sniper_nest") stats.fireRate *= 1.1;
    if (this.config.perks.includes("ext_drills") && t.typeId === "rifle_squad") stats.fireRate *= 1.05;
    if (this.config.perks.includes("marksman_school") && t.typeId === "sniper_nest") stats.pierce += 1;
    if (this.config.perks.includes("fast_hands") && t.typeId === "bazooka_team") stats.fireRate *= 1.05;
    if (this.config.perks.includes("shaped_charges") && (t.typeId === "bazooka_team" || t.typeId === "mortar_battery")) stats.splash *= 1.08;
    if (this.config.perks.includes("radar_horizon") && t.typeId === "flak_cannon") stats.range *= 1.08;
    if (this.config.perks.includes("flak_proximity") && t.typeId === "flak_cannon") stats.splash *= 1.1;
    if (this.config.perks.includes("spotter_training") && t.typeId === "sniper_nest" && t.pathB >= 0) {
      if (t.pathB >= 0 && t.pathA + t.pathB >= 0) {
        /* detection still requires Spotter unless perk grants it from start */
      }
      if (this.config.perks.includes("spotter_training")) stats.stealthDetect = true;
    }
    const ranks = this.config.armoryRanks ?? {};
    stats.damage *= 1 + 0.05 * (ranks.ordnance ?? 0);
    if (stats.range < 90) stats.range *= 1 + 0.05 * (ranks.optics ?? 0);
    return stats;
  }

  auraBonus(t: PlacedTower): { range: number; fire: number; detect: boolean; dmg: number } {
    let range = 0;
    let fire = 0;
    let detect = false;
    let dmg = 0;
    let combined = 0;
    if (t.typeId !== "radar_command_post") {
      for (const r of this.towers) {
        if (r.typeId !== "radar_command_post" || r.id === t.id) continue;
        const st = this.towerStats(r);
        const radius = tilesToPx(st.range) * (1 + st.auraRadiusPct / 100);
        if (Math.hypot(t.x - r.x, t.y - r.y) <= radius) {
          range = Math.max(range, st.supportRangePct);
          fire = Math.max(fire, st.supportFireRatePct);
          detect = detect || st.supportStealthAura;
          dmg = Math.max(dmg, st.supportBonusDamage);
          if (st.combinedArmsExtra) {
            const cats = new Set(
              this.towers
                .filter((o) => Math.hypot(o.x - r.x, o.y - r.y) <= radius)
                .map((o) => towerById[o.typeId]?.category ?? o.typeId),
            );
            if (cats.size >= 3) combined = Math.max(combined, st.combinedArmsExtra);
          }
        }
      }
    }
    fire += combined;
    for (const s of this.towers) {
      if (s.typeId === "sniper_nest" && s.pathB >= 1 && Math.hypot(t.x - s.x, t.y - s.y) <= tilesToPx(3.5)) detect = true;
    }
    const hero = this.towers.find((h) => h.isHero);
    if (hero) {
      const dist = Math.hypot(t.x - hero.x, t.y - hero.y);
      if (hero.heroId === "sgt_vance_ironclad" && dist < tilesToPx(5.5) && (t.typeId === "rifle_squad" || t.typeId === "bazooka_team")) {
        fire += 10 + (10 * (this.heroLevel - 1)) / 19;
        if (this.heroLevel >= 5 && t.typeId === "rifle_squad") {
          /* pierce handled in fire */
        }
      }
      if (hero.heroId === "maj_elena_valkyrie_rostova" && dist < tilesToPx(5.5) && t.typeId === "flak_cannon") detect = true;
      if (hero.heroId === "col_ghost_mercer" && t.typeId === "sniper_nest") fire += 10;
    }
    if (this.suppressUntil > this.time && t.typeId === "rifle_squad") fire += 40;
    if (this.overclockUntil > this.time) fire += 50;
    if (t.fireteamUntil > this.time && t.typeId === "sniper_nest") fire += 20;
    return { range, fire, detect, dmg };
  }

  auraUnits(): PlacedTower[] {
    const units = [...this.towers];
    if (this.ghost && this.placingType) {
      units.push({
        id: -1,
        typeId: this.placingType === "hero" ? "hero" : this.placingType,
        x: this.ghost.x,
        y: this.ghost.y,
        pathA: 0,
        pathB: 0,
        targeting: "first",
        cooldown: 0,
        spent: 0,
        damageDealt: 0,
        kills: 0,
        angle: 0,
        recoil: 0,
        shotCount: 0,
        abilityCd: 0,
        abilityMax: 1,
        targetZone: null,
        onHighGround: onHighGround(this.ghost.x, this.ghost.y),
        isHero: this.placingType === "hero",
        heroId: this.placingType === "hero" ? this.config.heroId ?? undefined : undefined,
        fireteamUntil: 0,
        jammed: false,
      });
    }
    return units;
  }

  isBuffer(t: PlacedTower): boolean {
    return t.isHero || t.typeId === "radar_command_post" || t.typeId === "supply_depot";
  }

  bufferRadius(t: PlacedTower): number {
    if (t.typeId === "radar_command_post") {
      const st = this.towerStats(t);
      return tilesToPx(st.range) * (1 + st.auraRadiusPct / 100);
    }
    if (t.typeId === "supply_depot") return tilesToPx(this.towerStats(t).range);
    if (!t.isHero) return 0;
    if (t.heroId === "col_ghost_mercer" || t.heroId === "gen_quartermaster_brooks") return 9999;
    return tilesToPx(5.5);
  }

  bufferAffects(buffer: PlacedTower, target: PlacedTower): boolean {
    if (buffer.id === target.id || target.isHero) return false;
    const dist = Math.hypot(buffer.x - target.x, buffer.y - target.y);
    if (buffer.typeId === "radar_command_post") {
      return target.typeId !== "radar_command_post" && dist <= this.bufferRadius(buffer);
    }
    if (buffer.typeId === "supply_depot") return dist <= this.bufferRadius(buffer);
    if (!buffer.isHero) return false;
    if (buffer.heroId === "sgt_vance_ironclad") {
      return dist < tilesToPx(5.5) && (target.typeId === "rifle_squad" || target.typeId === "bazooka_team");
    }
    if (buffer.heroId === "maj_elena_valkyrie_rostova") {
      return dist < tilesToPx(5.5) && (target.typeId === "flak_cannon" || target.typeId === "attack_helicopter" || target.typeId === "airstrike_hangar");
    }
    if (buffer.heroId === "col_ghost_mercer") return target.typeId === "sniper_nest";
    if (buffer.heroId === "capt_marcus_voltaic_cole") {
      return dist < tilesToPx(5.5) && (target.typeId === "combat_engineer" || target.typeId === "cryo_emp_tower" || target.typeId === "railgun_emplacement");
    }
    if (buffer.heroId === "gen_quartermaster_brooks") return target.typeId === "supply_depot";
    return false;
  }

  synergyLinks(): { x1: number; y1: number; x2: number; y2: number; tone: "radar" | "hero" | "depot" }[] {
    const units = this.auraUnits();
    const focus = this.placingType ? units.find((unit) => unit.id === -1) ?? null : this.selected();
    if (!focus) return [];
    const buffers = units.filter((unit) => this.isBuffer(unit));
    const involved = new Set<number>();
    if (this.isBuffer(focus)) involved.add(focus.id);
    for (const buffer of buffers) {
      if (this.bufferAffects(buffer, focus)) involved.add(buffer.id);
    }
    if (!involved.size) return [];
    const links: { x1: number; y1: number; x2: number; y2: number; tone: "radar" | "hero" | "depot" }[] = [];
    for (const buffer of buffers) {
      if (!involved.has(buffer.id)) continue;
      const tone = buffer.isHero ? "hero" : buffer.typeId === "supply_depot" ? "depot" : "radar";
      for (const target of units) {
        if (!this.bufferAffects(buffer, target)) continue;
        links.push({ x1: buffer.x, y1: buffer.y, x2: target.x, y2: target.y, tone });
      }
    }
    return links;
  }

  buffBadges(t: PlacedTower): string[] {
    const badges: string[] = [];
    if (this.towers.some((tower) => tower.typeId === "radar_command_post" && this.bufferAffects(tower, t))) badges.push("RADAR");
    const hero = this.towers.find((tower) => tower.isHero);
    if (hero && this.bufferAffects(hero, t)) badges.push("AURA");
    if (this.towers.some((tower) => tower.typeId === "supply_depot" && this.bufferAffects(tower, t))) badges.push("SUPPLY");
    if (t.onHighGround) badges.push("HIGH GROUND +15%");
    return badges;
  }

  supportAuras(): void {
    for (const r of this.towers) {
      if (r.typeId !== "radar_command_post") continue;
      const st = this.towerStats(r);
      if (r.pathB >= 2) {
        const interval = r.pathB >= 4 ? 2 : r.pathB >= 3 ? 5 : 8;
        if (r.cooldown <= 0) {
          r.cooldown = interval;
          const radius = tilesToPx(st.range);
          for (const e of this.enemies) {
            if (Math.hypot(e.x - r.x, e.y - r.y) > radius) continue;
            if (hasTrait(e, "energy_shield")) {
              e.shield = Math.max(0, e.shield - (r.pathB >= 4 ? 8 : 18));
              e.shieldLockUntil = this.time + 3;
            }
            if (e.domain === "ground" || hasTrait(e, "light_armor") || hasTrait(e, "heavy_armor")) {
              const factor = r.pathB >= 4 ? 0.75 : r.pathB >= 3 ? 0.55 : 0.7;
              e.slowedUntil = Math.max(e.slowedUntil, this.time + (r.pathB >= 3 ? 3 : 2));
              e.slowFactor = e.slowedUntil > this.time ? Math.min(e.slowFactor, factor) : factor;
            }
            if (r.pathB >= 3 && hasTrait(e, "stealth")) e.revealedUntil = this.time + 3;
            this.applyDamage(e, st.damage || 1, "emp_cryo", r.typeId, true, true);
          }
          this.ring(r.x, r.y, radius, "#2D6CDF");
        }
      }
    }
  }

  canTarget(t: PlacedTower, e: Enemy, stats: TowerStats, detect: boolean): boolean {
    if (e.hp <= 0) return false;
    if (e.domain === "air" && !stats.canHitAir && t.typeId !== "flak_cannon") return false;
    if (e.domain === "ground" && t.typeId === "flak_cannon" && t.pathA < 3 && e.domain === "ground") {
      // flak can still shoot ground weakly
    }
    if (t.typeId === "mortar_battery" && e.domain === "air") return false;
    if (hasTrait(e, "stealth") && !isRevealed(e, this.time) && !detect && !stats.stealthDetect && !stats.hitsStealthIndirect) return false;
    if (t.typeId === "flak_cannon" && t.pathB >= 1 && e.domain === "air") {
      /* air stealth detect from radar */
    }
    if (hasTrait(e, "stealth") && !isRevealed(e, this.time) && t.typeId === "flak_cannon" && t.pathB >= 1 && e.domain === "air") return true;
    const rangePx = tilesToPx(stats.range) * (1 + this.auraBonus(t).range / 100);
    if (t.typeId === "mortar_battery") {
      const zone = t.targetZone ?? this.defaultMortarZone();
      return Math.hypot(e.x - zone.x, e.y - zone.y) <= tilesToPx(Math.max(2.4, stats.splash + 1.2));
    }
    if (stats.range >= 90) return true;
    return Math.hypot(e.x - t.x, e.y - t.y) <= rangePx;
  }

  pickTarget(t: PlacedTower, stats: TowerStats, detect: boolean, airOnly = false): Enemy | null {
    const eps = TILE * 0.001;
    let candidates = this.enemies.filter((e) => this.canTarget(t, e, stats, detect) && (!airOnly || e.domain === "air"));
    if (t.typeId === "javelin_atgm_team") {
      const armored = candidates.filter((e) => e.isBoss || hasTrait(e, "light_armor") || hasTrait(e, "heavy_armor") || e.radius >= 13);
      if (armored.length) candidates = armored;
    }
    if (!candidates.length) return null;
    const mode = t.targeting === "target_zone" ? "first" : t.targeting;
    const better = (a: Enemy, b: Enemy): Enemy => {
      const closeA = Math.hypot(a.x - t.x, a.y - t.y);
      const closeB = Math.hypot(b.x - t.x, b.y - t.y);
      if (mode === "last") {
        if (Math.abs(a.dist - b.dist) > eps) return a.dist < b.dist ? a : b;
        if (a.spawnedAt !== b.spawnedAt) return a.spawnedAt < b.spawnedAt ? a : b;
        return a.id < b.id ? a : b;
      }
      if (mode === "close") {
        if (Math.abs(closeA - closeB) > eps) return closeA < closeB ? a : b;
        if (Math.abs(a.dist - b.dist) > eps) return a.dist > b.dist ? a : b;
        if (a.spawnedAt !== b.spawnedAt) return a.spawnedAt < b.spawnedAt ? a : b;
        return a.id < b.id ? a : b;
      }
      if (mode === "strong") {
        if (a.rbe !== b.rbe) return a.rbe > b.rbe ? a : b;
        if (Math.abs(a.dist - b.dist) > eps) return a.dist > b.dist ? a : b;
        if (a.spawnedAt !== b.spawnedAt) return a.spawnedAt < b.spawnedAt ? a : b;
        return a.id < b.id ? a : b;
      }
      if (Math.abs(a.dist - b.dist) > eps) return a.dist > b.dist ? a : b;
      if (a.rbe !== b.rbe) return a.rbe > b.rbe ? a : b;
      if (a.spawnedAt !== b.spawnedAt) return a.spawnedAt < b.spawnedAt ? a : b;
      return a.id < b.id ? a : b;
    };
    return candidates.reduce(better);
  }

  lerpAngle(from: number, to: number, t: number): number {
    let delta = to - from;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    return from + delta * t;
  }

  aimUnits(dt: number): void {
    const blend = 1 - Math.exp(-18 * dt);
    for (const t of this.towers) {
      if (t.typeId === "radar_command_post" || t.typeId === "supply_depot") continue;
      let desired: number | null = null;
      if (t.typeId === "mortar_battery") {
        const zone = t.targetZone ?? this.defaultMortarZone();
        desired = Math.atan2(zone.y - t.y, zone.x - t.x);
      } else {
        const stats = this.towerStats(t);
        const aura = this.auraBonus(t);
        const detect = aura.detect || stats.stealthDetect || this.orbitalScanUntil > this.time;
        const target = this.pickTarget(t, stats, detect);
        if (target) desired = Math.atan2(target.y - t.y, target.x - t.x);
      }
      if (desired == null) continue;
      t.angle = this.lerpAngle(t.angle, desired, blend);
    }
  }

  fireTowers(dt: number): void {
    void dt;
    for (const t of this.towers) {
      if (t.isHero) continue;
      if (t.typeId === "radar_command_post" && t.pathB < 2) continue;
      if (t.cooldown > 0) continue;
      const stats = this.towerStats(t);
      if (stats.fireRate <= 0 || t.typeId === "supply_depot" || t.typeId === "ranger_barracks" || (t.typeId === "radar_command_post" && t.pathB < 2)) continue;
      const aura = this.auraBonus(t);
      const detect = aura.detect || stats.stealthDetect || this.orbitalScanUntil > this.time;
      const target = this.pickTarget(t, stats, detect);
      if (!target && t.typeId !== "mortar_battery") continue;
      if (t.typeId === "mortar_battery" && !target && !(t.targetZone && this.enemies.some((e) => e.domain === "ground"))) {
        // still fire at zone if enemies exist on map? only if someone in zone
        if (!target) continue;
      }
      const fireRate = stats.fireRate * (1 + aura.fire / 100) * (this.lockdownUntil > this.time && t.typeId === "flak_cannon" && t.pathB >= 4 ? 3 : 1);
      t.cooldown = 1 / Math.max(0.15, fireRate);
      t.recoil = 1;
      t.shotCount += 1;
      if (stats.damageType === "ballistic" || stats.damageType === "ballistic+explosive") this.ejectCasing(t.x, t.y);
      const aim = target ?? this.enemies[0];
      if (t.typeId === "airstrike_hangar" && t.pathB >= 4 && aim) {
        this.launchSpiritRun(t, aim.x, aim.y, stats);
        continue;
      }
      let dmg = stats.damage + aura.dmg;
      if (this.suppressUntil > this.time && this.heroLevel >= 20 && t.typeId === "rifle_squad") dmg += 1;
      if (this.config.perks.includes("frontline_veterans") && t.typeId === "rifle_squad" && aim && !hasTrait(aim, "light_armor") && !hasTrait(aim, "heavy_armor")) dmg += 1;
      if (this.config.perks.includes("bigger_shells") && t.typeId === "mortar_battery" && aim && (hasTrait(aim, "light_armor") || hasTrait(aim, "heavy_armor"))) dmg += 1;
      if (t.typeId === "javelin_atgm_team" && aim && (hasTrait(aim, "light_armor") || hasTrait(aim, "heavy_armor") || aim.isBoss)) dmg *= 1.45;
      const kind =
        t.typeId === "sniper_nest" || t.typeId === "railgun_emplacement"
          ? "sniper"
          : t.typeId === "bazooka_team" || t.typeId === "airstrike_hangar" || t.typeId === "javelin_atgm_team"
            ? "rocket"
          : t.typeId === "drone_operator_squad"
            ? "drone"
            : t.typeId === "mortar_battery"
              ? "shell"
              : t.typeId === "flak_cannon"
                ? t.pathB >= 2
                  ? "missile"
                  : "flak"
                : t.typeId === "cryo_emp_tower"
                  ? "cryo"
                  : t.typeId === "flamethrower_bunker"
                    ? "flame"
                    : "bullet";
      const dest = t.typeId === "mortar_battery" ? (t.targetZone ?? this.defaultMortarZone()) : aim ? { x: aim.x, y: aim.y } : { x: t.x, y: t.y };
      const proj = this.makeProj(t, dest.x, dest.y, aim?.id ?? null, kind, stats);
      proj.damage = dmg;
      if (t.typeId === "flak_cannon" && stats.stealthDetect) proj.aoeStealth = true;
      if (t.typeId === "mortar_battery") {
        proj.aoeStealth = true;
        if (t.pathA >= 3) {
          const every = t.pathA >= 4 ? 3 : 4;
          if (t.shotCount % every === 0) {
            proj.stripsStealth = true;
            proj.damage = 0;
            proj.flareRadius = t.pathA >= 4 ? 3.4 : 3.0;
            proj.revealSec = 6;
            proj.splash = proj.flareRadius;
          }
        }
      }
      if (t.typeId === "flak_cannon" && t.pathB >= 2) {
        const air = this.pickTarget({ ...t, targeting: "strong" }, stats, detect, true);
        if (air) {
          proj.targetId = air.id;
          proj.tx = air.x;
          proj.ty = air.y;
          proj.kind = "missile";
          proj.homing = true;
        }
      }
      if (t.typeId === "rifle_squad" && t.pathB >= 3 && t.shotCount % 5 === 0) {
        proj.splash = Math.max(proj.splash, 1.2 * (this.config.perks.includes("grenade_pouches") ? 1.1 : 1));
        proj.damageType = "explosive";
      }
      this.projectiles.push(proj);
      this.burst(t.x + Math.cos(t.angle) * 16, t.y + Math.sin(t.angle) * 16, "#F2B705", 4);
      this.muzzleFlash(t.x + Math.cos(t.angle) * 18, t.y + Math.sin(t.angle) * 18, t.angle, proj.kind);
      if (t.typeId === "bazooka_team" && t.pathB >= 3) {
        const extra = this.makeProj(t, dest.x + 12, dest.y + 8, aim?.id ?? null, "rocket", stats);
        extra.damage = dmg;
        this.projectiles.push(extra);
      }
      if (t.typeId === "mortar_battery" && t.pathB >= 3) {
        const extra = this.makeProj(t, dest.x + 18, dest.y - 10, null, "shell", stats);
        extra.damage = dmg;
        extra.aoeStealth = true;
        this.projectiles.push(extra);
      }
      if (t.typeId === "combat_engineer" && t.shotCount % 4 === 0 && aim) {
        this.mines.push({ x: aim.x, y: aim.y, armed: true });
      }
      sfx.weapon(t.typeId);
    }
  }

  fireHero(dt: number): void {
    void dt;
    const hero = this.towers.find((t) => t.isHero);
    if (!hero || hero.cooldown > 0) return;
    const stats = this.towerStats(hero);
    const target = this.pickTarget(hero, stats, stats.stealthDetect || this.orbitalScanUntil > this.time);
    if (!target) return;
    hero.cooldown = 1 / stats.fireRate;
    hero.recoil = 1;
    const kind = hero.heroId === "maj_elena_valkyrie_rostova" ? "drone" : hero.heroId === "col_ghost_mercer" ? "sniper" : "bullet";
    const proj = this.makeProj(hero, target.x, target.y, target.id, kind, stats);
    if (hero.heroId === "col_ghost_mercer") proj.damage = 10 + this.heroLevel;
    if (hero.heroId === "capt_marcus_voltaic_cole") {
      proj.damageType = "emp_cryo";
      proj.pierce = this.heroLevel >= 5 ? 4 : 3;
    }
    if (hero.heroId === "gen_quartermaster_brooks") proj.damage = 1;
    this.projectiles.push(proj);
    sfx.weapon(hero.heroId ?? "rifle_squad");
    if (hero.heroId === "col_ghost_mercer" && Math.floor(this.time) % 6 === 0) {
      const strong = [...this.enemies].sort((a, b) => b.maxHp - a.maxHp)[0];
      if (strong) strong.markedUntil = this.time + 6;
    }
  }

  fireFireteams(dt: number): void {
    this.fireteams = this.fireteams.filter((f) => f.until > this.time);
    for (const f of this.fireteams) {
      f.cd -= dt;
      if (f.cd > 0) continue;
      const stats = applyTowerMastery(mergeStats("rifle_squad", 0, 4), "rifle_squad", this.config.towerMastery);
      const fake: PlacedTower = {
        id: f.towerId,
        typeId: "rifle_squad",
        x: f.x,
        y: f.y,
        pathA: 0,
        pathB: 4,
        targeting: "first",
        cooldown: 0,
        spent: 0,
        damageDealt: 0,
        kills: 0,
        angle: 0,
        recoil: 0,
        shotCount: 0,
        abilityCd: 0,
        abilityMax: 1,
        targetZone: null,
        onHighGround: false,
        isHero: false,
        fireteamUntil: 0,
        jammed: false,
      };
      const target = this.pickTarget(fake, stats, true);
      if (!target) continue;
      f.cd = 1 / 4.5;
      this.projectiles.push(this.makeProj(fake, target.x, target.y, target.id, "bullet", stats));
    }
  }

  updateMines(): void {
    for (const m of this.mines) {
      if (!m.armed) continue;
      const hit = this.enemies.find((e) => e.domain === "ground" && Math.hypot(e.x - m.x, e.y - m.y) < 16);
      if (hit) {
        m.armed = false;
        for (const e of this.enemies) {
          if (Math.hypot(e.x - m.x, e.y - m.y) < (m.damage ? 48 : 36)) {
            this.applyDamage(e, m.damage ?? 90, m.pierceArmor ? "ap_thermal" : "explosive", "mines", true, true);
          }
        }
        this.scorch(m.x, m.y);
        this.burst(m.x, m.y, "#F26419", 12);
        sfx.explosion();
      }
    }
  }

  launchSpiritRun(t: PlacedTower, tx: number, ty: number, stats: TowerStats): void {
    const angle = Math.atan2(ty - t.y, tx - t.x);
    const start = 220;
    this.bombRuns.push({
      x: tx - Math.cos(angle) * start,
      y: ty - Math.sin(angle) * start,
      angle,
      speed: 280,
      life: 2.4,
      nextDrop: 0.35,
      dropsLeft: 6,
      damage: stats.damage,
      splash: Math.max(2.6, stats.splash),
      bossMult: Math.max(1.8, stats.bossDamageMult),
      towerId: t.id,
    });
    if (this.time - this.spiritCalloutAt >= 14) {
      this.spiritCalloutAt = this.time;
      this.radio("SPIRIT-1: STEALTH BOMBER ON APPROACH");
    }
  }

  updateBombRuns(dt: number): void {
    const keep: typeof this.bombRuns = [];
    for (const run of this.bombRuns) {
      run.life -= dt;
      run.x += Math.cos(run.angle) * run.speed * dt;
      run.y += Math.sin(run.angle) * run.speed * dt;
      run.nextDrop -= dt;
      if (run.dropsLeft > 0 && run.nextDrop <= 0) {
        run.dropsLeft -= 1;
        run.nextDrop = 0.22;
        this.dropBunkerBuster(run);
      }
      if (run.life > 0) keep.push(run);
    }
    this.bombRuns = keep;
  }

  dropBunkerBuster(run: MatchSim["bombRuns"][number]): void {
    const radius = tilesToPx(run.splash);
    const cx = run.x;
    const cy = run.y;
    for (const e of this.enemies) {
      if (Math.hypot(e.x - cx, e.y - cy) > radius + e.radius) continue;
      if (hasTrait(e, "stealth")) e.revealedUntil = Math.max(e.revealedUntil, this.time + 4);
      let dmg = run.damage;
      if (hasTrait(e, "heavy_armor")) dmg *= 1.45;
      if (e.isBoss) dmg *= run.bossMult;
      this.applyDamage(e, dmg, "explosive", "airstrike_hangar", true, true, run.towerId);
    }
    this.burst(cx, cy, "#F2B705", this.config.reducedVfx ? 5 : 12);
    this.ring(cx, cy, Math.max(22, radius * 0.7), "#F2B705");
    this.particles.push({
      x: cx,
      y: cy,
      vx: 0,
      vy: -18,
      life: 0.55,
      maxLife: 0.55,
      color: "rgba(210,214,218,0.75)",
      size: 10,
      kind: "smoke",
    });
    if (!this.config.reducedVfx) sfx.explosion();
  }

  updateSapper(dt: number): void {
    if (this.sapperUntilWave < this.wave) return;
    this.sapperCd -= dt;
    if (this.sapperCd > 0) return;
    this.sapperCd = 1.4;
    const vehicle = this.enemies.find((e) => e.domain === "ground" && (e.typeId.includes("tank") || e.typeId.includes("apc") || e.typeId.includes("humvee") || e.typeId.includes("buggy") || e.typeId.includes("walker")));
    if (vehicle) this.applyDamage(vehicle, 28, "ap_thermal", "sapper", true, true);
    if (Math.floor(this.time) % 12 === 0) {
      const v = this.enemies.find((e) => e.domain === "ground" && e.radius > 12);
      if (v) v.disabledUntil = this.time + 1.5;
    }
  }

  makeProj(
    t: PlacedTower,
    tx: number,
    ty: number,
    targetId: number | null,
    kind: Projectile["kind"],
    stats: TowerStats,
  ): Projectile {
    return {
      id: this.allocId(),
      x: t.x,
      y: t.y,
      tx,
      ty,
      targetId,
      speed: kind === "shell" ? 280 : kind === "rocket" || kind === "missile" ? 340 : kind === "sniper" ? 900 : 620,
      damage: stats.damage,
      damageType: stats.damageType,
      splash: stats.splash,
      pierce: Math.max(1, stats.pierce),
      hitsLeft: Math.max(1, stats.pierce),
      hitIds: [],
      towerId: t.id,
      towerType: t.isHero ? "hero" : t.typeId,
      color: kind === "sniper" ? "#F2B705" : kind === "rocket" || kind === "shell" ? "#F26419" : kind === "flak" ? "#9ad0ff" : "#d9e2c8",
      kind,
      life: 2.4,
      aoeStealth: stats.hitsStealthIndirect,
      stripsStealth: false,
      flareRadius: 0,
      revealSec: 6,
      bossMult: stats.bossDamageMult,
      canHitAir: stats.canHitAir || t.typeId === "flak_cannon",
      canHitGround: t.typeId !== "flak_cannon" || t.pathA >= 3,
      homing: kind === "missile" || kind === "rocket" || kind === "drone",
    };
  }

  updateProjectiles(dt: number): void {
    const keep: Projectile[] = [];
    for (const p of this.projectiles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      const target = p.targetId ? this.enemies.find((e) => e.id === p.targetId) ?? null : null;
      if (p.homing && target) {
        p.tx = target.x;
        p.ty = target.y;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      const step = p.speed * dt;
      if (dist <= step + 6) {
        this.impact(p, target);
        continue;
      }
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      if (!this.config.reducedVfx && (p.kind === "rocket" || p.kind === "missile" || p.kind === "drone") && this.particles.length < 80) {
        this.particles.push({
          x: p.x - (dx / dist) * 8,
          y: p.y - (dy / dist) * 8,
          vx: 0,
          vy: -8,
          life: 0.28,
          maxLife: 0.28,
          color: "rgba(190,198,206,0.7)",
          size: 3.2,
          kind: "smoke",
        });
      }
      if (p.kind === "bullet" || p.kind === "sniper") {
        const hit = this.enemies.find(
          (e) => !p.hitIds.includes(e.id) && Math.hypot(e.x - p.x, e.y - p.y) < e.radius + 4 && (e.domain === "air" ? p.canHitAir : p.canHitGround || true),
        );
        if (hit) {
          if (hit.domain === "air" && !p.canHitAir) {
            keep.push(p);
            continue;
          }
          this.applyDamage(hit, p.damage * (hit.isBoss ? p.bossMult : 1), p.damageType, p.towerType, p.aoeStealth, false, p.towerId);
          p.hitIds.push(hit.id);
          p.hitsLeft -= 1;
          if (p.hitsLeft <= 0) continue;
        }
      }
      keep.push(p);
    }
    this.projectiles = keep;
  }

  impact(p: Projectile, target: Enemy | null): void {
    if (p.splash > 0 || p.kind === "shell" || p.kind === "flak" || p.kind === "rocket" || p.kind === "flame" || p.kind === "cryo") {
      const radius = tilesToPx(p.flareRadius > 0 ? p.flareRadius : Math.max(0.8, p.splash || 1));
      const cx = target?.x ?? p.tx;
      const cy = target?.y ?? p.ty;
      let hits = 0;
      for (const e of this.enemies) {
        if (hits >= p.pierce && p.damage > 0) break;
        if (Math.hypot(e.x - cx, e.y - cy) > radius + e.radius) continue;
        if (e.domain === "air" && !p.canHitAir && p.kind !== "flak") continue;
        if (e.domain === "ground" && p.kind === "flak" && !p.canHitGround) continue;
        if (p.damage > 0) {
          this.applyDamage(e, p.damage * (e.isBoss ? p.bossMult : 1), p.damageType, p.towerType, p.aoeStealth || p.kind === "shell", false, p.towerId);
        }
        if (p.stripsStealth && hasTrait(e, "stealth")) {
          e.revealedUntil = Math.max(e.revealedUntil, this.time + (p.revealSec || 6));
        }
        if (p.kind === "cryo" || p.damageType === "emp_cryo") {
          e.slowedUntil = Math.max(e.slowedUntil, this.time + 1.6);
          e.slowFactor = Math.min(e.slowFactor, 0.7);
        }
        if (p.kind === "flame" && hasTrait(e, "stealth")) {
          e.revealedUntil = Math.max(e.revealedUntil, this.time + 2.5);
        }
        hits++;
      }
      this.burst(cx, cy, p.color, this.config.reducedVfx ? 4 : 10);
      this.ring(cx, cy, Math.max(16, radius), "#F2B705");
      this.spriteFx(cx, cy, p.stripsStealth ? "VFX.atlas/vfx_stealth_strip.png" : "VFX.atlas/vfx_explosion_0.png", p.stripsStealth ? 1 : 4, 42);
      if (p.damage > 0) sfx.explosion();
    } else if (target) {
      this.applyDamage(target, p.damage * (target.isBoss ? p.bossMult : 1), p.damageType, p.towerType, p.aoeStealth, false, p.towerId);
    }
  }

  applyDamage(
    e: Enemy,
    raw: number,
    type: DamageType,
    source: string,
    aoeStealth: boolean,
    ignoreStealthGate: boolean,
    towerId?: number,
  ): void {
    if (e.hp <= 0 || raw <= 0) return;
    if (hasTrait(e, "stealth") && !isRevealed(e, this.time) && !aoeStealth && !ignoreStealthGate) return;
    let dmg = raw;
    const dtype = type === "ballistic+explosive" ? "ballistic" : type;
    if (hasTrait(e, "heavy_armor") && dtype === "ballistic") {
      this.floatCash(e.x, e.y - 10, "plink", "#c5ced6");
      this.particles.push({
        x: e.x,
        y: e.y,
        vx: 0,
        vy: -8,
        life: 0.28,
        maxLife: 0.28,
        color: "#d9e2c8",
        size: 4,
        kind: "spark",
      });
      return;
    }
    if (hasTrait(e, "light_armor") && dtype === "ballistic") dmg *= 0.5;
    if (hasTrait(e, "era_armor") && dtype === "explosive" && e.eraStrippedUntil <= this.time && this.eraBypassUntil <= this.time) dmg *= 0.4;
    if (dtype === "anti_air") dmg *= e.domain === "air" ? 1.5 : 0.5;
    if (dtype === "thermal" && e.domain === "air") return;
    if (hasTrait(e, "energy_shield") && dtype !== "emp_cryo") dmg *= 0.75;
    if (e.markedUntil > this.time) dmg *= this.heroLevel >= 20 && this.config.heroId === "col_ghost_mercer" && e.isBoss ? 1.25 : 1.15;
    if (this.bossMarkUntil > this.time && e.isBoss) dmg *= 1.15;
    if (this.lockdownUntil > this.time && e.domain === "air" && dtype === "anti_air") dmg *= 1.5;
    dmg += e.armorShred;
    e.lastDamagedAt = this.time;
    if (towerId != null) e.lastHitTowerId = towerId;
    if (e.shield > 0 && e.shieldLockUntil <= this.time) {
      const shieldHit = dtype === "emp_cryo" ? dmg * 2.5 : dmg;
      const used = Math.min(e.shield, shieldHit);
      e.shield -= used;
      dmg = Math.max(0, dmg - used);
      if (e.shield <= 0) this.payWeeklyPhaseBreak(e);
    }
    if (dmg <= 0) return;
    e.hp -= dmg;
    this.damageByTower[source] = (this.damageByTower[source] ?? 0) + dmg;
    if (towerId != null) {
      const dealer = this.towers.find((tw) => tw.id === towerId);
      if (dealer) dealer.damageDealt += dmg;
    }
    if (!this.config.reducedVfx) {
      this.particles.push({
        x: e.x,
        y: e.y,
        vx: 0,
        vy: -12,
        life: 0.35,
        maxLife: 0.35,
        color: "#fff",
        size: 3,
        kind: "spark",
      });
    }
    if (source === "heavy_mg_nest") {
      e.slowedUntil = Math.max(e.slowedUntil, this.time + 0.9);
      e.slowFactor = Math.min(e.slowFactor, 0.7);
    }
    if (e.hp <= 0) this.kill(e);
    else if (this.config.weeklyBoss && e.id === this.weeklyBossId) this.checkWeeklyPhases(e);
  }

  deployRangers(): void {
    for (const t of this.towers) {
      if (t.typeId !== "ranger_barracks" || t.cooldown > 0) continue;
      const range = tilesToPx(this.towerStats(t).range || 4.5);
      let best: { x: number; y: number; d: number } | null = null;
      for (let dist = 0; dist <= BOOT_PATH.total; dist += 14) {
        const p = pointOnPath(BOOT_PATH, dist);
        const d = Math.hypot(p.x - t.x, p.y - t.y);
        if (d <= range && (!best || d < best.d)) best = { x: p.x, y: p.y, d };
      }
      if (!best) continue;
      t.cooldown = Math.max(6, 10 - t.pathB);
      this.spawnFireteam(best.x, best.y, t.id);
    }
  }

  kill(e: Enemy): void {
    if (!this.enemies.includes(e)) return;
    this.enemies = this.enemies.filter((x) => x.id !== e.id);
    const cash = this.config.sandbox ? 0 : e.cash;
    this.cash += cash;
    this.enemiesDestroyed += 1;
    if (e.lastHitTowerId != null) {
      const killer = this.towers.find((t) => t.id === e.lastHitTowerId);
      if (killer) killer.kills += 1;
    }
    if (hasTrait(e, "stealth")) this.stealthDestroyed += 1;
    if (hasTrait(e, "heavy_armor")) this.heavyDestroyed += 1;
    if (e.domain === "air") this.airDestroyed += 1;
    if (e.isBoss) {
      this.bossesDefeated += 1;
      if (e.typeId === "m1_titan_heavy_dropship") this.titanDefeated = true;
      pulseShake(3, 180);
      if (this.config.weeklyBoss && e.id === this.weeklyBossId) {
        this.weeklyKilled = true;
        this.victory = true;
        sfx.victory();
      }
    }
    this.scorch(e.x, e.y);
    if (e.parentId && this.time - e.spawnedAt <= 3) this.bailoutsQuick += 1;
    this.floatCash(e.x, e.y, `+$${Math.round(cash)}`);
    this.burst(e.x, e.y, e.isBoss ? "#F2B705" : "#F26419", e.isBoss ? 24 : 8);
    this.spriteFx(e.x, e.y, "VFX.atlas/vfx_explosion_0.png", 4, e.isBoss ? 72 : 40);
    if (e.domain === "air") this.spriteFx(e.x, e.y - 8, "VFX.atlas/vfx_parachute_drop_0.png", 4, 36);
    else if ((enemyById[e.typeId]?.children_on_destroy ?? []).length) this.spriteFx(e.x, e.y, "VFX.atlas/vfx_hatch_open_0.png", 3, 34);
    sfx.explosion();
    this.spawnBailouts(e);
  }

  spawnBailouts(parent: Enemy): void {
    const def = enemyById[parent.typeId];
    const listed = def.children_on_destroy ?? [];
    if (!listed.length) return;
    const inherit = hasTrait(parent, "stealth");
    const ids: string[] = [];
    if (parent.typeId === "m1_titan_heavy_dropship") {
      ids.push("armored_apc", "main_battle_tank", "armored_apc", "main_battle_tank");
    } else {
      for (const child of listed) {
        for (let i = 0; i < child.count; i++) ids.push(child.enemyId);
      }
    }
    const vehicle = ids.some((id) => {
      const cls = enemyById[id]?.class;
      return cls !== "infantry" && id !== "recon_drone";
    });
    const gap = (vehicle ? 1.0 : 0.6) * TILE;
    const n = ids.length;
    const minS = 0.2 * TILE;
    const maxS = BOOT_PATH.total - 0.2 * TILE;
    const spots = ids.map((_, i) => parent.dist + (i - (n - 1) / 2) * gap);
    for (let i = 0; i < spots.length; i++) spots[i] = Math.max(minS, Math.min(maxS, spots[i]));
    for (let i = 1; i < spots.length; i++) {
      if (spots[i] - spots[i - 1] < 0.3 * TILE) spots[i] = spots[i - 1] + 0.3 * TILE;
    }
    if (spots[spots.length - 1] > maxS) {
      spots[spots.length - 1] = maxS;
      for (let i = spots.length - 2; i >= 0; i--) {
        if (spots[i + 1] - spots[i] < 0.3 * TILE) spots[i] = spots[i + 1] - 0.3 * TILE;
      }
    }
    ids.forEach((id, i) => {
      const spawned = this.spawnEnemy(id, spots[i], inherit, parent.id);
      spawned.dist = spots[i];
      const pos = pointOnPath(BOOT_PATH, spots[i]);
      spawned.x = pos.x;
      spawned.y = pos.y;
      spawned.disabledUntil = this.time + 0.3;
    });
  }

  regenAndMedic(dt: number): void {
    for (const e of this.enemies) {
      if (hasTrait(e, "field_repair") && this.time - e.lastDamagedAt > 2) {
        e.hp = Math.min(e.maxHp, e.hp + 1.6 * dt);
      }
      if (e.maxShield > 0 && e.shieldLockUntil <= this.time && this.time - e.lastDamagedAt > 2.5) {
        e.shield = Math.min(e.maxShield, e.shield + 8 * dt);
      }
    }
    const medics = this.enemies.filter((e) => e.typeId === "field_medic");
    for (const m of medics) {
      for (const e of this.enemies) {
        if (e.id === m.id) continue;
        if (Math.hypot(e.x - m.x, e.y - m.y) < tilesToPx(2.2) && this.time - e.lastDamagedAt > 0.4) {
          e.hp = Math.min(e.maxHp, e.hp + 2.2 * dt);
        }
      }
    }
  }

  checkWaveEnd(): void {
    if (this.config.sandbox) {
      if (this.waveActive && this.enemies.length === 0 && this.spawnQueue.length === 0) this.waveActive = false;
      return;
    }
    if (!this.waveActive) {
      if (this.autoStart && this.autoStartAt > 0 && this.time >= this.autoStartAt && this.wave < this.endWave) this.startWave();
      return;
    }
    if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.waveActive = false;
      let bonus = this.wave >= 86 ? 450 : 99 + this.wave;
      if (this.wave >= 16 && this.wave < 86) bonus = Math.round(bonus * 0.8);
      if (this.config.perks.includes("bonus_round_pay")) bonus = Math.round(bonus * 1.03);
      if (this.warEconomyWaves > 0) {
        bonus = Math.round(bonus * 1.25);
        this.warEconomyWaves -= 1;
      }
      if (this.config.specialOps === "half_cash") bonus = Math.round(bonus * 0.5);
      if (this.config.specialOps === "apopalypse" || this.config.sandbox || this.config.weeklyBoss) bonus = 0;
      if (bonus > 0) {
        this.cash += bonus;
        this.floatCash(MAP_W / 2, 60, `Wave clear +$${bonus}`);
      }
      const depots = this.towers.filter((t) => t.typeId === "supply_depot").length;
      if (depots > 0) {
        const income = depots * 96;
        this.cash += income;
        this.floatCash(MAP_W / 2, 84, `Supply +$${income}`);
      }
      sfx.cash();
      if (this.wave === 39) {
        this.bossIncoming = true;
        this.note("Recon reports a heavy dropship inbound next wave.", 4);
        sfx.siren();
      }
      const hero = this.towers.find((t) => t.isHero);
      if (hero) {
        const academy = [0, 0.15, 0.3, 0.5][this.config.armoryRanks?.academy ?? 0] ?? 0;
        this.heroXp += Math.round((60 + 3 * this.wave) * (1 + academy));
        const next = heroLevelFromXp(this.heroXp);
        if (next > this.heroLevel) {
          this.heroLevel = next;
          this.note(`Hero Level ${next}`);
        }
      }
      if (this.config.difficulty !== "easy" && this.wave % 10 === 0) {
        this.crate = { x: 480, y: 270, until: this.time + 8 + (this.config.perks.includes("crate_spotter") ? 3 : 0) };
      }
      if (this.freeplay && this.wave > this.endWave && (this.wave - this.endWave) % 10 === 0) {
        this.cash += 75;
        this.note("Freeplay bonus +$75");
      }
      if (this.config.weeklyBoss && !this.weeklyKilled) {
        this.waveActive = true;
      } else if (!this.freeplay && this.wave >= this.endWave) {
        this.victory = true;
        sfx.victory();
      } else if (this.config.specialOps === "apopalypse") {
        this.startWave();
      } else if (this.autoStart) {
        this.autoStartAt = this.time + 3;
      }
    }
  }

  updateFx(dt: number): void {
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt;
      f.y -= 18 * dt;
      return f.life > 0;
    });
  }

  spriteFx(x: number, y: number, sprite: string, frames: number, size: number): void {
    if (this.config.reducedVfx) return;
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.36,
      maxLife: 0.36,
      color: "#fff",
      size,
      kind: "sprite",
      sprite,
      frames,
    });
  }

  burst(x: number, y: number, color: string, n: number): void {
    if (this.config.reducedVfx) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 80;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.5,
        color,
        size: 2 + Math.random() * 3,
        kind: "spark",
      });
    }
  }

  ring(x: number, y: number, r: number, color: string): void {
    this.particles.push({ x, y, vx: r, vy: 0, life: 0.35, maxLife: 0.35, color, size: r, kind: "ring" });
  }

  muzzleFlash(x: number, y: number, angle: number, kind: Projectile["kind"]): void {
    if (this.config.reducedVfx) return;
    if (kind !== "bullet" && kind !== "sniper" && kind !== "shell" && kind !== "flak") return;
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.08,
      maxLife: 0.08,
      color: "#ffe08a",
      size: kind === "shell" ? 16 : 11,
      kind: "flash",
      angle,
    });
  }

  floatCash(x: number, y: number, text: string, color = "#F2B705"): void {
    this.floaters.push({ x, y, text, life: 0.9, color });
  }

  scorch(x: number, y: number): void {
    if (this.config.reducedVfx) return;
    this.scorches.push({ x, y, life: 4.5, maxLife: 4.5 });
    if (this.scorches.length > 40) this.scorches.shift();
  }

  updateScorches(dt: number): void {
    for (const s of this.scorches) s.life -= dt;
    this.scorches = this.scorches.filter((s) => s.life > 0);
  }

  ejectCasing(x: number, y: number): void {
    if (this.config.reducedVfx) return;
    this.particles.push({
      x: x + 6,
      y: y - 4,
      vx: 18 + Math.random() * 16,
      vy: -22 - Math.random() * 10,
      life: 0.28,
      maxLife: 0.28,
      color: "#d4a017",
      size: 2,
      kind: "spark",
    });
  }

  usePower(id: PowerId, at?: Vec2): boolean {
    if (this.config.difficulty === "ironman") {
      this.note("Powers disabled in Ironman");
      return false;
    }
    if ((this.powers[id] ?? 0) <= 0) return false;
    if (id === "road_landmines" && !at) {
      this.targetingAbility = "power:road_landmines";
      this.note("Tap a road segment");
      return false;
    }
    this.powers[id] -= 1;
    this.abilitiesUsed += 1;
    sfx.ability();
    sfx.powerTrigger();
    if (id === "road_landmines" && at) {
      for (let i = 0; i < 5; i++) {
        const dist = Math.max(20, Math.min(BOOT_PATH.total - 20, nearestPathDistance(BOOT_PATH, at.x, at.y) + (i - 2) * 18));
        const p = pointOnPath(BOOT_PATH, dist);
        this.mines.push({ x: p.x, y: p.y, armed: true, damage: 250, pierceArmor: true });
      }
      this.note("Road mines armed");
    } else if (id === "emp_stun") {
      for (const e of this.enemies) {
        e.shield = 0;
        this.payWeeklyPhaseBreak(e);
        e.shieldLockUntil = this.time + 5;
        if (e.isBoss) {
          e.slowedUntil = this.time + 4;
          e.slowFactor = Math.min(e.slowFactor, 0.4);
        } else {
          e.disabledUntil = this.time + 5;
        }
        e.revealedUntil = Math.max(e.revealedUntil, this.time + 5);
      }
      this.burst(MAP_W / 2, MAP_H / 2, "#7EB6FF", 28);
      this.note("EMP pulse");
    } else if (id === "supply_drop") {
      this.cash += 500;
      this.floatCash(MAP_W / 2, 80, "+$500");
      this.spriteFx(MAP_W / 2, 120, "VFX.atlas/vfx_parachute_drop_0.png", 4, 48);
      sfx.cash();
    } else if (id === "a10_carpet_bomb") {
      this.a10Started = this.time;
      this.a10Until = this.time + 1.4;
      this.a10Hit = new Set();
      pulseShake(4, 180);
      this.note("A-10 inbound");
    }
    return true;
  }

  updateA10(): void {
    if (this.time > this.a10Until || this.a10Started <= 0) return;
    const t = (this.time - this.a10Started) / 1.4;
    const dist = BOOT_PATH.total * Math.max(0, Math.min(1, t));
    const p = pointOnPath(BOOT_PATH, dist);
    if (!this.config.reducedVfx && Math.floor(this.time * 20) % 2 === 0) {
      this.burst(p.x, p.y, "#F26419", 6);
      this.ring(p.x, p.y, 28, "#F2B705");
      this.scorch(p.x, p.y);
    }
    for (const e of this.enemies) {
      if (!this.a10Hit.has(e.id) && Math.hypot(e.x - p.x, e.y - p.y) < 70 && (e.domain === "ground" || e.y > p.y - 28)) {
        this.a10Hit.add(e.id);
        this.applyDamage(e, 900, "explosive", "a10", true, true);
      }
    }
    if (this.time + 1 / 60 >= this.a10Until) pulseShake(4, 180);
  }

  sandboxSpawn(typeId: string, count: number): void {
    if (!this.config.sandbox) return;
    this.wave = Math.max(1, this.wave);
    this.waveActive = true;
    for (let i = 0; i < count; i++) this.spawnEnemy(typeId, 0, false, null);
  }

  sandboxClear(): void {
    this.enemies = [];
    this.spawnQueue = [];
    this.projectiles = [];
    this.waveActive = false;
  }

  sandboxResetStats(): void {
    for (const t of this.towers) {
      t.kills = 0;
      t.damageDealt = 0;
    }
    this.enemiesDestroyed = 0;
    this.damageByTower = {};
    this.note("Sandbox stats reset");
  }

  beginWeeklyBoss(): void {
    if (!this.config.weeklyBoss || this.weeklyBossId) return;
    const def = weeklyBossFor();
    this.wave = 1;
    this.waveActive = true;
    const boss = this.spawnEnemy(def.typeId, 0, false, null);
    boss.hp = def.hp;
    boss.maxHp = def.hp;
    boss.speed *= 0.65;
    boss.isBoss = true;
    if (def.id === "phantom_dreadnought" && !boss.traits.includes("stealth")) boss.traits.push("stealth");
    if (def.id === "valkyrie_prime") {
      boss.shield = Math.round(def.hp * 0.2);
      boss.maxShield = boss.shield;
    }
    this.weeklyBossId = boss.id;
    this.bossIncoming = true;
    this.sirenText = `⚠ ${def.name.toUpperCase()} INBOUND`;
    this.sirenUntil = this.time + 3;
    this.note(`${def.name} · ${def.role}`, 3);
    sfx.siren();
  }

  payWeeklyPhaseBreak(e: Enemy): void {
    if (!this.config.weeklyBoss || e.id !== this.weeklyBossId || this.weeklyShieldPhase <= 0) return;
    const bit = 1 << (this.weeklyShieldPhase - 1);
    if (this.weeklyShieldPaid & bit) return;
    this.weeklyShieldPaid |= bit;
    this.cash += 2500;
    this.floatCash(e.x, e.y - 18, "+$2,500 PHASE BONUS");
  }

  checkWeeklyPhases(e: Enemy): void {
    const ratio = e.hp / Math.max(1, e.maxHp);
    const marks = [0.75, 0.5, 0.25];
    marks.forEach((mark, i) => {
      const bit = 1 << i;
      if (ratio <= mark && (this.weeklyPhaseMask & bit) === 0) {
        this.weeklyPhaseMask |= bit;
        this.weeklyPhasesBroken = Math.max(this.weeklyPhasesBroken, i + 1);
        e.shield = Math.round(e.maxHp * 0.12);
        e.maxShield = Math.max(e.maxShield, e.shield);
        this.weeklyShieldPhase = i + 1;
        const escorts = i === 0 ? ["recon_drone", "recon_drone", "attack_chopper"] : i === 1 ? ["attack_chopper", "attack_chopper", "phantom_stealth_bomber"] : ["valkyrie_gunship_fortress"];
        for (const id of escorts) this.spawnEnemy(id, Math.max(0, e.dist - 40), false, null);
        this.note(`Phase ${i + 1} shield up`, 2.4);
        sfx.siren();
        this.radio(`COMMAND: PHASE ${i + 1} SHIELD UP — FOCUS FIRE`);
      }
    });
  }

  updateWeeklyBoss(): void {
    if (!this.config.weeklyBoss) return;
    if (!this.weeklyBossId) this.beginWeeklyBoss();
  }

  exportRun(awardedWaves: number[] = []): ActiveRunSave {
    return {
      version: 1,
      mapId: this.config.mapId ?? "boot_camp_proving_grounds",
      difficulty: this.config.difficulty,
      heroId: this.config.heroId,
      consumables: [...this.config.consumables],
      cash: this.cash,
      lives: this.lives,
      maxLives: this.maxLives,
      wave: this.wave,
      endWave: this.endWave,
      waveActive: this.waveActive,
      time: this.time,
      towers: this.towers.map((t) => ({ ...t, targetZone: t.targetZone ? { ...t.targetZone } : null })),
      enemies: this.enemies.map((e) => ({ ...e, traits: [...e.traits] })),
      spawnQueue: this.spawnQueue.map((s) => ({ ...s })),
      obstacles: this.obstacles.map((o) => ({ id: o.id, cleared: o.cleared, cost: o.cost })),
      heroXp: this.heroXp,
      heroLevel: this.heroLevel,
      autoStart: this.autoStart,
      consumableUses: { ...this.consumableUses },
      enemiesDestroyed: this.enemiesDestroyed,
      stealthDestroyed: this.stealthDestroyed,
      heavyDestroyed: this.heavyDestroyed,
      airDestroyed: this.airDestroyed,
      bossesDefeated: this.bossesDefeated,
      titanDefeated: this.titanDefeated,
      abilitiesUsed: this.abilitiesUsed,
      bailoutsQuick: this.bailoutsQuick,
      damageByTower: { ...this.damageByTower },
      cashSpentByTower: { ...this.cashSpentByTower },
      leaks: this.leaks,
      discovered: [...this.discovered],
      firstTowerOfType: [...this.firstTowerOfType],
      nextId: this.idSeq,
      awardedWaves: [...awardedWaves],
      timestamp: Date.now(),
      isDailyOp: Boolean(this.config.isDailyOp),
      continueUsed: this.continueUsed,
      freeplay: this.freeplay,
      specialOps: this.config.specialOps ?? null,
      sandbox: Boolean(this.config.sandbox),
      weeklyBoss: Boolean(this.config.weeklyBoss),
    };
  }

  restoreRun(run: ActiveRunSave): void {
    this.config = { ...this.config, mapId: run.mapId, specialOps: run.specialOps ?? this.config.specialOps, sandbox: run.sandbox ?? this.config.sandbox, weeklyBoss: run.weeklyBoss ?? this.config.weeklyBoss };
    setActiveMap(run.mapId, (run.specialOps ?? this.config.specialOps) === "reverse");
    this.obstacles = makeObstacles(200);
    this.freeplay = Boolean(run.freeplay);
    this.cash = run.cash;
    this.lives = run.lives;
    this.maxLives = run.maxLives;
    this.wave = run.wave;
    this.endWave = run.endWave;
    this.waveActive = false;
    this.replayPending = Boolean(run.waveActive);
    this.continueUsed = Boolean(run.continueUsed);
    if (run.waveActive) {
      this.enemies = [];
      this.spawnQueue = [];
    }
    this.time = run.time;
    this.towers = run.towers.map((t) => ({ ...t, recoil: t.recoil ?? 0, damageDealt: t.damageDealt ?? 0, kills: t.kills ?? 0, targeting: t.targeting ?? "first", targetZone: t.targetZone ? { ...t.targetZone } : null }));
    if (!run.waveActive) {
      this.enemies = run.enemies.map((e) => ({ ...e, traits: [...e.traits], lastHitTowerId: e.lastHitTowerId ?? null }));
      this.spawnQueue = run.spawnQueue.map((s) => ({ ...s }));
    }
    for (const saved of run.obstacles) {
      const obstacle = this.obstacles.find((o) => o.id === saved.id);
      if (!obstacle) continue;
      obstacle.cleared = saved.cleared;
      obstacle.cost = saved.cost;
    }
    this.heroXp = run.heroXp;
    this.heroLevel = run.heroLevel;
    this.autoStart = run.autoStart;
    this.consumableUses = { ...run.consumableUses };
    this.enemiesDestroyed = run.enemiesDestroyed;
    this.stealthDestroyed = run.stealthDestroyed;
    this.heavyDestroyed = run.heavyDestroyed;
    this.airDestroyed = run.airDestroyed;
    this.bossesDefeated = run.bossesDefeated;
    this.titanDefeated = run.titanDefeated;
    this.abilitiesUsed = run.abilitiesUsed;
    this.bailoutsQuick = run.bailoutsQuick;
    this.damageByTower = { ...run.damageByTower };
    this.cashSpentByTower = { ...run.cashSpentByTower };
    this.leaks = run.leaks;
    this.discovered = new Set(run.discovered);
    this.firstTowerOfType = new Set(run.firstTowerOfType);
    this.idSeq = Math.max(run.nextId, 1);
    this.paused = false;
    this.victory = false;
    this.defeat = false;
    this.placingType = null;
    this.ghost = null;
    this.selectedTowerId = null;
  }
}
