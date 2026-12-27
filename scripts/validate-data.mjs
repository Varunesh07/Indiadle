import fs from 'node:fs';
import path from 'node:path';
import { feature } from 'topojson-client';
import { geoArea } from 'd3-geo';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
}

function assert(cond, msg, errors) {
  if (!cond) errors.push(msg);
}

function main() {
  const errors = [];
  const warnings = [];

  const states = readJson('states.json');
  const districts = readJson('districts.json');
  const cities = readJson('cities.json');
  const statesTopo = readJson('india-states.topo.json');
  const districtsTopo = readJson('india-districts.topo.json');

  // 1. Validate states & UTs
  const stateIds = new Set();
  let sCount = 0;
  let utCount = 0;
  for (const s of states) {
    assert(!!s.id, `State missing id: ${JSON.stringify(s)}`, errors);
    assert(!!s.name, `State missing name: ${s.id}`, errors);
    assert(!stateIds.has(s.id), `Duplicate state id: ${s.id}`, errors);
    stateIds.add(s.id);
    if (s.type === 'state') sCount++;
    else if (s.type === 'ut') utCount++;
    else errors.push(`Invalid state type for ${s.id}: ${s.type}`);

    assert(
      Number.isFinite(s.lat) && s.lat >= 6 && s.lat <= 38,
      `Invalid state lat for ${s.id}: ${s.lat}`,
      errors
    );
    assert(
      Number.isFinite(s.lon) && s.lon >= 67 && s.lon <= 98,
      `Invalid state lon for ${s.id}: ${s.lon}`,
      errors
    );
  }
  assert(sCount === 28, `Expected 28 states, got ${sCount}`, errors);
  assert(utCount === 8, `Expected 8 union territories, got ${utCount}`, errors);

  const requiredUTs = [
    'Andaman and Nicobar Islands',
    'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi',
    'Jammu and Kashmir',
    'Ladakh',
    'Lakshadweep',
    'Puducherry',
  ];
  for (const utName of requiredUTs) {
    assert(
      states.some((s) => s.name === utName && s.type === 'ut'),
      `Missing UT: ${utName}`,
      errors
    );
  }

  // 2. Validate state geometries
  const statesFC = feature(statesTopo, statesTopo.objects.states);
  assert(
    statesFC.features.length === states.length,
    `State geometry count mismatch: ${statesFC.features.length} vs ${states.length}`,
    errors
  );
  const stateGeomIds = new Set(statesFC.features.map((f) => f.id));
  for (const s of states) {
    assert(stateGeomIds.has(s.id), `State missing geometry: ${s.id}`, errors);
  }
  for (const f of statesFC.features) {
    assert(
      f.geometry && f.geometry.coordinates && f.geometry.coordinates.length > 0,
      `Empty state geometry: ${f.id}`,
      errors
    );
    assert(geoArea(f) > 0, `Zero area state geometry: ${f.id}`, errors);
  }

  // 3. Validate districts
  const districtIds = new Set();
  const districtNamesByState = new Map();
  const sharedDistrictNames = new Map();

  for (const d of districts) {
    assert(!!d.id, `District missing id: ${JSON.stringify(d)}`, errors);
    assert(!!d.name, `District missing name: ${d.id}`, errors);
    assert(!districtIds.has(d.id), `Duplicate district id: ${d.id}`, errors);
    districtIds.add(d.id);

    assert(stateIds.has(d.stateId), `District ${d.id} has missing parent state ${d.stateId}`, errors);
    assert(
      Number.isFinite(d.lat) && d.lat >= 6 && d.lat <= 38,
      `Invalid district lat for ${d.id}: ${d.lat}`,
      errors
    );
    assert(
      Number.isFinite(d.lon) && d.lon >= 67 && d.lon <= 98,
      `Invalid district lon for ${d.id}: ${d.lon}`,
      errors
    );

    const stateDistKey = `${d.stateId}|${d.name.toLowerCase()}`;
    assert(
      !districtNamesByState.has(stateDistKey),
      `Duplicate district name in same state: ${d.name} (${d.stateName})`,
      errors
    );
    districtNamesByState.set(stateDistKey, d.id);

    const nameKey = d.name.toLowerCase();
    if (!sharedDistrictNames.has(nameKey)) sharedDistrictNames.set(nameKey, []);
    sharedDistrictNames.get(nameKey).push(`${d.name}, ${d.stateName}`);
  }

  const distFC = feature(districtsTopo, districtsTopo.objects.districts);
  assert(
    distFC.features.length === districts.length,
    `District geometry count mismatch: ${distFC.features.length} vs ${districts.length}`,
    errors
  );
  const distGeomIds = new Set(distFC.features.map((f) => f.id));
  for (const d of districts) {
    assert(distGeomIds.has(d.id), `District missing geometry: ${d.id}`, errors);
  }
  for (const f of distFC.features) {
    assert(
      f.geometry && f.geometry.coordinates && f.geometry.coordinates.length > 0,
      `Empty district geometry: ${f.id}`,
      errors
    );
    assert(geoArea(f) > 0, `Zero area district geometry: ${f.id}`, errors);
  }

  // Verify states object inside districtsTopo matches
  assert(
    districtsTopo.objects.states.geometries.length === 36,
    `Districts TopoJSON missing 36 state outlines`,
    errors
  );

  // 4. Validate cities
  const cityIds = new Set();
  const cityByDist = new Map();
  let targetCities = 0;

  for (const c of cities) {
    assert(!!c.id, `City missing id: ${JSON.stringify(c)}`, errors);
    assert(!!c.name, `City missing name: ${c.id}`, errors);
    assert(!cityIds.has(c.id), `Duplicate city id: ${c.id}`, errors);
    cityIds.add(c.id);

    assert(stateIds.has(c.stateId), `City ${c.id} missing parent state ${c.stateId}`, errors);
    assert(districtIds.has(c.districtId), `City ${c.id} missing parent district ${c.districtId}`, errors);
    assert(
      !('population' in c) && !('pop' in c),
      `City ${c.id} must not expose population in runtime dataset`,
      errors
    );

    const parentDist = districts.find((d) => d.id === c.districtId);
    assert(
      parentDist && parentDist.stateId === c.stateId,
      `City ${c.id} state/district mismatch: city=${c.stateId}, district=${parentDist?.stateId}`,
      errors
    );
    assert(
      Number.isFinite(c.lat) && c.lat >= 6 && c.lat <= 38,
      `Invalid city lat for ${c.id}: ${c.lat}`,
      errors
    );
    assert(
      Number.isFinite(c.lon) && c.lon >= 67 && c.lon <= 98,
      `Invalid city lon for ${c.id}: ${c.lon}`,
      errors
    );

    if (c.isTarget) targetCities++;
    cityByDist.set(c.districtId, (cityByDist.get(c.districtId) || 0) + 1);
  }

  // Ensure every state and UT has at least one city in target pool
  for (const s of states) {
    const count = cities.filter((c) => c.stateId === s.id && c.isTarget).length;
    if (count === 0) {
      errors.push(`State/UT has zero target cities: ${s.name}`);
    }
  }

  // 5. Validate Tamil Nadu 38-district dataset and city remapping
  const tnDistricts = readJson('tamilnadu-districts.json');
  const tnTopo = readJson('tamilnadu-districts.topo.json');
  const tnCityMap = readJson('tn-city-district-map.json');
  assert(tnDistricts.length === 38, `Expected 38 TN districts, got ${tnDistricts.length}`, errors);
  assert(
    tnDistricts.some((d) => d.id === 'in-tn-mayiladuthurai'),
    'Missing Mayiladuthurai in Tamil Nadu 38-district dataset',
    errors
  );
  const tnFC = feature(tnTopo, tnTopo.objects.districts);
  assert(tnFC.features.length === 38, `Expected 38 TN TopoJSON features, got ${tnFC.features.length}`, errors);
  for (const f of tnFC.features) {
    const a = geoArea(f);
    assert(a > 0 && a < 0.05, `Invalid TN polygon spherical area for ${f.id}: ${a}`, errors);
  }
  const tnIds = new Set(tnDistricts.map((d) => d.id));
  const tnCities = cities.filter((c) => c.stateId === 'in-tn');
  for (const c of tnCities) {
    assert(
      tnIds.has(tnCityMap[c.id]),
      `TN city ${c.name} (${c.id}) missing valid 38-district mapping`,
      errors
    );
  }

  const multiCityDistricts = Array.from(cityByDist.values()).filter((v) => v > 1).length;
  const dupDistNames = Array.from(sharedDistrictNames.values()).filter((arr) => arr.length > 1);
  if (dupDistNames.length > 0) {
    warnings.push(
      `${dupDistNames.length} shared district names across states (properly disambiguated by state): ${dupDistNames
        .map((a) => a[0].split(',')[0])
        .join(', ')}`
    );
  }

  console.log('=== Indiadle Dataset Validation ===');
  console.log(`States/UTs: ${states.length} (${sCount} states, ${utCount} UTs)`);
  console.log(`Districts: ${districts.length} (Tamil Nadu 38-district bundle: ${tnDistricts.length})`);
  console.log(`Cities: ${cities.length} (${targetCities} eligible targets, ${tnCities.length} TN mapped)`);
  console.log(`Districts with multiple cities: ${multiCityDistricts}`);
  for (const w of warnings) console.log(`NOTE: ${w}`);
  if (errors.length > 0) {
    console.error(`\nVALIDATION FAILED with ${errors.length} error(s):`);
    for (const e of errors.slice(0, 30)) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log('\nALL VALIDATION CHECKS PASSED.');
}

main();
