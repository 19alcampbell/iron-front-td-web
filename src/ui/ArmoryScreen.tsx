import { ARMORY_TECH, armoryRank, type ArmoryTechDef } from "../meta/armoryTech";
import { buyArmoryRank, type SaveData } from "../meta/save";
import { sfx } from "../game/audio";

const EMBLEM: Record<string, string> = {
  logistics: "$",
  ordnance: "▲",
  optics: "◎",
  academy: "★",
  salvage: "↺",
  perimeter: "♥",
};

const SUMMARY: Record<string, string> = {
  logistics: "Raises the match cash you start with on every deployment.",
  ordnance: "Increases damage for every tower you place.",
  optics: "Extends the range of every tower on the field.",
  academy: "Speeds up Hero experience earned during a match.",
  salvage: "Returns more cash when you sell a tower.",
  perimeter: "Adds extra lives at the start of every match.",
};

function currentBonus(tech: ArmoryTechDef, rank: number): string {
  if (rank <= 0) return "Base (No bonus yet)";
  return tech.ranks[rank - 1]?.label ?? "Base (No bonus yet)";
}

function nextBonus(tech: ArmoryTechDef, rank: number): string {
  const next = tech.ranks[rank];
  if (!next) return "All Ranks Unlocked";
  const prev = rank > 0 ? tech.ranks[rank - 1]?.label : "base";
  return `${next.label}. Up from ${prev}.`;
}

function statusOf(save: SaveData, tech: ArmoryTechDef): { label: string; kind: "maxed" | "rank" | "ready" } {
  const rank = armoryRank(save.armoryRanks, tech.id);
  if (rank >= tech.ranks.length) return { label: "MAXED ✓", kind: "maxed" };
  const cost = tech.ranks[rank].cost;
  if (save.warCredits >= cost) return { label: `READY · ${cost} WC`, kind: "ready" };
  return { label: `RANK ${rank}/${tech.ranks.length}`, kind: "rank" };
}

function accountSummary(save: SaveData): string {
  const parts = ARMORY_TECH.map((tech) => {
    const rank = armoryRank(save.armoryRanks, tech.id);
    if (rank <= 0) return null;
    return `${tech.blurb} ${tech.ranks[rank - 1].label}`;
  }).filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(" · ") : "No Armory bonuses active yet";
}

export function ArmoryScreen({
  save,
  techId,
  onSelect,
  onCommit,
}: {
  save: SaveData;
  techId: string;
  onSelect: (id: string) => void;
  onCommit: (next: SaveData) => void;
}) {
  const tech = ARMORY_TECH.find((item) => item.id === techId) ?? ARMORY_TECH[0];
  const rank = armoryRank(save.armoryRanks, tech.id);
  const next = tech.ranks[rank];
  const shortfall = next ? Math.max(0, next.cost - save.warCredits) : 0;
  const maxed = !next;

  function select(id: string) {
    if (id === tech.id) return;
    sfx.ui();
    onSelect(id);
  }

  function buy() {
    if (!next) return;
    const copy = { ...save, armoryRanks: { ...save.armoryRanks } };
    if (buyArmoryRank(copy, tech.id, next.cost, tech.ranks.length)) {
      sfx.upgrade();
      onCommit(copy);
    } else {
      sfx.deny();
    }
  }

  const cta = maxed ? "MAXED ✓" : shortfall > 0 ? `NEED ${shortfall} MORE WC` : `UPGRADE · ${next.cost} WC`;

  return (
    <section className="heroes-page armory-page" data-testid="armory-screen">
      <div className="heroes-switch armory-switch" data-testid="armory-tech">
        {ARMORY_TECH.map((item) => {
          const status = statusOf(save, item);
          const itemRank = armoryRank(save.armoryRanks, item.id);
          return (
            <button
              key={item.id}
              className={`hero-tile armory-tile ${tech.id === item.id ? "on" : ""}`}
              data-testid={`tech-${item.id}`}
              onClick={() => select(item.id)}
            >
              <span className="armory-emblem" aria-hidden="true">
                {EMBLEM[item.id]}
              </span>
              <span className="hero-tile-copy">
                <b>{item.name}</b>
                <small>{item.blurb}</small>
              </span>
              <em className={`hero-pill armory-pill ${status.kind}`} data-testid={`tech-rank-${item.id}`}>
                {status.label}
              </em>
              <i className="armory-pip">{itemRank >= item.ranks.length ? "MAX" : `${itemRank}/${item.ranks.length}`}</i>
            </button>
          );
        })}
      </div>

      <div className="hero-dossier armory-dossier" data-testid="armory-detail" key={tech.id}>
        <div className="hero-head armory-head">
          <span className="armory-emblem large" aria-hidden="true">
            {EMBLEM[tech.id]}
          </span>
          <div className="hero-head-copy">
            <h3>{tech.name}</h3>
            <span className="role-pill">{tech.blurb}</span>
            <p>{SUMMARY[tech.id]}</p>
          </div>
          <button
            className={`hero-cta ${maxed ? "equipped" : shortfall > 0 ? "need" : "unlock"}`}
            data-testid={`tech-buy-${tech.id}`}
            disabled={maxed || shortfall > 0}
            onClick={buy}
          >
            {cta}
          </button>
        </div>

        <div className="ability-grid">
          <article className="ability-card passive">
            <span>CURRENT BONUS</span>
            <b>{currentBonus(tech, rank)}</b>
            <p>{rank <= 0 ? "This tech is still at base strength." : `Rank ${rank} is active in every match.`}</p>
          </article>
          <article className="ability-card active">
            <span>NEXT RANK</span>
            <em>{maxed ? "MAX" : `${next.cost} WC`}</em>
            <b>{maxed ? "All Ranks Unlocked" : next.label}</b>
            <p>{nextBonus(tech, rank)}</p>
          </article>
        </div>

        <div className="rank-ladder" data-testid="rank-ladder">
          {tech.ranks.map((step, index) => {
            const unlocked = rank > index;
            return (
              <article key={step.cost} className={`rank-step ${unlocked ? "on" : ""}`}>
                <b>
                  RANK {index + 1} {unlocked ? "✓" : ""}
                </b>
                <span>{step.label}</span>
                <small>{step.cost} WC</small>
              </article>
            );
          })}
        </div>
        <p className="armory-total" data-testid="armory-total">
          {accountSummary(save)}
        </p>
      </div>
    </section>
  );
}
