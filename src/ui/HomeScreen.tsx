import { useEffect, useMemo, useRef, useState } from "react";
import {
  designTowerById,
  difficultyById,
  heroById,
  heroesDesign,
  mapsDesign,
  MVP_TOWERS,
  towerById,
  towersDesign,
} from "../game/catalog";
import { artUrl, publicUrl } from "../game/assets";
import { setAudioEnabled } from "../game/audio";
import type { DifficultyId } from "../game/types";
import { masteryFor } from "../meta/mastery";
import { buyHero, buyTowerMastery, persist, xpProgress, type SaveData } from "../meta/save";
import { clearActiveRun, loadActiveRun, type ActiveRunSave } from "../meta/runSave";
import type { PendingMatch } from "../App";

type HomeView = "home" | "maps" | "load" | "heroes" | "armory";

const SECTIONS = [
  { id: "maps", title: "New Game", dock: "NEW GAME", cta: "NEW GAME / PLAY CAMPAIGN", kicker: "Deploy", blurb: "Choose a map, difficulty, and commander, then start the mission." },
  { id: "load", title: "Load Game", dock: "LOAD GAME", cta: "RESUME OPERATION", kicker: "Resume", blurb: "Return to a saved run with cash, lives, wave, and towers intact." },
  { id: "heroes", title: "Heroes", dock: "HEROES", cta: "HERO ROSTER", kicker: "Command", blurb: "Inspect each commander’s stats, ability, and play-defining passive." },
  { id: "armory", title: "Towers & Upgrades", dock: "ARMORY", cta: "OPEN ARMORY", kicker: "Armory", blurb: "Browse tower roles and spend Command Stars on mastery upgrades." },
] as const;

const PLAYABLE_MAP = "boot_camp_proving_grounds";

