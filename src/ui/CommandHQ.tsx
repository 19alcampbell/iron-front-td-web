import { useMemo, useState } from "react";
import {
  ACHIEVEMENTS,
  CONSUMABLES,
  DAILY_TRACK,
  designTowerById,
  difficultyById,
  enemiesDesign,
  heroById,
  heroesDesign,
  mapsDesign,
  MVP_TOWERS,
  PERK_BRANCHES,
  towerById,
  towersDesign,
} from "../game/catalog";
import { artUrl, enemyIconPath, heroSkinSprite, towerIconPath } from "../game/assets";
import { setAudioEnabled, setMasterVolume } from "../game/audio";
import { mapCoordsIndex } from "../game/catalog";
import type { DifficultyId } from "../game/types";
import {
  achievementGoal,
  buyConsumable,
  buyCosmetic,
  buyGoldStars,
  buyHero,
  canClaimDaily,
  claimAchievement,
  claimDaily,
  claimTask,
  persist,
  rerollDaily,
  unlockPerk,
  xpProgress,
  type SaveData,
} from "../meta/save";
import type { PendingMatch } from "../App";

type HqScreen =
  | "home"
  | "campaign"
  | "briefing"
  | "heroes"
  | "armory"
  | "shop"
  | "daily"
  | "achievements"
  | "codex"
  | "settings"
  | "inbox"
  | "rank"
  | "perks";

const GOLD_PACKS = [
  { id: "gs100", name: "100 Gold Stars", amount: 100, price: "$0.99" },
  { id: "gs550", name: "550 Gold Stars", amount: 550, price: "$4.99" },
  { id: "gs1200", name: "1,200 Gold Stars", amount: 1200, price: "$9.99" },
  { id: "gs2500", name: "2,500 Gold Stars", amount: 2500, price: "$19.99" },
];

