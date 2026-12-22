import {
  ACHIEVEMENTS,
  CONSUMABLES,
  DAILY_TRACK,
  difficultyValue,
  heroById,
  heroesDesign,
  MATCH_REWARDS,
  meta,
  normalizeDifficulty,
  rankTitle,
  xpToNext,
} from "../game/catalog";
import type { DifficultyId, MatchResult, PowerId } from "../game/types";
import { POWER_CAP, starterPowers } from "./powers";
import { LOGIN_TRACK, calendarDayDiff, grantPowers, localDateKey } from "./loginRewards";
import { specialOpsById } from "./specialOps";
import { WEEKLY_TIERS, weeklyBossKey } from "./weeklyBoss";

const KEY = "iron-front-td-save-v1";

export interface TaskState {
  id: string;
  text: string;
  goal: number;
  progress: number;
  warCredits: number;
  commandXp: number;
  claimed: boolean;
  kind: "destroy" | "air" | "stealth" | "abilities" | "waves" | "win" | "titan" | "hero";
}

export interface SaveData {
  warCredits: number;
  goldStars: number;
  commandStars: number;
  towerMastery: Record<string, string[]>;
  armoryRanks: Record<string, number>;
  dailyOpsDate: string | null;
  commandXp: number;
  rank: number;
  perkPoints: number;
  perks: string[];
  heroesOwned: string[];
  heroSelected: string;
  skinsOwned: string[];
  skinsEquipped: Record<string, string>;
  inventory: Record<string, number>;
  medals: Record<string, string[]>;
  bestWave: Record<string, number>;
  bestWaveByMap: Record<string, number>;
  career: { damageDealt: number; highestWave: number };
  achievements: Record<string, { progress: number; claimed: boolean }>;
  stats: {
    matchesPlayed: number;
    matchesWon: number;
    enemiesDestroyed: number;
    bossesDefeated: number;
    stealthDestroyed: number;
    heavyDestroyed: number;
    airDestroyed: number;
    abilitiesUsed: number;
    bailoutsQuick: number;
    titans: number;
    heroesWon: string[];
  };
  daily: {
    lastClaimDate: string | null;
    streak: number;
    trackDay: number;
    streakShield: number;
    lastLoginDate: string | null;
  };
  tasksDate: string;
  weeklyKey: string;
  dailyTasks: TaskState[];
  weeklyTasks: TaskState[];
  rerollsLeft: number;
  inbox: { id: string; title: string; body: string; read: boolean }[];
  discovered: string[];
  settings: {
    sound: boolean;
    masterVolume: number;
    sfxVolume: number;
    musicVolume: number;
    muteAll: boolean;
    haptics: boolean;
    screenShake: boolean;
    reducedVfx: boolean;
    autoStart: boolean;
    tacticalTips: boolean;
  };
  lastMatch: { mapId: string; difficulty: DifficultyId } | null;
  radioSeen: string[];
  tipsSeen: string[];
  powers: Record<PowerId, number>;
  powersGranted: boolean;
  specialOpsClears: Record<string, string[]>;
  loginRewards: { lastClaimDate: string | null; trackDay: number; streak: number };
  weeklyBoss: { weekKey: string; tiersClaimed: number[]; bestClearSec: number | null };
}

function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function weekKey(d = new Date()): string {
  const tmp = new Date(d);
  const day = (tmp.getDay() + 6) % 7;
  tmp.setDate(tmp.getDate() - day);
  return todayKey(tmp);
}

