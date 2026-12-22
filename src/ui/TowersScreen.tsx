import { useState } from "react";
import { designTowerById, towerById, towersDesign, upgradeCost } from "../game/catalog";
import { artUrl, towerIconPath } from "../game/assets";
import { sfx } from "../game/audio";
import type { SaveData } from "../meta/save";

const ROLE: Record<string, string> = {
  rifle_squad: "Infantry",
  sniper_nest: "Stealth Support",
  bazooka_team: "Anti-Armor",
  flak_cannon: "Air Defense",
  mortar_battery: "Artillery",
  radar_command_post: "Stealth Support",
  flamethrower_bunker: "Infantry",
  supply_depot: "Economy",
  combat_engineer: "Economy",
  attack_helicopter: "Air Defense",
  airstrike_hangar: "Artillery",
  naval_gunboat: "Anti-Armor",
  cryo_emp_tower: "Stealth Support",
  railgun_emplacement: "Anti-Armor",
  heavy_mg_nest: "Infantry",
  drone_operator_squad: "Stealth Support",
  ranger_barracks: "Infantry",
  javelin_atgm_team: "Anti-Armor",
};

function chipsFor(towerId: string): string[] {
  const design = designTowerById[towerId];
  const bal = towerById[towerId];
  const chips: string[] = [];
  if (design?.canHitAir || bal?.base?.can_hit_air) chips.push("HITS AIR");
  if (design?.baseStealthDetect) chips.push("REVEALS STEALTH");
  if (design?.placement === "water") chips.push("WATER ONLY");
  if ((bal?.base?.splash_radius ?? 0) > 0) chips.push("SPLASH");
  if ((bal?.base?.pierce ?? 1) > 1) chips.push("PIERCES ARMOR");
  if (!chips.length) chips.push("GROUND FIRE");
  return chips;
}

function upgradeChips(effects: string[]): string[] {
  const chips: string[] = [];
  const text = effects.join(" ");
  const rules: Array<[RegExp, string]> = [
    [/(\+?\d+%)\s*fire rate/i, "FIRE RATE"],
    [/(\+?\d+%)\s*range/i, "RANGE"],
    [/(\+?\d+)\s*(ballistic )?damage/i, "DMG"],
    [/stealth/i, "HITS STEALTH"],
    [/heavy armor|light armor|AP|armor/i, "BREAKS ARMOR"],
    [/air/i, "HITS AIR"],
    [/splash/i, "SPLASH"],
    [/slow/i, "SLOWS"],
    [/pierce/i, "PIERCE"],
  ];
  for (const [re, label] of rules) {
    const match = text.match(re);
    if (!match) continue;
    chips.push(match[1] ? `${match[1]} ${label}` : label);
  }
  if (!chips.length && effects[0]) chips.push(effects[0].slice(0, 28));
  return chips.slice(0, 4);
}

export function TowersScreen({
  save,
  towerId,
  onSelect,
}: {
  save: SaveData;
  towerId: string;
  onSelect: (id: string) => void;
}) {
  const [pathTab, setPathTab] = useState<"A" | "B">("A");
  const design = designTowerById[towerId] ?? towersDesign[0];
  const bal = towerById[design.id];
  const ordnance = save.armoryRanks?.ordnance ?? 0;
  const optics = save.armoryRanks?.optics ?? 0;
  const damage = (bal?.base.damage ?? 0) * (1 + 0.05 * ordnance);
  const range = (bal?.base.range ?? 0) * (1 + 0.05 * optics);
  const fire = bal?.base.fire_rate ?? 0;

  function select(id: string) {
    if (id === design.id) return;
    sfx.ui();
    onSelect(id);
  }

  return (
    <section className="heroes-page towers-page" data-testid="towers-screen">
      <div className="heroes-switch towers-switch" data-testid="tower-rail">
        {towersDesign.map((tower) => (
          <button
            key={tower.id}
            className={`hero-tile tower-tile ${design.id === tower.id ? "on" : ""}`}
            data-testid={`tower-${tower.id}`}
            onClick={() => select(tower.id)}
          >
            <img src={artUrl(towerIconPath(tower.id))} alt="" />
            <span className="hero-tile-copy">
              <b>{tower.name}</b>
              <small>{ROLE[tower.id] ?? tower.category}</small>
            </span>
            <em className="hero-pill owned">${towerById[tower.id]?.base.cost ?? tower.baseCostPlaceholder}</em>
          </button>
        ))}
      </div>

      <div className="hero-dossier tower-dossier" data-testid="tower-dossier" key={design.id}>
        <div className="hero-head tower-head">
          <img src={artUrl(towerIconPath(design.id))} alt="" />
          <div className="hero-head-copy">
            <h3>{design.name}</h3>
            <span className="role-pill">{ROLE[design.id] ?? design.category}</span>
            <div className="tower-chips" data-testid="tower-chips">
              {chipsFor(design.id).map((chip) => (
                <i key={chip}>{chip}</i>
              ))}
              <i className="cost">${bal?.base.cost ?? 0}</i>
            </div>
            <p>{design.role}</p>
          </div>
        </div>

        <div className="tower-stats" data-testid="tower-stats">
          {(
            [
              ["Damage", damage, 8],
              ["Fire Rate", fire, 4],
              ["Range", range, 12],
            ] as const
          ).map(([label, value, cap]) => (
            <label key={label}>
              <span>{label}</span>
              <i>
                <b style={{ width: `${Math.min(100, (value / cap) * 100)}%` }} />
              </i>
              <em>{Number(value.toFixed(2))}</em>
            </label>
          ))}
          {(ordnance > 0 || optics > 0) && (
            <small data-testid="armory-note">
              Includes Armory bonuses{ordnance ? ` · damage +${ordnance * 5}%` : ""}
              {optics ? ` · range +${optics * 5}%` : ""}
            </small>
          )}
        </div>

        <div className="path-tabs">
          <button className={pathTab === "A" ? "on" : ""} data-testid="path-tab-a" onClick={() => setPathTab("A")}>
            PATH A
          </button>
          <button className={pathTab === "B" ? "on" : ""} data-testid="path-tab-b" onClick={() => setPathTab("B")}>
            PATH B
          </button>
        </div>
        <div className="path-columns">
          {(["A", "B"] as const).map((path) => (
            <div key={path} className={`path-column path-${path.toLowerCase()} ${pathTab === path ? "show" : ""}`} data-testid={`path-${path.toLowerCase()}`}>
              <h4>PATH {path}</h4>
              {(path === "A" ? design.pathA : design.pathB).map((tier) => (
                <article key={tier.tier} className="tier-row">
                  <b>
                    {path}
                    {tier.tier}
                  </b>
                  <div>
                    <strong>
                      {tier.name} · ${upgradeCost(design.id, path, tier.tier)}
                    </strong>
                    <span className="upgrade-chips">
                      {upgradeChips(tier.effects).map((chip) => (
                        <i key={chip}>{chip}</i>
                      ))}
                    </span>
                    <small>{tier.effects.join(". ")}</small>
                  </div>
                </article>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
