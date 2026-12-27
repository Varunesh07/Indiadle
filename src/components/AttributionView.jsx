import { ArrowLeft } from 'lucide-react';
import { DATA_META } from '../lib/mapData.js';
import { DISTANCE_THRESHOLDS_KM, GAME_MODES, MODE_META } from '../lib/constants.js';

export function AttributionView({ onBack }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-muted)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.9} />
        Back to game
      </button>

      <h1 className="font-wordmark text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
        Data Attribution & Methodology
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        Indiadle runs entirely in your browser with bundled, verified geographic data. No
        external map APIs, geocoding services, or backend servers are contacted during gameplay.
      </p>

      {/* Dataset snapshot summary */}
      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Dataset version', value: DATA_META.datasetVersion },
          { label: 'States & UTs', value: `${DATA_META.counts.states} + ${DATA_META.counts.unionTerritories}` },
          { label: 'National / TN districts', value: `${DATA_META.counts.districts} / ${DATA_META.counts.tamilNaduDistricts || 38}` },
          { label: 'Cities (targets)', value: `${DATA_META.counts.citiesGuessPool} (${DATA_META.counts.citiesTargetPool})` },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-center"
          >
            <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
              {item.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{item.label}</div>
          </div>
        ))}
      </section>

      {/* Sources */}
      <section className="mt-8 space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Primary sources &amp; licensing
        </h2>
        {DATA_META.sources.map((src) => (
          <article
            key={src.name}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{src.name}</h3>
              <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {src.license}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              <strong>Vintage:</strong> {src.vintage}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {src.notes}
            </p>
            <a
              href={src.repository}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-xs font-medium text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:decoration-[var(--text-primary)]"
            >
              {src.repository}
            </a>
            {src.sha256 && (
              <p className="mt-1.5 truncate font-mono text-[10px] text-[var(--text-muted)]">
                SHA-256: {src.sha256}
              </p>
            )}
          </article>
        ))}
      </section>

      {/* Methodology */}
      <section className="mt-8 space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-relaxed text-[var(--text-secondary)] sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">
          Proximity calibration &amp; geometry notes
        </h2>
        <p>
          <strong>Statele</strong> uses fixed nationwide Haversine thresholds.{' '}
          <strong>Districtle</strong>, <strong>Cityle</strong>, and <strong>Tamilnadle</strong>{' '}
          scale thresholds deterministically from each selected state’s geographic diameter (the
          maximum pairwise Haversine distance across its eligible points): Very hot ≤ 12%, Hot ≤
          26%, Warm ≤ 44%, Slightly warm ≤ 64%, Cold ≤ 82%, and Very cold above 82%. This ensures
          consistent colour differentiation in both large and small states while keeping colours
          strictly monotonic and independent of prior guesses.
        </p>
        <p>
          State and union territory boundaries are dissolved directly from the national 2019
          district TopoJSON dataset (734 districts) using shared arcs. Dadra &amp; Nagar Haveli and
          Daman &amp; Diu are merged into the single post-January 2020 union territory. Tamilnadle
          and Tamil Nadu state-specific views use the dedicated MIT-licensed 2022 38-district
          boundary dataset including Mayiladuthurai.
        </p>
        <p>
          Representative points are computed offline using the pole of inaccessibility (
          <code>polylabel</code>) on each region’s largest constituent polygon. City-to-district
          assignments are verified using point-in-polygon checks, including remapping Tamil Nadu’s
          cities across all 38 districts.
        </p>
        <p>
          <strong>Small state &amp; UT coverage:</strong> Chandigarh and Lakshadweep contain 1
          district in this dataset; several smaller states and union territories (including Andaman
          &amp; Nicobar Islands, Arunachal Pradesh, Chandigarh, Dadra &amp; Nagar Haveli and Daman
          &amp; Diu, Goa, Himachal Pradesh, Ladakh, Lakshadweep, Manipur, Meghalaya, Mizoram,
          Nagaland, Sikkim, and Tripura) have 1 eligible target city. Those rounds remain playable
          with a concise notice indicating limited eligible locations.
        </p>
      </section>

      {/* Fixed distance bands reference */}
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Statele nationwide distance bands (reference)
        </h2>
        <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] uppercase tracking-wide text-[var(--text-secondary)]">
              <tr>
                <th className="px-3.5 py-2.5">Mode</th>
                <th className="px-3.5 py-2.5">Very hot</th>
                <th className="px-3.5 py-2.5">Hot</th>
                <th className="px-3.5 py-2.5">Warm</th>
                <th className="px-3.5 py-2.5">Slightly warm</th>
                <th className="px-3.5 py-2.5">Cold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/60 tabular-nums text-[var(--text-primary)]">
              {[GAME_MODES.STATELE].map((m) => {
                const t = DISTANCE_THRESHOLDS_KM[m];
                return (
                  <tr key={m}>
                    <td className="px-3.5 py-2.5 font-semibold">{MODE_META[m].label}</td>
                    <td className="px-3.5 py-2.5">≤ {t.very_hot} km</td>
                    <td className="px-3.5 py-2.5">≤ {t.hot} km</td>
                    <td className="px-3.5 py-2.5">≤ {t.warm} km</td>
                    <td className="px-3.5 py-2.5">≤ {t.slightly_warm} km</td>
                    <td className="px-3.5 py-2.5">≤ {t.cold} km</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
          Distances are never displayed during active gameplay. Exact matches require an identical
          dataset identifier.
        </p>
      </section>
    </main>
  );
}
