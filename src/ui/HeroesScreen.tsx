import { useState } from "react";
import { heroById, heroesDesign } from "../game/catalog";
import { artUrl, heroPortraitPath } from "../game/assets";
import { sfx } from "../game/audio";
import { buyHero, type SaveData } from "../meta/save";

const CALLSIGN: Record<string, string> = {
  sgt_vance_ironclad: "IRONCLAD",
  maj_elena_valkyrie_rostova: "KESTREL",
  capt_marcus_voltaic_cole: "VOLTAIC",
  gen_quartermaster_brooks: "QUARTERMASTER",
  col_ghost_mercer: "GHOST",
};

const SHORT_ROLE: Record<string, string> = {
  sgt_vance_ironclad: "Armor Commander",
  maj_elena_valkyrie_rostova: "Air Specialist",
  capt_marcus_voltaic_cole: "EMP Engineer",
  gen_quartermaster_brooks: "Logistics Officer",
  col_ghost_mercer: "Stealth Sniper",
};

const SUMMARY: Record<string, { text: string; tradeoff: string }> = {
  sgt_vance_ironclad: {
    text: "Front-line general who speeds up Rifle Squads and Bazooka Teams around him.",
    tradeoff: "Balanced starter — no trade-off",
  },
  maj_elena_valkyrie_rostova: {
    text: "Air and recon specialist who reveals Stealth and hits aircraft from the first level.",
    tradeoff: "Weaker against heavy armor than a dedicated anti-tank general.",
  },
  capt_marcus_voltaic_cole: {
    text: "EMP engineer whose arcs jump between targets and ignore energy shields.",
    tradeoff: "Needs support towers nearby to reach full strength.",
  },
  gen_quartermaster_brooks: {
    text: "Logistics officer who cuts tower costs and boosts Supply Depot income.",
    tradeoff: "Low personal firepower — picked for economy, not damage.",
  },
  col_ghost_mercer: {
    text: "Stealth sniper with map-wide range who marks the strongest enemy for the whole team.",
    tradeoff: "Slow fire rate — poor against swarms without tower support.",
  },
};

const PROFILE: Record<string, { fire: number; range: number; support: number }> = {
  sgt_vance_ironclad: { fire: 62, range: 54, support: 72 },
  maj_elena_valkyrie_rostova: { fire: 58, range: 74, support: 66 },
  capt_marcus_voltaic_cole: { fire: 70, range: 60, support: 64 },
  gen_quartermaster_brooks: { fire: 28, range: 42, support: 94 },
  col_ghost_mercer: { fire: 90, range: 100, support: 46 },
};

function statusOf(save: SaveData, id: string): { label: string; kind: "equipped" | "owned" | "locked" } {
  if (save.heroSelected === id) return { label: "EQUIPPED", kind: "equipped" };
  if (save.heroesOwned.includes(id)) return { label: "OWNED", kind: "owned" };
  const cost = heroById[id]?.unlock.warCredits ?? 0;
  return { label: `LOCKED · ${cost} WC`, kind: "locked" };
}

function keyMilestones(heroId: string): { level: number; effect: string }[] {
  const all = heroById[heroId]?.levelMilestones ?? [];
  const at = (level: number) => all.find((m) => m.level === level);
  const mid = all.filter((m) => m.level > 3 && m.level < 10).sort((a, b) => Math.abs(a.level - 7) - Math.abs(b.level - 7))[0];
  return [at(3), mid, at(10)].filter((m): m is { level: number; effect: string } => Boolean(m));
}

