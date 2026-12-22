import { MAP_COORDS } from "../data/mapCoords";
import { MAP_H, MAP_W, TILE } from "./catalog";
import type { Vec2 } from "./types";

export interface PathSample {
  points: Vec2[];
  lengths: number[];
  total: number;
}

export interface Obstacle {
  id: number;
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  cost: number;
  cleared: boolean;
  clearingUntil: number;
}

export interface HighGround {
  id: string;
  polygon: Vec2[];
  cx: number;
  cy: number;
}

function tileToWorld(x: number, y: number): Vec2 {
  return { x: x * TILE, y: y * TILE };
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function buildPath(points: Vec2[]): PathSample {
  const lengths = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1], points[i]);
    lengths.push(total);
  }
  return { points, lengths, total };
}

export const TOWER_RADIUS = 0.7 * TILE;

type CoordMap = {
  mapId: string;
  groundPath: { x: number; y: number }[];
  groundPaths?: Array<{ sharpControlPoints?: { x: number; y: number }[]; spawnPoint?: { x: number; y: number }; exitPoint?: { x: number; y: number } }>;
  roadHalfWidthTiles: number;
  pathLengthTiles: number;
  highGroundZones: Array<{
    id: string;
    shape?: string;
    x: number;
    y: number;
    w: number;
    h: number;
    polygonTiles?: { x: number; y: number }[];
  }>;
  waterZones: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    polygonTiles?: { x: number; y: number }[];
    deckPolygonTiles?: { x: number; y: number }[];
  }>;
  removableObstacles: Array<{ id: string; x: number; y: number; w: number; h: number }>;
};

export let ACTIVE_MAP_ID = "boot_camp_proving_grounds";
export let ACTIVE_REVERSE = false;
export let BOOT_PATH = buildPath([]);
export let PATH_LENGTH_TILES = 0;
export let ROAD_HALF_TILES = 0.75;
export let ROAD_HALF = ROAD_HALF_TILES * TILE;
export let HIGH_GROUNDS: HighGround[] = [];
export let HIGH_GROUND: HighGround = { id: "none", polygon: [], cx: 0, cy: 0 };
export let WATER_ZONES: Array<{ x: number; y: number; w: number; h: number; polygon: Vec2[] | null }> = [];
export let LAND_POLYGONS: Vec2[][] = [];
export let BOOT_OBSTACLE_DEFS: Array<{ id: number; key: string; x: number; y: number; w: number; h: number; r: number }> = [];

function zonePolygon(zone: CoordMap["highGroundZones"][number]): Vec2[] {
  if (zone.polygonTiles?.length) return zone.polygonTiles.map((p) => tileToWorld(p.x, p.y));
  const cx = (zone.x + zone.w / 2) * TILE;
  const cy = (zone.y + zone.h / 2) * TILE;
  const rx = (zone.w / 2) * TILE;
  const ry = (zone.h / 2) * TILE;
  return Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });
}

export function setActiveMap(mapId: string, reverse = false): void {
  const data = (MAP_COORDS as Record<string, CoordMap>)[mapId] ?? (MAP_COORDS.boot_camp_proving_grounds as unknown as CoordMap);
  ACTIVE_MAP_ID = data.mapId;
  ACTIVE_REVERSE = reverse;
  const points = data.groundPath.map((p) => tileToWorld(p.x, p.y));
  BOOT_PATH = buildPath(reverse ? [...points].reverse() : points);
  PATH_LENGTH_TILES = data.pathLengthTiles;
  ROAD_HALF_TILES = data.roadHalfWidthTiles;
  ROAD_HALF = ROAD_HALF_TILES * TILE;
  HIGH_GROUNDS = (data.highGroundZones ?? []).map((zone) => ({
    id: zone.id,
    polygon: zonePolygon(zone),
    cx: (zone.x + zone.w / 2) * TILE,
    cy: (zone.y + zone.h / 2) * TILE,
  }));
  HIGH_GROUND = HIGH_GROUNDS[0] ?? { id: "none", polygon: [], cx: 0, cy: 0 };
  WATER_ZONES = (data.waterZones ?? []).map((z) => ({
    x: z.x * TILE,
    y: z.y * TILE,
    w: z.w * TILE,
    h: z.h * TILE,
    polygon: z.polygonTiles?.length ? z.polygonTiles.map((p) => tileToWorld(p.x, p.y)) : null,
  }));
  LAND_POLYGONS = (data.waterZones ?? [])
    .filter((z) => z.deckPolygonTiles?.length)
    .map((z) => z.deckPolygonTiles!.map((p) => tileToWorld(p.x, p.y)));
  BOOT_OBSTACLE_DEFS = (data.removableObstacles ?? []).map((o, i) => ({
    id: i + 1,
    key: o.id,
    x: (o.x + o.w / 2) * TILE,
    y: (o.y + o.h / 2) * TILE,
    w: o.w * TILE,
    h: o.h * TILE,
    r: Math.max(o.w, o.h) * TILE * 0.55,
  }));
}

setActiveMap("boot_camp_proving_grounds");

export function makeObstacles(lightCost: number): Obstacle[] {
  return BOOT_OBSTACLE_DEFS.map((o) => ({
    ...o,
    cost: lightCost,
    cleared: false,
    clearingUntil: 0,
  }));
}

