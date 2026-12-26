# indiadle.

**Guess closer. Discover India.**

A minimalist, fully client-side Indian geography guessing game inspired by Wordle, Worldle, and Geodle — built with React, Vite, Tailwind CSS, D3.js (`d3-geo` / `d3-zoom`), and TopoJSON.

Players identify a hidden Indian location using only warm-to-cold proximity colours on an interactive map of India. There are no distances in kilometres, arrows, compass directions, population hints, landmarks, or trivia clues.

## Game Modes

1. **Statele** — Identify one of India’s 28 states or 8 union territories.
2. **Districtle** — Identify a hidden Indian district on a zoomable 734-district map with state outlines and parent-state disambiguation.
3. **Cityle** — Identify a hidden Indian city using the district-level map. Districts retain the warmest colour achieved by any guessed city inside them and turn green only when the exact target city is found.

Each mode supports:

- **Daily Challenge** — Deterministic full-cycle rotation rolling over at midnight IST (UTC+05:30).
- **Unlimited Practice** — Random puzzles with separate statistics and instant restarts.

## Proximity Scale

An earthy sandalwood-to-dark-brown palette represents increasing closeness, with green reserved strictly for an exact identifier match:

| Category | Light | Dark |
| --- | --- | --- |
| Unguessed | `#E5E5E5` | `#4A4540` |
| Very cold | `#F1E5CD` | `#D6C4A4` |
| Cold | `#E5CCA5` | `#C2A074` |
| Slightly warm | `#CDA475` | `#A97848` |
| Warm | `#AD794B` | `#8B562E` |
| Hot | `#80502F` | `#6B3A1D` |
| Very hot | `#492718` | `#3C1B0D` |
| Correct | `#56835B` | `#5B9A63` |

Fixed internal Haversine thresholds (never shown in gameplay):

| Mode | Very hot | Hot | Warm | Slightly warm | Cold |
| --- | --- | --- | --- | --- | --- |
| Statele | ≤ 350 km | ≤ 650 km | ≤ 1,000 km | ≤ 1,400 km | ≤ 1,900 km |
| Districtle | ≤ 120 km | ≤ 280 km | ≤ 550 km | ≤ 950 km | ≤ 1,450 km |
| Cityle | ≤ 80 km | ≤ 220 km | ≤ 450 km | ≤ 850 km | ≤ 1,350 km |

## Geographic Datasets & Licensing

All datasets required for gameplay are preprocessed offline and bundled locally in `src/data/` (zero runtime API calls). See the in-app **Data & Attribution** page for SHA-256 checksums and full details.

- **Indian District Boundaries** (`guneetnarula/indian-district-boundaries`, MIT License, 2019 snapshot derived from DataMeet / Registrar General of India — 734 districts). State and union territory boundaries are dissolved directly from this exact topology so all modes share identical borders. Dadra & Nagar Haveli and Daman & Diu are merged into the single post-January 2020 union territory.
- **DataMeet India Community Maps** (`datameet/maps`, CC BY 4.0) — Upstream spatial reference.
- **GeoNames Cities Gazetteer (`cities5000`)** (CC BY 4.0) — 1,154 guessable Indian cities (364 curated target cities including all state/UT capitals and major urban centres with population ≥ 150,000). Population figures are used strictly offline during curation and stripped from the runtime bundle.

Known snapshot limitation: Saitual (Mizoram) and districts created after 2019 are not present in this dataset version (`2026.1`).

## Development

```bash
npm install
npm run dev
```

### Scripts

- `npm run dev` — Start local Vite development server
- `npm run build` — Build production bundle with PWA service worker
- `npm run preview` — Preview production build locally
- `npm run lint` — Run ESLint across `src`, `scripts`, and `tests`
- `npm test` — Run Vitest unit & component tests
- `npm run test:e2e` — Run Playwright end-to-end tests (desktop & mobile)
- `npm run prepare-data` — Rebuild optimized TopoJSON and city JSON bundles from source datasets
- `npm run validate-data` — Run automated geometry, ID, coordinate, and mapping validation checks

## Deployment

Indiadle is a static client-side site configured for zero-config **Vercel** deployment (`vercel.json` included). No backend server, environment variables, or paid services are required.

## Commit Conventions

Commits use plain, natural English one-liners describing actual changes, without prefixes, emojis, or trailers.
