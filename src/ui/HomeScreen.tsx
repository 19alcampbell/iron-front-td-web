import { useEffect, useMemo, useRef, useState } from "react";
import {
  designTowerById,
  difficultyById,
  heroById,
  mapsDesign,
  MVP_TOWERS,
  towerById,
  towersDesign,
} from "../game/catalog";
import { artUrl, heroPortraitPath, paintedMapPath, paintedMapThumb, PLAYABLE_MAPS, towerIconUrl } from "../game/assets";
import { setMusicMode, sfx } from "../game/audio";
import { SettingsGear } from "./SettingsGear";
import type { DifficultyId } from "../game/types";
import { masteryFor } from "../meta/mastery";
import { buyTowerMastery, canClaimLogin, claimLoginReward, persist, refreshLoginTrack, xpProgress, type SaveData } from "../meta/save";
import { LOGIN_TRACK } from "../meta/loginRewards";
import { LoginDayIcon, LoginHeaderEmblem, SupplyChest } from "./LoginRewardIcons";
import { SPECIAL_OPS, SPECIAL_OPS_RIBBONS, type SpecialOpsId } from "../meta/specialOps";
import { WEEKLY_TIERS, weeklyBossFor, weeklyBossKey } from "../meta/weeklyBoss";
import { dailyOpFor, formatCountdown, msUntilTomorrow, todayKey } from "../meta/dailyOps";
import { clearActiveRun, loadActiveRun, type ActiveRunSave } from "../meta/runSave";
import type { PendingMatch } from "../App";
import { IslandAmbience } from "./IslandAmbience";
import { SupplyShop } from "./SupplyShop";
import { HeroesScreen } from "./HeroesScreen";
import { ArmoryScreen } from "./ArmoryScreen";
import { TowersScreen } from "./TowersScreen";

type HomeView = "home" | "maps" | "load" | "heroes" | "towers" | "armory";

const SECTIONS = [
  { id: "maps", title: "New Game", dock: "NEW GAME", cta: "NEW GAME / PLAY CAMPAIGN", kicker: "Deploy", blurb: "Choose a map, difficulty, and commander, then start the mission." },
  { id: "load", title: "Load Game", dock: "LOAD GAME", cta: "RESUME OPERATION", kicker: "Resume", blurb: "Return to a saved run with cash, lives, wave, and towers intact." },
  { id: "heroes", title: "Heroes", dock: "HEROES", cta: "HERO ROSTER", kicker: "Command", blurb: "Inspect each commander’s stats, ability, and play-defining passive." },
  { id: "towers", title: "Towers", dock: "TOWERS", cta: "OPEN TOWERS", kicker: "Arsenal", blurb: "Inspect all 18 military towers, base stats, and dual-path upgrade trees." },
  { id: "armory", title: "Armory", dock: "ARMORY", cta: "OPEN ARMORY", kicker: "Armory", blurb: "Spend War Credits on permanent Command Tech for every match." },
] as const;

const PLAYABLE_MAP = "boot_camp_proving_grounds";

function mapPreview(mapId: string): string | null {
  const painted = paintedMapPath(mapId);
  return painted ? artUrl(painted) : null;
}

function mapThumb(mapId: string): string | null {
  const thumb = paintedMapThumb(mapId);
  return thumb ? artUrl(thumb) : null;
}