export function CommandHQ({
  save,
  onSave,
  onDeploy,
}: {
  save: SaveData;
  onSave: (s: SaveData) => void;
  onDeploy: (m: PendingMatch) => void;
}) {
  const [screen, setScreen] = useState<HqScreen>("home");
  const [mapId, setMapId] = useState("boot_camp_proving_grounds");
  const [difficulty, setDifficulty] = useState<DifficultyId>("easy");
  const [loadout, setLoadout] = useState<string[]>([]);
  const [heroPick, setHeroPick] = useState(save.heroSelected);
  const [armoryTab, setArmoryTab] = useState<"towers" | "perks">("towers");
  const [towerId, setTowerId] = useState("rifle_squad");
  const [heroId, setHeroId] = useState(save.heroSelected);
  const [shopTab, setShopTab] = useState<"powers" | "stars" | "skins">("powers");
  const [codexTab, setCodexTab] = useState<"enemies" | "traits" | "bosses">("enemies");
  const xp = xpProgress(save);
  const unread = save.inbox.filter((m) => !m.read).length;
  const dailyReady = canClaimDaily(save) || save.dailyTasks.some((t) => t.progress >= t.goal && !t.claimed);

  const commit = (next: SaveData) => {
    persist(next);
    onSave({ ...next });
  };

  return (
    <div className="hq">
      <header className="status-bar">
        <button className="rank-badge" onClick={() => setScreen("rank")}>
          <b>{save.rank}</b>
          <span>
            COMMAND RANK {save.rank}
            <i>
              {xp.cur} / {xp.next} XP
            </i>
            <em style={{ width: `${Math.min(100, (xp.cur / xp.next) * 100)}%` }} />
          </span>
        </button>
        <div className="currency">
          <span className="wc">
            <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" /> {save.warCredits.toLocaleString()}
          </span>
          <button onClick={() => setScreen("shop")}>+</button>
        </div>
        <div className="currency">
          <span className="gs">
            <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" /> {save.goldStars.toLocaleString()}
          </span>
          <button onClick={() => setScreen("shop")}>+</button>
        </div>
        <button className="icon-btn" onClick={() => setScreen("inbox")}>
          INBOX {unread > 0 && <i>{unread}</i>}
        </button>
        <button className="icon-btn" onClick={() => setScreen("settings")}>
          SETTINGS
        </button>
      </header>

      {screen !== "home" && (
        <button className="back" onClick={() => setScreen(screen === "briefing" ? "campaign" : "home")}>
          ‹ Back
        </button>
      )}

      {screen === "home" && (
        <div className="home-grid">
          <section className="map-stage">
            <HomeMap />
            <button className="play-campaign" onClick={() => setScreen("campaign")}>
              ★ PLAY CAMPAIGN
            </button>
          </section>
          <aside className="daily-card">
            <h3>★ DAILY OPS CHALLENGE</h3>
            <p>Secure the outpost before the waves overrun it!</p>
            <div className="timer">Boot Camp · Easy live fire</div>
            <div className="rewards">
              <span>
                <img src={artUrl("UI.atlas/ui_war_credit.png")} alt="" /> 250
              </span>
              <span>
                <img src={artUrl("UI.atlas/ui_gold_star.png")} alt="" /> 0
              </span>
            </div>
            <button onClick={() => setScreen("daily")}>VIEW CHALLENGE</button>
          </aside>
          <nav className="home-nav">
            <button onClick={() => setScreen("heroes")}>HEROES</button>
            <button onClick={() => setScreen("armory")}>ARMORY</button>
            <button className="shop" onClick={() => setScreen("shop")}>
              SHOP
            </button>
            <button onClick={() => setScreen("daily")}>
              DAILY TASKS {dailyReady && <i />}
            </button>
            <button onClick={() => setScreen("achievements")}>ACHIEVEMENTS</button>
          </nav>
          <div className="home-links">
            <button onClick={() => setScreen("codex")}>FIELD MANUAL</button>
            <button onClick={() => setScreen("perks")}>COMMAND PERKS</button>
            <button onClick={() => setScreen("rank")}>COMMAND RANK</button>
          </div>
        </div>
      )}

      {screen === "campaign" && (
        <div className="panel">
          <h2>Campaign</h2>
          <div className="map-grid">
            {mapsDesign.maps.map((m) => {
              const playable = m.id === "boot_camp_proving_grounds";
              const medals = save.medals[m.id] ?? [];
              const coords = mapCoordsIndex.maps.find((row) => row.mapId === m.id);
              return (
                <button
                  key={m.id}
                  className={`map-card ${playable ? "" : "locked"}`}
                  onClick={() => {
                    setMapId(m.id);
                    if (playable) setScreen("briefing");
                  }}
                >
                  {playable && <img className="map-thumb" src={artUrl("Maps.atlas/boot_camp_proving_grounds_bg.png")} alt="" />}
                  <span className={`biome ${m.difficulty}`}>{m.difficulty}</span>
                  <b>{m.name}</b>
                  <small>{m.theme}</small>
                  {coords && <small>{coords.pathLengthTiles.toFixed(1)} tile track</small>}
                  <div className="medal-row">
                    {["bronze", "silver", "gold", "black_ops_star"].map((md) => (
                      <i key={md} className={medals.includes(md) ? "on" : ""} />
                    ))}
                  </div>
                  {!playable && <em>Locked — preview</em>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {screen === "briefing" && (
        <div className="panel briefing">
          <h2>Boot Camp Proving Grounds</h2>
          <img className="brief-map" src={artUrl("Maps.atlas/boot_camp_proving_grounds_bg.png")} alt="Boot Camp Proving Grounds" />
          <p className="brief-copy">Single S-curve, High Ground mound, two sandbag obstacles. Hold through the difficulty end wave.</p>
          <div className="diff-row">
            {(["easy", "medium", "hard", "ironman"] as DifficultyId[]).map((d) => (
              <button key={d} className={difficulty === d ? "on" : ""} onClick={() => setDifficulty(d)}>
                {difficultyById[d].label}
                <small>W{difficultyById[d].end_wave}</small>
              </button>
            ))}
          </div>
          <h3>Hero</h3>
          <div className="hero-pick">
            {heroesDesign.heroes.map((h) => (
                <button
                key={h.id}
                disabled={!save.heroesOwned.includes(h.id)}
                className={heroPick === h.id ? "on" : ""}
                onClick={() => {
                  if (save.heroesOwned.includes(h.id)) setHeroPick(h.id);
                }}
              >
                <img src={artUrl(`Heroes.atlas/portrait_${h.id}.png`)} alt="" />
                {h.name}
                {!save.heroesOwned.includes(h.id) ? " · Locked" : ""}
              </button>
            ))}
            <button className={heroPick === "" ? "on" : ""} onClick={() => setHeroPick("")}>
              No Hero
            </button>
          </div>
          <h3>Consumables (up to 3)</h3>
          <div className="hero-pick">
            {CONSUMABLES.map((c) => {
              const owned = save.inventory[c.id] ?? 0;
              const on = loadout.includes(c.id);
              return (
                <button
                  key={c.id}
                  disabled={owned <= 0}
                  className={on ? "on" : ""}
                  onClick={() => {
                    if (on) setLoadout(loadout.filter((x) => x !== c.id));
                    else if (loadout.length < 3) setLoadout([...loadout, c.id]);
                  }}
                >
                  {c.name} ×{owned}
                </button>
              );
            })}
          </div>
          <p>
            Start ${difficultyById[difficulty].starting_cash} · Lives {difficultyById[difficulty].starting_lives} · Prices ×
            {difficultyById[difficulty].price_multiplier}
          </p>
          <button
            className="cta"
            onClick={() => {
              const next = { ...save, lastMatch: { mapId, difficulty }, heroSelected: heroPick || save.heroSelected };
              for (const id of loadout) next.inventory[id] = Math.max(0, (next.inventory[id] ?? 0) - 1);
              commit(next);
              onDeploy({ difficulty, heroId: heroPick || null, consumables: loadout, mapId, resume: null });
            }}
          >
            DEPLOY
          </button>
        </div>
      )}

      {screen === "heroes" && (
        <div className="panel heroes-screen">
          <h2>Hero Commanders</h2>
          <div className="hero-strip">
            {heroesDesign.heroes.map((h) => (
              <button key={h.id} className={heroId === h.id ? "on" : ""} onClick={() => setHeroId(h.id)}>
                <img src={artUrl(`Heroes.atlas/portrait_${h.id}.png`)} alt="" />
                <span>{h.name}</span>
                {!save.heroesOwned.includes(h.id) && <small>Locked</small>}
              </button>
            ))}
          </div>
          <HeroDetail
            heroId={heroId}
            save={save}
            onUnlock={() => {
              const next = { ...save };
              if (buyHero(next, heroId)) commit(next);
            }}
            onEquip={() => {
              commit({ ...save, heroSelected: heroId });
            }}
            onSkin={(skin) => {
              commit({ ...save, skinsEquipped: { ...save.skinsEquipped, [heroId]: skin } });
            }}
          />
        </div>
      )}

      {screen === "armory" && (
        <div className="panel">
          <div className="tabs">
            <button className={armoryTab === "towers" ? "on" : ""} onClick={() => setArmoryTab("towers")}>
              Towers & Upgrades
            </button>
            <button className={armoryTab === "perks" ? "on" : ""} onClick={() => setArmoryTab("perks")}>
              Command Perks
            </button>
          </div>
          {armoryTab === "towers" ? (
            <>
              <div className="tower-grid">
                {towersDesign.map((t) => (
                  <button key={t.id} className={towerId === t.id ? "on" : ""} onClick={() => setTowerId(t.id)}>
                    <img src={artUrl(towerIconPath(t.id))} alt="" />
                    {t.name}
                    {!MVP_TOWERS.includes(t.id as (typeof MVP_TOWERS)[number]) && <small>Armory only</small>}
                  </button>
                ))}
              </div>
              <TowerDetail id={towerId} />
            </>
          ) : (
            <PerkTree save={save} onBuy={(id, cost, branch, tier) => {
              const next = { ...save };
              if (unlockPerk(next, id, cost, branch, tier)) commit(next);
            }} />
          )}
        </div>
      )}

      {screen === "perks" && (
        <div className="panel">
          <h2>Command Perks · {save.perkPoints} points</h2>
          <PerkTree
            save={save}
            onBuy={(id, cost, branch, tier) => {
              const next = { ...save };
              if (unlockPerk(next, id, cost, branch, tier)) commit(next);
            }}
          />
        </div>
      )}

      {screen === "shop" && (
        <div className="panel">
          <h2>Quartermaster Store</h2>
          <div className="tabs">
            <button className={shopTab === "powers" ? "on" : ""} onClick={() => setShopTab("powers")}>
              Tactical Powers
            </button>
            <button className={shopTab === "stars" ? "on" : ""} onClick={() => setShopTab("stars")}>
              Gold Stars
            </button>
            <button className={shopTab === "skins" ? "on" : ""} onClick={() => setShopTab("skins")}>
              Cosmetics
            </button>
          </div>
          {shopTab === "powers" && (
            <div className="shop-grid">
              {CONSUMABLES.map((c) => (
                <div key={c.id} className="shop-item">
                  <b>{c.name}</b>
                  <p>{c.effect}</p>
                  <span>
                    Owned {save.inventory[c.id] ?? 0}/{c.stockCap}
                  </span>
                  <button
                    onClick={() => {
                      const next = { ...save };
                      if (buyConsumable(next, c.id)) commit(next);
                    }}
                  >
                    ● {c.warCredits}
                  </button>
                </div>
              ))}
            </div>
          )}
          {shopTab === "stars" && (
            <div className="shop-grid">
              {[
                ...GOLD_PACKS.map((p) => ({
                  ...p,
                  art: `Shop.atlas/shop_gold_stars_${p.amount}.png`,
                })),
                { id: "gs6500", name: "6,500 Gold Stars", amount: 6500, price: "$49.99", art: "Shop.atlas/shop_goldstars_tier5.png" },
              ].map((p) => (
                <div key={p.id} className="shop-item sku">
                  <img src={artUrl(p.art)} alt="" />
                  <b>{p.name}</b>
                  <p>Simulated purchase for prototype testing. Cosmetics only.</p>
                  <button
                    onClick={() => {
                      const next = { ...save };
                      buyGoldStars(next, p.amount);
                      commit(next);
                    }}
                  >
                    Buy {p.price}
                  </button>
                </div>
              ))}
              {[
                { id: "recruit_starter_pack", name: "Recruit Starter Pack", price: "$4.99", stars: 200, art: "Shop.atlas/shop_recruit_starter_pack.png" },
                { id: "supporter_pack", name: "Supporter Pack", price: "$9.99", stars: 500, art: "Shop.atlas/shop_supporter_pack.png" },
              ].map((p) => (
                <div key={p.id} className="shop-item sku">
                  <img src={artUrl(p.art)} alt="" />
                  <b>{p.name}</b>
                  <p>Simulated StoreKit cosmetic pack. No gameplay advantage.</p>
                  <button
                    onClick={() => {
                      const next = { ...save };
                      buyGoldStars(next, p.stars);
                      commit(next);
                    }}
                  >
                    Buy {p.price}
                  </button>
                </div>
              ))}
            </div>
          )}
          {shopTab === "skins" && (
            <div className="shop-grid">
              {heroesDesign.heroes.map((h) => (
                <div key={h.id} className="shop-item sku">
                  <img src={artUrl(`Heroes.atlas/skin_${h.id}_common.png`)} alt="" />
                  <b>{h.skins[1]}</b>
                  <p>Premium skin for {h.name}. No stat changes.</p>
                  <button
                    onClick={() => {
                      const next = { ...save };
                      if (buyCosmetic(next, h.skinIds[1], 300)) commit(next);
                    }}
                  >
                    ◆ 300
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {screen === "daily" && (
        <div className="panel">
          <h2>Daily Ops</h2>
          <div className="calendar">
            {DAILY_TRACK.map((d) => (
              <div key={d.day} className={`day ${save.daily.trackDay === d.day ? "today" : ""}`}>
                <b>Day {d.day}</b>
                <span>{d.warCreditEquivalent} WC eq.</span>
              </div>
            ))}
          </div>
          <p>
            Streak {save.daily.streak} · Shield {save.daily.streakShield}{" "}
            <img className="trait-badge" src={artUrl("UI.atlas/ui_streak_shield.png")} alt="" />
          </p>
            <button
            className="cta"
            disabled={!canClaimDaily(save)}
            onClick={() => {
              const next = { ...save };
              claimDaily(next);
              commit(next);
            }}
          >
            {canClaimDaily(save) ? "CLAIM TODAY" : "CLAIMED TODAY"}
          </button>
          <h3>Daily Tasks · rerolls {save.rerollsLeft}</h3>
          {save.dailyTasks.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              onClaim={() => {
                const next = { ...save };
                if (claimTask(next, false, t.id)) commit(next);
              }}
              onReroll={() => {
                const next = { ...save };
                if (rerollDaily(next, t.id)) commit(next);
              }}
            />
          ))}
          <h3>Weekly Operations</h3>
          {save.weeklyTasks.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              onClaim={() => {
                const next = { ...save };
                if (claimTask(next, true, t.id)) commit(next);
              }}
            />
          ))}
        </div>
      )}

      {screen === "achievements" && (
        <div className="panel">
          <h2>Achievements</h2>
          {ACHIEVEMENTS.map((a) => {
            const st = save.achievements[a.id] ?? { progress: 0, claimed: false };
            const goal = achievementGoal(a.id);
            return (
              <div key={a.id} className="task-row">
                <div>
                  <b>{a.name.replaceAll("Black Ops", "Ironman")}</b>
                  <small>{a.requirement.replaceAll("Black Ops", "Ironman")}</small>
                  <div className="bar">
                    <i style={{ width: `${Math.min(100, (st.progress / goal) * 100)}%` }} />
                  </div>
                </div>
                <button
                  disabled={st.claimed || st.progress < goal}
                  onClick={() => {
                    const next = { ...save };
                    if (claimAchievement(next, a.id)) commit(next);
                  }}
                >
                  {st.claimed ? "Claimed" : "Claim"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {screen === "codex" && (
        <div className="panel">
          <h2>Field Manual / Intel Codex</h2>
          <div className="tabs">
            <button className={codexTab === "enemies" ? "on" : ""} onClick={() => setCodexTab("enemies")}>
              Enemies
            </button>
            <button className={codexTab === "traits" ? "on" : ""} onClick={() => setCodexTab("traits")}>
              Traits
            </button>
            <button className={codexTab === "bosses" ? "on" : ""} onClick={() => setCodexTab("bosses")}>
              Bosses
            </button>
          </div>
          {codexTab === "traits" &&
            Object.entries(enemiesDesign.traits).map(([id, t]) => (
              <div key={id} className="codex-card">
                <img className="trait-badge" src={artUrl(`UI.atlas/badge_${id}.png`)} alt="" />
                <b>{t.name}</b>
                <p>{t.effect}</p>
                <small>Counters: {t.counteredBy.join(", ")}</small>
              </div>
            ))}
          {codexTab !== "traits" &&
            enemiesDesign.enemies
              .filter((e) => (codexTab === "bosses" ? e.class === "boss" : e.class !== "boss"))
              .map((e) => {
                const known = save.discovered.includes(e.id) || e.firstAppearanceWave === "1";
                return (
                  <div key={e.id} className="codex-card">
                    {known && <img className="codex-sprite" src={artUrl(enemyIconPath(e.id))} alt="" />}
                    <b>{known ? e.name : "Unknown contact"}</b>
                    {known ? (
                      <>
                        <p>
                          {e.class} · {e.domain} · first wave {e.firstAppearanceWave} · TLV {e.totalLeakValue}
                        </p>
                        <small>Traits: {e.traits.join(", ") || "none"}</small>
                        <small>
                          Bail-out:{" "}
                          {e.childrenOnDestroy.length
                            ? e.childrenOnDestroy.map((c) => `${c.count}× ${c.enemyId}`).join(", ")
                            : "none"}
                        </small>
                      </>
                    ) : (
                      <p>Encounter this unit in battle to unlock intel.</p>
                    )}
                  </div>
                );
              })}
        </div>
      )}

      {screen === "settings" && (
        <div className="panel settings">
          <h2>Settings</h2>
          <label>
            Sound / SFX
            <input
              type="checkbox"
              checked={save.settings.sound}
              onChange={(e) => {
                const next = { ...save, settings: { ...save.settings, sound: e.target.checked } };
                setAudioEnabled(e.target.checked);
                commit(next);
              }}
            />
          </label>
          <label>
            Master Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={save.settings.masterVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMasterVolume(v);
                commit({ ...save, settings: { ...save.settings, masterVolume: v } });
              }}
            />
          </label>
          <label>
            Reduced VFX
            <input
              type="checkbox"
              checked={save.settings.reducedVfx}
              onChange={(e) => commit({ ...save, settings: { ...save.settings, reducedVfx: e.target.checked } })}
            />
          </label>
          <label>
            Auto-start waves
            <input
              type="checkbox"
              checked={save.settings.autoStart}
              onChange={(e) => commit({ ...save, settings: { ...save.settings, autoStart: e.target.checked } })}
            />
          </label>
        </div>
      )}

      {screen === "inbox" && (
        <div className="panel">
          <h2>Inbox</h2>
          {save.inbox.map((m) => (
            <button
              key={m.id}
              className="codex-card"
              onClick={() => {
                const next = { ...save, inbox: save.inbox.map((x) => (x.id === m.id ? { ...x, read: true } : x)) };
                commit(next);
              }}
            >
              <b>
                {m.title} {!m.read && "•"}
              </b>
              <p>{m.body}</p>
            </button>
          ))}
        </div>
      )}

      {screen === "rank" && (
        <div className="panel">
          <h2>
            Command Rank {save.rank} · {xp.title}
          </h2>
          <p>
            {xp.cur} / {xp.next} XP to next rank. Perk Points: {save.perkPoints}
          </p>
          <p>Matches {save.stats.matchesPlayed} · Wins {save.stats.matchesWon} · Destroyed {save.stats.enemiesDestroyed}</p>
        </div>
      )}
    </div>
  );
}

function HomeMap() {
  return <img className="home-map" src={artUrl("Maps.atlas/boot_camp_proving_grounds_bg.png")} alt="Boot Camp Proving Grounds" />;
}

function HeroDetail({
  heroId,
  save,
  onUnlock,
  onEquip,
  onSkin,
}: {
  heroId: string;
  save: SaveData;
  onUnlock: () => void;
  onEquip: () => void;
  onSkin: (s: string) => void;
}) {
  const h = heroById[heroId];
  const owned = save.heroesOwned.includes(heroId);
  return (
    <div className="hero-detail">
      <div className="hero-art">
        <img src={artUrl(`Heroes.atlas/portrait_${heroId}.png`)} alt="" />
        <img
          src={artUrl(
            heroSkinSprite(heroId, save.skinsEquipped[heroId] ?? h.skins[0], h.skins, h.skinIds),
          )}
          alt=""
        />
      </div>
      <h3>{h.name}</h3>
      <p>
        {h.role} · Deploy ${h.deployCostCash}
      </p>
      <p>{h.attack}</p>
      <p>
        <b>{h.passive.name}:</b> {h.passive.effect}
      </p>
      {h.abilities.map((a) => (
        <p key={a.name}>
          L{a.unlockLevel} {a.name}: {a.effect} ({a.cooldownSec}s)
        </p>
      ))}
      <div className="level-track">
        {Array.from({ length: 20 }, (_, i) => (
          <i key={i} className={i < 3 || i === 9 || i === 19 ? "mile" : ""}>
            {i + 1}
          </i>
        ))}
      </div>
      <div className="hero-pick">
        {h.skins.map((s, i) => (
          <button key={s} className={save.skinsEquipped[heroId] === s ? "on" : ""} onClick={() => onSkin(s)}>
            <img src={artUrl(`Heroes.atlas/${h.skinIds[i]}.png`)} alt="" />
            {s}
          </button>
        ))}
      </div>
      {!owned ? (
        <button className="cta" onClick={onUnlock}>
          Unlock · {h.unlock.warCredits} WC or Rank {h.unlock.commandRank}
        </button>
      ) : (
        <button className="cta" onClick={onEquip}>
          {save.heroSelected === heroId ? "Equipped Commander" : "Select as Commander"}
        </button>
      )}
    </div>
  );
}

function TowerDetail({ id }: { id: string }) {
  const d = designTowerById[id];
  const b = towerById[id];
  return (
    <div className="tower-detail">
      <h3>
        {d.name} · ${b.base.cost}
      </h3>
      <p>{d.role}</p>
      <div className="paths-inspect">
        <div>
          <h4>Path A</h4>
          {d.pathA.map((u) => (
            <p key={u.tier}>
              T{u.tier} {u.name} — ${b.pathA[u.tier - 1]?.cost} · {u.effects.join("; ")}
            </p>
          ))}
        </div>
        <div>
          <h4>Path B</h4>
          {d.pathB.map((u) => (
            <p key={u.tier}>
              T{u.tier} {u.name} — ${b.pathB[u.tier - 1]?.cost} · {u.effects.join("; ")}
            </p>
          ))}
        </div>
      </div>
      {d.activeAbility && (
        <p>
          Ability: {d.activeAbility.name} — {d.activeAbility.behavior}
        </p>
      )}
    </div>
  );
}

function PerkTree({
  save,
  onBuy,
}: {
  save: SaveData;
  onBuy: (id: string, cost: number, branch: string, tier: number) => void;
}) {
  return (
    <div className="perk-tree">
      <p>Perk Points available: {save.perkPoints}</p>
      {PERK_BRANCHES.map((br) => (
        <div key={br.id} className="perk-branch">
          <h3>{br.name}</h3>
          {br.perks.map((p) => (
            <button
              key={p.id}
              disabled={save.perks.includes(p.id)}
              className={save.perks.includes(p.id) ? "owned" : ""}
              onClick={() => onBuy(p.id, p.cost, br.id, p.tier)}
            >
              T{p.tier} {p.name} · {p.cost} pt
              <small>{p.effect.replaceAll("Black Ops", "Ironman")}</small>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function TaskRow({
  task,
  onClaim,
  onReroll,
}: {
  task: { id: string; text: string; goal: number; progress: number; claimed: boolean; warCredits: number };
  onClaim: () => void;
  onReroll?: () => void;
}) {
  return (
    <div className="task-row">
      <div>
        <b>{task.text}</b>
        <small>
          {task.progress}/{task.goal} · ● {task.warCredits}
        </small>
        <div className="bar">
          <i style={{ width: `${Math.min(100, (task.progress / task.goal) * 100)}%` }} />
        </div>
      </div>
      {onReroll && (
        <button onClick={onReroll} disabled={task.claimed}>
          Reroll
        </button>
      )}
      <button disabled={task.claimed || task.progress < task.goal} onClick={onClaim}>
        {task.claimed ? "Claimed" : "Claim"}
      </button>
    </div>
  );
}

void useMemo;
