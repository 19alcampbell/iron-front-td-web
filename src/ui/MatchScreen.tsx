import { useEffect, useRef, useState } from "react";
import {
  canUpgrade,
  designTowerById,
  difficultyById,
  heroById,
  MVP_TOWERS,
  normalizeDifficulty,
  towerById,
  waveDef,
  upgradeCost,
  priceOf,
  enemyDesignById,
  enemyById,
} from "../game/catalog";
import { artUrl, enemyIconPath, heroPortraitPath, loadArt, towerIconPath } from "../game/assets";
import { canvasToWorld, renderMatch, worldToClient } from "../game/render";
import { MatchSim } from "../game/sim";
import { applyAudioSettings, setMusicMode, sfx } from "../game/audio";
import { SettingsGear } from "./SettingsGear";
import { enemyForPreviewTag, previewTagsForEnemies, tipForEnemy, type ThreatTag } from "../game/tacticalTips";
import type { MatchSnapshot } from "../game/types";
import { awardCommandStars, buyPower, type SaveData } from "../meta/save";
import { POWERS, type PowerId } from "../meta/powers";
import { persistActiveRun } from "../meta/runSave";
import type { PendingMatch } from "../App";

const RADIO = [
  {
    id: "w1",
    text: "Recruit, drag a Rifle Squad from the armory onto the field, then tap ✓ to confirm.",
  },
  {
    id: "w3",
    text: "Tap your tower to open upgrades. Pick a path.",
  },
  {
    id: "w12",
    text: "Stealth contacts incoming — they'll slip past towers that can't see them. Deploy a Radar & Command Post, or use Mortar zone fire.",
  },
  {
    id: "w40",
    text: "M1-Titan Dropship inbound! Heavy Armor — bring explosives or AP rounds, and be ready for what bails out.",
  },
] as const;

function abilityShort(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 1) return name.slice(0, 7);
  return words.map((w) => w[0]).join("").slice(0, 4);
}

const SHOP = [
  { id: "rifle_squad", short: "Rifle" },
  { id: "sniper_nest", short: "Sniper" },
  { id: "bazooka_team", short: "Bazooka" },
  { id: "flak_cannon", short: "AA Battery" },
  { id: "mortar_battery", short: "Mortar" },
  { id: "radar_command_post", short: "Radar Post" },
  { id: "flamethrower_bunker", short: "Flamethrower" },
  { id: "supply_depot", short: "Supply Depot" },
  { id: "combat_engineer", short: "Engineer" },
  { id: "attack_helicopter", short: "Apache" },
  { id: "airstrike_hangar", short: "Artillery" },
  { id: "naval_gunboat", short: "Gunboat" },
  { id: "cryo_emp_tower", short: "Cryo" },
  { id: "railgun_emplacement", short: "Railgun" },
  { id: "heavy_mg_nest", short: "MG Nest" },
  { id: "drone_operator_squad", short: "Drones" },
  { id: "ranger_barracks", short: "Rangers" },
  { id: "javelin_atgm_team", short: "Missile Pod" },
];