function tierLabel(tier: string): string {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

function traitOf(map: (typeof mapsDesign.maps)[number]): string {
  if (map.hasWater && map.hasAirCorridor) return "Air + Sea";
  if (map.hasWater) return "Air + Sea";
  if (map.laneCount > 1) return `${map.laneCount} Lanes`;
  return "1 Lane";
}

const ACHIEVEMENTS = [
  { id: "first_blood", name: "First Blood", goal: 1, wc: 50, gs: 0, reward: "+50 WC", progress: (s: SaveData) => s.stats.enemiesDestroyed },
  { id: "boss_slayer", name: "Boss Slayer", goal: 1, wc: 100, gs: 0, reward: "+100 WC", progress: (s: SaveData) => s.stats.bossesDefeated },
  { id: "ironman_victor", name: "Ironman Victor", goal: 1, wc: 0, gs: 15, reward: "+15 GS", progress: (s: SaveData) => Object.values(s.medals).some((m) => m.includes("black_ops_star")) ? 1 : 0 },
  { id: "freeplay_veteran", name: "Freeplay Veteran W100", goal: 100, wc: 250, gs: 0, reward: "+250 WC", progress: (s: SaveData) => s.career?.highestWave ?? 0 },
  { id: "master_tactician", name: "Master Tactician", goal: 10, wc: 150, gs: 0, reward: "+150 WC", progress: (s: SaveData) => s.stats.matchesWon },
  { id: "air_hunter", name: "Air Hunter", goal: 25, wc: 75, gs: 0, reward: "+75 WC", progress: (s: SaveData) => s.stats.airDestroyed },
  { id: "stealth_breaker", name: "Stealth Breaker", goal: 15, wc: 75, gs: 0, reward: "+75 WC", progress: (s: SaveData) => s.stats.stealthDestroyed },
  { id: "heavy_breaker", name: "Heavy Breaker", goal: 20, wc: 100, gs: 0, reward: "+100 WC", progress: (s: SaveData) => s.stats.heavyDestroyed },
  { id: "campaign_victor", name: "Campaign Victor", goal: 1, wc: 80, gs: 0, reward: "+80 WC", progress: (s: SaveData) => s.stats.matchesWon },
];

function dockIcon(id: string): string {
  if (id === "maps") return "▣";
  if (id === "load") return "▤";
  if (id === "heroes") return "✪";
  if (id === "towers") return "▲";
  return "⚔";
}

function modifierBlurb(id: string): string {
  if (id === "air") return "Air wings arrive early and in force.";
  if (id === "fast") return "The column marches faster than standard.";
  if (id === "hvt") return "Priority targets pay extra when destroyed.";
  return "Heavy armor leads the assault column.";
}

function weeklyThreatTags(role: string): string[] {
  const tags = ["3 PHASES"];
  if (/stealth/i.test(role)) tags.unshift("STEALTH");
  if (/air|gunship/i.test(role)) tags.unshift("AIR");
  if (/armor|siege/i.test(role)) tags.unshift("ARMOR");
  return tags;
}

function formatStamp(ts: number): string {
  return new Date(ts).toLocaleString();
}

export function HomeScreen({
  save,
  onSave,
  onDeploy,
}: {
  save: SaveData;
  onSave: (s: SaveData) => void;
  onDeploy: (m: PendingMatch) => void;
}) {
  const [view, setView] = useState<HomeView>("home");
  const [viewMotion, setViewMotion] = useState("");
  const [cardMotion, setCardMotion] = useState("");
  const [index, setIndex] = useState(0);
  const [mapId, setMapId] = useState(PLAYABLE_MAP);
  const [difficulty, setDifficulty] = useState<DifficultyId>("easy");
  const [specialOps, setSpecialOps] = useState<SpecialOpsId | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [rewardPop, setRewardPop] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [heroId, setHeroId] = useState(save.heroSelected);
  const [towerId, setTowerId] = useState("rifle_squad");
  const [techId, setTechId] = useState("logistics");
  const [masteryOpen, setMasteryOpen] = useState(false);
  const [medalsOpen, setMedalsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopToast, setShopToast] = useState<string | null>(null);
  const [medalTab, setMedalTab] = useState<"campaign" | "service">("campaign");
  const [run, setRun] = useState<ActiveRunSave | null>(() => loadActiveRun());
  const [dailyOpen, setDailyOpen] = useState(false);
  const [countdown, setCountdown] = useState(() => formatCountdown(msUntilTomorrow()));
  const daily = dailyOpFor();
  const dailyDone = save.dailyOpsDate === todayKey();
  const root = useRef<HTMLDivElement>(null);
  const swipeX = useRef<number | null>(null);
  const equipped = heroById[save.heroSelected];

  const commit = (next: SaveData) => {
    persist(next);
    onSave({ ...next });
  };

  const go = (next: number) => {
    const wrapped = (next + SECTIONS.length) % SECTIONS.length;
    const forward = next > index || (index === SECTIONS.length - 1 && wrapped === 0);
    setCardMotion(forward ? "slide-next" : "slide-prev");
    setIndex(wrapped);
  };

  const openSection = (id: (typeof SECTIONS)[number]["id"]) => {
    sfx.whoosh();
    setRun(loadActiveRun());
    setViewMotion("page-forward");
    setView(id);
  };

  const goHome = () => {
    sfx.whoosh();
    setViewMotion("page-back");
    setView("home");
  };

  useEffect(() => {
    setMusicMode("hq");
    return () => setMusicMode("off");
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(formatCountdown(msUntilTomorrow())), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    root.current?.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    const next = { ...save, loginRewards: { ...save.loginRewards } };
    refreshLoginTrack(next);
    if (canClaimLogin(next)) setLoginOpen(true);
  }, []);

  useEffect(() => {
    if (!viewMotion && !cardMotion) return;
    const timer = window.setTimeout(() => {
      setViewMotion("");
      setCardMotion("");
    }, 260);
    return () => window.clearTimeout(timer);
  }, [viewMotion, cardMotion]);

  const selectedMap = useMemo(() => mapsDesign.maps.find((m) => m.id === mapId) ?? mapsDesign.maps[0], [mapId]);
  const selectedHero = heroById[heroId] ?? equipped;
  const selectedTower = designTowerById[towerId] ?? towersDesign[0];
  const playable = PLAYABLE_MAPS.has(mapId);
  const xp = xpProgress(save);
  const activeSection = SECTIONS[index] ?? SECTIONS[0];

  return (
    <div className={`home-screen hq-home ${rewardPop ? "reward-pop" : ""} ${view === "home" || view === "heroes" || view === "armory" || view === "maps" || view === "towers" ? "hq-fit" : ""} ${view === "heroes" || view === "armory" || view === "maps" || view === "towers" ? "heroes-fit" : ""} ${viewMotion}`} data-testid="home-screen" ref={root}>
      {view !== "heroes" && view !== "armory" && view !== "maps" && view !== "towers" && <header className="hq-topbar">
        <div className="hq-rank">
          <div className="hq-shield" aria-hidden="true">
            <span>★</span>
            <b>{save.rank}</b>
          </div>
          <div className="hq-rank-copy">
            <p className="home-brand">
              <span className="eyebrow">COMMAND RANK {save.rank}</span>
              <h1>Iron Front TD</h1>
            </p>
            <small>
              {xp.cur.toLocaleString()} / {xp.next.toLocaleString()} XP
            </small>
            <i className="hq-xp">
              <em style={{ width: `${Math.min(100, (xp.cur / Math.max(1, xp.next)) * 100)}%` }} />
            </i>
          </div>
        </div>
        <div className="hq-currencies">
          <div className="hq-pill stars" data-testid="command-stars">
            <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
            <b>{save.commandStars.toLocaleString()}</b>
          </div>
          <div className="hq-pill credits" data-testid="war-credits">
            <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" />
            <b>{save.warCredits.toLocaleString()}</b>
          </div>
          <button className="hq-pill gold" data-testid="gold-stars" onClick={() => setShopOpen(true)}>
            <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
            <b>{save.goldStars.toLocaleString()} GS</b>
          </button>
        </div>
        <div className="hq-top-actions">
          <button className="hq-icon-btn" data-testid="active-hero-badge" onClick={() => openSection("heroes")}>
            <img src={artUrl(heroPortraitPath(save.heroSelected))} alt="" />
            <span>HERO</span>
          </button>
          <button className="hq-icon-btn daily-login-btn" data-testid="daily-login-open" onClick={() => setLoginOpen(true)}>
            <span>DAILY</span>
            {canClaimLogin(save) && <i className="notify-dot" data-testid="daily-login-dot" />}
          </button>
          <button className="hq-icon-btn" data-testid="shop-open" onClick={() => setShopOpen(true)}>
            <span>SHOP</span>
          </button>
          <button className="hq-icon-btn" data-testid="medals-open" onClick={() => setMedalsOpen(true)}>
            <span>MEDALS</span>
          </button>
        </div>
        <div className="hq-settings-slot">
          <SettingsGear save={save} onSave={onSave} />
        </div>
      </header>}

      {view !== "home" && view !== "heroes" && view !== "armory" && view !== "maps" && view !== "towers" && (
        <button className="back" data-testid="home-back" onClick={goHome}>
          ‹ Home
        </button>
      )}

      {view === "home" && (
        <section className="hq-stage">
          <div className="hq-main">
            <div className="hq-map-alerts">
              <button
                className="daily-card"
                data-testid="daily-ops"
                onClick={() => setDailyOpen(true)}
              >
                <b>DAILY OPS</b>
                <span>{daily.modifier}</span>
                <small>{dailyDone ? "COMPLETED ✓" : countdown}</small>
              </button>
              <button className="weekly-card" data-testid="weekly-boss" onClick={() => setWeeklyOpen(true)}>
                <b>WEEKLY BOSS</b>
                <span>{weeklyBossFor().name}</span>
                <small>{weeklyBossFor().role}</small>
              </button>
            </div>
            <div className="island-viewport">
              <img
                className="island-art"
                data-testid="island-art"
                src={artUrl("command-hq-island.jpg")}
                alt="Command HQ tactical island"
              />
              <IslandAmbience />
              <button
                className="gold-cta"
                data-testid={`open-${activeSection.id}`}
                onClick={() => openSection(activeSection.id)}
              >
                <span className="gold-cta-icon">★</span>
                {activeSection.cta}
              </button>
            </div>
            <div
              className="section-stage"
              data-testid="menu-scroller"
              onPointerDown={(e) => {
                swipeX.current = e.clientX;
              }}
              onPointerUp={(e) => {
                if (swipeX.current == null) return;
                const dx = e.clientX - swipeX.current;
                swipeX.current = null;
                if (dx <= -36) go(index + 1);
                else if (dx >= 36) go(index - 1);
              }}
              onPointerCancel={() => {
                swipeX.current = null;
              }}
            >
              <button className="cycle-btn" data-testid="carousel-prev" aria-label="Previous menu" onClick={() => go(index - 1)}>
                ‹
              </button>
              <article key={activeSection.id} className={`menu-card on ${cardMotion}`} data-testid={`menu-card-${activeSection.id}`}>
                <p className="eyebrow">{activeSection.kicker}</p>
                <h2>{activeSection.title}</h2>
                <p>{activeSection.blurb}</p>
                {activeSection.id === "load" && (
                  <div className="card-meta">{run ? `${run.mapId.replaceAll("_", " ")} · Wave ${run.wave}` : "No saved run"}</div>
                )}
              </article>
              <button className="cycle-btn" data-testid="carousel-next" aria-label="Next menu" onClick={() => go(index + 1)}>
                ›
              </button>
            </div>
          </div>
          <aside className="ops-card" data-testid="ops-card">
            <p className="eyebrow">★ ACTIVE COMMAND</p>
            <div className="ops-hero" data-testid="ops-hero">
              <img src={artUrl(heroPortraitPath(save.heroSelected))} alt="" />
              <div>
                <b>{equipped?.name ?? "Unassigned"}</b>
                <small>{equipped?.role}</small>
              </div>
            </div>
            <p className="ops-status">
              {run
                ? `Saved run · Wave ${run.wave}/${run.endWave} · ${difficultyById[run.difficulty]?.label ?? run.difficulty}`
                : "No saved operation. Boot Camp is cleared for live fire."}
            </p>
            <button
              className="ops-action"
              data-testid="ops-action"
              onClick={() => openSection(run ? "load" : "maps")}
            >
              {run ? "RESUME OPERATION" : "VIEW MISSION"}
            </button>
          </aside>
          <nav className="hq-dock" data-testid="hq-dock">
            {SECTIONS.map((section, i) => (
              <button
                key={section.id}
                className={i === index ? "on" : ""}
                data-testid={`dock-${section.id}`}
                onClick={() => go(i)}
              >
                <span className="dock-icon">{dockIcon(section.id)}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </section>
      )}

      {view === "maps" && (
        <>
          <header className="heroes-header">
            <div>
              <h2 className="ops-title">OPERATIONS</h2>
              <p>Select a battlefield & difficulty to deploy your defense</p>
            </div>
            <div className="heroes-header-actions">
              <div className="hq-pill credits">
                <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" />
                <b>{save.warCredits.toLocaleString()} WC</b>
              </div>
              <div className="hq-pill gold">
                <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
                <b>{save.goldStars.toLocaleString()} GS</b>
              </div>
              <button className="back heroes-home" data-testid="home-back" onClick={goHome}>
                ‹ Home
              </button>
              <SettingsGear save={save} onSave={onSave} />
            </div>
          </header>
          <section className="ops-dossier" data-testid="map-select">
            <div className="ops-roster" data-testid="ops-roster">
              {(["beginner", "intermediate", "advanced", "expert"] as const).map((tier) => (
                <div key={tier} className="ops-tier">
                  <span>{tier}</span>
                  {mapsDesign.maps.filter((m) => m.difficulty === tier).map((m) => {
                    const medals = save.medals[m.id] ?? [];
                    const locked = !PLAYABLE_MAPS.has(m.id);
                    return (
                      <button
                        key={m.id}
                        className={`ops-map ${mapId === m.id ? "on" : ""}`}
                        data-testid={`map-${m.id}`}
                        onClick={() => setMapId(m.id)}
                      >
                        {mapThumb(m.id) ? <img src={mapThumb(m.id) ?? ""} alt="" data-testid={`map-thumb-${m.id}`} /> : <i />}
                        <span>
                          <b>{m.name}</b>
                          <small>
                            {tierLabel(m.difficulty)} · {traitOf(m)}
                          </small>
                        </span>
                        <em className={locked ? "locked" : medals.length ? "stars" : "ready"}>
                          {locked ? "LOCKED" : `BEST: W${save.bestWaveByMap?.[m.id] ?? 0}`}
                        </em>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="ops-brief">
              <div className="ops-banner">
                {mapPreview(selectedMap.id) ? <img src={mapPreview(selectedMap.id) ?? ""} alt="" /> : null}
                <div>
                  <h3>{selectedMap.name}</h3>
                  <div className="ops-chips">
                    <i className="tier">{selectedMap.difficulty.toUpperCase()}</i>
                    <i className="lane">{selectedMap.laneCount} GROUND LANE{selectedMap.laneCount === 1 ? "" : "S"}</i>
                    {selectedMap.hasAirCorridor && <i className="air">AIR CORRIDOR W22</i>}
                    {selectedMap.hasWater && <i className="sea">SEA LANE</i>}
                  </div>
                </div>
              </div>
              <div className="ops-diff-head">
                <b>DIFFICULTY</b>
                <span data-testid="map-best">BEST: W{save.bestWaveByMap?.[selectedMap.id] ?? 0}</span>
              </div>
              <div className="ops-diffs">
                {(
                  [
                    ["easy", "EASY", "200 ♥ · 40 Waves · +120 WC"],
                    ["medium", "MEDIUM", "150 ♥ · 60 Waves · +240 WC"],
                    ["hard", "HARD", "100 ♥ · 80 Waves · +420 WC"],
                    ["ironman", "IRONMAN", "1 ♥ · No Revives · +750 WC"],
                  ] as const
                ).map(([id, label, copy]) => (
                  <button key={id} className={difficulty === id ? "on" : ""} data-testid={`diff-${id}`} onClick={() => setDifficulty(id)}>
                    <b>{label}</b>
                    <small>{copy}</small>
                  </button>
                ))}
              </div>
              <div className="ops-special" data-testid="special-ops">
                <b>SPECIAL OPS</b>
                <div className="ops-special-grid">
                  {SPECIAL_OPS.map((mode) => (
                    <button
                      key={mode.id}
                      className={specialOps === mode.id ? "on" : ""}
                      data-testid={`special-${mode.id}`}
                      onClick={() => {
                        setSandbox(false);
                        setSpecialOps((cur) => (cur === mode.id ? null : mode.id));
                      }}
                    >
                      <b>{mode.name}</b>
                      <small>{mode.blurb}</small>
                    </button>
                  ))}
                </div>
              </div>
              <button
                className={`sandbox-pill ${sandbox ? "on" : ""}`}
                data-testid="sandbox-toggle"
                onClick={() => {
                  setSandbox((v) => !v);
                  setSpecialOps(null);
                }}
              >
                SANDBOX
              </button>
              <div className="ops-launch">
                <button className="ops-general" data-testid="map-equipped-hero" onClick={() => openSection("heroes")}>
                  <img src={artUrl(heroPortraitPath(save.heroSelected))} alt="" />
                  <span>
                    <small>ACTIVE GENERAL</small>
                    <b>{equipped?.name}</b>
                    <em>{equipped?.passive.effect}</em>
                    <u>Tap to swap →</u>
                  </span>
                </button>
                <button
                  className="ops-deploy"
                  data-testid="deploy-mission"
                  disabled={!playable}
                  onClick={() => {
                    const next = { ...save, lastMatch: { mapId, difficulty } };
                    commit(next);
                    onDeploy({
                      difficulty,
                      heroId: save.heroSelected,
                      consumables: [],
                      mapId,
                      resume: null,
                      specialOps: sandbox ? null : specialOps,
                      sandbox,
                    });
                  }}
                >
                  {playable ? "▶ DEPLOY" : "Map Locked"}
                </button>
              </div>
            </div>
          </section>
          <nav className="hq-dock heroes-dock" data-testid="ops-dock">
            {SECTIONS.map((section) => (
              <button key={section.id} className={section.id === "maps" ? "on" : ""} data-testid={`ops-dock-${section.id}`} onClick={() => openSection(section.id)}>
                <span className="dock-icon">{dockIcon(section.id)}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </>
      )}

      {view === "load" && (
        <section className="panel load-game" data-testid="load-game">
          <h2>Load Game</h2>
          {!run && (
            <div className="empty-save" data-testid="load-empty">
              <p>No saved run on this device.</p>
              <button className="cta" data-testid="empty-new-game" onClick={() => openSection("maps")}>
                START NEW GAME
              </button>
            </div>
          )}
          {run && (
            <article className="save-card" data-testid="save-card">
              {mapThumb(run.mapId) ? <img src={mapThumb(run.mapId) ?? ""} alt="" /> : <div className="dossier-plate thumb" />}
              <div>
                <b>{mapsDesign.maps.find((m) => m.id === run.mapId)?.name ?? run.mapId}</b>
                <span className="diff-badge">{difficultyById[run.difficulty]?.label ?? run.difficulty}</span>
                <p>
                  Wave {run.wave}/{run.endWave} · Lives {run.lives} · Cash ${Math.floor(run.cash)}
                </p>
                <p>Hero: {run.heroId ? heroById[run.heroId]?.name : "None"}</p>
                <small>{formatStamp(run.timestamp)}</small>
              </div>
              <div className="save-actions">
                <button
                  className="cta"
                  data-testid="resume-run"
                  onClick={() =>
                    onDeploy({
                      difficulty: run.difficulty,
                      heroId: run.heroId,
                      consumables: run.consumables,
                      mapId: run.mapId,
                      resume: run,
                    })
                  }
                >
                  RESUME MISSION
                </button>
                <button
                  data-testid="delete-run"
                  onClick={() => {
                    clearActiveRun();
                    setRun(null);
                  }}
                >
                  Abandon Run
                </button>
              </div>
            </article>
          )}
        </section>
      )}

      {view === "heroes" && (
        <>
          <header className="heroes-header">
            <div>
              <h2>WAR HEROES</h2>
              <p>Choose 1 General to deploy with you in every match</p>
            </div>
            <div className="heroes-header-actions">
              <div className="hq-pill credits" data-testid="heroes-wc">
                <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" />
                <b>{save.warCredits.toLocaleString()} WC</b>
              </div>
              <div className="hq-pill gold">
                <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
                <b>{save.goldStars.toLocaleString()} GS</b>
              </div>
              <button className="back heroes-home" data-testid="home-back" onClick={goHome}>
                ‹ Home
              </button>
              <SettingsGear save={save} onSave={onSave} />
            </div>
          </header>
          <HeroesScreen save={save} heroId={heroId} onSelect={setHeroId} onCommit={commit} />
          <nav className="hq-dock heroes-dock" data-testid="heroes-dock">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                className={section.id === "heroes" ? "on" : ""}
                data-testid={`heroes-dock-${section.id}`}
                onClick={() => openSection(section.id)}
              >
                <span className="dock-icon">{dockIcon(section.id)}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </>
      )}

      {medalsOpen && (
        <div className="daily-modal" data-testid="medals-modal" onClick={() => setMedalsOpen(false)}>
          <div className="daily-sheet medals-sheet" onClick={(e) => e.stopPropagation()}>
            <header className="sheet-head">
              <h2>MEDALS</h2>
              <button data-testid="medals-close" onClick={() => setMedalsOpen(false)}>Close</button>
            </header>
            <div className="medals-body">
            <div className="path-tabs" style={{ display: "flex" }}>
              <button className={medalTab === "campaign" ? "on" : ""} data-testid="medal-tab-campaign" onClick={() => setMedalTab("campaign")}>Campaign Medals</button>
              <button className={medalTab === "service" ? "on" : ""} data-testid="medal-tab-service" onClick={() => setMedalTab("service")}>Service Record</button>
            </div>
            {medalTab === "campaign" && mapsDesign.maps.map((m) => {
              const best = save.bestWaveByMap?.[m.id] ?? 0;
              const earned = save.medals[m.id] ?? [];
              const ops = save.specialOpsClears?.[m.id] ?? [];
              return (
                <article key={m.id} className="medal-card" data-testid={`medal-map-${m.id}`}>
                  <header>
                    <b>{m.name}</b>
                    <em className="best-pill">{best > 0 ? `BEST W${best}` : "UNPLAYED"}</em>
                  </header>
                  <div className="medal-row">
                    {(["bronze", "silver", "gold", "black_ops_star"] as const).map((id, i) => (
                      <i key={id} className={`ribbon ${["easy", "med", "hard", "iron"][i]} ${earned.includes(id) ? "on" : ""}`}>
                        {["EASY", "MED", "HARD", "IRONMAN"][i]}
                      </i>
                    ))}
                  </div>
                  <div className="medal-row ops">
                    {SPECIAL_OPS_RIBBONS.map((ribbon) => (
                      <i key={ribbon.id} className={`ops-pill ${earned.includes(ribbon.id) || ops.includes(ribbon.id) ? "on" : ""}`}>
                        {ribbon.id === "half_cash" ? "HALF CASH" : ribbon.id === "air_superiority" ? "AIR" : ribbon.label.toUpperCase()}
                      </i>
                    ))}
                  </div>
                </article>
              );
            })}
            {medalTab === "service" && (
              <div data-testid="service-record">
                <div className="metric-grid">
                  <div className="metric-tile"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="#f2b705" strokeWidth="2"/><circle cx="12" cy="12" r="2" fill="#d9383a"/></svg><span>ENEMIES DEFEATED</span><b>{save.stats.enemiesDestroyed.toLocaleString()}</b></div>
                  <div className="metric-tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18V8l6-4 6 4v10H6z" fill="none" stroke="#f2b705" strokeWidth="2"/><path d="M9 18v-5h6v5" stroke="#d9383a" strokeWidth="2"/></svg><span>BOSSES DESTROYED</span><b>{save.stats.bossesDefeated.toLocaleString()}</b></div>
                  <div className="metric-tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16l6-8 4 5 6-9" fill="none" stroke="#7eb6ff" strokeWidth="2"/></svg><span>TOTAL DAMAGE</span><b>{Math.round(save.career?.damageDealt ?? 0).toLocaleString()}</b></div>
                  <div className="metric-tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V7h14v12H5z" fill="none" stroke="#f2b705" strokeWidth="2"/><path d="M8 11h8M8 15h5" stroke="#7eb6ff" strokeWidth="2"/></svg><span>HIGHEST WAVE</span><b>W{save.career?.highestWave ?? 0}</b></div>
                </div>
                {ACHIEVEMENTS.map((ach) => {
                  const progress = Math.min(ach.goal, ach.progress(save));
                  const claimed = Boolean(save.achievements?.[ach.id]?.claimed);
                  const ready = !claimed && progress >= ach.goal;
                  const pct = Math.round((progress / Math.max(1, ach.goal)) * 100);
                  return (
                    <article key={ach.id} className="achieve-card">
                      <span className="achieve-icon" aria-hidden="true">
                        <svg viewBox="0 0 32 32"><circle cx="16" cy="13" r="8" fill="#f2b705" /><path d="M10 20l-3 9 9-4 9 4-3-9" fill="#d9383a" /></svg>
                      </span>
                      <div className="achieve-copy">
                        <b>{ach.name}</b>
                        <div className="achieve-bar"><i style={{ width: `${pct}%` }} /></div>
                        <small>{progress} / {ach.goal}</small>
                        <em className="reward-chip">{ach.reward}</em>
                      </div>
                      {claimed ? (
                        <span className="claimed-pill">✓ CLAIMED</span>
                      ) : ready ? (
                        <button
                          className="claim-gold"
                          data-testid={`claim-${ach.id}`}
                          onClick={() => {
                            const next = { ...save, achievements: { ...save.achievements }, warCredits: save.warCredits, goldStars: save.goldStars };
                            if (progress < ach.goal) return;
                            next.achievements[ach.id] = { progress, claimed: true };
                            next.warCredits += ach.wc;
                            next.goldStars += ach.gs;
                            commit(next);
                            setRewardPop(true);
                            window.setTimeout(() => setRewardPop(false), 700);
                          }}
                        >
                          CLAIM
                        </button>
                      ) : (
                        <span className="progress-pill">{pct}%</span>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {dailyOpen && (
        <div className="daily-modal" data-testid="daily-modal" onClick={() => setDailyOpen(false)}>
          <div className="daily-sheet brief-sheet" data-testid="daily-brief" onClick={(e) => e.stopPropagation()}>
            <header className="brief-head">
              <span className="brief-icon" aria-hidden="true">
                <svg viewBox="0 0 40 40">
                  <circle cx="20" cy="20" r="14" fill="none" stroke="#f2b705" strokeWidth="2" />
                  <circle cx="20" cy="20" r="6" fill="none" stroke="#7eb6ff" strokeWidth="1.6" />
                  <path d="M20 4v6M20 30v6M4 20h6M30 20h6" stroke="#f2b705" strokeWidth="2" />
                </svg>
              </span>
              <h2>DAILY OPS</h2>
              <em className="brief-count">{dailyDone ? "COMPLETED" : `RESETS IN ${countdown}`}</em>
            </header>
            <section className="brief-panel">
              <div className="brief-title-row">
                <b>{(mapsDesign.maps.find((m) => m.id === daily.mapId)?.name ?? daily.mapId).toUpperCase()}</b>
                <i className={`diff-pill diff-${daily.difficulty}`}>{daily.difficulty === "medium" ? "MED" : daily.difficulty.toUpperCase()}</i>
              </div>
              <div className="brief-mod">
                <span className="brief-icon small" aria-hidden="true">
                  <svg viewBox="0 0 40 40">
                    <path d="M6 24h28l-4-8H10z" fill="#7eb6ff" />
                    <path d="M18 16V8h4v8" stroke="#f2b705" strokeWidth="2" />
                    <circle cx="20" cy="26" r="3" fill="#f2b705" />
                  </svg>
                </span>
                <div>
                  <strong>{daily.modifier.toUpperCase()}</strong>
                  <small>{modifierBlurb(daily.modifierId)}</small>
                </div>
              </div>
            </section>
            <div className="reward-strip">
              <span className="reward-chip wc">+{daily.rewardWc} WC</span>
              <span className="reward-chip gs">+{daily.rewardGs} GS</span>
            </div>
            <button
              className="cta"
              data-testid="daily-launch"
              disabled={dailyDone}
              onClick={() => {
                setDailyOpen(false);
                onDeploy({
                  difficulty: daily.difficulty,
                  heroId: save.heroSelected,
                  consumables: [],
                  mapId: daily.mapId,
                  resume: null,
                  isDailyOp: true,
                  dailyModifier: daily.modifierId,
                });
              }}
            >
              {dailyDone ? "COMPLETED ✓" : "DEPLOY DAILY OP"}
            </button>
            <button data-testid="daily-close" onClick={() => setDailyOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      {view === "towers" && (
        <>
          <header className="heroes-header">
            <div>
              <h2 className="ops-title">TOWERS</h2>
              <p>Inspect all 18 military towers, base stats, and dual-path upgrade trees</p>
            </div>
            <div className="heroes-header-actions">
              <div className="hq-pill credits">
                <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" />
                <b>{save.warCredits.toLocaleString()} WC</b>
              </div>
              <div className="hq-pill gold">
                <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
                <b>{save.goldStars.toLocaleString()} GS</b>
              </div>
              <button className="back heroes-home" data-testid="home-back" onClick={goHome}>
                ‹ Home
              </button>
              <SettingsGear save={save} onSave={onSave} />
            </div>
          </header>
          <TowersScreen save={save} towerId={towerId} onSelect={setTowerId} />
          <nav className="hq-dock heroes-dock towers-dock" data-testid="towers-dock">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                className={section.id === "towers" ? "on" : ""}
                data-testid={`towers-dock-${section.id}`}
                onClick={() => openSection(section.id)}
              >
                <span className="dock-icon">{dockIcon(section.id)}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </>
      )}

      {view === "armory" && (
        <>
          <header className="heroes-header">
            <div>
              <h2>COMMAND ARMORY</h2>
              <p>Permanent War Credit tech upgrades applied to every match</p>
            </div>
            <div className="heroes-header-actions">
              <div className="hq-pill credits" data-testid="armory-wc">
                <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" />
                <b>{save.warCredits.toLocaleString()} WC</b>
              </div>
              <div className="hq-pill gold">
                <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
                <b>{save.goldStars.toLocaleString()} GS</b>
              </div>
              <button className="back heroes-home" data-testid="home-back" onClick={goHome}>
                ‹ Home
              </button>
              <SettingsGear save={save} onSave={onSave} />
            </div>
          </header>
          {!masteryOpen && <ArmoryScreen save={save} techId={techId} onSelect={setTechId} onCommit={commit} />}
          {masteryOpen && (
        <section className="panel" data-testid="armory-mastery-panel">
          <h2>Towers & Upgrades</h2>
          <div className="tower-grid">
            {towersDesign.map((t) => (
              <button key={t.id} className={towerId === t.id ? "on" : ""} data-testid={`tower-${t.id}`} onClick={() => setTowerId(t.id)}>
                <img src={towerIconUrl(t.id)} alt="" />
                {t.name}
                {!MVP_TOWERS.includes(t.id as (typeof MVP_TOWERS)[number]) && <small>Locked</small>}
              </button>
            ))}
          </div>
          <div className="tower-detail" data-testid="tower-detail">
            <div className="hero-art">
              <img src={towerIconUrl(selectedTower.id)} alt="" />
              <div>
                <h3>{selectedTower.name}</h3>
                <p>{selectedTower.role}</p>
              </div>
            </div>
            {towerById[selectedTower.id] && (
              <p>
                Cost ${towerById[selectedTower.id].base.cost} · DMG {towerById[selectedTower.id].base.damage} · Rate{" "}
                {towerById[selectedTower.id].base.fire_rate} · Range {towerById[selectedTower.id].base.range}
              </p>
            )}
            <h3>Path A</h3>
            {selectedTower.pathA.map((tier) => (
              <p key={`a${tier.tier}`}>
                T{tier.tier} {tier.name}: {tier.effects.join("; ")}
              </p>
            ))}
            <h3>Path B</h3>
            {selectedTower.pathB.map((tier) => (
              <p key={`b${tier.tier}`}>
                T{tier.tier} {tier.name}: {tier.effects.join("; ")}
              </p>
            ))}
            {"activeAbility" in selectedTower && selectedTower.activeAbility && (
              <p>
                <b>Ability — {selectedTower.activeAbility.name}.</b> {selectedTower.activeAbility.behavior}
              </p>
            )}
            <h3>Mastery Upgrades</h3>
            <div className="mastery-list">
              {masteryFor(selectedTower.id).map((up) => {
                const owned = (save.towerMastery[selectedTower.id] ?? []).includes(up.id);
                return (
                  <div key={up.id} className="mastery-row">
                    <div>
                      <b>{up.name}</b>
                      <small>{up.effect}</small>
                    </div>
                    <button
                      data-testid={`buy-mastery-${selectedTower.id}-${up.id}`}
                      disabled={owned || save.commandStars < up.cost}
                      onClick={() => {
                        const next = { ...save, towerMastery: { ...save.towerMastery } };
                        if (buyTowerMastery(next, selectedTower.id, up.id, up.cost)) commit(next);
                      }}
                    >
                      {owned ? "Owned" : `${up.cost} ★`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
          )}
          <nav className="hq-dock heroes-dock" data-testid="armory-dock">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                className={section.id === "armory" ? "on" : ""}
                data-testid={`armory-dock-${section.id}`}
                onClick={() => openSection(section.id)}
              >
                <span className="dock-icon">{dockIcon(section.id)}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </>
      )}

      {loginOpen && (
        <div className="daily-modal" data-testid="login-modal" onClick={() => setLoginOpen(false)}>
          <div className="daily-sheet login-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="login-head">
              <span className="login-emblem">
                <LoginHeaderEmblem />
              </span>
              <div>
                <h2>DAILY LOGIN REWARDS</h2>
                <em className="login-streak" data-testid="login-streak">
                  STREAK: {save.loginRewards?.streak ?? 0} · DAY {save.loginRewards?.trackDay ?? 1} OF 7
                </em>
              </div>
            </div>
            <div className="login-grid">
              {LOGIN_TRACK.map((day) => {
                const trackDay = save.loginRewards?.trackDay ?? 1;
                const claimable = canClaimLogin(save);
                const claimedThrough = claimable ? trackDay - 1 : trackDay === 1 ? 7 : trackDay - 1;
                const today = claimable && day.day === trackDay;
                const claimed = day.day <= claimedThrough;
                const hero = day.day === 7;
                return (
                  <div
                    key={day.day}
                    className={`login-day ${hero ? "login-day-hero" : ""} ${today ? "on" : ""} ${claimed ? "claimed" : ""}`}
                    data-testid={`login-day-${day.day}`}
                  >
                    {hero ? (
                      <>
                        <span className="login-chest">
                          <SupplyChest />
                        </span>
                        <div className="login-hero-copy">
                          <div className="login-day-top">
                            <i className="login-grand">DAY 7 · GRAND REWARD</i>
                            {today && <i className="login-today">TODAY</i>}
                            {claimed && <i className="login-claimed">✓ CLAIMED</i>}
                          </div>
                          <div className="login-pills">
                            <span>+500 WC</span>
                            <span>+40 GS</span>
                            <span>1× A-10 Carpet Bomb</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="login-day-top">
                          <b>DAY {day.day}</b>
                          {today && <i className="login-today">TODAY</i>}
                          {claimed && <i className="login-claimed">✓ CLAIMED</i>}
                        </div>
                        <span className="login-icon-badge">
                          <LoginDayIcon day={day.day} />
                        </span>
                        <small>{day.label}</small>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              className="cta"
              data-testid="login-claim"
              disabled={!canClaimLogin(save)}
              onClick={() => {
                const next = {
                  ...save,
                  loginRewards: { ...save.loginRewards },
                  powers: { ...save.powers },
                };
                const msg = claimLoginReward(next);
                if (!msg) return;
                commit(next);
                setLoginOpen(false);
                setRewardPop(true);
                window.setTimeout(() => setRewardPop(false), 700);
              }}
            >
              {canClaimLogin(save) ? "CLAIM TODAY" : "CLAIMED TODAY"}
            </button>
            <button data-testid="login-close" onClick={() => setLoginOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      {shopToast && (
        <div className="shop-toast" data-testid="shop-toast">
          {shopToast}
        </div>
      )}

      {shopOpen && (
        <SupplyShop
          save={save}
          onClose={() => setShopOpen(false)}
          onBuy={(next, message) => {
            commit(next);
            setRewardPop(true);
            setShopToast(message);
            window.setTimeout(() => setRewardPop(false), 700);
            window.setTimeout(() => setShopToast(null), 1400);
          }}
        />
      )}

      {weeklyOpen && (
        <div className="daily-modal" data-testid="weekly-modal" onClick={() => setWeeklyOpen(false)}>
          <div className="daily-sheet brief-sheet weekly-sheet" data-testid="weekly-dossier" onClick={(e) => e.stopPropagation()}>
            <div className="threat-accent" />
            <header className="brief-head">
              <span className="brief-icon threat" aria-hidden="true">
                <svg viewBox="0 0 40 40">
                  <circle cx="20" cy="18" r="10" fill="#3a181c" stroke="#d9383a" strokeWidth="2" />
                  <circle cx="16" cy="17" r="1.6" fill="#f2b705" />
                  <circle cx="24" cy="17" r="1.6" fill="#f2b705" />
                  <path d="M15 23h10" stroke="#f2b705" strokeWidth="1.6" />
                </svg>
              </span>
              <div>
                <h2>WEEKLY BOSS</h2>
                <em className="week-pill">{weeklyBossKey()}</em>
              </div>
            </header>
            <b className="boss-name">{weeklyBossFor().name.toUpperCase()}</b>
            <div className="threat-tags">
              {weeklyThreatTags(weeklyBossFor().role).map((tag) => (
                <i key={tag}>{tag}</i>
              ))}
            </div>
            <div className="intel-grid">
              <div><span>BEST CLEAR</span><b>{save.weeklyBoss?.bestClearSec != null ? `${save.weeklyBoss.bestClearSec.toFixed(1)}s` : "—"}</b></div>
              <div><span>START CASH</span><b>$18,000</b></div>
            </div>
            <div className="tier-ladder">
              {WEEKLY_TIERS.map((tier) => {
                const claimed = (save.weeklyBoss?.tiersClaimed ?? []).includes(tier.tier);
                return (
                  <div key={tier.tier} className={`tier-row-card ${claimed ? "claimed" : ""}`}>
                    <b>TIER {tier.tier} · {tier.tier === 3 ? "FULL KILL" : `PHASE ${tier.tier}`}</b>
                    <span className="reward-chip wc">+{tier.warCredits} WC</span>
                    {tier.goldStars > 0 && <span className="reward-chip gs">+{tier.goldStars} GS</span>}
                    {tier.a10 > 0 && <span className="reward-chip">1× A-10</span>}
                    <em>{claimed ? "✓" : "LOCKED"}</em>
                  </div>
                );
              })}
            </div>
            <button
              className="cta"
              data-testid="weekly-deploy"
              onClick={() => {
                setWeeklyOpen(false);
                onDeploy({
                  difficulty: "easy",
                  heroId: save.heroSelected,
                  consumables: [],
                  mapId: "boot_camp_proving_grounds",
                  resume: null,
                  weeklyBoss: true,
                });
              }}
            >
              DEPLOY HUNT
            </button>
            <button data-testid="weekly-close" onClick={() => setWeeklyOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