function defaultSave(): SaveData {
  return {
    warCredits: 400,
    goldStars: 100,
    commandStars: 30,
    towerMastery: {},
    armoryRanks: {},
    dailyOpsDate: null,
    commandXp: 0,
    rank: 1,
    perkPoints: 0,
    perks: [],
    heroesOwned: ["sgt_vance_ironclad"],
    heroSelected: "sgt_vance_ironclad",
    skinsOwned: [
      "skin_sgt_vance_ironclad_default",
      "skin_maj_elena_valkyrie_rostova_default",
      "skin_capt_marcus_voltaic_cole_default",
      "skin_col_ghost_mercer_default",
      "skin_gen_quartermaster_brooks_default",
    ],
    skinsEquipped: {
      sgt_vance_ironclad: "Default OD Green",
      maj_elena_valkyrie_rostova: "Default Flight Suit",
      capt_marcus_voltaic_cole: "Default Tech Vest",
      col_ghost_mercer: "Default Ghillie",
      gen_quartermaster_brooks: "Default Dress Uniform",
    },
    inventory: {
      anti_tank_minefield: 1,
      emergency_supply_crate: 1,
      precision_airstrike_flare: 0,
      base_repair_kit: 0,
      overclock_stim: 0,
      sapper_agent: 1,
    },
    medals: { boot_camp_proving_grounds: [] },
    bestWave: {},
    bestWaveByMap: {},
    career: { damageDealt: 0, highestWave: 0 },
    achievements: {},
    stats: {
      matchesPlayed: 0,
      matchesWon: 0,
      enemiesDestroyed: 0,
      bossesDefeated: 0,
      stealthDestroyed: 0,
      heavyDestroyed: 0,
      airDestroyed: 0,
      abilitiesUsed: 0,
      bailoutsQuick: 0,
      titans: 0,
      heroesWon: [],
    },
    daily: { lastClaimDate: null, streak: 0, trackDay: 1, streakShield: 0, lastLoginDate: null },
    tasksDate: "",
    weeklyKey: "",
    dailyTasks: [],
    weeklyTasks: [],
    rerollsLeft: 1,
    inbox: [
      {
        id: "welcome",
        title: "Welcome to Command HQ",
        body: "Boot Camp Proving Grounds is cleared for live fire. Deploy, hold the S-curve, and stop the M1-Titan at Wave 40.",
        read: false,
      },
    ],
    discovered: ["rifleman"],
    settings: {
      sound: true,
      masterVolume: 0.8,
      sfxVolume: 0.85,
      musicVolume: 0.35,
      muteAll: false,
      haptics: true,
      screenShake: true,
      reducedVfx: false,
      autoStart: false,
      tacticalTips: true,
    },
    lastMatch: null,
    radioSeen: [],
    tipsSeen: [],
    powers: starterPowers(),
    powersGranted: true,
    specialOpsClears: {},
    loginRewards: { lastClaimDate: null, trackDay: 1, streak: 0 },
    weeklyBoss: { weekKey: "", tiersClaimed: [], bestClearSec: null },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const s = defaultSave();
      refreshTasks(s);
      persist(s);
      return s;
    }
    const parsed = { ...defaultSave(), ...JSON.parse(raw) } as SaveData;
    parsed.settings = { ...defaultSave().settings, ...(parsed.settings ?? {}) };
    if (!Array.isArray(parsed.radioSeen)) parsed.radioSeen = [];
    if (!Array.isArray(parsed.tipsSeen)) parsed.tipsSeen = [];
    if (typeof parsed.commandStars !== "number") parsed.commandStars = 30;
    if (!parsed.towerMastery || typeof parsed.towerMastery !== "object") parsed.towerMastery = {};
    if (!parsed.armoryRanks || typeof parsed.armoryRanks !== "object") parsed.armoryRanks = {};
    if (!parsed.bestWaveByMap || typeof parsed.bestWaveByMap !== "object") parsed.bestWaveByMap = {};
    if (!parsed.career || typeof parsed.career !== "object") parsed.career = { damageDealt: 0, highestWave: 0 };
    if (parsed.dailyOpsDate !== null && typeof parsed.dailyOpsDate !== "string") parsed.dailyOpsDate = null;
    if (!parsed.powers || typeof parsed.powers !== "object") parsed.powers = starterPowers();
    if (!parsed.powersGranted) {
      parsed.powers = { ...starterPowers(), ...parsed.powers };
      for (const [id, count] of Object.entries(starterPowers())) {
        parsed.powers[id as PowerId] = Math.max(parsed.powers[id as PowerId] ?? 0, count);
      }
      parsed.powersGranted = true;
    }
    if (!parsed.specialOpsClears || typeof parsed.specialOpsClears !== "object") parsed.specialOpsClears = {};
    if (!parsed.loginRewards || typeof parsed.loginRewards !== "object") {
      parsed.loginRewards = { lastClaimDate: null, trackDay: 1, streak: 0 };
    }
    if (!parsed.weeklyBoss || typeof parsed.weeklyBoss !== "object") {
      parsed.weeklyBoss = { weekKey: "", tiersClaimed: [], bestClearSec: null };
    }
    refreshWeeklyBoss(parsed);
    if (parsed.lastMatch) {
      parsed.lastMatch = { ...parsed.lastMatch, difficulty: normalizeDifficulty(parsed.lastMatch.difficulty) };
    }
    refreshLogin(parsed);
    refreshTasks(parsed);
    persist(parsed);
    return parsed;
  } catch {
    const s = defaultSave();
    refreshTasks(s);
    return s;
  }
}

