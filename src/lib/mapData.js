import { feature } from 'topojson-client';
import statesMeta from '../data/states.json';
import districtsMeta from '../data/districts.json';
import citiesMeta from '../data/cities.json';
import dataMeta from '../data/data-meta.json';
import { GAME_MODES } from './constants.js';

export const STATES_META = statesMeta;
export const DISTRICTS_META = districtsMeta;
export const CITIES_META = citiesMeta;
export const DATA_META = dataMeta;

export const STATES_BY_ID = new Map(statesMeta.map((s) => [s.id, s]));
export const DISTRICTS_BY_ID = new Map(districtsMeta.map((d) => [d.id, d]));
export const CITIES_BY_ID = new Map(citiesMeta.map((c) => [c.id, c]));

export const TARGET_POOLS = {
  [GAME_MODES.STATELE]: statesMeta,
  [GAME_MODES.DISTRICTLE]: districtsMeta,
  [GAME_MODES.CITYLE]: citiesMeta.filter((c) => c.isTarget),
};

export const GUESS_POOLS = {
  [GAME_MODES.STATELE]: statesMeta,
  [GAME_MODES.DISTRICTLE]: districtsMeta,
  [GAME_MODES.CITYLE]: citiesMeta,
};

let cachedStatesFeatures = null;
let cachedDistrictBundle = null;
let statesPromise = null;
let districtsPromise = null;

/**
 * Lazy-load Statele TopoJSON geometry and cache the extracted GeoJSON FeatureCollection.
 */
export async function loadStatesGeometry() {
  if (cachedStatesFeatures) return cachedStatesFeatures;
  if (!statesPromise) {
    statesPromise = import('../data/india-states.topo.json').then((mod) => {
      const topo = mod.default || mod;
      const statesFC = feature(topo, topo.objects.states);
      cachedStatesFeatures = {
        regions: statesFC,
        stateOutlines: statesFC,
      };
      return cachedStatesFeatures;
    });
  }
  return statesPromise;
}

/**
 * Lazy-load Districtle / Cityle TopoJSON geometry (includes shared state outlines).
 */
export async function loadDistrictsGeometry() {
  if (cachedDistrictBundle) return cachedDistrictBundle;
  if (!districtsPromise) {
    districtsPromise = import('../data/india-districts.topo.json').then((mod) => {
      const topo = mod.default || mod;
      const districtsFC = feature(topo, topo.objects.districts);
      const statesFC = feature(topo, topo.objects.states);
      cachedDistrictBundle = {
        regions: districtsFC,
        stateOutlines: statesFC,
      };
      return cachedDistrictBundle;
    });
  }
  return districtsPromise;
}

export function getItemById(mode, id) {
  if (mode === GAME_MODES.STATELE) return STATES_BY_ID.get(id) || null;
  if (mode === GAME_MODES.DISTRICTLE) return DISTRICTS_BY_ID.get(id) || null;
  if (mode === GAME_MODES.CITYLE) return CITIES_BY_ID.get(id) || null;
  return null;
}

/**
 * Return the region polygon ID that should be colored for a given guess.
 * Statele -> state id, Districtle -> district id, Cityle -> parent district id.
 */
export function getRegionIdForGuess(mode, item) {
  if (mode === GAME_MODES.CITYLE) return item.districtId;
  return item.id;
}
