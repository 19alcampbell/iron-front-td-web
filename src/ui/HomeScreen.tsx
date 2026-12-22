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
import { artUrl, heroPortraitPath, paintedMapPath, paintedMapThumb, PLAYABLE_MAPS, towerIconPath } from "../game/assets";
import { setMusicMode, sfx } from "../game/audio";
import { SettingsGear } from "./SettingsGear";
import type { DifficultyId } from "../game/types";
import { masteryFor } from "../meta/mastery";
import { buyTowerMastery, persist, xpProgress, type SaveData } from "../meta/save";
import { dailyOpFor, formatCountdown, msUntilTomorrow, todayKey } from "../meta/dailyOps";
import { clearActiveRun, loadActiveRun, type ActiveRunSave } from "../meta/runSave";
import type { PendingMatch } from "../App";
import { IslandAmbience } from "./IslandAmbience";
import { HeroesScreen } from "./HeroesScreen";
import { ArmoryScreen } from "./ArmoryScreen";

type HomeView = "home" | "maps" | "load" | "heroes" | "armory";

const SECTIONS = [
  { id: "maps", title: "New Game", dock: "NEW GAME", cta: "NEW GAME / PLAY CAMPAIGN", kicker: "Deploy", blurb: "Choose a map, difficulty, and commander, then start the mission." },
  { id: "load", title: "Load Game", dock: "LOAD GAME", cta: "RESUME OPERATION", kicker: "Resume", blurb: "Return to a saved run with cash, lives, wave, and towers intact." },
  { id: "heroes", title: "Heroes", dock: "HEROES", cta: "HERO ROSTER", kicker: "Command", blurb: "Inspect each commander’s stats, ability, and play-defining passive." },
  { id: "armory", title: "Towers & Upgrades", dock: "ARMORY", cta: "OPEN ARMORY", kicker: "Armory", blurb: "Browse tower roles and spend Command Stars on mastery upgrades." },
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
  const [heroId, setHeroId] = useState(save.heroSelected);
  const [towerId, setTowerId] = useState("rifle_squad");
  const [techId, setTechId] = useState("logistics");
  const [masteryOpen, setMasteryOpen] = useState(false);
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
    <div className={`home-screen hq-home ${view === "home" || view === "heroes" || view === "armory" ? "hq-fit" : ""} ${view === "heroes" || view === "armory" ? "heroes-fit" : ""} ${viewMotion}`} data-testid="home-screen" ref={root}>
      {view !== "heroes" && view !== "armory" && <header className="hq-topbar">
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
          <div className="hq-pill credits">
            <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" />
            <b>{save.warCredits.toLocaleString()}</b>
          </div>
          <div className="hq-pill gold" data-testid="gold-stars">
            <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" />
            <b>{save.goldStars.toLocaleString()} GS</b>
          </div>
        </div>
        <div className="hq-top-actions">
          <button className="hq-icon-btn" data-testid="active-hero-badge" onClick={() => openSection("heroes")}>
            <img src={artUrl(heroPortraitPath(save.heroSelected))} alt="" />
            <span>HERO</span>
          </button>
          <SettingsGear save={save} onSave={onSave} />
        </div>
      </header>}

      {view !== "home" && view !== "heroes" && view !== "armory" && (
        <button className="back" data-testid="home-back" onClick={goHome}>
          ‹ Home
        </button>
      )}

      {view === "home" && (
        <section className="hq-stage">
          <div className="hq-main">
            <button
              className="daily-card"
              data-testid="daily-ops"
              onClick={() => setDailyOpen(true)}
            >
              <b>DAILY OPS</b>
              <span>{daily.modifier}</span>
              <small>{dailyDone ? "COMPLETED ✓" : countdown}</small>
            </button>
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
                <span className="dock-icon">{section.id === "maps" ? "▣" : section.id === "load" ? "▤" : section.id === "heroes" ? "✪" : "⚔"}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </section>
      )}

      {view === "maps" && (
        <section className="panel map-select" data-testid="map-select">
          <h2>Map Select</h2>
          <div className="map-select-layout">
            <div className="map-preview">
              {mapPreview(selectedMap.id) ? (
                <img src={mapPreview(selectedMap.id) ?? ""} alt={selectedMap.name} />
              ) : (
                <div className="dossier-plate" data-testid={`dossier-${selectedMap.id}`}>
                  <span>CLASSIFIED</span>
                  <b>{selectedMap.name}</b>
                </div>
              )}
              <span className={`biome ${selectedMap.difficulty}`}>{selectedMap.difficulty}</span>
              <h3>{selectedMap.name}</h3>
              <p>{selectedMap.theme}</p>
              <p className="brief-copy">{selectedMap.signatureChallenge}</p>
              <div className="medal-row">
                {["bronze", "silver", "gold", "black_ops_star"].map((md) => (
                  <i key={md} className={(save.medals[selectedMap.id] ?? []).includes(md) ? "on" : ""} />
                ))}
              </div>
              <small>
                Best wave{" "}
                {Math.max(
                  0,
                  ...(["easy", "medium", "hard", "ironman"] as DifficultyId[]).map((d) => save.bestWave[`${selectedMap.id}:${d}`] ?? 0),
                )}
              </small>
            </div>
            <div className="map-grid">
              {mapsDesign.maps.map((m) => (
                <button
                  key={m.id}
                  className={`map-card ${mapId === m.id ? "on" : ""} ${PLAYABLE_MAPS.has(m.id) ? "" : "locked"}`}
                  data-testid={`map-${m.id}`}
                  onClick={() => setMapId(m.id)}
                >
                  {mapThumb(m.id) ? (
                    <img className="map-thumb" src={mapThumb(m.id) ?? ""} alt="" data-testid={`map-thumb-${m.id}`} />
                  ) : (
                    <div className="dossier-plate thumb">
                      <span>{m.difficulty}</span>
                      <b>{m.name}</b>
                    </div>
                  )}
                  <span className={`biome ${m.difficulty}`}>{m.difficulty}</span>
                  <b>{m.name}</b>
                  <small>{m.theme}</small>
                  {!PLAYABLE_MAPS.has(m.id) && <em>Locked — preview</em>}
                </button>
              ))}
            </div>
          </div>
          <h3>Difficulty</h3>
          <div className="diff-row">
            {(["easy", "medium", "hard", "ironman"] as DifficultyId[]).map((d) => (
              <button key={d} className={difficulty === d ? "on" : ""} data-testid={`diff-${d}`} onClick={() => setDifficulty(d)}>
                {difficultyById[d].label}
                <small>W{difficultyById[d].end_wave}</small>
              </button>
            ))}
          </div>
          <h3>Equipped Hero</h3>
          <div className="equipped-hero" data-testid="map-equipped-hero">
            <img src={artUrl(heroPortraitPath(save.heroSelected))} alt="" />
            <div>
              <b>{equipped?.name}</b>
              <small>{equipped?.role}</small>
            </div>
          </div>
          <button
            className="cta"
            data-testid="deploy-mission"
            disabled={!playable}
            onClick={() => {
              const next = { ...save, lastMatch: { mapId, difficulty } };
              commit(next);
              onDeploy({ difficulty, heroId: save.heroSelected, consumables: [], mapId, resume: null });
            }}
          >
            {playable ? "Deploy / Start Mission" : "Map Locked"}
          </button>
        </section>
      )}

      {view === "load" && (
        <section className="panel" data-testid="load-game">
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
                <span className="dock-icon">{section.id === "maps" ? "▣" : section.id === "load" ? "▤" : section.id === "heroes" ? "✪" : "⚔"}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </>
      )}

      {dailyOpen && (
        <div className="daily-modal" data-testid="daily-modal">
          <div className="daily-sheet">
            <h2>Daily Ops</h2>
            <p>
              {mapsDesign.maps.find((m) => m.id === daily.mapId)?.name ?? daily.mapId} · {difficultyById[daily.difficulty]?.label}
            </p>
            <p>{daily.modifier}</p>
            <p>
              Reward +{daily.rewardWc} WC · +{daily.rewardGs} Gold Stars
            </p>
            <small>{dailyDone ? "COMPLETED ✓" : `Resets in ${countdown}`}</small>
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
                <img src={artUrl(towerIconPath(t.id))} alt="" />
                {t.name}
                {!MVP_TOWERS.includes(t.id as (typeof MVP_TOWERS)[number]) && <small>Locked</small>}
              </button>
            ))}
          </div>
          <div className="tower-detail" data-testid="tower-detail">
            <div className="hero-art">
              <img src={artUrl(towerIconPath(selectedTower.id))} alt="" />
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
                <span className="dock-icon">{section.id === "maps" ? "▣" : section.id === "load" ? "▤" : section.id === "heroes" ? "✪" : "⚔"}</span>
                {section.dock}
              </button>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}
