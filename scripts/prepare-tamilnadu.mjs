import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { topology } from 'topojson-server';
import { feature, quantize } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { geoArea, geoContains } from 'd3-geo';
import polylabel from 'polylabel';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW_DIR = process.env.INDIADLE_RAW_DIR || path.join(ROOT, 'data-raw');
const OUT_DIR = path.join(ROOT, 'src', 'data');
const TN_URL =
  'https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/STATES/TAMIL%20NADU/TAMIL%20NADU_DISTRICTS.geojson';

const DISPLAY_OVERRIDES = {
  Kanniyakumari: {
    name: 'Kanyakumari',
    aliases: ['Kanniyakumari', 'Cape Comorin', 'Nagercoil'],
  },
  'The Nilgiris': {
    name: 'Nilgiris',
    aliases: ['The Nilgiris', 'Ooty', 'Udagamandalam', 'Ootacamund'],
  },
  Tuticorin: {
    name: 'Thoothukudi',
    aliases: ['Tuticorin', 'Thoothukkudi'],
  },
  Tiruchirappalli: {
    name: 'Tiruchirappalli',
    aliases: ['Trichy', 'Trichinopoly', 'Tiruchi'],
  },
  Kanchipuram: {
    name: 'Kanchipuram',
    aliases: ['Kancheepuram'],
  },
  Villupuram: {
    name: 'Villupuram',
    aliases: ['Viluppuram'],
  },
  Thiruvallur: {
    name: 'Thiruvallur',
    aliases: ['Tiruvallur'],
  },
  Thiruvarur: {
    name: 'Thiruvarur',
    aliases: ['Tiruvarur'],
  },
  Sivaganga: {
    name: 'Sivaganga',
    aliases: ['Sivagangai'],
  },
  Thanjavur: {
    name: 'Thanjavur',
    aliases: ['Tanjore'],
  },
  Coimbatore: {
    name: 'Coimbatore',
    aliases: ['Kovai'],
  },
  Tirunelveli: {
    name: 'Tirunelveli',
    aliases: ['Nellai'],
  },
  Mayiladuthurai: {
    name: 'Mayiladuthurai',
    aliases: ['Mayavaram', 'Mayuram', 'Mailaduthurai'],
  },
  Tirupathur: {
    name: 'Tirupathur',
    aliases: ['Tirupattur'],
  },
  Tiruppur: {
    name: 'Tiruppur',
    aliases: ['Tirupur'],
  },
  Cuddalore: {
    name: 'Cuddalore',
    aliases: ['Guddalore'],
  },
  Ramanathapuram: {
    name: 'Ramanathapuram',
    aliases: ['Ramnad'],
  },
  Nagapattinam: {
    name: 'Nagapattinam',
    aliases: ['Nagapatnam', 'Negapatam'],
  },
  Pudukkottai: {
    name: 'Pudukkottai',
    aliases: ['Pudukottai'],
  },
  Virudhunagar: {
    name: 'Virudhunagar',
    aliases: ['Virudhunagar'],
  },
  Krishnagiri: {
    name: 'Krishnagiri',
    aliases: ['Krishnagiri'],
  },
  Vellore: {
    name: 'Vellore',
    aliases: ['Vellur'],
  },
};

function slugify(str) {
  return str
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function roundCoord(n, decimals = 4) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

function ringAreaAbs(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum) / 2;
}

function representativePoint(geometry) {
  let bestPoly = null;
  let bestArea = -1;
  if (geometry.type === 'Polygon') {
    bestPoly = geometry.coordinates;
    bestArea = ringAreaAbs(bestPoly[0]);
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) {
      if (!poly || !poly[0] || poly[0].length < 4) continue;
      const area = ringAreaAbs(poly[0]);
      if (area > bestArea) {
        bestArea = area;
        bestPoly = poly;
      }
    }
  }
  const pt = polylabel(bestPoly, 0.005);
  return { lon: roundCoord(pt[0], 4), lat: roundCoord(pt[1], 4) };
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPoly(lon, lat, polyCoords) {
  if (!pointInRing(lon, lat, polyCoords[0])) return false;
  for (let i = 1; i < polyCoords.length; i++) {
    if (pointInRing(lon, lat, polyCoords[i])) return false;
  }
  return true;
}