export function HeroesScreen({
  save,
  heroId,
  onSelect,
  onCommit,
}: {
  save: SaveData;
  heroId: string;
  onSelect: (id: string) => void;
  onCommit: (next: SaveData) => void;
}) {
  const [fullOpen, setFullOpen] = useState(false);
  const hero = heroById[heroId] ?? heroesDesign.heroes[0];
  const owned = save.heroesOwned.includes(hero.id);
  const equipped = save.heroSelected === hero.id;
  const cost = hero.unlock.warCredits ?? 0;
  const shortfall = Math.max(0, cost - save.warCredits);
  const summary = SUMMARY[hero.id];
  const profile = PROFILE[hero.id];
  const active = hero.abilities[0];

  function select(id: string) {
    if (id === heroId) return;
    sfx.ui();
    setFullOpen(false);
    onSelect(id);
  }

  function primary() {
    if (!owned) {
      const next = { ...save };
      if (buyHero(next, hero.id)) {
        sfx.upgrade();
        onCommit(next);
      } else {
        sfx.deny();
      }
      return;
    }
    if (!equipped) {
      sfx.ui();
      onCommit({ ...save, heroSelected: hero.id });
    }
  }

  const cta = !owned
    ? shortfall > 0
      ? `NEED ${shortfall} WC`
      : `UNLOCK · ${cost} WC`
    : equipped
      ? "EQUIPPED ✓"
      : "EQUIP HERO";

  return (
    <section className="heroes-page" data-testid="heroes-screen">
      <div className="heroes-switch" data-testid="hero-switcher">
        {heroesDesign.heroes.map((h) => {
          const status = statusOf(save, h.id);
          return (
            <button
              key={h.id}
              className={`hero-tile ${heroId === h.id ? "on" : ""}`}
              data-testid={`hero-${h.id}`}
              onClick={() => select(h.id)}
            >
              <img src={artUrl(heroPortraitPath(h.id))} alt="" />
              <span className="hero-tile-copy">
                <b>{CALLSIGN[h.id]}</b>
                <small>
                  {h.name} · {SHORT_ROLE[h.id]}
                </small>
              </span>
              <em className={`hero-pill ${status.kind}`}>{status.label}</em>
              {status.kind === "equipped" && <i className="hero-dot" />}
              {status.kind === "locked" && <i className="hero-lock">🔒</i>}
            </button>
          );
        })}
      </div>

      <div className="hero-dossier" data-testid="hero-detail" key={hero.id}>
        <div className="hero-head">
          <img src={artUrl(heroPortraitPath(hero.id))} alt="" />
          <div className="hero-head-copy">
            <h3>{hero.name}</h3>
            <span className="role-pill">{SHORT_ROLE[hero.id]}</span>
            <p>{summary.text}</p>
            <p className="tradeoff">{summary.tradeoff}</p>
          </div>
          <button
            className={`hero-cta ${!owned ? "unlock" : equipped ? "equipped" : "equip"}`}
            data-testid={!owned ? "unlock-hero" : "equip-hero"}
            disabled={equipped || (!owned && shortfall > 0 && save.rank < (hero.unlock.commandRank ?? 99))}
            onClick={primary}
          >
            {cta}
          </button>
        </div>

        <div className="ability-grid">
          <article className="ability-card passive">
            <span>PASSIVE AURA</span>
            <b>{hero.passive.name}</b>
            <p>{hero.passive.effect}</p>
          </article>
          <article className="ability-card active">
            <span>ACTIVE ABILITY</span>
            <em>{active.cooldownSec}s CD</em>
            <b>{active.name}</b>
            <p>{active.effect}</p>
          </article>
        </div>

        <div className="hero-bottom">
          <article className="combat-profile">
            <h4>Combat Profile</h4>
            {(
              [
                ["Firepower", profile.fire],
                ["Range", profile.range],
                ["Team Support", profile.support],
              ] as const
            ).map(([label, value]) => (
              <label key={label}>
                <span>{label}</span>
                <i>
                  <b style={{ width: `${value}%` }} />
                </i>
              </label>
            ))}
          </article>
          <article className="milestone-strip">
            <h4>In-Match Auto-XP</h4>
            {keyMilestones(hero.id).map((m) => (
              <div key={m.level} className="milestone-row">
                <b>LV {m.level}</b>
                <span>{m.effect}</span>
              </div>
            ))}
            <button className="full-toggle" data-testid="full-progression-toggle" onClick={() => setFullOpen((v) => !v)}>
              {fullOpen ? "Hide Full Lv 1–20" : "Full Lv 1–20 Progression"}
            </button>
            {fullOpen && (
              <div className="full-progression" data-testid="full-progression">
                {hero.levelMilestones.map((m) => (
                  <div key={m.level} className="milestone-row">
                    <b>LV {m.level}</b>
                    <span>{m.effect}</span>
                  </div>
                ))}
              </div>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