export function MatchScreen({
  save,
  pending,
  onSave,
  onExit,
  onFinished,
}: {
  save: SaveData;
  pending: PendingMatch;
  onSave: (s: SaveData) => void;
  onExit: () => void;
  onFinished: (result: ReturnType<MatchSim["result"]>, discovered: string[]) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<MatchSim | null>(null);
  const [hud, setHud] = useState<MatchSnapshot | null>(null);
  const [waveOpen, setWaveOpen] = useState(false);
  const [leakFlash, setLeakFlash] = useState(false);
  const [cashPulse, setCashPulse] = useState(false);
  const prevLives = useRef<number | null>(null);
  const prevCash = useRef<number | null>(null);
  const [pauseMenu, setPauseMenu] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [powersOpen, setPowersOpen] = useState(false);
  const [sandboxEnemy, setSandboxEnemy] = useState("rifleman");
  const [sandboxCount, setSandboxCount] = useState<1 | 5 | 25>(1);
  const [tutorialStep, setTutorialStep] = useState(() => (localStorage.getItem("ironfront_tutorial_done") ? 0 : 1));
  const [tutorialToast, setTutorialToast] = useState(false);
  const tutorialAwarded = useRef(false);
  const finished = useRef(false);
  const dragging = useRef(false);
  const shopDragged = useRef(false);
  const [confirmPos, setConfirmPos] = useState<{ x: number; y: number } | null>(null);
  const [radio, setRadio] = useState<(typeof RADIO)[number] | null>(null);
  const [sellAsk, setSellAsk] = useState(false);
  const [adCount, setAdCount] = useState<number | null>(null);
  const [tipId, setTipId] = useState<string | null>(null);
  const tipIdRef = useRef<string | null>(null);
  const tipPaused = useRef(false);
  const tipsSeenRef = useRef<string[]>([...(save.tipsSeen ?? [])]);
  const seenRef = useRef<string[]>([...(save.radioSeen ?? [])]);
  const awardedWaves = useRef<number[]>(pending.resume?.awardedWaves ? [...pending.resume.awardedWaves] : []);
  const lastWaveActive = useRef(false);
  const radioUntil = useRef(0);
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const saveRef = useRef(save);
  saveRef.current = save;

  function markRadio(id: string) {
    if (seenRef.current.includes(id)) return;
    seenRef.current = [...seenRef.current, id];
    onSaveRef.current({ ...saveRef.current, radioSeen: seenRef.current });
  }

  function maybeOpenTip(sim: MatchSim) {
    if (tipIdRef.current || !saveRef.current.settings.tacticalTips) return;
    const ids = new Set<string>();
    if (sim.wave > 0) {
      for (const group of waveDef(sim.wave).groups) ids.add(group.enemy_id);
    }
    for (const enemy of sim.enemies) ids.add(enemy.typeId);
    const next = [...ids].find((id) => tipForEnemy(id) && !tipsSeenRef.current.includes(id));
    if (!next) return;
    openTip(next, true);
  }

  function openTip(enemyId: string, auto: boolean) {
    if (!tipForEnemy(enemyId)) return;
    tipIdRef.current = enemyId;
    setTipId(enemyId);
    sfx.chirp();
    const sim = simRef.current;
    if (auto && sim && !sim.paused) {
      sim.setPaused(true);
      tipPaused.current = true;
    }
  }

  function dismissTip() {
    if (!tipId) return;
    if (!tipsSeenRef.current.includes(tipId)) {
      tipsSeenRef.current = [...tipsSeenRef.current, tipId];
      onSaveRef.current({ ...saveRef.current, tipsSeen: tipsSeenRef.current });
    }
    tipIdRef.current = null;
    setTipId(null);
    if (tipPaused.current) {
      simRef.current?.setPaused(false);
      tipPaused.current = false;
    }
  }

  function dismissRadio() {
    if (!radio) return;
    markRadio(radio.id);
    setRadio(null);
  }

  useEffect(() => {
    applyAudioSettings(save.settings);
    setMusicMode("battle");
    void loadArt();
    const sim = new MatchSim({
      difficulty: pending.difficulty,
      heroId: pending.heroId,
      heroSkin: pending.heroId ? save.skinsEquipped[pending.heroId] ?? "" : "",
      mapId: pending.mapId,
      consumables: pending.consumables,
      perks: save.perks,
      autoStart: save.settings.autoStart,
      reducedVfx: save.settings.reducedVfx,
      sound: save.settings.sound,
      towerMastery: save.towerMastery,
      armoryRanks: save.armoryRanks,
      isDailyOp: Boolean(pending.isDailyOp || pending.resume?.isDailyOp),
      dailyModifier: pending.dailyModifier ?? null,
      specialOps: pending.specialOps ?? pending.resume?.specialOps ?? null,
      sandbox: Boolean(pending.sandbox || pending.resume?.sandbox),
      weeklyBoss: Boolean(pending.weeklyBoss || pending.resume?.weeklyBoss),
      powers: save.powers,
    });
    if (pending.resume) sim.restoreRun(pending.resume);
    if (pending.resume?.freeplay) sim.enterFreeplay();
    if ((pending.weeklyBoss || pending.resume?.weeklyBoss) && !pending.resume) sim.beginWeeklyBoss();
    if ((pending.specialOps ?? pending.resume?.specialOps) === "apopalypse" && !pending.resume) sim.startWave();
    simRef.current = sim;
    (window as Window & { __ironFrontSim?: MatchSim }).__ironFrontSim = sim;
    lastWaveActive.current = sim.waveActive;
    setHud(sim.snapshot());
    persistActiveRun(sim.exportRun(awardedWaves.current));
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      sim.update(dt);
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) renderMatch(ctx, sim, canvas.clientWidth, canvas.clientHeight);
      }
      if (now - sim.lastHud > 80) {
        sim.lastHud = now;
        const snap = sim.snapshot();
        setHud(snap);
        maybeOpenTip(sim);
        if (lastWaveActive.current && !snap.waveActive && snap.wave > 0 && !awardedWaves.current.includes(snap.wave)) {
          awardedWaves.current = [...awardedWaves.current, snap.wave];
          const nextSave = { ...saveRef.current };
          awardCommandStars(nextSave, 1);
          onSaveRef.current({ ...nextSave });
        }
        if (lastWaveActive.current && !snap.waveActive) {
          persistActiveRun(sim.exportRun(awardedWaves.current));
        }
        lastWaveActive.current = snap.waveActive;
        const placed = sim.towers.some((t) => !t.isHero);
        const upgraded = sim.towers.some((t) => t.pathA + t.pathB > 0) || Boolean(sim.selected() && !sim.selected()?.isHero);
        const detecting = sim.towers.some(
          (t) => t.typeId === "radar_command_post" || t.typeId === "mortar_battery" || t.pathB >= 1,
        );
        const queue: (typeof RADIO)[number][] = [];
        if (!seenRef.current.includes("w1") && !placed) queue.push(RADIO[0]);
        if (!seenRef.current.includes("w3") && snap.wave === 2 && !snap.waveActive && !upgraded) queue.push(RADIO[1]);
        if (!seenRef.current.includes("w12") && snap.wave === 11 && !snap.waveActive && !detecting) queue.push(RADIO[2]);
        if (!seenRef.current.includes("w40") && (snap.bossIncoming || snap.wave >= 40 || Boolean(snap.siren))) queue.push(RADIO[3]);
        if (placed) markRadio("w1");
        if (upgraded) markRadio("w3");
        if (detecting || snap.wave >= 12) markRadio("w12");
        setRadio((cur) => {
          const finishedEarly =
            (cur?.id === "w1" && placed) ||
            (cur?.id === "w3" && upgraded) ||
            (cur?.id === "w12" && (detecting || snap.wave >= 12));
          if (cur && !finishedEarly && now < radioUntil.current) return cur;
          if (cur) markRadio(cur.id);
          const next = queue.find((c) => !seenRef.current.includes(c.id)) ?? null;
          if (next) radioUntil.current = now + 6000;
          return next;
        });
      }
      if ((sim.victory || sim.defeat) && !sim.lastStandOpen && !finished.current) {
        finished.current = true;
        persistActiveRun(sim.exportRun(awardedWaves.current));
        setTimeout(() => onFinishedRef.current(sim.result(), [...sim.discovered]), 700);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onResize = () => fitCanvas(canvasRef.current);
    onResize();
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    const canvas = canvasRef.current;
    const blockScroll = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(".shop-drawer")) return;
      if (sim.placingType || dragging.current) event.preventDefault();
    };
    canvas?.addEventListener("touchmove", blockScroll, { passive: false });
    canvas?.addEventListener("touchstart", blockScroll, { passive: false });
    return () => {
      const host = window as Window & { __ironFrontSim?: MatchSim };
      if (host.__ironFrontSim === sim) delete host.__ironFrontSim;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      canvas?.removeEventListener("touchmove", blockScroll);
      canvas?.removeEventListener("touchstart", blockScroll);
    };
    // Match is created once per deploy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  useEffect(() => {
    const replay = () => {
      localStorage.removeItem("ironfront_tutorial_done");
      tutorialAwarded.current = false;
      setTutorialStep(1);
      setTutorialToast(false);
    };
    window.addEventListener("ironfront-replay-tutorial", replay);
    return () => window.removeEventListener("ironfront-replay-tutorial", replay);
  }, []);

  useEffect(() => {
    if (!hud || tutorialStep === 0) return;
    const sim = simRef.current;
    if (!sim) return;
    const placed = sim.towers.some((t) => !t.isHero);
    const upgraded = sim.towers.some((t) => !t.isHero && t.pathA + t.pathB > 0);
    if (tutorialStep === 1 && placed) setTutorialStep(2);
    else if (tutorialStep === 2 && (hud.wave >= 1 || hud.waveActive)) setTutorialStep(3);
    else if (tutorialStep === 3 && upgraded && !tutorialAwarded.current) {
      tutorialAwarded.current = true;
      localStorage.setItem("ironfront_tutorial_done", "1");
      const next = { ...save, warCredits: save.warCredits + 100 };
      onSave(next);
      setTutorialStep(0);
      setTutorialToast(true);
      window.setTimeout(() => setTutorialToast(false), 2600);
    }
  }, [hud, tutorialStep, save, onSave]);

  useEffect(() => {
    if (!hud) return;
    if (prevLives.current != null && hud.lives < prevLives.current) {
      setLeakFlash(true);
      window.setTimeout(() => setLeakFlash(false), 420);
    }
    if (prevCash.current != null && hud.cash - prevCash.current >= 40) {
      setCashPulse(true);
      window.setTimeout(() => setCashPulse(false), 420);
    }
    prevLives.current = hud.lives;
    prevCash.current = hud.cash;
  }, [hud]);
  const sim = simRef.current;
  const selected = sim?.selected() ?? null;
  useEffect(() => {
    setSellAsk(false);
  }, [hud?.selectedTowerId]);
  useEffect(() => {
    if (!sellAsk) return;
    const timer = window.setTimeout(() => setSellAsk(false), 3000);
    return () => window.clearTimeout(timer);
  }, [sellAsk]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      const sim = simRef.current;
      if (!sim) return;
      if (event.code === "Space") {
        event.preventDefault();
        const snap = sim.snapshot();
        if (snap.canStartWave) sim.startWave();
        else sim.setPaused(!sim.paused);
        setHud(sim.snapshot());
        return;
      }
      if (event.key === "1" || event.key === "2" || event.key === "3") {
        sim.setSpeed(Number(event.key) as 1 | 2 | 3);
        setHud(sim.snapshot());
        return;
      }
      if (event.key === "Escape") {
        sim.selectedTowerId = null;
        sim.cancelPlace();
        setSellAsk(false);
        setShopOpen(false);
        setHud(sim.snapshot());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const difficulty = normalizeDifficulty(pending.difficulty);
  const diff = difficultyById[difficulty];

  function saveAndExit() {
    const current = simRef.current;
    if (current && !current.victory && !current.defeat) {
      persistActiveRun(current.exportRun(awardedWaves.current));
    }
    onExit();
  }

  function fitCanvas(canvas: HTMLCanvasElement | null) {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }

  function worldFromClient(clientX: number, clientY: number, pointerType: string, liftFinger = false) {
    const canvas = canvasRef.current!;
    const lift = liftFinger && pointerType !== "mouse" ? 56 : 0;
    return canvasToWorld(canvas, clientX, clientY - lift);
  }

  function worldFromEvent(e: React.PointerEvent<HTMLCanvasElement>, liftFinger = false) {
    return worldFromClient(e.clientX, e.clientY, e.pointerType, liftFinger);
  }

  function ghostFromClient(clientX: number, clientY: number, pointerType: string) {
    const s = simRef.current;
    const canvas = canvasRef.current;
    if (!s?.placingType || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return;
    const g = worldFromClient(clientX, clientY, pointerType, true);
    s.moveGhost(g.x, g.y, false);
    updateConfirm(s);
  }

  function beginShopDrag(typeId: string, e: React.PointerEvent<HTMLButtonElement>) {
    const startX = e.clientX;
    const startY = e.clientY;
    const mouse = e.pointerType === "mouse";
    let armed = false;
    shopDragged.current = false;
    const drawer = (e.currentTarget.closest(".shop-drawer") as HTMLElement | null)?.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const leftDrawer = Boolean(drawer && ev.clientY < drawer.top - 6);
      const perpendicular = Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx);
      const mouseDrag = mouse && Math.hypot(dx, dy) > 10;
      if (!armed && (leftDrawer || perpendicular || mouseDrag)) {
        const s = simRef.current;
        if (!s) return;
        armed = true;
        s.beginPlace(typeId);
        dragging.current = true;
        setShopOpen(false);
      }
      if (!armed) return;
      const canvas = canvasRef.current;
      if (!canvas || !simRef.current?.placingType) return;
      const p = canvasToWorld(canvas, ev.clientX, ev.clientY);
      simRef.current.moveGhost(p.x, p.y, false);
      updateConfirm(simRef.current);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!armed) return;
      shopDragged.current = true;
      const canvas = canvasRef.current;
      const simNow = simRef.current;
      if (!canvas || !simNow) return;
      const p = canvasToWorld(canvas, ev.clientX, ev.clientY);
      simNow.moveGhost(p.x, p.y, false);
      if (simNow.ghost?.valid) simNow.confirmPlace();
      else simNow.cancelPlace();
      dragging.current = false;
      setConfirmPos(null);
      setHud(simNow.snapshot());
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function updateConfirm(s: MatchSim) {
    const canvas = canvasRef.current;
    if (!canvas || !s.ghost) {
      setConfirmPos(null);
      return;
    }
    const pt = worldToClient(canvas, s.ghost.x, s.ghost.y);
    const x = Math.max(56, Math.min(window.innerWidth - 56, pt.x));
    const y = Math.max(96, pt.y - 28);
    setConfirmPos({ x, y });
    setHud(s.snapshot());
  }

  const inspecting = Boolean(selected && !selected.isHero && !shopOpen);

  return (
    <div className={`match-root ${hud?.paused ? "paused" : ""} ${hud?.boss ? "has-boss" : ""} ${inspecting ? "inspecting" : ""}`}>
      {tutorialStep > 0 && (
        <div className="boot-coach" data-testid="boot-tutorial">
          <p data-testid="boot-tutorial-step">
            {tutorialStep === 1 && "STEP 1/3 · DEPLOY A RIFLEMAN — Open BUILD and place a Rifleman near the road."}
            {tutorialStep === 2 && "STEP 2/3 · START WAVE 1 — Tap START WAVE (or enable AUTO) to engage."}
            {tutorialStep === 3 && "STEP 3/3 · UPGRADE YOUR TOWER — Tap your tower and buy a Path A or Path B upgrade."}
          </p>
          <button
            data-testid="boot-tutorial-skip"
            onClick={() => {
              localStorage.setItem("ironfront_tutorial_done", "1");
              setTutorialStep(0);
            }}
          >
            SKIP TUTORIAL
          </button>
        </div>
      )}
      {tutorialToast && (
        <div className="boot-toast" data-testid="boot-tutorial-toast">
          BOOT CAMP COMPLETE · +100 WC
        </div>
      )}
      <div className="match-top">
        <div className="hud-cluster stats">
          <div className={`hud-chip lives ${leakFlash ? "flash" : ""}`} data-testid="hud-lives"><span>♥</span>{hud?.lives ?? 0}</div>
          <div className={`hud-chip cash ${cashPulse ? "pulse" : ""}`} data-testid="hud-cash"><span>$</span>{(hud?.cash ?? 0).toLocaleString()}</div>
          <button className="hud-chip wave" data-testid="wave-pill" onClick={() => setWaveOpen((v) => !v)}>
            WAVE {hud?.wave ?? 0} / {hud?.freeplay ? "∞" : (hud?.endWave ?? diff.end_wave)}
            {hud?.bossIncoming && <img className="boss-pip" src={artUrl(enemyIconPath("m1_titan_heavy_dropship"))} alt="" />}
          </button>
        </div>
        <div className="hud-cluster controls">
          <button className={`hud-btn speed ${hud?.speed === 2 ? "on" : ""} ${hud?.speed === 3 ? "fast" : ""}`} data-testid="hud-speed" onClick={() => simRef.current?.toggleSpeed()}>
            {hud?.speed === 3 ? "3× SPD" : hud?.speed === 2 ? "2× SPD" : "1×"}
          </button>
          <button
            className={`hud-btn auto ${hud?.autoStart ? "on" : ""}`}
            data-testid="hud-auto"
            onClick={() => simRef.current?.setAutoStart(!(hud?.autoStart ?? false))}
          >
            AUTO {hud?.autoStart ? "✓" : ""}
          </button>
          <button
            className="hud-btn start-wave"
            data-testid="start-wave"
            disabled={!hud?.canStartWave}
            onClick={() => simRef.current?.startWave()}
          >
            {hud?.waveActive ? "NEXT" : "PLAY"}
          </button>
          <button
            className="hud-btn"
            onClick={() => {
              simRef.current?.setPaused(true);
              setPauseMenu(true);
            }}
          >
            ||
          </button>
          <SettingsGear save={save} onSave={onSave} />
        </div>
      </div>
      {hud?.siren && <div className="siren-banner">{hud.siren}</div>}
      {hud?.threatBanner && (
        <div className="threat-banner" data-testid="threat-banner" role="status">
          {hud.threatBanner}
        </div>
      )}
      {hud?.weather && <div className="weather-pill" data-testid="weather-pill">{hud.weather}</div>}
      {waveOpen && (
        <button className="popover-backdrop" data-testid="wave-backdrop" aria-label="Close wave breakdown" onClick={() => setWaveOpen(false)} />
      )}
      {waveOpen && (
        <div className="wave-pop" data-testid="wave-breakdown">
          <b>NEXT WAVE {(hud?.waveActive ? hud.wave : (hud?.wave ?? 0) + 1)}</b>
          {waveDef(Math.max(1, hud?.waveActive ? hud.wave : (hud?.wave ?? 0) + 1)).groups.map((g) => (
            <div key={g.enemy_id} className="wave-row">
              <img src={artUrl(enemyIconPath(g.enemy_id))} alt="" />
              <span>{enemyDesignById[g.enemy_id]?.name ?? g.enemy_id}</span>
              <em>×{g.count}</em>
            </div>
          ))}
          <button data-testid="wave-close" onClick={() => setWaveOpen(false)}>Close</button>
        </div>
      )}
      {hud?.boss && (
        <div className="boss-bar" data-testid="boss-bar">
          <img src={artUrl(enemyIconPath(hud.boss.typeId))} alt="" />
          <div className="boss-meta">
            <span>
              {hud.boss.name} <em>BOSS</em>
            </span>
            <div className="boss-track">
              <b style={{ width: `${Math.max(0, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%` }} />
              {hud.boss.maxShield > 0 && (
                <i style={{ width: `${Math.max(0, (hud.boss.shield / Math.max(1, hud.boss.maxShield)) * 100)}%` }} />
              )}
              <u style={{ left: "25%" }} />
              <u style={{ left: "50%" }} />
              <u style={{ left: "75%" }} />
            </div>
            <small>
              {Math.ceil(hud.boss.hp)} / {Math.ceil(hud.boss.maxHp)}
              {hud.boss.maxShield > 0 ? ` · Shield ${Math.ceil(hud.boss.shield)}` : ""}
            </small>
          </div>
        </div>
      )}
      {radio && (
        <button className="radio-callout" onClick={dismissRadio}>
          <img src={artUrl(heroPortraitPath(pending.heroId ?? "sgt_vance_ironclad"))} alt="" />
          <span>{radio.text}</span>
        </button>
      )}
      {hud?.radioCallout && (
        <div className="tactical-radio" data-testid="tactical-radio" role="status">
          {hud.radioCallout}
        </div>
      )}
      {hud?.message && <div className="match-toast">{hud.message}</div>}
      {hud?.pendingObstacle && (
        <div className="obstacle-pop">
          <b>CLEAR OBSTACLE · ${hud.pendingObstacle.cost}</b>
          <small>Opens prime chokepoint firing position</small>
          <div>
            <button
              onClick={() => {
                simRef.current?.confirmClearObstacle();
                setHud(simRef.current?.snapshot() ?? null);
              }}
            >
              Confirm
            </button>
            <button
              onClick={() => {
                simRef.current?.cancelClearObstacle();
                setHud(simRef.current?.snapshot() ?? null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="match-canvas"
        onPointerDown={(e) => {
          const s = simRef.current;
          if (!s) return;
          e.preventDefault();
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
          const p = worldFromEvent(e);
          if (s.tapCrate(p.x, p.y)) return;
          if (s.targetingAbility) {
            const before = s.targetingAbility.startsWith("power:") ? s.powers[s.targetingAbility.slice(6) as PowerId] ?? 0 : null;
            s.confirmAbilityTarget(p.x, p.y);
            if (before != null) {
              const id = "road_landmines" as PowerId;
              if ((s.powers[id] ?? 0) < before) onSave({ ...save, powers: { ...save.powers, [id]: s.powers[id] } });
            }
            setHud(s.snapshot());
            return;
          }
          if (s.placingType) {
            dragging.current = true;
            const g = worldFromEvent(e, true);
            s.moveGhost(g.x, g.y, false);
            updateConfirm(s);
            return;
          }
          s.selectAt(p.x, p.y);
          setShopOpen(false);
          setPowersOpen(false);
          setSellAsk(false);
          setHud(s.snapshot());
        }}
        onPointerMove={(e) => {
          const s = simRef.current;
          if (!s || !s.placingType || !dragging.current) return;
          e.preventDefault();
          const g = worldFromEvent(e, true);
          s.moveGhost(g.x, g.y, false);
          updateConfirm(s);
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        onPointerUp={(e) => {
          const s = simRef.current;
          if (!s) return;
          const p = worldFromEvent(e);
          if (s.placingType) {
            const g = worldFromEvent(e, true);
            s.moveGhost(g.x, g.y, false);
            dragging.current = false;
            updateConfirm(s);
            return;
          }
          if (s.selected()?.typeId === "mortar_battery") s.setMortarZone(p.x, p.y);
        }}
      />
      {hud?.ghost && hud.placingType && confirmPos && (
        <div className="confirm-pair" style={{ left: confirmPos.x, top: confirmPos.y }}>
          <button
            className="ok"
            onClick={() => {
              simRef.current?.confirmPlace();
              setConfirmPos(null);
            }}
          >
            <img src={artUrl("UI.atlas/ui_confirm_check.png")} alt="Confirm" />
          </button>
          <button
            className="no"
            onClick={() => {
              simRef.current?.cancelPlace();
              setConfirmPos(null);
            }}
          >
            <img src={artUrl("UI.atlas/ui_cancel_x.png")} alt="Cancel" />
          </button>
        </div>
      )}
      <div className={`powers-dock ${shopOpen || inspecting || powersOpen ? "tucked" : ""}`}>
        {!shopOpen && !inspecting && !powersOpen && (
        <button
          className="powers-toggle"
          data-testid="powers-toggle"
          disabled={Boolean(hud?.powersDisabled)}
          onClick={() => {
            setShopOpen(false);
            const sim = simRef.current;
            if (sim) sim.selectedTowerId = null;
            setPowersOpen(true);
          }}
        >
          POWERS
        </button>
        )}
        {powersOpen && (
          <>
            <button
              className="powers-backdrop"
              data-testid="powers-backdrop"
              aria-label="Close powers"
              onClick={() => setPowersOpen(false)}
            />
            <div className="powers-tray" data-testid="powers-tray">
              <header className="powers-head">
                <b>POWERS</b>
                <button data-testid="powers-close" onClick={() => setPowersOpen(false)}>
                  CLOSE
                </button>
              </header>
            {POWERS.map((power) => (
              <div key={power.id} className="power-card">
                <button
                  data-testid={`power-${power.id}`}
                  disabled={Boolean(hud?.powersDisabled) || (hud?.powers?.[power.id] ?? 0) <= 0}
                  onClick={() => {
                    const sim = simRef.current;
                    if (!sim) return;
                    const before = sim.powers[power.id] ?? 0;
                    sim.usePower(power.id);
                    if ((sim.powers[power.id] ?? 0) < before) {
                      const next = { ...save, powers: { ...save.powers, [power.id]: sim.powers[power.id] } };
                      onSave(next);
                    }
                    setHud(sim.snapshot());
                    if (!power.targeted) setPowersOpen(false);
                  }}
                >
                  <b>{power.short}</b>
                  <small>×{hud?.powers?.[power.id] ?? 0}</small>
                </button>
                <div className="power-buy">
                  <button
                    data-testid={`buy-${power.id}-wc`}
                    onClick={() => {
                      const next = { ...save, powers: { ...save.powers }, warCredits: save.warCredits, goldStars: save.goldStars };
                      if (!buyPower(next, power.id, "wc", power.warCredits, power.goldStars)) return;
                      onSave(next);
                      if (simRef.current) simRef.current.powers[power.id] = next.powers[power.id];
                      setHud(simRef.current?.snapshot() ?? null);
                    }}
                  >
                    {power.warCredits} WC
                  </button>
                  <button
                    data-testid={`buy-${power.id}-gs`}
                    onClick={() => {
                      const next = { ...save, powers: { ...save.powers }, warCredits: save.warCredits, goldStars: save.goldStars };
                      if (!buyPower(next, power.id, "gs", power.warCredits, power.goldStars)) return;
                      onSave(next);
                      if (simRef.current) simRef.current.powers[power.id] = next.powers[power.id];
                      setHud(simRef.current?.snapshot() ?? null);
                    }}
                  >
                    {power.goldStars} GS
                  </button>
                </div>
              </div>
            ))}
            </div>
          </>
        )}
      </div>
      {hud?.sandbox && (
        <div className="sandbox-bar" data-testid="sandbox-bar">
          <select data-testid="sandbox-enemy" value={sandboxEnemy} onChange={(e) => setSandboxEnemy(e.target.value)}>
            {Object.values(enemyById).map((enemy) => (
              <option key={enemy.id} value={enemy.id}>
                {enemy.name}
              </option>
            ))}
          </select>
          {([1, 5, 25] as const).map((n) => (
            <button key={n} className={sandboxCount === n ? "on" : ""} data-testid={`sandbox-count-${n}`} onClick={() => setSandboxCount(n)}>
              {n}×
            </button>
          ))}
          <button
            data-testid="sandbox-spawn"
            onClick={() => {
              simRef.current?.sandboxSpawn(sandboxEnemy, sandboxCount);
              setHud(simRef.current?.snapshot() ?? null);
            }}
          >
            SPAWN
          </button>
          <button
            data-testid="sandbox-clear"
            onClick={() => {
              simRef.current?.sandboxClear();
              setHud(simRef.current?.snapshot() ?? null);
            }}
          >
            CLEAR ENEMIES
          </button>
          <button
            data-testid="sandbox-reset"
            onClick={() => {
              simRef.current?.sandboxResetStats();
              setHud(simRef.current?.snapshot() ?? null);
            }}
          >
            RESET STATS
          </button>
        </div>
      )}
      <div className="ability-bar" data-testid="ability-tray">
        {(hud?.abilities ?? [])
          .filter((ab) => !ab.locked && ab.source !== "consumable")
          .map((ab) => (
            <button
              key={ab.id}
              data-testid={`ability-${ab.id}`}
              className={`ability-btn ${ab.ready ? "ready" : ""}`}
              title={ab.hint}
              onClick={() => simRef.current?.fireAbility(ab.id)}
            >
              <span>{abilityShort(ab.name)}</span>
              {!ab.ready && <i style={{ height: `${(ab.cooldown / Math.max(0.01, ab.maxCooldown)) * 100}%` }} />}
              {!ab.ready && <small>{Math.ceil(ab.cooldown)}</small>}
            </button>
          ))}
      </div>
      <button
        className={`towers-toggle ${shopOpen ? "open" : ""} ${radio?.id === "w1" ? "pulse" : ""}`}
        data-testid="towers-toggle"
        onClick={() => {
          const sim = simRef.current;
          if (sim) {
            sim.selectedTowerId = null;
            sim.cancelPlace();
          }
          setSellAsk(false);
          setPowersOpen(false);
          setShopOpen((open) => !open);
          setHud(simRef.current?.snapshot() ?? null);
        }}
      >
        <img src={artUrl(towerIconPath("rifle_squad"))} alt="" />
        <span>
          <b>BUILD</b>
          <em>${hud?.cash ?? 0}</em>
        </span>
      </button>
      {shopOpen && (
        <div className="shop-drawer" data-testid="shop-drawer">
          <div className="shop-drawer-head">
            <b>BUILD</b>
            <em className="shop-cash" data-testid="shop-cash">${hud?.cash ?? 0}</em>
            <button data-testid="shop-close" onClick={() => setShopOpen(false)}>
              Close
            </button>
          </div>
          <div className="shop-rail">
            {SHOP.map((t) => {
              const cost = simRef.current?.placeCost(t.id) ?? towerById[t.id].base.cost;
              const design = designTowerById[t.id];
              const poor = (hud?.cash ?? 0) < cost;
              return (
                <button
                  key={t.id}
                  className={`shop-card ${hud?.placingType === t.id ? "active" : ""} ${poor ? "poor" : ""} ${radio?.id === "w1" && t.id === "rifle_squad" ? "pulse" : ""} ${radio?.id === "w12" && (t.id === "radar_command_post" || t.id === "mortar_battery") ? "pulse" : ""}`}
                  data-testid={`shop-${t.id}`}
                  onPointerDown={(e) => beginShopDrag(t.id, e)}
                  onClick={() => {
                    if (shopDragged.current) {
                      shopDragged.current = false;
                      return;
                    }
                    simRef.current?.beginPlace(t.id);
                    setShopOpen(false);
                    setHud(simRef.current?.snapshot() ?? null);
                  }}
                >
                  <img src={artUrl(towerIconPath(t.id))} alt="" />
                  <span>
                    <b>{t.short}</b>
                    <small>{design?.role}</small>
                  </span>
                  <em>${cost}</em>
                </button>
              );
            })}
            {pending.heroId && !sim?.towers.some((tw) => tw.isHero) && (
              <button
                className={`shop-card hero ${(hud?.cash ?? 0) < (simRef.current?.placeCost("hero") ?? 300) ? "poor" : ""}`}
                data-testid="shop-hero"
                onClick={() => {
                  simRef.current?.beginPlace("hero");
                  setShopOpen(false);
                  setHud(simRef.current?.snapshot() ?? null);
                }}
              >
                <img src={artUrl(heroPortraitPath(pending.heroId))} alt="" />
                <span>
                  <b>General</b>
                  <small>{heroById[pending.heroId]?.role}</small>
                </span>
                <em>${simRef.current?.placeCost("hero") ?? heroById[pending.heroId]?.deployCostCash ?? 300}</em>
              </button>
            )}
          </div>
        </div>
      )}
      {inspecting && (
        <UpgradeDrawer
          sim={sim!}
          difficulty={difficulty}
          cash={hud?.cash ?? 0}
          sellAsk={sellAsk}
          onSellAsk={setSellAsk}
        />
      )}
      {inspecting && (
        <div className="inspect-hint" data-testid="inspect-hint">
          Tap battlefield anywhere to close
        </div>
      )}
      <div className="match-bottom">
        {selected?.isHero && !shopOpen && (
          <div className="upgrade-drawer hero-drawer">
            <strong>
              {heroById[selected.heroId ?? ""]?.name} · Lv {hud?.heroLevel}
            </strong>
            <span>
              XP {Math.floor(hud?.heroXp ?? 0)} / {hud?.heroXpNext}
            </span>
            <div className="target-pills" data-testid="hero-target-priority">
              {(["first", "strong", "close", "last"] as const).map((mode) => (
                <button
                  key={mode}
                  className={selected.targeting === mode ? "on" : ""}
                  data-testid={`hero-target-${mode}`}
                  onClick={() => sim?.setTargeting(mode)}
                >
                  {mode.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="threat-row" data-testid="threat-preview">
          {previewTagsForEnemies(
            waveDef(Math.min((hud?.endWave ?? 1), (hud?.waveActive ? hud.wave : (hud?.wave ?? 0) + 1) || 1)).groups.map((g) => g.enemy_id),
          ).map((tag) => (
            <button
              key={tag}
              className="threat-pill"
              data-testid={`threat-${tag}`}
              onClick={() => {
                const wave = hud?.waveActive ? hud.wave : (hud?.wave ?? 0) + 1;
                const enemyId = enemyForPreviewTag(
                  waveDef(Math.max(1, wave)).groups.map((g) => g.enemy_id),
                  tag as ThreatTag,
                );
                if (enemyId) openTip(enemyId, true);
              }}
            >
              {tag}
            </button>
          ))}
        </div>
        <div className="start-row" hidden>
          <button className="start-wave" disabled={!hud?.canStartWave} onClick={() => simRef.current?.startWave()}>
            START WAVE
          </button>
        </div>
      </div>
      {tipId && tipForEnemy(tipId) && (
        <div className="tip-back" data-testid="tactical-tip">
          <div className="tip-card">
            <img src={artUrl(enemyIconPath(tipId))} alt="" />
            <div>
              <p className="eyebrow">TACTICAL INTEL</p>
              <h2>{tipForEnemy(tipId)?.name}</h2>
              <div className="tip-tags">
                {tipForEnemy(tipId)?.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              <p>{tipForEnemy(tipId)?.danger}</p>
              <p className="tip-counter">{tipForEnemy(tipId)?.counter}</p>
              <button className="cta" data-testid="tip-got-it" onClick={dismissTip}>
                GOT IT
              </button>
            </div>
          </div>
        </div>
      )}
      {hud?.lastStandOpen && (
        <div className="last-stand-back" data-testid="last-stand-modal">
          <div className="last-stand-card">
            <p className="eyebrow">LAST STAND</p>
            <h2>EMERGENCY CONTINUE</h2>
            <p>Lives hit zero. One continue is available this match.</p>
            <div className="hq-pill gold" data-testid="last-stand-gs">
              <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
              <b>{save.goldStars} GS</b>
            </div>
            {adCount == null ? (
              <>
                <button
                  className="gold"
                  data-testid="continue-gold"
                  disabled={save.goldStars < 25}
                  onClick={() => {
                    if (saveRef.current.goldStars < 25) return;
                    const next = { ...saveRef.current, goldStars: saveRef.current.goldStars - 25 };
                    onSaveRef.current(next);
                    simRef.current?.applyContinue("gold");
                    setHud(simRef.current?.snapshot() ?? null);
                  }}
                >
                  Gold Stars Revive · 25 GS
                </button>
                <button
                  data-testid="continue-ad"
                  onClick={() => {
                    setAdCount(3);
                    let left = 3;
                    const timer = window.setInterval(() => {
                      left -= 1;
                      if (left <= 0) {
                        window.clearInterval(timer);
                        setAdCount(null);
                        simRef.current?.applyContinue("ad");
                        setHud(simRef.current?.snapshot() ?? null);
                      } else {
                        setAdCount(left);
                      }
                    }, 1000);
                  }}
                >
                  Watch Ad — Half Health
                </button>
                <button
                  data-testid="continue-defeat"
                  onClick={() => {
                    simRef.current?.acceptDefeat();
                    setHud(simRef.current?.snapshot() ?? null);
                  }}
                >
                  End Match / Accept Defeat
                </button>
              </>
            ) : (
              <div className="ad-countdown" data-testid="ad-countdown">
                Tactical Supply Drop Ad — {adCount}…
              </div>
            )}
          </div>
        </div>
      )}
      {pauseMenu && (
        <div className="modal-back">
          <div className="modal">
            <h2>Paused</h2>
            <button
              onClick={() => {
                simRef.current?.setPaused(false);
                setPauseMenu(false);
              }}
            >
              Resume
            </button>
            <button data-testid="save-exit-home" onClick={saveAndExit}>
              Save & Exit to Home
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function upgradeChips(effects: string[]): string[] {
  const chips: string[] = [];
  const text = effects.join(" ");
  const rules: Array<[RegExp, string]> = [
    [/(\+?\d+%)\s*(?:fire rate|damage)/i, ""],
    [/(\+\d+)\s*(?:ballistic )?damage/i, ""],
    [/(\+?\d+%)\s*range/i, ""],
    [/stealth/i, "+STEALTH"],
    [/pierce/i, "PIERCES ARMOR"],
    [/heavy armor|light armor|\bAP\b|armor/i, "PIERCES ARMOR"],
    [/\bair\b/i, "HITS AIR"],
    [/splash/i, "SPLASH"],
    [/slow/i, "SLOWS"],
  ];
  for (const [re, label] of rules) {
    const match = text.match(re);
    if (!match) continue;
    if (label) {
      if (!chips.includes(label)) chips.push(label);
      continue;
    }
    const raw = match[0].toUpperCase().replace("FIRE RATE", "FIRE RATE").replace("DAMAGE", "DMG").replace("RANGE", "RNG");
    if (!chips.includes(raw)) chips.push(raw);
  }
  if (!chips.length && effects[0]) chips.push(effects[0].slice(0, 28).toUpperCase());
  return chips.slice(0, 4);
}

function chipTone(chip: string): string {
  if (/STEALTH|AIR|SLOW/.test(chip)) return "gold";
  if (/ARMOR|PIERCE|RNG|RANGE/.test(chip)) return "cobalt";
  return "green";
}

function towerRoleTag(typeId: string, category?: string): string {
  if (typeId === "flak_cannon") return "ANTI-AIR";
  if (typeId === "bazooka_team" || typeId === "javelin_atgm_team" || typeId === "railgun_emplacement") return "ANTI-ARMOR";
  if (typeId === "mortar_battery" || typeId === "flamethrower_bunker" || typeId === "airstrike_hangar") return "SPLASH";
  if (typeId === "radar_command_post" || typeId === "supply_depot") return "SUPPORT";
  if (category === "Anti-Air") return "ANTI-AIR";
  if (category === "Support" || category === "Economy") return "SUPPORT";
  if (category === "Explosive" || category === "Artillery" || category === "Incendiary") return "SPLASH";
  return (category ?? "COMBAT").replace(/\s+/g, "-").toUpperCase();
}

function tierPips(tier: number): string {
  return [1, 2, 3, 4].map((n) => (n <= tier ? "■" : "□")).join(" ");
}

function UpgradeDrawer({
  sim,
  difficulty,
  cash,
  sellAsk,
  onSellAsk,
}: {
  sim: MatchSim;
  difficulty: PendingMatch["difficulty"];
  cash: number;
  sellAsk: boolean;
  onSellAsk: (v: boolean) => void;
}) {
  const t = sim.selected();
  if (!t) return null;
  const design = designTowerById[t.typeId];
  const nextA = t.pathA + 1;
  const nextB = t.pathB + 1;
  const aOk = canUpgrade(t.pathA, t.pathB, "A");
  const bOk = canUpgrade(t.pathA, t.pathB, "B");
  const costA = nextA <= 4 ? priceOf(upgradeCost(t.typeId, "A", nextA), difficulty) : 0;
  const costB = nextB <= 4 ? priceOf(upgradeCost(t.typeId, "B", nextB), difficulty) : 0;
  const refund = Math.floor(t.spent * sim.sellRatio);
  const stats = sim.towerStats(t);
  const lockA = !aOk && nextA <= 4 ? `Locked: Path B is Tier ${t.pathB} — the other path caps at Tier 2 (4/2 rule).` : "";
  const lockB = !bOk && nextB <= 4 ? `Locked: Path A is Tier ${t.pathA} — the other path caps at Tier 2 (4/2 rule).` : "";
  const modes = ["first", "strong", "close", "last"] as const;
  const dps = stats.damage > 0 ? Math.round(stats.damage * Math.max(0.1, stats.fireRate)) : 0;
  const role = towerRoleTag(t.typeId, design?.category);
  const badges = sim.buffBadges(t);
  const needsSellConfirm = Math.max(t.pathA, t.pathB) >= 3 || refund >= 1500;
  const pathCard = (path: "A" | "B") => {
    const next = path === "A" ? nextA : nextB;
    const ok = path === "A" ? aOk : bOk;
    const cost = path === "A" ? costA : costB;
    const lock = path === "A" ? lockA : lockB;
    const tier = path === "A" ? t.pathA : t.pathB;
    const other = path === "A" ? t.pathB : t.pathA;
    const step = path === "A" ? design?.pathA[next - 1] : design?.pathB[next - 1];
    const maxed = next > 4;
    const locked = !ok && !maxed;
    const effects = step?.effects ?? [];
    return (
      <article className={`path-card ${path === "B" ? "path-b" : ""} ${ok || maxed ? "ready" : "locked"}`} data-testid={`path-${path.toLowerCase()}`}>
        <div className="path-top">
          <small>
            PATH {path} · TIER {maxed ? 4 : next}
          </small>
          <span className="path-pips" aria-hidden="true">
            {tierPips(tier)}
          </span>
        </div>
        <b>{maxed ? "PATH COMPLETE" : (step?.name ?? "Upgrade").toUpperCase()}</b>
        {!maxed && (
          <span className="upgrade-chips">
            {upgradeChips(effects).map((chip) => (
              <i key={chip} className={chipTone(chip)}>
                {chip}
              </i>
            ))}
          </span>
        )}
        <p className="upgrade-copy">{maxed ? "This path is fully upgraded." : effects[0] ?? "Improves this tower."}</p>
        {locked && other >= 3 && <i className="path-locked-note">PATH LOCKED</i>}
        {maxed ? (
          <em className="path-maxed">MAXED ✓</em>
        ) : (
          <button
            className={`${cash < cost ? "poor" : ""} ${locked ? "locked" : ""}`}
            disabled={locked}
            onClick={() => {
              if (!ok) {
                sim.note(lock || "4/2 lock");
                return;
              }
              sim.upgrade(path);
            }}
          >
            {locked ? "PATH LOCKED" : `UPGRADE · $${cost}`}
          </button>
        )}
      </article>
    );
  };
  return (
    <div className="upgrade-drawer" data-testid="upgrade-inspector">
      <div className="inspector-head">
        <img src={artUrl(towerIconPath(t.typeId))} alt="" />
        <div>
          <strong>{(design?.name ?? t.typeId).toUpperCase()}</strong>
          <div className="inspector-tags">
            <em className="tier-pill">
              TIER {t.pathA}-{t.pathB}
            </em>
            <em className="role-pill">{role}</em>
          </div>
          {badges.length > 0 && (
            <div className="buff-badges" data-testid="buff-badges">
              {badges.map((badge) => (
                <em key={badge}>{badge}</em>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="stat-strip" data-testid="stat-strip">
        <div>
          <small>{dps > 0 ? "DPS" : "DMG"}</small>
          <b>{dps > 0 ? dps : Math.round(stats.damage)}</b>
        </div>
        <div className="rng">
          <small>RNG</small>
          <b>{stats.range >= 90 ? "MAP" : stats.range.toFixed(1)}</b>
        </div>
        <div className="kills">
          <small>KILLS</small>
          <b>{t.kills ?? 0}</b>
        </div>
      </div>
      <div className="target-block">
        <small>TARGET PRIORITY</small>
        <div className="target-pills" data-testid="target-priority">
          {modes.map((mode) => (
            <button
              key={mode}
              className={t.targeting === mode ? "on" : ""}
              data-testid={`target-${mode}`}
              onClick={() => sim.setTargeting(mode)}
            >
              {mode.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="inspector-paths">
        <div className="paths">
          {pathCard("A")}
          {pathCard("B")}
        </div>
      </div>
      <button
        className={`sell ${sellAsk ? "armed" : ""}`}
        data-testid="sell-tower"
        onClick={() => {
          if (needsSellConfirm && !sellAsk) {
            onSellAsk(true);
            return;
          }
          sim.sellSelected();
          onSellAsk(false);
        }}
      >
        {sellAsk ? `CONFIRM SELL · +$${refund}` : `SELL TOWER · +$${refund}`}
      </button>
    </div>
  );
}

void MVP_TOWERS;