function mapPreview(mapId: string): string {
  if (mapId === PLAYABLE_MAP) return artUrl("Maps.atlas/boot_camp_proving_grounds_bg.png");
  return publicUrl("style-keyart-topdown.png");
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
  const [index, setIndex] = useState(0);
  const [mapId, setMapId] = useState(PLAYABLE_MAP);
  const [difficulty, setDifficulty] = useState<DifficultyId>("easy");
  const [heroId, setHeroId] = useState(save.heroSelected);
  const [towerId, setTowerId] = useState("rifle_squad");
  const [run, setRun] = useState<ActiveRunSave | null>(() => loadActiveRun());
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const equipped = heroById[save.heroSelected];

  const commit = (next: SaveData) => {
    persist(next);
    onSave({ ...next });
  };

  const go = (next: number) => {
    const wrapped = (next + SECTIONS.length) % SECTIONS.length;
    setIndex(wrapped);
    const node = scroller.current?.children[wrapped] as HTMLElement | undefined;
    node?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  const openSection = (id: (typeof SECTIONS)[number]["id"]) => {
    setRun(loadActiveRun());
    setView(id);
  };

  const toggleAudio = () => {
    const next = { ...save, settings: { ...save.settings, sound: !save.settings.sound } };
    setAudioEnabled(next.settings.sound);
    commit(next);
  };

  useEffect(() => {
    root.current?.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      const cards = [...el.children] as HTMLElement[];
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;
      cards.forEach((card, i) => {
        const center = card.offsetLeft + card.offsetWidth / 2;
        const dist = Math.abs(center - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      setIndex(best);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [view]);

  const selectedMap = useMemo(() => mapsDesign.maps.find((m) => m.id === mapId) ?? mapsDesign.maps[0], [mapId]);
  const selectedHero = heroById[heroId] ?? equipped;
  const selectedTower = designTowerById[towerId] ?? towersDesign[0];
  const playable = mapId === PLAYABLE_MAP;
  const xp = xpProgress(save);
  const activeSection = SECTIONS[index] ?? SECTIONS[0];

  return (
    <div className={`home-screen hq-home ${view === "home" ? "hq-fit" : ""}`} data-testid="home-screen" ref={root}>
      <header className="hq-topbar">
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
        </div>
        <div className="hq-top-actions">
          <button className="hq-icon-btn" data-testid="active-hero-badge" onClick={() => openSection("heroes")}>
            <img src={artUrl(`Heroes.atlas/portrait_${save.heroSelected}.png`)} alt="" />
            <span>HERO</span>
          </button>
          <button className="hq-icon-btn" data-testid="audio-toggle" onClick={toggleAudio}>
            <span className="hq-audio-glyph">{save.settings.sound ? "♪" : "✕"}</span>
            <span>{save.settings.sound ? "AUDIO" : "MUTED"}</span>
          </button>
        </div>
      </header>

      {view !== "home" && (
        <button className="back" data-testid="home-back" onClick={() => setView("home")}>
          ‹ Home
        </button>
      )}

      {view === "home" && (
        <section className="hq-stage">
          <div className="hq-main">
            <div className="island-viewport">
              <img
                className="island-art"
                data-testid="island-art"
                src={artUrl("command-hq-island.jpg")}
                alt="Command HQ tactical island"
              />
              <button
                className="gold-cta"
                data-testid={`open-${activeSection.id}`}
                onClick={() => openSection(activeSection.id)}
              >
                <span className="gold-cta-icon">★</span>
                {activeSection.cta}
              </button>
            </div>
            <div className="home-carousel-wrap">
              <div className="carousel-toolbar">
                <button className="cycle-btn" data-testid="carousel-prev" aria-label="Previous menu" onClick={() => go(index - 1)}>
                  ‹
                </button>
                <div className="carousel-pills" data-testid="carousel-pills">
                  {SECTIONS.map((section, i) => (
                    <button
                      key={section.id}
                      className={i === index ? "on" : ""}
                      aria-label={section.title}
                      onClick={() => go(i)}
                    >
                      {section.title}
                    </button>
                  ))}
                </div>
                <button className="cycle-btn" data-testid="carousel-next" aria-label="Next menu" onClick={() => go(index + 1)}>
                  ›
                </button>
              </div>
              <div className="menu-scroller" data-testid="menu-scroller" ref={scroller}>
                {SECTIONS.map((section, i) => (
                  <article
                    key={section.id}
                    className={`menu-card ${i === index ? "on" : ""}`}
                    data-testid={`menu-card-${section.id}`}
                    onClick={() => go(i)}
                  >
                    <p className="eyebrow">{section.kicker}</p>
                    <h2>{section.title}</h2>
                    <p>{section.blurb}</p>
                    {section.id === "load" && (
                      <div className="card-meta">{run ? `${run.mapId.replaceAll("_", " ")} · Wave ${run.wave}` : "No saved run"}</div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          </div>
          <aside className="ops-card" data-testid="ops-card">
            <p className="eyebrow">★ ACTIVE COMMAND</p>
            <div className="ops-hero" data-testid="ops-hero">
              <img src={artUrl(`Heroes.atlas/portrait_${save.heroSelected}.png`)} alt="" />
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
                onClick={() => {
                  go(i);
                  openSection(section.id);
                }}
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
              <img src={mapPreview(selectedMap.id)} alt={selectedMap.name} />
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
                  className={`map-card ${mapId === m.id ? "on" : ""} ${m.id === PLAYABLE_MAP ? "" : "locked"}`}
                  data-testid={`map-${m.id}`}
                  onClick={() => setMapId(m.id)}
                >
                  <img className="map-thumb" src={mapPreview(m.id)} alt="" />
                  <span className={`biome ${m.difficulty}`}>{m.difficulty}</span>
                  <b>{m.name}</b>
                  <small>{m.theme}</small>
                  {m.id !== PLAYABLE_MAP && <em>Locked — preview</em>}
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
            <img src={artUrl(`Heroes.atlas/portrait_${save.heroSelected}.png`)} alt="" />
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
              <button className="cta" data-testid="empty-new-game" onClick={() => setView("maps")}>
                New Game
              </button>
            </div>
          )}
          {run && (
            <article className="save-card" data-testid="save-card">
              <img src={mapPreview(run.mapId)} alt="" />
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
                  Resume
                </button>
                <button
                  data-testid="delete-run"
                  onClick={() => {
                    clearActiveRun();
                    setRun(null);
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          )}
        </section>
      )}

      {view === "heroes" && (
        <section className="panel" data-testid="heroes-screen">
          <h2>Hero Commanders</h2>
          <div className="hero-strip">
            {heroesDesign.heroes.map((h) => (
              <button key={h.id} className={heroId === h.id ? "on" : ""} data-testid={`hero-${h.id}`} onClick={() => setHeroId(h.id)}>
                <img src={artUrl(`Heroes.atlas/portrait_${h.id}.png`)} alt="" />
                <span>{h.name}</span>
                {save.heroSelected === h.id && <small>Equipped</small>}
                {!save.heroesOwned.includes(h.id) && <small>Locked</small>}
              </button>
            ))}
          </div>
          {selectedHero && (
            <div className="hero-detail" data-testid="hero-detail">
              <div className="hero-art">
                <img src={artUrl(`Heroes.atlas/portrait_${selectedHero.id}.png`)} alt="" />
                <div>
                  <h3>{selectedHero.name}</h3>
                  <p>{selectedHero.role}</p>
                </div>
              </div>
              <p>
                <b>Attack.</b> {selectedHero.attack}
              </p>
              <p>
                <b>Passive — {selectedHero.passive.name}.</b> {selectedHero.passive.effect}
              </p>
              {selectedHero.abilities.map((ab) => (
                <p key={ab.slot}>
                  <b>
                    Ability {ab.slot} — {ab.name}
                  </b>{" "}
                  (L{ab.unlockLevel}, {ab.cooldownSec}s): {ab.effect}
                </p>
              ))}
              {save.heroesOwned.includes(selectedHero.id) ? (
                <button
                  className="cta"
                  data-testid="equip-hero"
                  onClick={() => commit({ ...save, heroSelected: selectedHero.id })}
                >
                  {save.heroSelected === selectedHero.id ? "Equipped" : "Equip / Select"}
                </button>
              ) : (
                <button
                  className="cta"
                  data-testid="unlock-hero"
                  onClick={() => {
                    const next = { ...save };
                    if (buyHero(next, selectedHero.id)) commit(next);
                  }}
                >
                  Unlock · {selectedHero.unlock.warCredits} War Credits
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {view === "armory" && selectedTower && (
        <section className="panel" data-testid="armory-screen">
          <h2>Towers & Upgrades</h2>
          <div className="tower-grid">
            {towersDesign.map((t) => (
              <button key={t.id} className={towerId === t.id ? "on" : ""} data-testid={`tower-${t.id}`} onClick={() => setTowerId(t.id)}>
                <img src={artUrl(`Towers.atlas/${t.id}_base_t0.png`)} alt="" />
                {t.name}
                {!MVP_TOWERS.includes(t.id as (typeof MVP_TOWERS)[number]) && <small>Armory only</small>}
              </button>
            ))}
          </div>
          <div className="tower-detail" data-testid="tower-detail">
            <div className="hero-art">
              <img src={artUrl(`Towers.atlas/${selectedTower.id}_base_t0.png`)} alt="" />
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
    </div>
  );
}
