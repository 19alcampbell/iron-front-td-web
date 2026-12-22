import { readShake } from "./audio";
import { bossSprite, getArt, heroUnitSprite, PAINTED_ANCHOR, paintedMapPath, paintedSprite, towerTierKey } from "./assets";
import { difficultyById, MAP_H, MAP_W, TILE } from "./catalog";
import { BOOT_PATH, HIGH_GROUNDS, WATER_ZONES, lanePolylines, onHighGround, pointOnPath, pathAngle, tilesToPx, buildPath } from "./map";
import { drawEnemyRig, drawInfantryRig, drawTowerRig } from "./rigs";
import type { MatchSim } from "./sim";
import type { Enemy, PlacedTower, TraitId } from "./types";

const BRASS = "#F2B705";
const CRIMSON = "#D9383A";

const BADGE: Record<TraitId, string> = {
  stealth: "UI.atlas/badge_stealth.png",
  air: "UI.atlas/badge_air.png",
  heavy_armor: "UI.atlas/badge_heavy_armor.png",
  light_armor: "UI.atlas/badge_light_armor.png",
  era_armor: "UI.atlas/badge_era_armor.png",
  field_repair: "UI.atlas/badge_field_repair.png",
  energy_shield: "UI.atlas/badge_energy_shield.png",
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface ViewXform {
  scale: number;
  ox: number;
  oy: number;
  rotated: boolean;
}

export function viewXform(cssW: number, cssH: number): ViewXform {
  const rotated = cssH > cssW * 1.05;
  if (!rotated) {
    const scale = Math.min(cssW / MAP_W, cssH / MAP_H);
    return { scale, ox: (cssW - MAP_W * scale) / 2, oy: (cssH - MAP_H * scale) / 2, rotated: false };
  }
  const scale = Math.min(cssW / MAP_H, cssH / MAP_W);
  return { scale, ox: (cssW - MAP_H * scale) / 2, oy: (cssH - MAP_W * scale) / 2, rotated: true };
}

function drawImageCentered(
  ctx: CanvasRenderingContext2D,
  path: string,
  x: number,
  y: number,
  size: number,
  angle = 0,
  alpha = 1,
): boolean {
  const img = getArt(path);
  if (!img) return false;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
  return true;
}

function facesLeft(angle: number, rotated: boolean): boolean {
  // Portrait rotates the map -90°, so screen-left follows world -Y instead of world -X.
  return rotated ? Math.sin(angle) < 0 : Math.cos(angle) < 0;
}

function drawPaintedUnit(
  ctx: CanvasRenderingContext2D,
  path: string,
  x: number,
  y: number,
  size: number,
  angle: number,
  rotated: boolean,
  alpha = 1,
  recoil = 0,
  bob = 0,
  tilt = 0,
  flash = 0,
): boolean {
  const img = getArt(path);
  if (!img) return false;
  const flip = facesLeft(angle, rotated);
  const kickX = recoil ? Math.cos(angle) * -recoil : 0;
  const kickY = recoil ? Math.sin(angle) * -recoil : 0;
  ctx.save();
  ctx.translate(x + kickX, y + kickY);
  // Keep 3/4 painted art screen-upright. Never apply the unit facing angle.
  if (rotated) ctx.rotate(Math.PI / 2);
  if (bob) ctx.translate(0, -bob);
  if (tilt) ctx.rotate(tilt);
  if (flip) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const dx = -size * PAINTED_ANCHOR.x;
  const dy = -size * PAINTED_ANCHOR.y;
  ctx.drawImage(img, dx, dy, size, size);
  if (flash > 0) {
    ctx.globalAlpha = Math.min(0.9, 0.35 + flash * 0.55);
    ctx.filter = "brightness(2.3) saturate(0.4)";
    ctx.drawImage(img, dx, dy, size, size);
    ctx.filter = "none";
  }
  ctx.restore();
  return true;
}

function paintedTowerSize(typeId: string): number {
  if (
    typeId === "radar_command_post" ||
    typeId === "mortar_battery" ||
    typeId === "airstrike_hangar" ||
    typeId === "naval_gunboat" ||
    typeId === "railgun_emplacement" ||
    typeId === "supply_depot" ||
    typeId === "ranger_barracks" ||
    typeId === "heavy_mg_nest"
  ) {
    return 120;
  }
  if (
    typeId === "sniper_nest" ||
    typeId === "flak_cannon" ||
    typeId === "flamethrower_bunker" ||
    typeId === "cryo_emp_tower" ||
    typeId === "attack_helicopter" ||
    typeId === "drone_operator_squad" ||
    typeId === "javelin_atgm_team"
  ) {
    return 114;
  }
  return 108;
}

function paintedEnemySize(e: Enemy): number {
  if (e.typeId === "leviathan_mobile_command_landship") return 158;
  if (e.typeId === "m1_titan_heavy_dropship" || e.typeId === "valkyrie_gunship_fortress") return 142;
  if (e.typeId === "phantom_stealth_bomber") return 128;
  if (e.typeId === "shielded_siege_walker") return 108;
  if (e.typeId === "main_battle_tank" || e.typeId === "reactive_armor_tank") return 96;
  if (e.typeId === "attack_chopper") return 90;
  if (e.typeId === "armored_apc") return 82;
  if (e.typeId === "recon_humvee" || e.typeId === "rocket_buggy" || e.typeId === "technical_gun_truck") return 78;
  if (e.typeId === "riot_shield_trooper") return 64;
  return 58;
}

function contactShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, air = false) {
  ctx.fillStyle = air ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(x, y + (air ? 20 : 16), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFortPad(ctx: CanvasRenderingContext2D, t: PlacedTower) {
  ctx.save();
  ctx.fillStyle = t.onHighGround ? "#6b5a3a" : "#5a5344";
  ctx.beginPath();
  ctx.ellipse(t.x, t.y + 10, 28, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,26,33,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#8a7a55";
  for (const [dx, dy] of [
    [-18, 8],
    [18, 8],
    [-12, 16],
    [12, 16],
  ] as const) {
    roundRect(ctx, t.x + dx - 6, t.y + dy - 3, 12, 7, 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMilitaryTower(ctx: CanvasRenderingContext2D, t: PlacedTower, time: number) {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.strokeStyle = "#10161d";
  ctx.lineWidth = 2;
  const hull = t.typeId === "radar_command_post" ? "#3d5a78" : t.typeId === "flak_cannon" ? "#4d5d6b" : "#4a5c3a";
  ctx.fillStyle = hull;
  if (t.typeId === "sniper_nest") {
    roundRect(ctx, -12, -18, 24, 32, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2c3828";
    ctx.fillRect(-8, -14, 16, 8);
  } else if (t.typeId === "mortar_battery") {
    ctx.beginPath();
    ctx.arc(0, 2, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (t.typeId === "flak_cannon") {
    roundRect(ctx, -16, -12, 32, 24, 4);
    ctx.fill();
    ctx.stroke();
  } else if (t.typeId === "radar_command_post") {
    roundRect(ctx, -16, -12, 32, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#9ad0ff";
    ctx.beginPath();
    ctx.arc(0, 0, 10, time * 1.4, time * 1.4 + 1.8);
    ctx.stroke();
  } else if (t.typeId === "bazooka_team") {
    roundRect(ctx, -15, -11, 30, 22, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, -16, -12, 32, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d8c48a";
    ctx.fillRect(-10, -4, 6, 8);
    ctx.fillRect(4, -4, 6, 8);
  }
  ctx.rotate(t.typeId === "radar_command_post" ? time * 1.3 : t.angle);
  ctx.fillStyle = "#1b2420";
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.typeId === "bazooka_team" || t.typeId === "mortar_battery" ? "#c9a15a" : "#d7dde4";
  const barrel = t.typeId === "sniper_nest" ? 26 : t.typeId === "mortar_battery" ? 16 : 20;
  ctx.fillRect(2, -2.2, barrel, 4.4);
  ctx.restore();
}

function drawMilitaryEnemy(ctx: CanvasRenderingContext2D, e: Enemy) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.strokeStyle = "#10161d";
  ctx.lineWidth = 2;
  if (e.domain === "air" || e.isBoss) {
    ctx.fillStyle = e.isBoss ? "#6a7380" : "#7d8b99";
    ctx.beginPath();
    ctx.moveTo(e.isBoss ? 28 : 18, 0);
    ctx.lineTo(e.isBoss ? -22 : -14, -10);
    ctx.lineTo(e.isBoss ? -14 : -8, 0);
    ctx.lineTo(e.isBoss ? -22 : -14, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#c9d3dc";
    ctx.fillRect(-4, -2, 12, 4);
  } else if (e.radius >= 13) {
    ctx.fillStyle = "#4f5d3c";
    roundRect(ctx, -18, -11, 36, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2a3324";
    ctx.fillRect(-16, -14, 10, 5);
    ctx.fillRect(6, -14, 10, 5);
    ctx.fillRect(-16, 9, 10, 5);
    ctx.fillRect(6, 9, 10, 5);
    ctx.fillStyle = "#6d7a52";
    ctx.beginPath();
    ctx.arc(2, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d7dde4";
    ctx.fillRect(6, -2, 16, 4);
  } else {
    ctx.fillStyle = "#5c6b45";
    ctx.beginPath();
    ctx.arc(0, 1, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#c2b48a";
    ctx.beginPath();
    ctx.arc(1, -6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d7dde4";
    ctx.fillRect(4, -1, 12, 2.5);
  }
  ctx.restore();
}

export function renderMatch(ctx: CanvasRenderingContext2D, sim: MatchSim, cssW: number, cssH: number): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const shake = readShake();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (shake) ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
  ctx.fillStyle = "#1a2418";
  ctx.fillRect(0, 0, cssW, cssH);
  const view = viewXform(cssW, cssH);
  ctx.save();
  if (view.rotated) {
    ctx.translate(view.ox, view.oy + MAP_W * view.scale);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(view.scale, view.scale);
  } else {
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
  }
  drawTerrain(ctx, sim.config.mapId ?? "boot_camp_proving_grounds");
  drawScorches(ctx, sim);
  drawWeather(ctx, sim);
  drawA10(ctx, sim);
  drawPathTelegraph(ctx, sim, view.rotated);
  drawHighGround(ctx, sim, view.rotated);
  drawObstacles(ctx, sim, view.rotated);
  if (sim.crate) drawCrate(ctx, sim);
  for (const m of sim.mines) if (m.armed) drawMine(ctx, m.x, m.y);
  for (const f of sim.fireteams) drawFireteam(ctx, f.x, f.y, sim.time);
  const selected = sim.selected();
  if (selected) drawRange(ctx, sim, selected);
  for (const t of sim.towers) drawTower(ctx, t, sim, view.rotated);
  drawSynergyLinks(ctx, sim);
  for (const e of sim.enemies) drawEnemy(ctx, e, sim, view.rotated);
  for (const run of sim.bombRuns) drawSpiritBomber(ctx, run);
  for (const p of sim.projectiles) drawProjectile(ctx, p);
  drawFx(ctx, sim);
  if (sim.ghost && sim.placingType) drawGhost(ctx, sim, view.rotated);
  if (sim.targetingAbility) {
    ctx.fillStyle = "rgba(242,183,5,0.12)";
    ctx.fillRect(0, 0, MAP_W, MAP_H);
  }
  ctx.restore();
}

function drawScorches(ctx: CanvasRenderingContext2D, sim: MatchSim) {
  for (const s of sim.scorches) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife) * 0.38;
    ctx.fillStyle = "#1a120c";
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 16, 9, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSpiritBomber(
  ctx: CanvasRenderingContext2D,
  run: { x: number; y: number; angle: number },
) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(run.x + 18, run.y + 34, 46, 14, run.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(run.x, run.y - 26);
  ctx.rotate(run.angle);
  ctx.scale(1.85, 1.85);
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(8, -28);
  ctx.lineTo(-6, -22);
  ctx.lineTo(-2, -10);
  ctx.lineTo(-16, -8);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-16, 8);
  ctx.lineTo(-2, 10);
  ctx.lineTo(-6, 22);
  ctx.lineTo(8, 28);
  ctx.closePath();
  ctx.fillStyle = "#1a1e22";
  ctx.fill();
  ctx.strokeStyle = "#8b97a3";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = "#0b1014";
  ctx.beginPath();
  ctx.ellipse(16, 0, 6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(210,220,228,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, -2);
  ctx.lineTo(6, -20);
  ctx.stroke();
  ctx.restore();
}

function drawA10(ctx: CanvasRenderingContext2D, sim: MatchSim) {
  if (sim.time > sim.a10Until || sim.a10Started <= 0) return;
  const t = (sim.time - sim.a10Started) / 1.4;
  const dist = BOOT_PATH.total * Math.max(0, Math.min(1, t));
  const p = pointOnPath(BOOT_PATH, dist);
  const ang = pathAngle(BOOT_PATH, dist);
  ctx.save();
  ctx.translate(p.x, p.y - 28);
  ctx.rotate(ang);
  ctx.fillStyle = "#c5ced6";
  ctx.fillRect(-18, -4, 36, 8);
  ctx.fillStyle = "#8b97a3";
  ctx.fillRect(-6, -12, 10, 24);
  ctx.restore();
}

function drawWeather(ctx: CanvasRenderingContext2D, sim: MatchSim) {
  if (!sim.weatherLabel()) return;
  ctx.save();
  ctx.fillStyle = sim.config.mapId === "frozen_missile_silo" ? "rgba(210,230,255,0.16)" : "rgba(196,164,106,0.18)";
  for (let i = 0; i < 40; i++) {
    const x = ((sim.time * 80 + i * 97) % MAP_W);
    const y = ((i * 53 + sim.time * 40) % MAP_H);
    ctx.fillRect(x, y, 18, 2);
  }
  ctx.restore();
}

function drawTerrain(ctx: CanvasRenderingContext2D, mapId: string) {
  const paintedPath = paintedMapPath(mapId);
  const painted = paintedPath ? getArt(paintedPath) : null;
  if (painted) {
    ctx.drawImage(painted, 0, 0, MAP_W, MAP_H);
    return;
  }
  const bg = getArt("Maps.atlas/boot_camp_proving_grounds_bg.png");
  if (bg) {
    ctx.drawImage(bg, 0, 0, MAP_W, MAP_H);
    return;
  }
  ctx.fillStyle = "#3f5c38";
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  ctx.strokeStyle = "#c2a36b";
  ctx.lineWidth = 28;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(BOOT_PATH.points[0].x, BOOT_PATH.points[0].y);
  for (const p of BOOT_PATH.points) ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

let telegraphWave = -1;
let telegraphUntil = 0;
let telegraphFadeAt = 0;
let telegraphAir = false;

function telegraphAlpha(sim: MatchSim): number {
  const nextWave = sim.waveActive ? sim.wave : sim.wave + 1;
  const bossWaves = difficultyById[sim.config.difficulty]?.boss_waves ?? [];
  const prepBoss = !sim.waveActive && bossWaves.includes(nextWave);
  const prepAir = !sim.waveActive && nextWave === 22;
  if (sim.wave === 0 && !sim.waveActive) return 1;
  if (sim.waveActive && sim.wave === 1) {
    if (telegraphFadeAt === 0) telegraphFadeAt = sim.time;
    const fade = 1 - (sim.time - telegraphFadeAt) / 0.6;
    return Math.max(0, fade);
  }
  if (sim.wave >= 1) telegraphFadeAt = 0;
  if (!sim.waveActive && (prepBoss || prepAir || lanePolylines().length > 1) && telegraphWave !== nextWave) {
    telegraphWave = nextWave;
    telegraphUntil = sim.time + 2.5;
    telegraphAir = prepAir;
  }
  if (sim.time < telegraphUntil) return 1;
  return 0;
}

function drawPathTelegraph(ctx: CanvasRenderingContext2D, sim: MatchSim, rotated: boolean) {
  const alpha = telegraphAlpha(sim);
  if (alpha <= 0.02) return;
  const lanes = lanePolylines();
  const pulse = (sim.time % 0.9) / 0.9;
  const cyan = telegraphAir && !sim.waveActive && sim.wave + 1 === 22;
  for (const points of lanes) {
    const path = buildPath(points);
    const spawn = points[0];
    const exit = points[points.length - 1];
    const ring = 22 + Math.sin(sim.time * (Math.PI * 2) / 0.9) * 3;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#D9383A";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, ring, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#3A86F5";
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, ring, 0, Math.PI * 2);
    ctx.stroke();
    const spacing = 78;
    for (let d = 36; d < path.total - 28; d += spacing) {
      const p = pointOnPath(path, d);
      const ang = pathAngle(path, d);
      const travel = ((d / path.total) - pulse + 1) % 1;
      const a = 0.4 + 0.6 * (0.5 + 0.5 * Math.cos(travel * Math.PI * 2));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.globalAlpha = alpha * a;
      ctx.fillStyle = cyan ? "#67E8F9" : "#FFD452";
      ctx.strokeStyle = cyan ? "#0891B2" : "#D92E30";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    const spawnLabel = pointOnPath(path, Math.min(70, path.total * 0.08));
    const exitLabel = pointOnPath(path, Math.max(0, path.total - 70));
    badge(ctx, spawnLabel.x, spawnLabel.y - 26, "▶ ENEMY SPAWN", "#D9383A", rotated);
    badge(ctx, exitLabel.x, exitLabel.y - 26, "BASE EXIT", "#3A86F5", rotated);
    ctx.restore();
  }
}

function badge(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, rotated: boolean) {
  ctx.save();
  ctx.translate(x, y);
  if (rotated) ctx.rotate(Math.PI / 2);
  ctx.font = "700 11px Barlow, sans-serif";
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = "rgba(12,18,26,0.88)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -10, w, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function uprightLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, rotated: boolean) {
  ctx.save();
  ctx.translate(x, y);
  if (rotated) ctx.rotate(Math.PI / 2);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawHighGround(ctx: CanvasRenderingContext2D, sim: MatchSim, rotated: boolean) {
  const show = true;
  if (!show) return;
  ctx.save();
  ctx.beginPath();
  for (const zone of HIGH_GROUNDS) {
    ctx.beginPath();
    zone.polygon.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = "rgba(242,183,5,0.7)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(20,26,33,0.45)";
    ctx.font = "700 11px Barlow Condensed, sans-serif";
    ctx.textAlign = "center";
    uprightLabel(ctx, "▲ HIGH GROUND", zone.cx, zone.cy + 4, rotated);
  }
  if (sim.placingType === "naval_gunboat") {
    ctx.strokeStyle = "rgba(90, 190, 230, 0.85)";
    ctx.lineWidth = 2;
    for (const z of WATER_ZONES) ctx.strokeRect(z.x, z.y, z.w, z.h);
  }
  ctx.restore();
}

function drawObstacles(ctx: CanvasRenderingContext2D, sim: MatchSim, rotated: boolean) {
  for (const o of sim.obstacles) {
    const clearing = !o.cleared && o.clearingUntil > sim.time;
    const path = o.cleared ? "VFX.atlas/prop_sandbag_light_cleared.png" : "VFX.atlas/prop_sandbag_light_intact.png";
    const drawn = drawImageCentered(ctx, path, o.x, o.y, Math.max(o.w, o.h) * 1.45, 0, o.cleared ? 0.55 : clearing ? 0.7 : 1);
    if (!drawn && !o.cleared) {
      ctx.fillStyle = "#8a7a55";
      roundRect(ctx, o.x - o.w / 2, o.y - o.h / 2, o.w, o.h, 6);
      ctx.fill();
    }
    if (!o.cleared) {
      ctx.fillStyle = BRASS;
      ctx.font = "700 12px Barlow, sans-serif";
      ctx.textAlign = "center";
      uprightLabel(ctx, clearing ? "CLEARING" : `$${o.cost}`, o.x, o.y + o.h / 2 + 14, rotated);
    }
  }
}

function drawCrate(ctx: CanvasRenderingContext2D, sim: MatchSim) {
  if (!sim.crate) return;
  ctx.fillStyle = BRASS;
  roundRect(ctx, sim.crate.x - 14, sim.crate.y - 12, 28, 22, 3);
  ctx.fill();
  ctx.fillStyle = "#141A21";
  ctx.font = "700 10px Barlow, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SUPPLY", sim.crate.x, sim.crate.y + 3);
}

function drawMine(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = "#3B424D";
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawFireteam(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  drawInfantryRig(ctx, x - 12, y, 0, time * 46, time, "rifleman");
  drawInfantryRig(ctx, x + 12, y, Math.PI, time * 46 + 8, time, "rifleman");
}

function rangeRadius(sim: MatchSim, t: PlacedTower): number {
  const stats = sim.towerStats(t);
  const aura = sim.auraBonus(t);
  if (stats.range >= 90) return 0;
  return tilesToPx(stats.range) * (1 + aura.range / 100);
}

function drawSynergyLinks(ctx: CanvasRenderingContext2D, sim: MatchSim) {
  const links = sim.synergyLinks();
  if (!links.length) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowBlur = 8;
  ctx.setLineDash([8, 6]);
  for (const link of links) {
    const color = link.tone === "hero" ? "242,183,5" : link.tone === "depot" ? "57,181,74" : "90,196,255";
    ctx.strokeStyle = `rgba(${color},0.7)`;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(link.x1, link.y1);
    ctx.lineTo(link.x2, link.y2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(230,248,255,0.98)`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(link.x1, link.y1);
    ctx.lineTo(link.x2, link.y2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawRange(ctx: CanvasRenderingContext2D, sim: MatchSim, t: PlacedTower) {
  const stats = sim.towerStats(t);
  const r = rangeRadius(sim, t);
  if (t.typeId === "mortar_battery" && t.targetZone) {
    ctx.strokeStyle = "rgba(242,183,5,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.targetZone.x, t.targetZone.y, tilesToPx(stats.splash + 1.1), 0, Math.PI * 2);
    ctx.stroke();
  } else if (r > 0) {
    ctx.fillStyle = "rgba(45,108,223,0.12)";
    ctx.strokeStyle = "rgba(45,108,223,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (t.typeId === "sniper_nest" || t.isHero) {
    ctx.strokeStyle = "rgba(242,183,5,0.35)";
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(8, 8, MAP_W - 16, MAP_H - 16);
    ctx.setLineDash([]);
  }
}

function drawGhost(ctx: CanvasRenderingContext2D, sim: MatchSim, rotated: boolean) {
  if (!sim.ghost) return;
  const { x, y, valid } = sim.ghost;
  const ring = valid ? "UI.atlas/ui_range_valid.png" : "UI.atlas/ui_range_invalid.png";
  drawImageCentered(ctx, ring, x, y, 72, 0, 0.9);
  const fake: PlacedTower = {
    id: -1,
    typeId: sim.placingType === "hero" ? "hero" : sim.placingType!,
    x,
    y,
    pathA: 0,
    pathB: 0,
    targeting: "first",
    cooldown: 0,
    spent: 0,
    damageDealt: 0,
    kills: 0,
    angle: -Math.PI / 2,
    shotCount: 0,
    abilityCd: 0,
    abilityMax: 1,
    targetZone: null,
    onHighGround: onHighGround(x, y),
    isHero: sim.placingType === "hero",
    heroId: sim.config.heroId ?? undefined,
    fireteamUntil: 0,
    jammed: false,
    recoil: 0,
  };
  ctx.globalAlpha = 0.82;
  drawTowerRig(ctx, fake, sim);
  void rotated;
  ctx.globalAlpha = 1;
  const r = rangeRadius(sim, fake);
  if (r > 0) {
    ctx.strokeStyle = valid ? "rgba(74,107,62,0.95)" : "rgba(217,56,58,0.95)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function heroSpritePath(sim: MatchSim, heroId?: string): string {
  const id = heroId ?? sim.config.heroId ?? "sgt_vance_ironclad";
  return heroUnitSprite(id);
}

function drawTower(ctx: CanvasRenderingContext2D, t: PlacedTower, sim: MatchSim, rotated: boolean) {
  ctx.save();
  drawTowerRig(ctx, t, sim);
  if (t.isHero) {
    ctx.fillStyle = "#F2B705";
    ctx.font = "700 12px Barlow Condensed, sans-serif";
    ctx.textAlign = "center";
    ctx.strokeStyle = "#141A21";
    ctx.lineWidth = 3;
    const labelY = rotated ? t.y : t.y + 34;
    const labelX = rotated ? t.x - 34 : t.x;
    ctx.save();
    ctx.translate(labelX, labelY);
    if (rotated) ctx.rotate(Math.PI / 2);
    ctx.strokeText(`L${sim.heroLevel}`, 0, 0);
    ctx.fillText(`L${sim.heroLevel}`, 0, 0);
    ctx.restore();
  }
  if (sim.selectedTowerId === t.id) {
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 36, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function enemySize(e: Enemy): number {
  if (e.isBoss) return 140;
  if (e.domain === "air") return 74;
  if (e.radius >= 16) return 76;
  if (e.radius >= 13) return 66;
  return 54;
}

function enemySprite(e: Enemy): string {
  const painted = paintedSprite(e.typeId);
  if (painted) return painted;
  if (e.isBoss) return bossSprite(e.typeId, e.hp + e.shield, e.maxHp + e.maxShield);
  return `Enemies.atlas/${e.typeId}.png`;
}

const INFANTRY = new Set([
  "rifleman",
  "field_medic",
  "ghillie_stealth_scout",
  "shock_sprinter",
  "riot_shield_trooper",
  "airborne_commando",
]);
const AIR_UNITS = new Set([
  "attack_chopper",
  "m1_titan_heavy_dropship",
  "valkyrie_gunship_fortress",
  "phantom_stealth_bomber",
]);
const lastEnemyAngle = new Map<number, number>();

function hitFlash(e: Enemy, time: number): number {
  if (e.lastDamagedAt <= e.spawnedAt) return 0;
  const age = time - e.lastDamagedAt;
  if (age < 0 || age > 0.14) return 0;
  return 0.85 * (1 - age / 0.14);
}

function screenDown(rotated: boolean, amount: number): { x: number; y: number } {
  return rotated ? { x: -amount, y: 0 } : { x: 0, y: amount };
}

function drawPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemyMotionFx(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  sim: MatchSim,
  size: number,
  rotated: boolean,
) {
  const backX = -Math.cos(e.angle);
  const backY = -Math.sin(e.angle);
  if (INFANTRY.has(e.typeId)) {
    for (let i = 0; i < 3; i++) {
      const age = (sim.time * 2.4 + e.id * 0.13 + i * 0.31) % 1;
      const dist = 7 + age * 12;
      drawPuff(ctx, e.x + backX * dist, e.y + backY * dist + 5, 3.2 + age * 3.2, "#d8c49a", (1 - age) * 0.55);
    }
    return;
  }
  if (AIR_UNITS.has(e.typeId)) {
    const hover = 5 + Math.sin(sim.time * 3.1 + e.id) * 3.2;
    const down = screenDown(rotated, 10 + hover * 0.35);
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(e.x + down.x, e.y + down.y, size * 0.28, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (e.typeId === "phantom_stealth_bomber") {
      for (let i = 0; i < 4; i++) {
        const age = (sim.time * 1.6 + e.id * 0.2 + i * 0.22) % 1;
        drawPuff(
          ctx,
          e.x + backX * (16 + age * 28),
          e.y + backY * (16 + age * 28),
          2 + age * 3,
          "#d7e6f2",
          (1 - age) * 0.35,
        );
      }
    } else {
      const spin = Math.abs(Math.cos(sim.time * 18 + e.id));
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = "rgba(220,230,236,0.85)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - size * 0.28, size * (0.34 + spin * 0.08), size * 0.08, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }
  const puffGate = Math.sin(sim.time * 2.2 + e.id * 1.7);
  if (puffGate > 0.15) {
    for (let i = 0; i < 2; i++) {
      const age = (sim.time * 1.5 + e.id * 0.19 + i * 0.4) % 1;
      drawPuff(
        ctx,
        e.x + backX * (10 + age * 16),
        e.y + backY * (10 + age * 16) + 2,
        2.4 + age * 3.2,
        "#2a3036",
        (1 - age) * 0.42 * puffGate,
      );
    }
  }
}

function enemyMotion(e: Enemy, sim: MatchSim): { bob: number; tilt: number; rumbleX: number; rumbleY: number } {
  if (e.typeId === "airborne_commando" && sim.time - e.spawnedAt < 1.5) {
    const drop = 1 - (sim.time - e.spawnedAt) / 1.5;
    return { bob: 16 * drop + Math.sin(sim.time * 8 + e.id) * 1.5, tilt: 0, rumbleX: 0, rumbleY: 0 };
  }
  if (INFANTRY.has(e.typeId)) {
    const stride = Math.sin(sim.time * 11 + e.id);
    return { bob: 2.4 + stride * 2.2, tilt: stride * ((4 * Math.PI) / 180), rumbleX: 0, rumbleY: 0 };
  }
  if (AIR_UNITS.has(e.typeId)) {
    return { bob: 6 + Math.sin(sim.time * 3.1 + e.id) * 3.4, tilt: 0, rumbleX: 0, rumbleY: 0 };
  }
  const prev = lastEnemyAngle.get(e.id) ?? e.angle;
  let delta = e.angle - prev;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  lastEnemyAngle.set(e.id, e.angle);
  const pitch = Math.max(-0.07, Math.min(0.07, delta * 7));
  const rumble = Math.sin(sim.time * 32 + e.id * 1.3) * 0.9;
  return {
    bob: Math.sin(sim.time * 18 + e.id) * 0.7,
    tilt: pitch,
    rumbleX: rumble,
    rumbleY: Math.cos(sim.time * 29 + e.id) * 0.6,
  };
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, sim: MatchSim, rotated: boolean) {
  void rotated;
  const stealth = e.traits.includes("stealth") && e.revealedUntil <= sim.time;
  const size = paintedEnemySize(e);
  const flash = hitFlash(e, sim.time);
  ctx.save();
  drawEnemyRig(ctx, e, sim, stealth ? 0.42 : 1);
  if (flash > 0) {
    ctx.globalAlpha = flash * 0.45;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(e.x, e.y, size * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (e.revealedUntil > sim.time && e.traits.includes("stealth")) {
    const left = Math.max(0, e.revealedUntil - sim.time);
    ctx.strokeStyle = "rgba(242,183,5,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, size * 0.42, -Math.PI / 2, -Math.PI / 2 + (left / 6) * Math.PI * 2);
    ctx.stroke();
  }
  let bx = e.x - 16;
  const by = e.y - size * 0.48;
  for (const trait of e.traits) {
    const badge = BADGE[trait];
    if (!badge) continue;
    if (!drawImageCentered(ctx, badge, bx, by, 16)) {
      ctx.fillStyle = "#314050";
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    bx += 14;
  }
  const w = Math.max(22, size * 0.58);
  const barY = e.y + size * 0.4;
  ctx.fillStyle = "rgba(10,14,18,0.9)";
  ctx.fillRect(e.x - w / 2 - 1, barY - 1, w + 2, 6);
  ctx.fillStyle = e.shield > 0 ? "#6ecbff" : "#e24b4d";
  const ratio = e.shield > 0 ? e.shield / e.maxShield : e.hp / e.maxHp;
  ctx.fillRect(e.x - w / 2, barY, w * Math.max(0, ratio), 4);
  ctx.restore();
}

function projectileSprite(kind: string): string {
  if (kind === "sniper") return "VFX.atlas/proj_sniper_ap.png";
  if (kind === "rocket" || kind === "missile" || kind === "drone") return "VFX.atlas/proj_rocket.png";
  if (kind === "shell") return "VFX.atlas/proj_mortar_shell.png";
  if (kind === "flak" || kind === "cryo") return "VFX.atlas/proj_flak_shell.png";
  if (kind === "flame") return "VFX.atlas/vfx_muzzle_flash.png";
  return "VFX.atlas/proj_bullet_tracer.png";
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number; tx: number; ty: number; color: string; kind: string },
) {
  const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
  const size = p.kind === "sniper" ? 28 : p.kind === "shell" || p.kind === "rocket" || p.kind === "missile" ? 22 : 18;
  if (p.kind === "bullet" || p.kind === "sniper") {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.strokeStyle = p.kind === "sniper" ? "rgba(242,183,5,0.95)" : "rgba(255,236,170,0.9)";
    ctx.lineWidth = p.kind === "sniper" ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.restore();
  }
  if (drawImageCentered(ctx, projectileSprite(p.kind), p.x, p.y, size, ang)) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ang);
  ctx.strokeStyle = p.color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  ctx.restore();
}

function framePath(sprite: string, frames: number, life: number, maxLife: number): string {
  if (frames <= 1) return sprite;
  const t = 1 - Math.max(0, life) / Math.max(0.001, maxLife);
  const idx = Math.min(frames - 1, Math.floor(t * frames));
  return sprite.replace(/_0\.png$/, `_${idx}.png`);
}

function drawFx(ctx: CanvasRenderingContext2D, sim: MatchSim) {
  for (const p of sim.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    if (p.kind === "sprite" && p.sprite) {
      const path = framePath(p.sprite, p.frames ?? 1, p.life, p.maxLife);
      drawImageCentered(ctx, path, p.x, p.y, p.size, 0, Math.max(0, p.life / p.maxLife));
    } else if (p.kind === "ring") {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - p.life / p.maxLife + 0.2), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === "flash") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle ?? 0);
      ctx.fillStyle = "#fff4c2";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(p.size, -p.size * 0.35);
      ctx.lineTo(p.size * 1.35, 0);
      ctx.lineTo(p.size, p.size * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.font = "700 12px Barlow, sans-serif";
  ctx.textAlign = "center";
  for (const f of sim.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function canvasToWorld(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const view = viewXform(rect.width, rect.height);
  const lx = clientX - rect.left;
  const ly = clientY - rect.top;
  if (!view.rotated) {
    return { x: (lx - view.ox) / view.scale, y: (ly - view.oy) / view.scale };
  }
  const rx = lx - view.ox;
  const ry = ly - (view.oy + MAP_W * view.scale);
  return { x: -ry / view.scale, y: rx / view.scale };
}

export function worldToClient(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const view = viewXform(rect.width, rect.height);
  if (!view.rotated) {
    return { x: rect.left + view.ox + x * view.scale, y: rect.top + view.oy + y * view.scale };
  }
  return {
    x: rect.left + view.ox + y * view.scale,
    y: rect.top + view.oy + (MAP_W - x) * view.scale,
  };
}

void TILE;
