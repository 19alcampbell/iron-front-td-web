import type { MatchSim } from "./sim";
import type { Enemy, PlacedTower } from "./types";

const INK = "#161B22";
const OLIVE = "#4E623C";
const OLIVE_DK = "#314226";
const OLIVE_LT = "#6E8254";
const CHAR = "#2C353E";
const CHAR_LT = "#4A5662";
const CRIMSON = "#D9383A";
const SAND = "#C9B68A";
const STEEL = "#9AA6B2";
const BRASS = "#F2B705";

const INFANTRY = new Set([
  "rifleman",
  "field_medic",
  "ghillie_stealth_scout",
  "shock_sprinter",
  "riot_shield_trooper",
  "airborne_commando",
]);

const WHEELED = new Set(["recon_humvee", "technical_gun_truck", "rocket_buggy"]);
const TRACKED = new Set([
  "armored_apc",
  "main_battle_tank",
  "reactive_armor_tank",
  "leviathan_mobile_command_landship",
]);
const AIR = new Set([
  "attack_chopper",
  "m1_titan_heavy_dropship",
  "valkyrie_gunship_fortress",
  "phantom_stealth_bomber",
]);

const lastAirAngle = new Map<number, number>();

function ink(ctx: CanvasRenderingContext2D, width = 2.5) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.32) {
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function puff(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function nearestEnemy(sim: MatchSim, x: number, y: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of sim.enemies) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

const INFANTRY_SCALE = 2.85;
const VEHICLE_SCALE = 1.9;
const AIR_SCALE = 1.7;
const TOWER_SCALE = 1.85;

function withScale(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

export function drawInfantryRig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  dist: number,
  time: number,
  typeId: string,
  alpha = 1,
  drop = 0,
) {
  withScale(ctx, x, y, INFANTRY_SCALE, () => drawInfantryRigLocal(ctx, x, y, angle, dist, time, typeId, alpha, drop));
}

function drawInfantryRigLocal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  dist: number,
  time: number,
  typeId: string,
  alpha = 1,
  drop = 0,
) {
  const phase = dist * 0.24;
  const stride = Math.sin(phase);
  const swing = Math.cos(phase);
  const sprinter = typeId === "shock_sprinter";
  const medic = typeId === "field_medic";
  const ghillie = typeId === "ghillie_stealth_scout";
  const riot = typeId === "riot_shield_trooper";
  const airborne = typeId === "airborne_commando";
  const body = ghillie ? "#4E6840" : sprinter ? "#7A5A3C" : medic ? "#E7E1D4" : "#6A824C";
  const pants = ghillie ? "#2C3A28" : CHAR;

  ctx.save();
  ctx.globalAlpha = alpha;
  shadow(ctx, x, y + 10, riot ? 16 : 13, 5);
  if (Math.abs(stride) > 0.82 && drop <= 0) {
    const back = stride > 0 ? -1 : 1;
    puff(ctx, x - Math.cos(angle) * 8 + Math.sin(angle) * back * 4, y - Math.sin(angle) * 8 - Math.cos(angle) * back * 4, 3.4, "#D8C49A", 0.45);
  }
  ctx.translate(x, y - drop * 18);
  ctx.rotate(angle);
  ink(ctx);

  if (airborne && drop > 0.05) {
    ctx.fillStyle = "#E4EBD4";
    ctx.beginPath();
    ctx.ellipse(0, -28 - drop * 8, 18, 8, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, -26);
    ctx.lineTo(-3, -8);
    ctx.moveTo(12, -26);
    ctx.lineTo(3, -8);
    ctx.stroke();
  }

  const leg = (side: number, reach: number) => {
    ctx.save();
    ctx.translate(reach, side * 4);
    ctx.fillStyle = pants;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(reach * 0.15 + 3.5, side * 0.4, 3.4, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  leg(-1, stride * (sprinter ? 9 : 7));
  leg(1, -stride * (sprinter ? 9 : 7));

  if (ghillie) {
    ctx.fillStyle = "#35502C";
    for (const [gx, gy] of [
      [-8, -8],
      [-6, 8],
      [2, -10],
      [4, 9],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(gx, gy, 5, 3.2, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  box(ctx, -7, -7, 16, 14, 4, body);
  ctx.fillStyle = OLIVE_LT;
  ctx.fillRect(-4, -5, 5, 10);

  const arm = (side: number, reach: number) => {
    ctx.save();
    ctx.translate(2 + reach, side * 7);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  arm(-1, swing * 3);
  arm(1, -swing * 2);

  ctx.fillStyle = "#1B242C";
  ctx.fillRect(4, -1.8, riot ? 12 : 20, 3.4);
  ctx.strokeRect(4, -1.8, riot ? 12 : 20, 3.4);
  ctx.fillStyle = SAND;
  ctx.fillRect(6, -3.2, 4, 2);

  blob(ctx, 1, -1, 5.2, 5.2, medic ? "#E7E1D4" : SAND);
  ctx.fillStyle = ghillie ? "#2F4428" : sprinter ? CRIMSON : OLIVE_DK;
  ctx.beginPath();
  ctx.ellipse(0.5, -2.2, 5.4, 3.4, 0, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  if (medic) {
    box(ctx, -12, -5, 8, 10, 2, "#F4F1EA");
    ctx.fillStyle = CRIMSON;
    ctx.fillRect(-9.2, -3.2, 2.4, 6.4);
    ctx.fillRect(-11.2, -1.2, 6.4, 2.4);
  }
  if (riot) {
    box(ctx, 10, -11, 5, 22, 2, CHAR_LT);
    ctx.fillStyle = "rgba(180,210,230,0.35)";
    ctx.fillRect(11.2, -8, 2.4, 8);
  }
  if (sprinter) {
    ctx.fillStyle = CRIMSON;
    ctx.fillRect(-2, 5, 8, 2);
  }
  ctx.restore();
  void time;
}

function drawWheels(ctx: CanvasRenderingContext2D, spin: number, spots: Array<[number, number]>, radius: number) {
  for (const [wx, wy] of spots) {
    ctx.save();
    ctx.translate(wx, wy);
    blob(ctx, 0, 0, radius, radius * 0.72, INK);
    ctx.rotate(spin);
    ctx.strokeStyle = STEEL;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.55, 0);
    ctx.lineTo(radius * 0.55, 0);
    ctx.moveTo(0, -radius * 0.4);
    ctx.lineTo(0, radius * 0.4);
    ctx.stroke();
    ctx.restore();
    ink(ctx);
  }
}

function drawTreads(ctx: CanvasRenderingContext2D, dist: number, length: number, half: number) {
  const scroll = (dist * 0.55) % 7;
  for (const side of [-1, 1]) {
    box(ctx, -length / 2, side * half - 4, length, 8, 2, "#1C242C");
    ctx.fillStyle = CHAR_LT;
    for (let x = -length / 2 + 2 - scroll; x < length / 2 - 2; x += 7) {
      ctx.fillRect(x, side * half - 3, 3.2, 6);
    }
  }
}

function drawVehicleRig(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim) {
  withScale(ctx, e.x, e.y, VEHICLE_SCALE, () => drawVehicleRigLocal(ctx, e, sim));
}

function drawVehicleRigLocal(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim) {
  const tracked = TRACKED.has(e.typeId);
  const boss = e.typeId === "leviathan_mobile_command_landship";
  const len = boss ? 78 : tracked ? 46 : e.typeId === "rocket_buggy" ? 36 : 40;
  const wide = boss ? 28 : tracked ? 20 : 16;
  const bounce = Math.sin(sim.time * 16 + e.id) * 0.8;
  const hull = e.typeId === "reactive_armor_tank" ? "#5C5340" : e.typeId === "technical_gun_truck" ? "#6A5438" : OLIVE;
  const target = nearestEnemy(sim, e.x, e.y);
  const turretWorld = target ? Math.atan2(target.y - e.y, target.x - e.x) : e.angle + Math.sin(sim.time * 0.7 + e.id) * 0.5;
  const backX = -Math.cos(e.angle);
  const backY = -Math.sin(e.angle);

  for (let i = 0; i < 4; i++) {
    const age = (e.dist * 0.04 + i * 0.22) % 1;
    puff(ctx, e.x + backX * (16 + i * 8), e.y + backY * (16 + i * 8), 3 + i, "#3A3328", 0.18 * (1 - age));
  }
  puff(ctx, e.x + backX * 18, e.y + backY * 18, 4 + Math.sin(sim.time * 8 + e.id), "#2A3036", 0.28);

  ctx.save();
  ctx.translate(e.x, e.y + bounce);
  ctx.rotate(e.angle);
  ink(ctx);
  shadow(ctx, 0, 8, len * 0.42, wide * 0.28);

  if (tracked) drawTreads(ctx, e.dist, len * 0.86, wide * 0.42);
  else {
    const spin = e.dist * 0.28;
    drawWheels(
      ctx,
      spin,
      [
        [-len * 0.28, -wide * 0.48],
        [len * 0.26, -wide * 0.48],
        [-len * 0.28, wide * 0.48],
        [len * 0.26, wide * 0.48],
      ],
      e.typeId === "rocket_buggy" ? 5.2 : 4.6,
    );
  }

  box(ctx, -len * 0.42, -wide * 0.38, len * 0.84, wide * 0.76, 4, hull);
  ctx.fillStyle = OLIVE_LT;
  ctx.fillRect(-len * 0.2, -wide * 0.22, len * 0.28, wide * 0.18);
  ctx.fillStyle = "#F4E2A0";
  ctx.beginPath();
  ctx.arc(len * 0.38, -wide * 0.18, 2.1, 0, Math.PI * 2);
  ctx.arc(len * 0.38, wide * 0.18, 2.1, 0, Math.PI * 2);
  ctx.fill();

  if (e.typeId === "technical_gun_truck") {
    box(ctx, -len * 0.34, -wide * 0.28, len * 0.28, wide * 0.56, 2, CHAR);
  }
  if (e.typeId === "rocket_buggy") {
    ctx.fillStyle = CRIMSON;
    ctx.fillRect(-4, -wide * 0.2, 10, 3);
    ctx.fillRect(-4, wide * 0.08, 10, 3);
  }
  if (e.typeId === "reactive_armor_tank") {
    ctx.fillStyle = SAND;
    for (let i = 0; i < 4; i++) ctx.fillRect(-12 + i * 7, -wide * 0.42, 5, 3);
  }

  ctx.save();
  ctx.rotate(turretWorld - e.angle);
  blob(ctx, 0, 0, boss ? 12 : 8, boss ? 10 : 7, CHAR);
  ctx.fillStyle = STEEL;
  ctx.fillRect(4, -2, boss ? 28 : tracked ? 20 : 14, 4);
  ctx.strokeRect(4, -2, boss ? 28 : tracked ? 20 : 14, 4);
  if (e.typeId === "technical_gun_truck" || boss) {
    blob(ctx, -2, -6, 3.2, 3.2, SAND);
  }
  ctx.restore();
  ctx.restore();
}

function drawWalkerRig(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim) {
  withScale(ctx, e.x, e.y, VEHICLE_SCALE, () => drawWalkerRigLocal(ctx, e, sim));
}

function drawWalkerRigLocal(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim) {
  const phase = e.dist * 0.16;
  const stride = Math.sin(phase);
  const shimmer = 0.35 + Math.sin(sim.time * 6 + e.id) * 0.2;
  shadow(ctx, e.x, e.y + 14, 22, 8);
  ctx.save();
  ctx.strokeStyle = `rgba(110, 203, 255, ${shimmer})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(e.x, e.y, 28 + Math.sin(sim.time * 4) * 2, 22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ink(ctx);
  const leg = (side: number, reach: number) => {
    ctx.save();
    ctx.translate(reach, side * 12);
    box(ctx, -4, -4, 16, 8, 2, CHAR_LT);
    blob(ctx, 12, 0, 4, 3, INK);
    ctx.restore();
  };
  leg(-1, stride * 10);
  leg(1, -stride * 10);
  box(ctx, -16, -14, 34, 28, 5, OLIVE);
  ctx.fillStyle = OLIVE_LT;
  ctx.fillRect(-8, -8, 12, 6);
  blob(ctx, 4, 0, 8, 7, CHAR);
  ctx.fillStyle = STEEL;
  ctx.fillRect(8, -2.2, 18, 4.4);
  ctx.strokeRect(8, -2.2, 18, 4.4);
  ctx.restore();
}

function drawAirRig(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim) {
  withScale(ctx, e.x, e.y, AIR_SCALE, () => drawAirRigLocal(ctx, e, sim));
}

function drawAirRigLocal(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim) {
  const prev = lastAirAngle.get(e.id) ?? e.angle;
  let delta = e.angle - prev;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  lastAirAngle.set(e.id, e.angle);
  const bank = Math.max(-0.35, Math.min(0.35, delta * 8));
  const hover = Math.sin(sim.time * 3.2 + e.id) * 2.4;
  const bomber = e.typeId === "phantom_stealth_bomber";
  const heavy = e.typeId === "m1_titan_heavy_dropship" || e.typeId === "valkyrie_gunship_fortress";
  const scale = heavy ? 1.45 : bomber ? 1.2 : 1;
  const backX = -Math.cos(e.angle);
  const backY = -Math.sin(e.angle);

  shadow(ctx, e.x + 8, e.y + 22, 18 * scale, 7 * scale, 0.22);
  for (let i = 0; i < 4; i++) {
    const age = (sim.time * 1.4 + i * 0.2 + e.id * 0.1) % 1;
    puff(ctx, e.x + backX * (18 + age * 26) * scale, e.y + backY * (18 + age * 26) * scale, 2 + age * 3, bomber ? "#D7E6F2" : "#C5CED6", (1 - age) * 0.32);
  }

  ctx.save();
  ctx.translate(e.x, e.y - 8 + hover);
  ctx.rotate(e.angle);
  ctx.transform(1, 0, bank, 1, 0, 0);
  ink(ctx);

  if (!bomber) {
    const spin = sim.time * 28 + e.id;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "#1A2420";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(2, 0, 24 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = "#243028";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(22 * scale, 0);
      ctx.stroke();
    }
    ctx.restore();
    ink(ctx);
  }

  if (bomber) {
    ctx.fillStyle = "#3A4450";
    ctx.beginPath();
    ctx.moveTo(22 * scale, 0);
    ctx.lineTo(-16 * scale, -9 * scale);
    ctx.lineTo(-10 * scale, 0);
    ctx.lineTo(-16 * scale, 9 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = heavy ? "#3E4A3A" : "#3F5234";
    ctx.beginPath();
    ctx.ellipse(2, 0, 16 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1C2830";
    ctx.beginPath();
    ctx.ellipse(10 * scale, 0, 6 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2C3A30";
    ctx.fillRect(-22 * scale, -1.6, 14 * scale, 3.2);
    ctx.strokeRect(-22 * scale, -1.6, 14 * scale, 3.2);
    ctx.fillStyle = "#4A4030";
    ctx.fillRect(-2, -9 * scale, 8 * scale, 3);
    ctx.fillRect(-2, 6 * scale, 8 * scale, 3);
    ctx.strokeRect(-2, -9 * scale, 8 * scale, 3);
    ctx.strokeRect(-2, 6 * scale, 8 * scale, 3);
  }

  if (!bomber) {
    ctx.save();
    ctx.translate(-16 * scale, 0);
    ctx.rotate(sim.time * 36);
    ctx.strokeStyle = STEEL;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 6);
    ctx.stroke();
    ctx.restore();
  }

  const blink = Math.sin(sim.time * 8 + e.id) > 0;
  ctx.fillStyle = blink ? CRIMSON : "#5A2024";
  ctx.beginPath();
  ctx.arc(-2, -8 * scale, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = blink ? "#7CFF9A" : "#1E4A2A";
  ctx.beginPath();
  ctx.arc(-2, 8 * scale, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawEnemyRig(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (INFANTRY.has(e.typeId)) {
    const drop = e.typeId === "airborne_commando" ? Math.max(0, 1 - (sim.time - e.spawnedAt) / 1.5) : 0;
    drawInfantryRig(ctx, e.x, e.y, e.angle, e.dist, sim.time, e.typeId, 1, drop);
  } else if (e.typeId === "shielded_siege_walker") {
    drawWalkerRig(ctx, e, sim);
  } else if (AIR.has(e.typeId) || e.domain === "air") {
    drawAirRig(ctx, e, sim);
  } else if (WHEELED.has(e.typeId) || TRACKED.has(e.typeId) || e.radius >= 13) {
    drawVehicleRig(ctx, e, sim);
  } else {
    drawInfantryRig(ctx, e.x, e.y, e.angle, e.dist, sim.time, e.typeId, 1, 0);
  }
  ctx.restore();
}

function recoilAmount(t: PlacedTower): number {
  return Math.max(0, t.recoil ?? 0) * 5;
}

function sandbagRing(ctx: CanvasRenderingContext2D, x: number, y: number) {
  shadow(ctx, x, y + 12, 26, 10);
  ink(ctx);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    blob(ctx, x + Math.cos(a) * 18, y + Math.sin(a) * 10 + 4, 7, 4.2, i % 2 ? SAND : "#B7A274");
  }
}

function drawCrew(ctx: CanvasRenderingContext2D, kick: number, color: string) {
  blob(ctx, -kick, 0, 6, 5, color);
  ctx.fillStyle = STEEL;
  ctx.fillRect(4 - kick, -1.6, 16, 3.2);
  ctx.strokeRect(4 - kick, -1.6, 16, 3.2);
  blob(ctx, -2 - kick, -1, 3.4, 3.4, SAND);
}

function muzzle(ctx: CanvasRenderingContext2D, t: PlacedTower, reach: number) {
  if (!(t.cooldown > 0.02 && t.cooldown < 0.12)) return;
  const mx = t.x + Math.cos(t.angle) * reach;
  const my = t.y + Math.sin(t.angle) * reach;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(t.angle);
  const tier = Math.max(t.pathA, t.pathB);
  const reachFlash = tier >= 4 ? 26 : tier >= 3 ? 20 : 16;
  ctx.fillStyle = tier >= 3 ? "rgba(255,214,90,0.98)" : "rgba(242,183,5,0.95)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(reachFlash - 4, tier >= 3 ? -7 : -5);
  ctx.lineTo(reachFlash, 0);
  ctx.lineTo(reachFlash - 4, tier >= 3 ? 7 : 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawTowerRig(ctx: CanvasRenderingContext2D, t: PlacedTower, sim: MatchSim) {
  withScale(ctx, t.x, t.y, TOWER_SCALE, () => {
    drawTowerRigLocal(ctx, t, sim);
    if (!t.isHero && t.typeId !== "attack_helicopter") drawTierKit(ctx, t);
  });
}

function drawTierKit(ctx: CanvasRenderingContext2D, t: PlacedTower) {
  const tier = Math.max(t.pathA, t.pathB);
  if (tier <= 0) return;
  ctx.save();
  if (tier >= 1) {
    ctx.strokeStyle = t.pathA >= t.pathB ? "#C4A46A" : "#8A3030";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 10, 22 + tier * 2, 10 + tier, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (tier >= 2) {
    ctx.fillStyle = "#B7A274";
    ctx.fillRect(t.x - 16, t.y + 12, 8, 4);
    ctx.fillRect(t.x + 8, t.y + 12, 8, 4);
  }
  if (tier >= 3) {
    ctx.strokeStyle = "#F2B705";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(t.x + 10, t.y - 12, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (tier >= 4) {
    ctx.strokeStyle = "#7DD3FC";
    ctx.beginPath();
    ctx.moveTo(t.x + 10, t.y - 12);
    ctx.lineTo(t.x + 18, t.y - 18);
    ctx.stroke();
  }
  for (let i = 0; i < tier; i++) {
    ctx.fillStyle = i < t.pathA ? "#F2B705" : "#EF4444";
    ctx.fillRect(t.x - 10 + i * 5, t.y - 22, 3.5, 3.5);
  }
  ctx.restore();
}

function octagon(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 8 + (i * Math.PI) / 4;
    const px = x + Math.cos(a) * rx;
    const py = y + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHelipad(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  shadow(ctx, x, y + 16, 28, 11, 0.34);
  ink(ctx, 2);
  ctx.fillStyle = "#3a3f44";
  octagon(ctx, x, y + 6, 30, 17);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#4a5158";
  octagon(ctx, x, y + 5, 26, 14);
  ctx.fill();
  ctx.strokeStyle = "#6d6250";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = "rgba(28,32,36,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 2);
  ctx.lineTo(x - 8, y + 10);
  ctx.moveTo(x + 10, y + 1);
  ctx.lineTo(x + 18, y + 8);
  ctx.stroke();
  ctx.strokeStyle = "#f2b705";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y + 5, 11, 7.2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f2b705";
  ctx.font = "800 11px Barlow Condensed, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("H", x, y + 5.4);
  const corners: Array<[number, number]> = [
    [-20, -2],
    [20, -2],
    [-16, 14],
    [16, 14],
  ];
  corners.forEach(([dx, dy], i) => {
    const glow = 0.45 + Math.sin(time * 4 + i) * 0.35;
    ctx.fillStyle = `rgba(242,183,5,${glow})`;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 1.7, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawAttackHelicopter(ctx: CanvasRenderingContext2D, t: PlacedTower, time: number) {
  const tier = Math.max(t.pathA, t.pathB);
  drawHelipad(ctx, t.x, t.y, time);

  const hover = Math.sin(time * 3.1 + t.id) * 1.8;
  const ox = Math.cos(time * 0.9 + t.id) * 6;
  const oy = Math.sin(time * 0.9 + t.id) * 3 - 28 + hover;
  const hx = t.x + ox;
  const hy = t.y + oy;
  const altitude = 28 - hover;
  shadow(ctx, hx + 12, t.y + 18, 24, 7.5, 0.3);

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(t.angle);
  ctx.scale(1.72, 1.72);
  ink(ctx, 1.15);

  ctx.fillStyle = "#3d4a38";
  ctx.beginPath();
  ctx.moveTo(-8, -1.6);
  ctx.lineTo(-28, -1.1);
  ctx.lineTo(-30, 0);
  ctx.lineTo(-28, 1.1);
  ctx.lineTo(-8, 1.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#2c353e";
  ctx.fillRect(-27, -5.5, 2.2, 11);
  ctx.strokeRect(-27, -5.5, 2.2, 11);
  ctx.fillStyle = "#4a5662";
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.lineTo(-30, -3.2);
  ctx.lineTo(-22, -1.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tailSpin = time * 34;
  ctx.save();
  ctx.translate(-29.2, 0);
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "#d5dde4";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.4, 5.2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.rotate(tailSpin);
  ctx.strokeStyle = "#1c2420";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -4.6);
  ctx.lineTo(0, 4.6);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = tier >= 3 ? "#4a5a3c" : "#5d7348";
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.quadraticCurveTo(14, -5.2, 4, -5.6);
  ctx.lineTo(-8, -4.4);
  ctx.quadraticCurveTo(-12, -2.2, -10, 0);
  ctx.quadraticCurveTo(-12, 2.4, -8, 4.6);
  ctx.lineTo(5, 5.4);
  ctx.quadraticCurveTo(14, 4.6, 16, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#2c353e";
  ctx.beginPath();
  ctx.moveTo(8, -4.2);
  ctx.lineTo(15.2, -1.4);
  ctx.lineTo(15.2, 1.6);
  ctx.lineTo(8, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#1a3038";
  ctx.beginPath();
  ctx.ellipse(7.2, -0.4, 5.4, 3.1, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(186, 226, 255, 0.85)";
  ctx.beginPath();
  ctx.ellipse(8.4, -1.5, 2.2, 0.8, -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#243028";
  ctx.beginPath();
  ctx.arc(14.6, 1.6, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#9aa6b2";
  ctx.fillRect(15.4, 2.4, 7.5, 1.3);
  ctx.strokeRect(15.4, 2.4, 7.5, 1.3);

  const wing = (side: number) => {
    ctx.save();
    ctx.scale(1, side);
    ctx.fillStyle = tier >= 3 ? "#2f3a2c" : "#3e4c36";
    ctx.beginPath();
    ctx.moveTo(-1, 4.2);
    ctx.lineTo(6, 5);
    ctx.lineTo(4, 13.5);
    ctx.lineTo(-3, 12.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const pods = tier >= 3 ? 2 : tier >= 2 ? 1 : 1;
    for (let p = 0; p < pods; p++) {
      const py = 8.2 + p * 3.2;
      ctx.fillStyle = "#2c353e";
      ctx.fillRect(-1.5, py, 8.5, 2.3);
      ctx.strokeRect(-1.5, py, 8.5, 2.3);
      ctx.fillStyle = "#c4a46a";
      ctx.fillRect(6.4, py + 0.3, 2.2, 1.6);
    }
    if (tier < 2) {
      ctx.fillStyle = "#6b7280";
      ctx.fillRect(1, 9.2, 5, 1.2);
    }
    ctx.restore();
  };
  wing(1);
  wing(-1);

  if (tier >= 3) {
    ctx.fillStyle = "#1f2830";
    ctx.fillRect(-4, -5.8, 10, 1.6);
    ctx.fillRect(-2, 4.4, 9, 1.5);
  }

  ctx.fillStyle = "#2a3330";
  ctx.fillRect(-1.2, -7.2, 2.4, 3.2);
  if (tier >= 4) {
    ctx.fillStyle = "#f2b705";
    ctx.beginPath();
    ctx.arc(0, -8.4, 2.6, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 214, 120, 0.7)";
    ctx.beginPath();
    ctx.arc(-0.6, -8.8, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = "#d7e0e6";
  ctx.beginPath();
  ctx.ellipse(0, -6.4, 20, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(0, -6.6);
  ctx.rotate(time * 26);
  ctx.strokeStyle = "#243028";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(2.2, 0);
    ctx.lineTo(19, 0);
    ctx.stroke();
  }
  ctx.fillStyle = "#4a5662";
  ctx.beginPath();
  ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (t.cooldown > 0.02 && t.cooldown < 0.12) {
    ctx.fillStyle = "rgba(255, 214, 90, 0.95)";
    ctx.beginPath();
    ctx.moveTo(23, 3);
    ctx.lineTo(30, 1.4);
    ctx.lineTo(30, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 170, 60, 0.9)";
    ctx.beginPath();
    ctx.moveTo(9, 10.5);
    ctx.lineTo(16, 9.2);
    ctx.lineTo(16, 11.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, -10.5);
    ctx.lineTo(16, -11.8);
    ctx.lineTo(16, -9.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTowerRigLocal(ctx: CanvasRenderingContext2D, t: PlacedTower, sim: MatchSim) {
  const kick = recoilAmount(t);
  const time = sim.time;
  ctx.save();
  ink(ctx);

  if (t.isHero) {
    const pulse = 0.45 + Math.sin(time * 4) * 0.25;
    ctx.strokeStyle = `rgba(242,183,5,${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 8, 30, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(242,183,5,${pulse * 0.45})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 8, 36, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    shadow(ctx, t.x, t.y + 12, 16, 6);
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ink(ctx);
    const hero = t.heroId ?? "";
    const coat = hero === "col_ghost_mercer" ? "#3A4450" : hero === "capt_marcus_voltaic_cole" ? "#3D5A78" : hero === "gen_quartermaster_brooks" ? "#6A5438" : OLIVE;
    box(ctx, -8, -8, 16, 16, 4, coat);
    ctx.fillStyle = BRASS;
    ctx.fillRect(-6, -2, 12, 3);
    blob(ctx, 1, -1, 5, 5, SAND);
    ctx.fillStyle = BRASS;
    ctx.beginPath();
    ctx.ellipse(0, -3, 5.5, 3, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = STEEL;
    ctx.fillRect(6 - kick, -1.5, hero === "col_ghost_mercer" ? 22 : 14, 3);
    ctx.strokeRect(6 - kick, -1.5, hero === "col_ghost_mercer" ? 22 : 14, 3);
    ctx.restore();
    muzzle(ctx, t, 26);
    ctx.restore();
    return;
  }

  if (t.typeId === "radar_command_post") {
    shadow(ctx, t.x, t.y + 12, 24, 9);
    box(ctx, t.x - 18, t.y - 12, 36, 26, 4, "#3D5A78");
    ctx.save();
    ctx.translate(t.x, t.y - 2);
    ctx.rotate(time * 1.6);
    ink(ctx);
    ctx.fillStyle = STEEL;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "rgba(90, 220, 140, 0.8)";
    ctx.lineWidth = 2;
    const sweep = (time * 1.6) % (Math.PI * 2);
    ctx.beginPath();
    ctx.arc(t.x, t.y, 28 + (time * 18) % 36, sweep, sweep + 0.8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t.typeId === "supply_depot") {
    shadow(ctx, t.x, t.y + 12, 24, 9);
    box(ctx, t.x - 20, t.y - 12, 40, 26, 3, "#6A5438");
    box(ctx, t.x - 8, t.y - 6, 16, 12, 2, SAND);
    const beacon = 0.4 + Math.sin(time * 5) * 0.4;
    ctx.fillStyle = `rgba(242,183,5,${beacon})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y - 16, 4, 0, Math.PI * 2);
    ctx.fill();
    const drop = (time * 0.7) % 1;
    box(ctx, t.x + 16, t.y - 20 + drop * 18, 10, 8, 1, BRASS);
    ctx.restore();
    return;
  }

  if (t.typeId === "attack_helicopter") {
    drawAttackHelicopter(ctx, t, time);
    ctx.restore();
    return;
  }

  if (t.typeId === "airstrike_hangar") {
    const spirit = t.pathB >= 4;
    shadow(ctx, t.x, t.y + 12, 28, 10);
    box(ctx, t.x - 24, t.y - 14, 48, 30, 3, spirit ? "#1c2228" : CHAR);
    ctx.fillStyle = spirit ? "#2a3138" : OLIVE;
    ctx.fillRect(t.x - 16, t.y - 6, 32, 16);
    if (spirit) {
      ctx.strokeStyle = "#6d7c88";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(t.x - 18, t.y - 12, 36, 22);
    }
    const blink = Math.sin(time * (spirit ? 9 : 6)) > 0;
    ctx.fillStyle = blink ? (spirit ? "#f4f7fb" : BRASS) : spirit ? "#3a4652" : "#6A5420";
    ctx.beginPath();
    ctx.arc(t.x - 16, t.y - 10, 2.4, 0, Math.PI * 2);
    ctx.arc(t.x + 16, t.y - 10, 2.4, 0, Math.PI * 2);
    if (spirit) {
      ctx.arc(t.x - 8, t.y + 12, 1.8, 0, Math.PI * 2);
      ctx.arc(t.x + 8, t.y + 12, 1.8, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ctx.fillStyle = STEEL;
    ctx.fillRect(8 - kick, -2, 16, 4);
    ctx.restore();
    muzzle(ctx, t, 30);
    ctx.restore();
    return;
  }

  if (t.typeId === "naval_gunboat") {
    shadow(ctx, t.x, t.y + 10, 26, 8, 0.25);
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle * 0.15);
    ink(ctx);
    ctx.fillStyle = "#3E5568";
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(-18, -10);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-18, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ink(ctx);
    blob(ctx, -kick * 0.3, 0, 8, 7, CHAR);
    ctx.fillStyle = STEEL;
    ctx.fillRect(4 - kick, -2, 20, 4);
    ctx.strokeRect(4 - kick, -2, 20, 4);
    ctx.restore();
    muzzle(ctx, t, 30);
    ctx.restore();
    return;
  }

  const nest = t.typeId === "rifle_squad" || t.typeId === "sniper_nest" || t.typeId === "bazooka_team" || t.typeId === "javelin_atgm_team" || t.typeId === "combat_engineer" || t.typeId === "drone_operator_squad" || t.typeId === "ranger_barracks" || t.typeId === "heavy_mg_nest";
  if (nest) sandbagRing(ctx, t.x, t.y);
  else {
    shadow(ctx, t.x, t.y + 12, 24, 9);
    ink(ctx);
    ctx.fillStyle = "#5A5344";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = t.x + Math.cos(a) * 20;
      const py = t.y + Math.sin(a) * 14 + 2;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (t.typeId === "sniper_nest" || t.typeId === "ranger_barracks") {
    box(ctx, t.x - 10, t.y - 16, 20, 22, 2, "#6A5438");
  }
  if (t.typeId === "flamethrower_bunker" || t.typeId === "mortar_battery") {
    box(ctx, t.x - 14, t.y - 8, 28, 18, 3, OLIVE_DK);
  }

  ctx.save();
  ctx.translate(t.x, t.y - (t.typeId === "sniper_nest" ? 8 : 0));
  ctx.rotate(t.angle);
  ink(ctx);

  if (t.typeId === "mortar_battery") {
    blob(ctx, -kick * 0.4, 0, 8, 8, CHAR);
    ctx.fillStyle = SAND;
    ctx.fillRect(2 - kick, -3, 14, 6);
    ctx.strokeRect(2 - kick, -3, 14, 6);
  } else if (t.typeId === "flak_cannon" || t.typeId === "railgun_emplacement" || t.typeId === "cryo_emp_tower") {
    blob(ctx, 0, 0, 9, 8, t.typeId === "cryo_emp_tower" ? "#3D5A78" : CHAR);
    ctx.fillStyle = t.typeId === "cryo_emp_tower" ? "#9AD0FF" : STEEL;
    const barrels = t.typeId === "flak_cannon" ? [-3, 3] : [0];
    for (const by of barrels) {
      ctx.fillRect(4 - kick, by - 1.6, t.typeId === "railgun_emplacement" ? 26 : 18, 3.2);
      ctx.strokeRect(4 - kick, by - 1.6, t.typeId === "railgun_emplacement" ? 26 : 18, 3.2);
    }
  } else if (t.typeId === "flamethrower_bunker") {
    blob(ctx, 0, 0, 8, 7, OLIVE_DK);
    ctx.fillStyle = "#C45A28";
    ctx.fillRect(4 - kick, -2.4, 16, 4.8);
    if (t.cooldown > 0.02 && t.cooldown < 0.14) {
      ctx.fillStyle = "rgba(242,120,40,0.85)";
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(34, -7);
      ctx.lineTo(38, 0);
      ctx.lineTo(34, 7);
      ctx.closePath();
      ctx.fill();
    }
  } else if (t.typeId === "heavy_mg_nest") {
    drawCrew(ctx, kick, OLIVE);
    ctx.fillStyle = STEEL;
    ctx.fillRect(8 - kick, -3.4, 16, 2.2);
    ctx.fillRect(8 - kick, 1.2, 16, 2.2);
  } else if (t.typeId === "drone_operator_squad") {
    drawCrew(ctx, kick, "#3D5A78");
    const dx = 16 + Math.cos(time * 4) * 4;
    const dy = Math.sin(time * 4) * 5;
    blob(ctx, dx, dy, 4, 3, CHAR_LT);
  } else if (t.typeId === "bazooka_team" || t.typeId === "javelin_atgm_team") {
    drawCrew(ctx, kick, OLIVE);
    ctx.fillStyle = t.typeId === "javelin_atgm_team" ? "#6A7A48" : SAND;
    ctx.fillRect(2 - kick, -3, 18, 6);
    ctx.strokeRect(2 - kick, -3, 18, 6);
  } else {
    const coat = t.typeId === "combat_engineer" ? "#6A5438" : t.typeId === "sniper_nest" ? "#3F5334" : OLIVE;
    drawCrew(ctx, kick, coat);
    if (t.typeId === "sniper_nest") {
      ctx.fillStyle = STEEL;
      ctx.fillRect(6 - kick, -1.2, 22, 2.4);
    }
  }
  ctx.restore();

  if (t.typeId === "cryo_emp_tower" && t.cooldown > 0.02 && t.cooldown < 0.14) {
    ctx.strokeStyle = "rgba(140,210,255,0.9)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + Math.cos(t.angle) * 28, t.y + Math.sin(t.angle) * 28);
    ctx.stroke();
  } else {
    muzzle(ctx, t, t.typeId === "sniper_nest" || t.typeId === "railgun_emplacement" ? 36 : 28);
  }

  if (t.typeId === "heavy_mg_nest" && t.cooldown > 0.02 && t.cooldown < 0.1) {
    ctx.fillStyle = BRASS;
    ctx.beginPath();
    ctx.ellipse(t.x + Math.cos(t.angle + 1.2) * 10, t.y + Math.sin(t.angle + 1.2) * 10, 2, 1.2, t.angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