function pointInGeom(lon, lat, geom) {
  if (geom.type === 'Polygon') return pointInPoly(lon, lat, geom.coordinates);
  if (geom.type === 'MultiPolygon') return geom.coordinates.some((p) => pointInPoly(lon, lat, p));
  return false;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const r = (d) => (d * Math.PI) / 180;
  const dl = r(lat2 - lat1);
  const dn = r(lon2 - lon1);
  const a = Math.sin(dl / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function signedRingArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]);
  }
  return sum / 2;
}

/**
 * D3 spherical geo expects clockwise outer rings and counter-clockwise holes.
 * Reverse any polygon whose d3.geoArea exceeds 2*PI (complement of the globe).
 */
function fixD3Winding(geometry) {
  const fixPoly = (poly) =>
    poly.map((ring, idx) => {
      const sa = signedRingArea(ring);
      // Exterior ring (idx 0) must be clockwise in lon/lat (positive signedArea formula above)
      // Holes (idx > 0) must be counter-clockwise (negative signedArea)
      const needsReverse = idx === 0 ? sa < 0 : sa > 0;
      return needsReverse ? [...ring].reverse() : ring;
    });

  if (geometry.type === 'Polygon') {
    return { type: 'Polygon', coordinates: fixPoly(geometry.coordinates) };
  }
  if (geometry.type === 'MultiPolygon') {
    return { type: 'MultiPolygon', coordinates: geometry.coordinates.map(fixPoly) };
  }
  return geometry;
}

