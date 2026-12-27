import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { feature } from 'topojson-client';
import { geoMercator, geoPath } from 'd3-geo';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

// Real warm-to-cold-to-green sample fills strictly for visual branding on OG card
const SAMPLE_COLORS = {
  'in-mh': '#5B9A63', // green exact match
  'in-gj': '#6B3A1D', // hot
  'in-ka': '#8B562E', // warm
  'in-mp': '#8B562E', // warm
  'in-rj': '#A97848', // slightly warm
  'in-ts': '#A97848', // slightly warm
  'in-kl': '#C2A074', // cold
  'in-tn': '#C2A074', // cold
  'in-as': '#D6C4A4', // very cold
  'in-ar': '#D6C4A4', // very cold
};

function buildIndiaSvgMarkup(width, height) {
  const topo = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'src', 'data', 'india-states.topo.json'), 'utf8')
  );
  const fc = feature(topo, topo.objects.states);
  const proj = geoMercator().fitExtent(
    [
      [12, 12],
      [width - 12, height - 12],
    ],
    fc
  );
  const pathGen = geoPath(proj);
  const paths = fc.features
    .map((f) => {
      const fill = SAMPLE_COLORS[f.id] || '#4A4540';
      return `<path d="${pathGen(f)}" fill="${fill}" stroke="#1C1612" stroke-width="1.3" stroke-linejoin="round"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${paths}</svg>`;
}

function buildIconSvg(size) {
  const pad = Math.round(size * 0.125);
  const inner = size - pad * 2;
  const rxOuter = Math.round(size * 0.22);
  const rxInner = Math.round(size * 0.14);
  const c1 = Math.round(size * 0.36);
  const c2 = Math.round(size * 0.64);
  const r = Math.round(size * 0.095);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none">
    <rect width="${size}" height="${size}" rx="${rxOuter}" fill="#1C1612"/>
    <rect x="${pad}" y="${pad}" width="${inner}" height="${inner}" rx="${rxInner}" fill="#FAF8F3"/>
    <circle cx="${c1}" cy="${c1}" r="${r}" fill="#F1E5CD"/>
    <circle cx="${c2}" cy="${c1}" r="${r}" fill="#CDA475"/>
    <circle cx="${c1}" cy="${c2}" r="${r}" fill="#80502F"/>
    <circle cx="${c2}" cy="${c2}" r="${r}" fill="#56835B"/>
  </svg>`;
}

async function main() {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const browser = await chromium.launch();

  try {
    // 1. OG Image (1200x630)
    const indiaSvg = buildIndiaSvgMarkup(470, 520);
    const ogHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    height: 630px;
    background: #1C1612;
    color: #F3EADE;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 54px 72px 54px 80px;
    position: relative;
    overflow: hidden;
  }
  .frame {
    position: absolute;
    inset: 22px;
    border: 1.5px solid #46392F;
    border-radius: 18px;
    pointer-events: none;
  }
  .left {
    max-width: 560px;
    display: flex;
    flex-direction: column;
    gap: 22px;
    z-index: 1;
  }
  .wordmark {
    font-family: 'Fraunces', Georgia, serif;
    font-size: 92px;
    font-weight: 700;
    line-height: 0.96;
    letter-spacing: -0.03em;
    color: #F3EADE;
  }
  .dot { color: #5B9A63; }
  .tagline {
    font-size: 30px;
    font-weight: 500;
    color: #D0B699;
    letter-spacing: -0.01em;
  }
  .modes {
    font-size: 19px;
    font-weight: 500;
    color: #A68F78;
    letter-spacing: 0.02em;
  }
  .scale {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
  }
  .swatches {
    display: flex;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid #46392F;
  }
  .swatch { width: 38px; height: 18px; }
  .scale-label { font-size: 14px; color: #A68F78; }
  .url {
    margin-top: 12px;
    font-size: 17px;
    font-weight: 600;
    color: #D9B991;
    letter-spacing: 0.01em;
  }
  .right {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 470px;
    height: 520px;
    z-index: 1;
  }
</style>
</head>
<body>
  <div class="frame"></div>
  <div class="left">
    <div class="wordmark">indiadle<span class="dot">.</span></div>
    <div class="tagline">Guess closer. Discover India.</div>
    <div class="modes">Statele · Districtle · Cityle · Tamilnadle</div>
    <div class="scale">
      <span class="scale-label">Farther</span>
      <div class="swatches">
        <div class="swatch" style="background:#D6C4A4"></div>
        <div class="swatch" style="background:#C2A074"></div>
        <div class="swatch" style="background:#A97848"></div>
        <div class="swatch" style="background:#8B562E"></div>
        <div class="swatch" style="background:#6B3A1D"></div>
        <div class="swatch" style="background:#5B9A63"></div>
      </div>
      <span class="scale-label">Closer</span>
    </div>
    <div class="url">indiadle.vercel.app</div>
  </div>
  <div class="right">${indiaSvg}</div>
</body>
</html>`;

    const ogPage = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await ogPage.setContent(ogHtml, { waitUntil: 'networkidle' });
    await ogPage.screenshot({ path: path.join(PUBLIC_DIR, 'og-image.png') });
    await ogPage.close();

    // 2. PNG Favicons & PWA App Icons
    for (const { name, size } of [
      { name: 'favicon-32x32.png', size: 32 },
      { name: 'apple-touch-icon.png', size: 180 },
      { name: 'icon-192.png', size: 192 },
      { name: 'icon-512.png', size: 512 },
    ]) {
      const iconPage = await browser.newPage({
        viewport: { width: size, height: size },
        deviceScaleFactor: 1,
      });
      await iconPage.setContent(
        `<!doctype html><html><body style="margin:0;background:#1C1612">${buildIconSvg(size)}</body></html>`,
        { waitUntil: 'load' }
      );
      await iconPage.screenshot({
        path: path.join(PUBLIC_DIR, name),
        omitBackground: name.startsWith('favicon'),
      });
      await iconPage.close();
    }

    console.log('Generated OG image and PNG icons in public/.');
  } finally {
    await browser.close();
  }
}

main();