export function onLandDeck(x: number, y: number): boolean {
  return LAND_POLYGONS.some((poly) => pointInPoly(x, y, poly));
}

export function onWater(x: number, y: number): boolean {
  if (onLandDeck(x, y)) return false;
  return WATER_ZONES.some((z) => {
    if (z.polygon) return pointInPoly(x, y, z.polygon);
    return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
  });
}

export function pointOnPath(path: PathSample, distance: number): Vec2 {
  const d = Math.max(0, Math.min(path.total, distance));
  let i = 1;
  while (i < path.lengths.length && path.lengths[i] < d) i++;
  const i0 = Math.max(0, i - 1);
  const i1 = Math.min(path.points.length - 1, i);
  const span = path.lengths[i1] - path.lengths[i0] || 1;
  const t = (d - path.lengths[i0]) / span;
  const a = path.points[i0];
  const b = path.points[i1];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function pathAngle(path: PathSample, distance: number): number {
  const a = pointOnPath(path, distance);
  const b = pointOnPath(path, Math.min(path.total, distance + 4));
  if (Math.hypot(b.x - a.x, b.y - a.y) < 0.01) {
    const c = pointOnPath(path, Math.max(0, distance - 4));
    return Math.atan2(a.y - c.y, a.x - c.x);
  }
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export function nearestPathDistance(path: PathSample, x: number, y: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let d = 0; d <= path.total; d += 8) {
    const p = pointOnPath(path, d);
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best;
}

export function nearestPathDist(path: PathSample, x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1];
    const b = path.points[i];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy || 1;
    let t = ((x - a.x) * vx + (y - a.y) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + vx * t;
    const py = a.y + vy * t;
    best = Math.min(best, Math.hypot(x - px, y - py));
  }
  return best;
}

function pointInPoly(x: number, y: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const hit = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function onHighGround(x: number, y: number): boolean {
  return HIGH_GROUNDS.some((zone) => pointInPoly(x, y, zone.polygon));
}

export function inBounds(x: number, y: number, pad = TOWER_RADIUS): boolean {
  const left = 2 * TILE;
  const right = MAP_W - 2 * TILE;
  return x >= left + pad * 0.15 && y >= pad && x <= right - pad * 0.15 && y <= MAP_H - pad;
}

function inWaterBounds(x: number, y: number): boolean {
  return x >= TOWER_RADIUS * 0.4 && y >= TOWER_RADIUS * 0.4 && x <= MAP_W - TOWER_RADIUS * 0.4 && y <= MAP_H - TOWER_RADIUS * 0.4;
}

export function placementValid(
  x: number,
  y: number,
  towers: { x: number; y: number }[],
  obstacles: Obstacle[],
  typeId?: string | null,
): boolean {
  const gunboat = typeId === "naval_gunboat";
  if (gunboat && WATER_ZONES.length) {
    if (!inWaterBounds(x, y) || !onWater(x, y)) return false;
  } else {
    if (!inBounds(x, y)) return false;
    if (onWater(x, y)) return false;
  }
  if (typeId === "mortar_battery" && onHighGround(x, y)) return false;
  if (!gunboat && nearestPathDist(BOOT_PATH, x, y) < ROAD_HALF + TOWER_RADIUS * 0.55) return false;
  for (const o of obstacles) {
    if (!o.cleared && Math.abs(x - o.x) < o.w / 2 + TOWER_RADIUS * 0.45 && Math.abs(y - o.y) < o.h / 2 + TOWER_RADIUS * 0.45) {
      return false;
    }
  }
  for (const t of towers) {
    if (Math.hypot(x - t.x, y - t.y) < TOWER_RADIUS * 1.7) return false;
  }
  return true;
}

export function snapPlacement(
  x: number,
  y: number,
  towers: { x: number; y: number }[],
  obstacles: Obstacle[],
  typeId?: string | null,
): { x: number; y: number; valid: boolean } {
  if (placementValid(x, y, towers, obstacles, typeId)) return { x, y, valid: true };
  let best = { x, y, valid: false, d: Infinity };
  for (let r = 8; r <= 56; r += 8) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const nx = x + Math.cos(a) * r;
      const ny = y + Math.sin(a) * r;
      if (placementValid(nx, ny, towers, obstacles, typeId)) {
        const d = Math.hypot(nx - x, ny - y);
        if (d < best.d) best = { x: nx, y: ny, valid: true, d };
      }
    }
  }
  return { x: best.x, y: best.y, valid: best.valid };
}

export function lanePolylines(): Vec2[][] {
  const data = (MAP_COORDS as Record<string, CoordMap>)[ACTIVE_MAP_ID] ?? (MAP_COORDS.boot_camp_proving_grounds as unknown as CoordMap);
  const lanes = data.groundPaths?.length
    ? data.groundPaths.map((lane) => (lane.sharpControlPoints?.length ? lane.sharpControlPoints : [lane.spawnPoint, lane.exitPoint].filter(Boolean) as { x: number; y: number }[]))
    : [data.groundPath];
  return lanes
    .filter((lane) => lane.length >= 2)
    .map((lane) => {
      const points = lane.map((p) => tileToWorld(p.x, p.y));
      return ACTIVE_REVERSE ? [...points].reverse() : points;
    });
}

export function tilesToPx(tiles: number): number {
  if (tiles >= 90) return 1800;
  return tiles * TILE;
}