function main() {
  fs.mkdirSync(RAW_DIR, { recursive: true });
  const rawPath = path.join(RAW_DIR, 'tn-districts.geojson');
  if (!fs.existsSync(rawPath)) {
    console.log(`Downloading ${TN_URL}...`);
    execSync(`curl -fsSL "${TN_URL}" -o "${rawPath}"`);
  }

  const rawFC = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
  if (!rawFC.features || rawFC.features.length !== 38) {
    throw new Error(`Expected 38 Tamil Nadu districts, got ${rawFC.features?.length}`);
  }

  const normalizedFeatures = [];
  const meta = [];

  for (const f of rawFC.features) {
    const rawName = (f.properties.dtname || '').trim();
    const override = DISPLAY_OVERRIDES[rawName];
    const name = override ? override.name : rawName;
    const id = `in-tn-${slugify(name)}`;
    const fixedGeom = fixD3Winding(f.geometry);
    const pt = representativePoint(fixedGeom);

    const aliasSet = new Set();
    if (override?.aliases) {
      for (const a of override.aliases) {
        if (a.toLowerCase() !== name.toLowerCase()) aliasSet.add(a);
      }
    }
    if (rawName.toLowerCase() !== name.toLowerCase()) aliasSet.add(rawName);

    meta.push({
      id,
      name,
      stateId: 'in-tn',
      stateName: 'Tamil Nadu',
      aliases: Array.from(aliasSet),
      lat: pt.lat,
      lon: pt.lon,
    });

    normalizedFeatures.push({
      type: 'Feature',
      id,
      properties: { id, stateId: 'in-tn' },
      geometry: fixedGeom,
    });
  }

  // Test spherical winding on Chennai AFTER fixD3Winding
  const testChennai = [80.2785, 13.0878];
  const chennaiMatch = normalizedFeatures.find((f) => geoContains(f, testChennai));
  if (chennaiMatch?.id !== 'in-tn-chennai') {
    throw new Error(`D3 spherical winding check failed! Chennai matched: ${chennaiMatch?.id}`);
  }
  console.log('D3 spherical winding check OK — Chennai matched:', chennaiMatch.id);

  meta.sort((a, b) => a.name.localeCompare(b.name));

  // Verify unique IDs and names
  if (new Set(meta.map((d) => d.id)).size !== 38) {
    throw new Error('Duplicate IDs in Tamil Nadu district dataset');
  }

  // Convert to quantized TopoJSON and simplify gently to keep bundle crisp & tiny
  const rawTopo = topology({ districts: { type: 'FeatureCollection', features: normalizedFeatures } }, 1e5);
  const pre = presimplify(rawTopo);
  const minWeight = quantile(pre, 0.85);
  const simp = simplify(pre, minWeight);
  const quantized = quantize(simp, 1e4);

  // Verify all 38 districts survive simplification with small, valid spherical area
  const simpFC = feature(quantized, quantized.objects.districts);
  if (simpFC.features.length !== 38) {
    throw new Error(`Expected 38 features after simplification, got ${simpFC.features.length}`);
  }
  for (const sf of simpFC.features) {
    const a = geoArea(sf);
    if (!sf.geometry?.coordinates?.length || a <= 0 || a > 0.05) {
      throw new Error(`Simplification/winding error for ${sf.id}: area=${a}`);
    }
  }

  // Verify all 111 Tamil Nadu cities map cleanly into the 38 TN districts
  const cities = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'cities.json'), 'utf8'));
  const tnCities = cities.filter((c) => c.stateId === 'in-tn');
  const cityToDistrict = {};
  const reassignedToMayiladuthurai = [];
  const unmatched = [];

  for (const city of tnCities) {
    let hit = normalizedFeatures.find((f) => pointInGeom(city.lon, city.lat, f.geometry));
    if (!hit) {
      let bestD = Infinity;
      let bestF = null;
      for (const f of normalizedFeatures) {
        const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        for (const poly of polys) {
          for (const pt of poly[0]) {
            const d = haversineKm(city.lat, city.lon, pt[1], pt[0]);
            if (d < bestD) {
              bestD = d;
              bestF = f;
            }
          }
        }
      }
      if (bestF && bestD <= 5) {
        hit = bestF;
      } else {
        unmatched.push(city.name);
        continue;
      }
    }
    cityToDistrict[city.id] = hit.id;
    if (hit.id === 'in-tn-mayiladuthurai') {
      reassignedToMayiladuthurai.push(city.name);
    }
  }

  if (unmatched.length > 0) {
    throw new Error(`Unmatched TN cities: ${unmatched.join(', ')}`);
  }

  fs.writeFileSync(path.join(OUT_DIR, 'tamilnadu-districts.topo.json'), JSON.stringify(quantized));
  fs.writeFileSync(path.join(OUT_DIR, 'tamilnadu-districts.json'), JSON.stringify(meta, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, 'tn-city-district-map.json'), JSON.stringify(cityToDistrict, null, 2));

  // Append TN source info cleanly to data-meta.json if missing
  const dataMetaPath = path.join(OUT_DIR, 'data-meta.json');
  const dataMeta = JSON.parse(fs.readFileSync(dataMetaPath, 'utf8'));
  const tnSourceName = 'Tamil Nadu 38-District Boundaries (datta07/INDIAN-SHAPEFILES)';
  const tnSource = {
    name: tnSourceName,
    repository: 'https://github.com/datta07/INDIAN-SHAPEFILES',
    license: 'MIT License',
    vintage: '2022 (38 districts including Mayiladuthurai, Chengalpattu, Kallakurichi, Ranipet, Tenkasi, and Tirupathur)',
    sha256: sha256File(rawPath),
    notes:
      'Used for Tamilnadle and Tamil Nadu state-specific Districtle/Cityle views so all 38 official districts including Mayiladuthurai are accurately represented.',
  };
  dataMeta.counts.tamilNaduDistricts = 38;
  dataMeta.sources = dataMeta.sources.filter((s) => s.name !== tnSourceName);
  dataMeta.sources.push(tnSource);
  fs.writeFileSync(dataMetaPath, JSON.stringify(dataMeta, null, 2));

  const sizeKB = +(fs.statSync(path.join(OUT_DIR, 'tamilnadu-districts.topo.json')).size / 1024).toFixed(1);
  console.log('\n=== Tamil Nadu 38-District Data Ready ===');
  console.log(`Districts: ${meta.length} (bundle: ${sizeKB} KB)`);
  console.log(`TN cities mapped: ${Object.keys(cityToDistrict).length} / ${tnCities.length}`);
  console.log(`Cities in Mayiladuthurai:`, reassignedToMayiladuthurai);
}

main();
