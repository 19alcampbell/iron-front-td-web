import bootcamp from "./bootcamp-map-coords.json";
import alpinePass from "./maps/alpine_pass.json";
import carrierStrikeGroup from "./maps/carrier_strike_group.json";
import coastalAirbase from "./maps/coastal_airbase.json";
import desertHighway from "./maps/desert_highway.json";
import forwardOperatingBase from "./maps/forward_operating_base.json";
import frozenMissileSilo from "./maps/frozen_missile_silo.json";
import mapsIndex from "./maps/maps-index.json";
import refineryComplex from "./maps/refinery_complex.json";
import riverCrossing from "./maps/river_crossing.json";
import urbanGridlock from "./maps/urban_gridlock.json";

export const MAP_COORDS_INDEX = mapsIndex;

export const MAP_COORDS = {
  boot_camp_proving_grounds: bootcamp,
  coastal_airbase: coastalAirbase,
  desert_highway: desertHighway,
  river_crossing: riverCrossing,
  alpine_pass: alpinePass,
  urban_gridlock: urbanGridlock,
  forward_operating_base: forwardOperatingBase,
  refinery_complex: refineryComplex,
  frozen_missile_silo: frozenMissileSilo,
  carrier_strike_group: carrierStrikeGroup,
} as const;

export type LaunchMapId = keyof typeof MAP_COORDS;