export function persist(save: SaveData): void {
  localStorage.setItem(KEY, JSON.stringify(save));
}

interface SaveBackup {
  v: 1;
  warCredits: number;
  goldStars: number;
  commandStars: number;
  armoryRanks: Record<string, number>;
  heroesOwned: string[];
  heroSelected: string;
  medals: Record<string, string[]>;
  loginRewards: SaveData["loginRewards"];
  daily: SaveData["daily"];
  powers: SaveData["powers"];
}

export function exportSaveCode(save: SaveData): string {
  const payload: SaveBackup = {
    v: 1,
    warCredits: save.warCredits,
    goldStars: save.goldStars,
    commandStars: save.commandStars,
    armoryRanks: save.armoryRanks,
    heroesOwned: save.heroesOwned,
    heroSelected: save.heroSelected,
    medals: save.medals,
    loginRewards: save.loginRewards,
    daily: save.daily,
    powers: save.powers,
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}

export function importSaveCode(save: SaveData, code: string): SaveData | null {
  try {
    const json = decodeURIComponent(escape(atob(code.trim())));
    const parsed = JSON.parse(json) as Partial<SaveBackup>;
    if (parsed.v !== 1) return null;
    if (typeof parsed.warCredits !== "number" || typeof parsed.goldStars !== "number") return null;
    if (!parsed.armoryRanks || typeof parsed.armoryRanks !== "object") return null;
    if (!Array.isArray(parsed.heroesOwned) || !parsed.medals || typeof parsed.medals !== "object") return null;
    if (!parsed.powers || typeof parsed.powers !== "object") return null;
    if (!parsed.loginRewards || typeof parsed.loginRewards !== "object") return null;
    const next: SaveData = {
      ...save,
      warCredits: Math.max(0, Math.floor(parsed.warCredits)),
      goldStars: Math.max(0, Math.floor(parsed.goldStars)),
      commandStars: typeof parsed.commandStars === "number" ? Math.max(0, Math.floor(parsed.commandStars)) : save.commandStars,
      armoryRanks: { ...parsed.armoryRanks },
      heroesOwned: [...parsed.heroesOwned],
      heroSelected: typeof parsed.heroSelected === "string" ? parsed.heroSelected : save.heroSelected,
      medals: { ...parsed.medals },
      loginRewards: { ...save.loginRewards, ...parsed.loginRewards },
      daily: parsed.daily && typeof parsed.daily === "object" ? { ...save.daily, ...parsed.daily } : save.daily,
      powers: { ...save.powers, ...parsed.powers },
    };
    persist(next);
    return next;
  } catch {
    return null;
  }
}

export function awardCommandStars(save: SaveData, amount: number): number {
  if (amount <= 0) return 0;
  save.commandStars += amount;
  persist(save);
  return amount;
}

export function buyArmoryRank(save: SaveData, techId: string, cost: number, maxRank: number): boolean {
  const rank = save.armoryRanks[techId] ?? 0;
  if (rank >= maxRank || save.warCredits < cost) return false;
  save.warCredits -= cost;
  save.armoryRanks = { ...save.armoryRanks, [techId]: rank + 1 };
  persist(save);
  return true;
}

export function buyTowerMastery(save: SaveData, towerId: string, upgradeId: string, cost: number): boolean {
  const owned = save.towerMastery[towerId] ?? [];
  if (owned.includes(upgradeId) || save.commandStars < cost) return false;
  save.commandStars -= cost;
  save.towerMastery[towerId] = [...owned, upgradeId];
  persist(save);
  return true;
}

function refreshLogin(save: SaveData): void {
  const today = todayKey();
  if (save.daily.lastLoginDate === today) return;
  if (save.daily.lastClaimDate) {
    const last = new Date(save.daily.lastClaimDate);
    const now = new Date(today);
    const diff = Math.round((now.getTime() - last.getTime()) / 86400000);
    if (diff > 1) {
      if (save.daily.streakShield > 0 && diff === 2) save.daily.streakShield -= 1;
      else {
        save.daily.streak = 0;
        save.daily.trackDay = 1;
      }
    }
  }
  save.daily.lastLoginDate = today;
}

function makeDailyTasks(): TaskState[] {
  const slots = meta.tasks.daily.slots;
  const pool: Omit<TaskState, "warCredits" | "commandXp" | "progress" | "claimed">[] = [
    { id: "d_inf", text: "Destroy 40 enemy units", goal: 40, kind: "destroy" },
    { id: "d_air", text: "Destroy 8 air units", goal: 8, kind: "air" },
    { id: "d_stealth", text: "Destroy 10 Stealth units", goal: 10, kind: "stealth" },
    { id: "d_ab", text: "Trigger 3 active abilities", goal: 3, kind: "abilities" },
    { id: "d_waves", text: "Clear 12 waves", goal: 12, kind: "waves" },
    { id: "d_hero", text: "Reach Hero Level 5", goal: 5, kind: "hero" },
  ];
  return slots.map((slot, i) => {
    const p = pool[i % pool.length];
    return { ...p, id: `${p.id}_${i}`, progress: 0, claimed: false, warCredits: slot.warCredits, commandXp: slot.commandXp };
  });
}

function makeWeeklyTasks(): TaskState[] {
  const slots = meta.tasks.weekly.slots;
  const pool: Omit<TaskState, "warCredits" | "commandXp" | "progress" | "claimed">[] = [
    { id: "w_win", text: "Win 2 Boot Camp matches", goal: 2, kind: "win" },
    { id: "w_titan", text: "Defeat the M1-Titan Heavy Dropship", goal: 1, kind: "titan" },
    { id: "w_destroy", text: "Destroy 250 enemy units", goal: 250, kind: "destroy" },
  ];
  return slots.map((slot, i) => ({
    ...pool[i],
    progress: 0,
    claimed: false,
    warCredits: slot.warCredits,
    commandXp: slot.commandXp,
  }));
}

export function refreshTasks(save: SaveData): void {
  const today = todayKey();
  if (save.tasksDate !== today) {
    save.tasksDate = today;
    save.dailyTasks = makeDailyTasks();
    save.rerollsLeft = 1;
  }
  const wk = weekKey();
  if (save.weeklyKey !== wk) {
    save.weeklyKey = wk;
    save.weeklyTasks = makeWeeklyTasks();
  }
}

export function addXp(save: SaveData, xp: number): string[] {
  const notes: string[] = [];
  save.commandXp += xp;
  while (save.rank < 100 && save.commandXp >= xpToNext(save.rank)) {
    save.commandXp -= xpToNext(save.rank);
    save.rank += 1;
    save.perkPoints += 1;
    notes.push(`Command Rank ${save.rank} — ${rankTitle(save.rank)}`);
    for (const hero of Object.values(heroById)) {
      if (!hero.starter && hero.unlock.commandRank && save.rank >= hero.unlock.commandRank && !save.heroesOwned.includes(hero.id)) {
        save.heroesOwned.push(hero.id);
        notes.push(`${hero.name} unlocked by rank`);
      }
    }
  }
  return notes;
}

export function claimDaily(save: SaveData): string | null {
  const today = todayKey();
  if (save.daily.lastClaimDate === today) return null;
  const day = DAILY_TRACK[save.daily.trackDay - 1] ?? DAILY_TRACK[0];
  for (const r of day.rewards) {
    if ("warCredits" in r && r.warCredits) save.warCredits += r.warCredits;
    if ("goldStars" in r && r.goldStars) save.goldStars += r.goldStars;
    if ("item" in r && r.item) save.inventory[r.item] = Math.min(20, (save.inventory[r.item] ?? 0) + (r.count ?? 1));
    if ("randomConsumables" in r && r.randomConsumables) {
      for (let i = 0; i < r.randomConsumables; i++) {
        const item = CONSUMABLES[Math.floor(Math.random() * CONSUMABLES.length)];
        save.inventory[item.id] = Math.min(20, (save.inventory[item.id] ?? 0) + 1);
      }
    }
  }
  save.daily.lastClaimDate = today;
  save.daily.streak += 1;
  save.daily.trackDay = save.daily.trackDay >= 7 ? 1 : save.daily.trackDay + 1;
  persist(save);
  return `Day reward claimed. Streak ${save.daily.streak}.`;
}

export function buyConsumable(save: SaveData, id: string): boolean {
  const item = CONSUMABLES.find((c) => c.id === id);
  if (!item) return false;
  if (save.warCredits < item.warCredits) return false;
  if ((save.inventory[id] ?? 0) >= item.stockCap) return false;
  save.warCredits -= item.warCredits;
  save.inventory[id] = (save.inventory[id] ?? 0) + 1;
  persist(save);
  return true;
}

export function buyHero(save: SaveData, heroId: string): boolean {
  const hero = heroById[heroId];
  if (!hero || save.heroesOwned.includes(heroId)) return false;
  if (save.rank >= (hero.unlock.commandRank ?? 99)) {
    save.heroesOwned.push(heroId);
    persist(save);
    return true;
  }
  if (save.warCredits < hero.unlock.warCredits) return false;
  save.warCredits -= hero.unlock.warCredits;
  save.heroesOwned.push(heroId);
  persist(save);
  return true;
}

export function buyGoldStars(save: SaveData, amount: number): void {
  save.goldStars += amount;
  persist(save);
}

export function buyCosmetic(save: SaveData, skinId: string, stars: number): boolean {
  if (save.goldStars < stars) return false;
  if (save.skinsOwned.includes(skinId)) return false;
  save.goldStars -= stars;
  save.skinsOwned.push(skinId);
  persist(save);
  return true;
}

export function unlockPerk(save: SaveData, perkId: string, cost: number, branchId: string, tier: number): boolean {
  if (save.perks.includes(perkId) || save.perkPoints < cost) return false;
  const branch = heroesDesign.commandPerks.branches.find((b) => b.id === branchId);
  if (!branch) return false;
  if (tier > 1) {
    const prev = branch.perks.filter((p) => p.tier === tier - 1);
    const ownedPrev = prev.filter((p) => save.perks.includes(p.id)).length;
    if (ownedPrev < 2) return false;
  }
  save.perkPoints -= cost;
  save.perks.push(perkId);
  persist(save);
  return true;
}

export function applyMatchResult(save: SaveData, result: MatchResult): { warCredits: number; goldStars: number; commandXp: number; commandStars: number; notes: string[] } {
  const notes: string[] = [];
  if (result.sandbox) {
    persist(save);
    return { warCredits: 0, goldStars: 0, commandXp: 0, commandStars: 0, notes: ["Sandbox pays no meta rewards."] };
  }
  save.stats.matchesPlayed += 1;
  if (result.victory) save.stats.matchesWon += 1;
  save.stats.enemiesDestroyed += result.enemiesDestroyed;
  save.stats.bossesDefeated += result.bossesDefeated;
  save.stats.stealthDestroyed += result.stealthDestroyed;
  save.stats.heavyDestroyed += result.heavyDestroyed;
  save.stats.airDestroyed += result.airDestroyed;
  save.stats.abilitiesUsed += result.abilitiesUsed;
  save.stats.bailoutsQuick += result.bailoutsQuick;
  if (result.titanDefeated) save.stats.titans += 1;
  if (result.victory && result.heroId && !save.stats.heroesWon.includes(result.heroId)) save.stats.heroesWon.push(result.heroId);

  const wavesCleared = result.victory ? result.endWave : Math.max(0, result.wave - 1);
  const difficulty = normalizeDifficulty(result.difficulty);
  const base = difficultyValue(MATCH_REWARDS.basePerWave, difficulty, 1.5);
  const outcome = result.victory ? MATCH_REWARDS.outcomeMultiplier.win : MATCH_REWARDS.outcomeMultiplier.loss;
  let wc = Math.round(base * wavesCleared * outcome);
  if (result.victory) wc += difficultyValue(MATCH_REWARDS.winBonus, difficulty, 40);
  const medalKey = `${result.mapId}:${difficulty}`;
  const prevBest = save.bestWave[medalKey] ?? 0;
  save.bestWave[medalKey] = Math.max(prevBest, result.victory ? result.endWave : result.wave);
  const reached = result.victory ? Math.max(result.endWave, result.wave) : result.wave;
  save.bestWaveByMap[result.mapId] = Math.max(save.bestWaveByMap[result.mapId] ?? 0, reached);
  save.career.highestWave = Math.max(save.career.highestWave ?? 0, reached);
  save.career.damageDealt = (save.career.damageDealt ?? 0) + Object.values(result.damageByTower).reduce((sum, n) => sum + n, 0);
  const medals = save.medals[result.mapId] ?? [];
  const medalId =
    difficulty === "easy" ? "bronze" : difficulty === "medium" ? "silver" : difficulty === "hard" ? "gold" : "black_ops_star";
  if (result.victory && !medals.includes(medalId)) {
    medals.push(medalId);
    wc += MATCH_REWARDS.medalBonusFirstTime[medalId as keyof typeof MATCH_REWARDS.medalBonusFirstTime] ?? 0;
    wc += difficultyValue(MATCH_REWARDS.firstClearBonus, difficulty, 0);
    notes.push(`Medal earned: ${medalId === "black_ops_star" ? "Ironman star" : medalId.replace("_", " ")}`);
  }
  save.medals[result.mapId] = medals;
  save.warCredits += wc;

  const xpTable = meta.commandRank.xpSources.perWaveCleared;
  let xp = difficultyValue(xpTable, difficulty, 20) * wavesCleared;
  if (result.victory) xp += difficultyValue(meta.commandRank.xpSources.winBonus, difficulty, 200);
  notes.push(...addXp(save, xp));

  let stars = 0;
  if (result.victory) {
    stars += 5;
    notes.push("Victory bonus: +5 Command Stars");
  }
  save.commandStars += stars;

  bumpTasks(save.dailyTasks, result, wavesCleared);
  bumpTasks(save.weeklyTasks, result, wavesCleared);
  evaluateAchievements(save);
  persist(save);
  return { warCredits: wc, goldStars: 0, commandXp: xp, commandStars: stars, notes };
}

function bumpTasks(tasks: TaskState[], result: MatchResult, wavesCleared: number): void {
  for (const t of tasks) {
    if (t.kind === "destroy") t.progress += result.enemiesDestroyed;
    if (t.kind === "air") t.progress += result.airDestroyed;
    if (t.kind === "stealth") t.progress += result.stealthDestroyed;
    if (t.kind === "abilities") t.progress += result.abilitiesUsed;
    if (t.kind === "waves") t.progress += wavesCleared;
    if (t.kind === "win" && result.victory) t.progress += 1;
    if (t.kind === "titan" && result.titanDefeated) t.progress += 1;
    if (t.kind === "hero") t.progress = Math.max(t.progress, result.heroLevel);
    t.progress = Math.min(t.goal, t.progress);
  }
}

export function claimTask(save: SaveData, weekly: boolean, id: string): boolean {
  const list = weekly ? save.weeklyTasks : save.dailyTasks;
  const task = list.find((t) => t.id === id);
  if (!task || task.claimed || task.progress < task.goal) return false;
  task.claimed = true;
  save.warCredits += task.warCredits;
  addXp(save, task.commandXp);
  if (!weekly && save.dailyTasks.every((t) => t.claimed)) save.warCredits += meta.tasks.daily.allCompleteBonus.warCredits;
  if (weekly && save.weeklyTasks.every((t) => t.claimed)) {
    save.daily.streakShield = 1;
    save.goldStars += meta.tasks.weekly.allCompleteBonus.goldStars;
  }
  persist(save);
  return true;
}

export function rerollDaily(save: SaveData, id: string): boolean {
  if (save.rerollsLeft <= 0) return false;
  const idx = save.dailyTasks.findIndex((t) => t.id === id);
  if (idx < 0) return false;
  save.rerollsLeft -= 1;
  const slot = meta.tasks.daily.slots[idx];
  save.dailyTasks[idx] = {
    id: `reroll_${Date.now()}`,
    text: "Destroy 6 Heavy Armor units",
    goal: 6,
    progress: 0,
    claimed: false,
    warCredits: slot.warCredits,
    commandXp: slot.commandXp,
    kind: "destroy",
  };
  persist(save);
  return true;
}

function evaluateAchievements(save: SaveData): void {
  const set = (id: string, progress: number, goal: number) => {
    const cur = save.achievements[id] ?? { progress: 0, claimed: false };
    cur.progress = Math.max(cur.progress, Math.min(goal, progress));
    save.achievements[id] = cur;
  };
  set("ach_boot_camp", save.stats.matchesWon, 1);
  set("ach_destroy_total", save.stats.enemiesDestroyed, 10000);
  set("ach_abilities", save.stats.abilitiesUsed, 100);
  set("ach_stealth_hunter", save.stats.stealthDestroyed, 2500);
  set("ach_armor_breaker", save.stats.heavyDestroyed, 1500);
  set("ach_sky_clear", save.stats.airDestroyed, 5000);
  set("ach_bailout", save.stats.bailoutsQuick, 1000);
  set("ach_titan", save.stats.titans, 1);
  set("ach_boss_rush", save.stats.bossesDefeated, 100);
  set("ach_rank_25", save.rank, 25);
  set("ach_rank_50", save.rank, 50);
  set("ach_rank_100", save.rank, 100);
  set("ach_all_heroes", save.heroesOwned.length, 5);
  set("ach_hero_only_support", save.stats.heroesWon.length, 5);
  set("ach_login_streak", save.daily.streak, 30);
  const boot = save.medals.boot_camp_proving_grounds ?? [];
  set("ach_easy_all", boot.includes("bronze") ? 1 : 0, 10);
}

export function claimAchievement(save: SaveData, id: string): boolean {
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  const st = save.achievements[id];
  if (!def || !st || st.claimed) return false;
  const goal = achievementGoal(id);
  if (st.progress < goal) return false;
  st.claimed = true;
  const reward = def.reward as { warCredits?: number; goldStars?: number };
  save.warCredits += reward.warCredits ?? 0;
  save.goldStars += reward.goldStars ?? 0;
  persist(save);
  return true;
}

export function achievementGoal(id: string): number {
  const goals: Record<string, number> = {
    ach_boot_camp: 1,
    ach_easy_all: 10,
    ach_medium_all: 10,
    ach_hard_all: 10,
    ach_black_ops_all: 10,
    ach_mode_master: 5,
    ach_destroy_total: 10000,
    ach_abilities: 100,
    ach_stealth_hunter: 2500,
    ach_armor_breaker: 1500,
    ach_sky_clear: 5000,
    ach_bailout: 1000,
    ach_tower_mvp: 50,
    ach_titan: 1,
    ach_valkyrie_boss: 1,
    ach_phantom: 1,
    ach_leviathan: 1,
    ach_boss_rush: 100,
    ach_no_leak_hard: 1,
    ach_deflation: 1,
    ach_reverse: 3,
    ach_daily_streak: 7,
    ach_minimalist: 1,
    ach_hero_only_support: 5,
    ach_rank_25: 25,
    ach_rank_50: 50,
    ach_rank_100: 100,
    ach_all_heroes: 5,
    ach_tower_xp_max: 1,
    ach_ace: 1,
    ach_login_streak: 30,
  };
  return goals[id] ?? 1;
}

export function discover(save: SaveData, ids: string[]): number {
  let gained = 0;
  for (const id of ids) {
    if (!save.discovered.includes(id)) {
      save.discovered.push(id);
      save.warCredits += meta.matchRewards.fieldManualDiscovery;
      gained += meta.matchRewards.fieldManualDiscovery;
    }
  }
  if (gained) persist(save);
  return gained;
}

export function canClaimDaily(save: SaveData): boolean {
  return save.daily.lastClaimDate !== todayKey();
}

export function canClaimLogin(save: SaveData): boolean {
  return save.loginRewards.lastClaimDate !== localDateKey();
}

export function refreshLoginTrack(save: SaveData): void {
  const today = localDateKey();
  const last = save.loginRewards.lastClaimDate;
  if (!last || last === today) return;
  const diff = calendarDayDiff(last, today);
  if (diff > 1) {
    save.loginRewards.trackDay = 1;
    save.loginRewards.streak = 0;
  }
}

export function claimLoginReward(save: SaveData): string | null {
  refreshLoginTrack(save);
  const today = localDateKey();
  if (save.loginRewards.lastClaimDate === today) return null;
  const day = Math.min(7, Math.max(1, save.loginRewards.trackDay || 1));
  const reward = LOGIN_TRACK[day - 1] ?? LOGIN_TRACK[0];
  save.warCredits += reward.warCredits ?? 0;
  save.goldStars += reward.goldStars ?? 0;
  if (reward.powers) save.powers = grantPowers(save.powers, reward.powers) as Record<PowerId, number>;
  save.loginRewards.lastClaimDate = today;
  save.loginRewards.streak += 1;
  save.loginRewards.trackDay = day >= 7 ? 1 : day + 1;
  persist(save);
  return `Day ${day} claimed. Streak ${save.loginRewards.streak}.`;
}

export function buyPower(save: SaveData, id: PowerId, currency: "wc" | "gs", warCredits: number, goldStars: number): boolean {
  if ((save.powers[id] ?? 0) >= POWER_CAP) return false;
  if (currency === "wc") {
    if (save.warCredits < warCredits) return false;
    save.warCredits -= warCredits;
  } else {
    if (save.goldStars < goldStars) return false;
    save.goldStars -= goldStars;
  }
  save.powers[id] = (save.powers[id] ?? 0) + 1;
  persist(save);
  return true;
}

function refreshWeeklyBoss(save: SaveData): void {
  const key = weeklyBossKey();
  if (save.weeklyBoss.weekKey !== key) {
    save.weeklyBoss = { weekKey: key, tiersClaimed: [], bestClearSec: null };
  }
}

export function applySpecialOpsAndWeekly(save: SaveData, result: MatchResult): { warCredits: number; goldStars: number; notes: string[] } {
  const notes: string[] = [];
  let warCredits = 0;
  let goldStars = 0;
  if (result.sandbox) return { warCredits, goldStars, notes };
  if (result.victory && result.specialOps) {
    const def = specialOpsById[result.specialOps];
    const cleared = save.specialOpsClears[result.mapId] ?? [];
    if (def && !cleared.includes(def.ribbon)) {
      cleared.push(def.ribbon);
      save.specialOpsClears[result.mapId] = cleared;
      const medals = save.medals[result.mapId] ?? [];
      if (!medals.includes(def.ribbon)) medals.push(def.ribbon);
      save.medals[result.mapId] = medals;
      warCredits += def.warCredits;
      goldStars += def.goldStars;
      notes.push(`${def.name} first clear: +${def.warCredits} WC, +${def.goldStars} GS`);
    }
  }
  if (result.weeklyBoss) {
    refreshWeeklyBoss(save);
    const claimed = new Set(save.weeklyBoss.tiersClaimed);
    const reached = result.weeklyKilled ? 3 : result.weeklyPhasesBroken >= 2 ? 2 : result.weeklyPhasesBroken >= 1 ? 1 : 0;
    for (const tier of WEEKLY_TIERS) {
      if (tier.tier > reached || claimed.has(tier.tier)) continue;
      claimed.add(tier.tier);
      warCredits += tier.warCredits;
      goldStars += tier.goldStars;
      if (tier.a10) save.powers.a10_carpet_bomb = Math.min(POWER_CAP, (save.powers.a10_carpet_bomb ?? 0) + tier.a10);
      notes.push(`Weekly Boss Tier ${tier.tier}: +${tier.warCredits} WC${tier.goldStars ? `, +${tier.goldStars} GS` : ""}${tier.a10 ? ", +1 A-10" : ""}`);
    }
    save.weeklyBoss.tiersClaimed = [...claimed];
    if (result.weeklyKilled) {
      const prev = save.weeklyBoss.bestClearSec;
      if (prev == null || result.durationSec < prev) save.weeklyBoss.bestClearSec = result.durationSec;
    }
  }
  save.warCredits += warCredits;
  save.goldStars += goldStars;
  return { warCredits, goldStars, notes };
}

export function xpProgress(save: SaveData): { cur: number; next: number; title: string } {
  return { cur: save.commandXp, next: xpToNext(save.rank), title: rankTitle(save.rank) };
}
