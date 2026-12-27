import { feature } from 'topojson-client';
import statesMeta from '../data/states.json';
import districtsMeta from '../data/districts.json';
import citiesMeta from '../data/cities.json';
import tnDistrictsMeta from '../data/tamilnadu-districts.json';
import tnCityDistrictMap from '../data/tn-city-district-map.json';
import dataMeta from '../data/data-meta.json';
import { GAME_MODES, TAMILNADU_STATE_ID } from './constants.js';
import { haversineDistanceKm } from './proximity.js';

export const STATES_META = statesMeta;
export const DISTRICTS_META = districtsMeta;
export const TN_DISTRICTS_META = tnDistrictsMeta;
export const DATA_META = dataMeta;

export const TN_DISTRICTS_BY_ID = new Map(tnDistrictsMeta.map((d) => [d.id, d]));

// Remap Tamil Nadu cities onto the verified 38-district dataset (including Mayiladuthurai)
export const CITIES_META = citiesMeta.map((city) => {
  if (city.stateId !== TAMILNADU_STATE_ID) return city;
  const mappedDistId = tnCityDistrictMap[city.id];
  if (!mappedDistId) return city;
  const tnDist = TN_DISTRICTS_BY_ID.get(mappedDistId);
  if (!tnDist) return city;
  return {
    ...city,
    districtId: tnDist.id,
    districtName: tnDist.name,
  };
});

export const STATES_BY_ID = new Map(statesMeta.map((s) => [s.id, s]));
export const DISTRICTS_BY_ID = new Map(districtsMeta.map((d) => [d.id, d]));
export const CITIES_BY_ID = new Map(CITIES_META.map((c) => [c.id, c]));

// Group districts and cities by stateId for O(1) state-scoped lookups
const districtsByState = new Map();
for (const s of statesMeta) {
  if (s.id === TAMILNADU_STATE_ID) {
    districtsByState.set(s.id, tnDistrictsMeta);
  } else {
    districtsByState.set(
      s.id,
      districtsMeta.filter((d) => d.stateId === s.id)
    );
  }
}

const citiesByState = new Map();
const targetCitiesByState = new Map();
for (const s of statesMeta) {
  const stateCities = CITIES_META.filter((c) => c.stateId === s.id);
  citiesByState.set(s.id, stateCities);
  targetCitiesByState.set(
    s.id,
    stateCities.filter((c) => c.isTarget)
  );
}

export const TARGET_POOLS = {
  [GAME_MODES.STATELE]: statesMeta,
  [GAME_MODES.DISTRICTLE]: districtsMeta,
  [GAME_MODES.CITYLE]: CITIES_META.filter((c) => c.isTarget),
  [GAME_MODES.TAMILNADLE]: tnDistrictsMeta,
};

export const GUESS_POOLS = {
  [GAME_MODES.STATELE]: statesMeta,
  [GAME_MODES.DISTRICTLE]: districtsMeta,
  [GAME_MODES.CITYLE]: CITIES_META,
  [GAME_MODES.TAMILNADLE]: tnDistrictsMeta,
};

export function getDistrictsForState(stateId) {
  return districtsByState.get(stateId) || [];
}

export function getCitiesForState(stateId) {
  return citiesByState.get(stateId) || [];
}

export function getTargetCitiesForState(stateId) {
  return targetCitiesByState.get(stateId) || [];
}

export function getStateCoverage(stateId) {
  return {
    districtCount: getDistrictsForState(stateId).length,
    guessCityCount: getCitiesForState(stateId).length,
    targetCityCount: getTargetCitiesForState(stateId).length,
  };
}

export function getItemById(mode, id, scopeStateId = null) {
  if (!id) return null;
  if (mode === GAME_MODES.STATELE) return STATES_BY_ID.get(id) || null;
  if (mode === GAME_MODES.TAMILNADLE) return TN_DISTRICTS_BY_ID.get(id) || null;
  if (mode === GAME_MODES.DISTRICTLE) {
    if (scopeStateId === TAMILNADU_STATE_ID) {
      return TN_DISTRICTS_BY_ID.get(id) || null;
    }
    return DISTRICTS_BY_ID.get(id) || TN_DISTRICTS_BY_ID.get(id) || null;
  }
  if (mode === GAME_MODES.CITYLE) return CITIES_BY_ID.get(id) || null;
  return null;
}

/**
 * Return the region polygon ID that should be colored for a given guess.
 * Statele -> state id, Districtle/Tamilnadle -> district id, Cityle -> parent district id.
 */
export function getRegionIdForGuess(mode, item) {
  if (mode === GAME_MODES.CITYLE) return item.districtId;
  return item.id;
}

// Compute and cache pairwise diameter (km) for deterministic state-relative proximity calibration
const extentCache = new Map();

export function getRegionExtentKm(mode, scopeStateId = null) {
  if (mode === GAME_MODES.STATELE) return null;
  const effectiveStateId = mode === GAME_MODES.TAMILNADLE ? TAMILNADU_STATE_ID : scopeStateId;
  if (!effectiveStateId) return null;

  const key = `${mode}:${effectiveStateId}`;
  if (extentCache.has(key)) return extentCache.get(key);

  const dists = getDistrictsForState(effectiveStateId);
  const points =
    mode === GAME_MODES.CITYLE && getCitiesForState(effectiveStateId).length >= 2
      ? getCitiesForState(effectiveStateId)
      : dists;

  let maxKm = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = haversineDistanceKm(points[i].lat, points[i].lon, points[j].lat, points[j].lon);
      if (d > maxKm) maxKm = d;
    }
  }
  // Safe minimum diameter so tiny UTs never collapse thresholds to 0
  const extent = maxKm > 0 ? maxKm : 25;
  extentCache.set(key, extent);
  return extent;
}

let cachedStatesFeatures = null;
let cachedDistrictBundle = null;
let cachedTnBundle = null;
let statesPromise = null;
let districtsPromise = null;
let tnPromise = null;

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

export async function loadTamilNaduGeometry() {
  if (cachedTnBundle) return cachedTnBundle;
  if (!tnPromise) {
    tnPromise = import('../data/tamilnadu-districts.topo.json').then((mod) => {
      const topo = mod.default || mod;
      const tnFC = feature(topo, topo.objects.districts);
      cachedTnBundle = {
        regions: tnFC,
        stateOutlines: tnFC,
      };
      return cachedTnBundle;
    });
  }
  return tnPromise;
}

/**
 * Load only the target state's district boundaries (full 38-district bundle for Tamil Nadu,
 * filtered state slice from the national TopoJSON for all other states/UTs).
 */
export async function loadStateScopedGeometry(stateId) {
  if (stateId === TAMILNADU_STATE_ID) {
    return loadTamilNaduGeometry();
  }
  const national = await loadDistrictsGeometry();
  const filteredDistricts = national.regions.features.filter(
    (f) => f.properties?.stateId === stateId
  );
  const filteredState = national.stateOutlines.features.filter((f) => f.id === stateId);
  return {
    regions: { type: 'FeatureCollection', features: filteredDistricts },
    stateOutlines: { type: 'FeatureCollection', features: filteredState },
  };
}
