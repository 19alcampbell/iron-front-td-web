import { MAP_H, MAP_W, TILE } from "../src/game/catalog";
import {
  BOOT_OBSTACLE_DEFS,
  BOOT_PATH,
  ROAD_HALF,
  TOWER_RADIUS,
  WATER_ZONES,
  makeObstacles,
  nearestPathDist,
  onWater,
  placementValid,
  setActiveMap,
} from "../src/game/map";

const MAPS = [
  "boot_camp_proving_grounds",
  "coastal_airbase",
  "desert_highway",
  "river_crossing",
  "alpine_pass",
  "refinery_complex",
  "urban_gridlock",
  "carrier_strike_group",
  "forward_operating_base",
  "frozen_missile_silo",
] as const;

const WATER_MAPS = new Set(["coastal_airbase", "river_crossing", "carrier_strike_group", "frozen_missile_silo"]);

function distinctSpots(typeId: string, obstacles: ReturnType<typeof makeObstacles>): { x: number; y: number }[] {
  const spots: { x: number; y: number }[] = [];
  const step = 28;
  for (let y = 24; y <= MAP_H - 24; y += step) {
    for (let x = 24; x <= MAP_W - 24; x += step) {
      if (!placementValid(x, y, spots, obstacles, typeId)) continue;
      spots.push({ x, y });
    }
  }
  return spots;
}

let failed = false;
for (const mapId of MAPS) {
  setActiveMap(mapId);
  const obstacles = makeObstacles(200);
  const land = distinctSpots("rifle_squad", obstacles);
  const water = WATER_ZONES.length ? distinctSpots("naval_gunboat", obstacles) : [];
  const badObstacles = BOOT_OBSTACLE_DEFS.filter((o) => {
    const onRoad = nearestPathDist(BOOT_PATH, o.x, o.y) < ROAD_HALF + Math.max(o.w, o.h) * 0.35;
    const wet = onWater(o.x, o.y);
    const landOk = placementValid(o.x, o.y, [], [], "rifle_squad") || (!wet && !onRoad);
    return onRoad || wet || !landOk;
  });
  const waterOk = !WATER_MAPS.has(mapId) || water.length >= 2;
  const landOk = land.length >= 40;
  const obsOk = badObstacles.length === 0;
  if (!landOk || !waterOk || !obsOk) failed = true;
  console.log(
    JSON.stringify({
      mapId,
      landSpots: land.length,
      waterSpots: water.length,
      obstacles: BOOT_OBSTACLE_DEFS.map((o) => ({
        key: o.key,
        x: +(o.x / TILE).toFixed(2),
        y: +(o.y / TILE).toFixed(2),
        water: onWater(o.x, o.y),
        roadDist: +nearestPathDist(BOOT_PATH, o.x, o.y).toFixed(1),
      })),
      badObstacles: badObstacles.map((o) => o.key),
      ok: landOk && waterOk && obsOk,
    }),
  );
}

if (failed) {
  console.error("placement audit failed");
  process.exit(1);
}
console.log("placement audit passed");
void TOWER_RADIUS;
