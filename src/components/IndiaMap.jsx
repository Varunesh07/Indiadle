import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { GAME_MODES, PROXIMITY_BY_ID, UNGUESSED_COLOR } from '../lib/constants.js';
import { loadDistrictsGeometry, loadStatesGeometry } from '../lib/mapData.js';

const MAP_WIDTH = 800;
const MAP_HEIGHT = 860;

/**
 * Reusable interactive India map built with D3-geo + TopoJSON + d3-zoom.
 * Memoized so typing in the search bar or ticking the IST countdown never re-renders polygons.
 * Never reveals names or metadata for unguessed regions.
 */
export const IndiaMap = memo(function IndiaMap({
  mode,
  theme,
  regionColors,
  guessedRegionTooltips,
  focusRequest,
  onClearFocus,
}) {
  const isDistrictLevel = mode !== GAME_MODES.STATELE;
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const [pulsingId, setPulsingId] = useState(null);

  const svgRef = useRef(null);
  const zoomBehaviorRef = useRef(null);

  // Load appropriate TopoJSON geometry bundle lazily and cache it
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    const loader = isDistrictLevel ? loadDistrictsGeometry : loadStatesGeometry;
    loader()
      .then((data) => {
        if (!active) return;
        setBundle(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Unable to load map geometry.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isDistrictLevel]);

  // Build stable projection & path strings strictly when geometry bundle changes
  const projected = useMemo(() => {
    if (!bundle) return null;
    const projection = geoMercator().fitExtent(
      [
        [24, 22],
        [MAP_WIDTH - 24, MAP_HEIGHT - 22],
      ],
      bundle.stateOutlines
    );
    const pathGen = geoPath(projection);

    const regionPaths = bundle.regions.features.map((f) => ({
      id: f.id,
      d: pathGen(f) || '',
      bounds: pathGen.bounds(f),
    }));

    const stateOutlinePaths = isDistrictLevel
      ? bundle.stateOutlines.features.map((f) => ({
          id: f.id,
          d: pathGen(f) || '',
        }))
      : [];

    const boundsById = new Map(regionPaths.map((p) => [p.id, p.bounds]));

    return { regionPaths, stateOutlinePaths, boundsById };
  }, [bundle, isDistrictLevel]);

  // Attach d3-zoom behavior once SVG exists
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return undefined;

    const behavior = zoom()
      .scaleExtent([1, 18])
      .translateExtent([
        [-140, -140],
        [MAP_WIDTH + 140, MAP_HEIGHT + 140],
      ])
      .on('zoom', (event) => {
        setTransform({
          x: event.transform.x,
          y: event.transform.y,
          k: event.transform.k,
        });
      });

    zoomBehaviorRef.current = behavior;
    const sel = select(svgEl);
    sel.call(behavior);

    // Avoid accidental browser double-click zoom interfering with touch taps
    sel.on('dblclick.zoom', null);

    return () => {
      sel.on('.zoom', null);
    };
  }, [projected]);

  // Reset zoom cleanly when switching between Statele and district-level map
  useEffect(() => {
    const svgEl = svgRef.current;
    const behavior = zoomBehaviorRef.current;
    if (svgEl && behavior) {
      select(svgEl).call(behavior.transform, zoomIdentity);
    }
    setHoveredId(null);
    setPulsingId(null);
  }, [isDistrictLevel]);

  // Smoothly pan/zoom to inspect a previously guessed region when requested from Guess History
  useEffect(() => {
    if (!focusRequest?.regionId || !projected || !svgRef.current || !zoomBehaviorRef.current) {
      return undefined;
    }
    const bounds = projected.boundsById.get(focusRequest.regionId);
    if (!bounds) return undefined;

    const [[x0, y0], [x1, y1]] = bounds;
    const dx = Math.max(8, x1 - x0);
    const dy = Math.max(8, y1 - y0);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;

    const targetScale = Math.max(
      1.6,
      Math.min(10, 0.48 / Math.max(dx / MAP_WIDTH, dy / MAP_HEIGHT))
    );
    const nextTransform = zoomIdentity
      .translate(MAP_WIDTH / 2 - targetScale * cx, MAP_HEIGHT / 2 - targetScale * cy)
      .scale(targetScale);

    select(svgRef.current)
      .transition()
      .duration(480)
      .call(zoomBehaviorRef.current.transform, nextTransform);

    setPulsingId(focusRequest.regionId);
    const timer = window.setTimeout(() => {
      setPulsingId(null);
      if (onClearFocus) onClearFocus();
    }, 2400);

    return () => window.clearTimeout(timer);
  }, [focusRequest, projected, onClearFocus]);

  const handleZoomBy = useCallback((factor) => {
    const svgEl = svgRef.current;
    const behavior = zoomBehaviorRef.current;
    if (!svgEl || !behavior) return;
    select(svgEl).transition().duration(220).call(behavior.scaleBy, factor);
  }, []);

  const handleResetView = useCallback(() => {
    const svgEl = svgRef.current;
    const behavior = zoomBehaviorRef.current;
    if (!svgEl || !behavior) return;
    select(svgEl).transition().duration(280).call(behavior.transform, zoomIdentity);
  }, []);

  const unguessedFill = theme === 'dark' ? UNGUESSED_COLOR.dark : UNGUESSED_COLOR.light;
  const strokeScale = 1 / Math.sqrt(Math.max(1, transform.k));
  const subtleStrokeWidth = (isDistrictLevel ? 0.55 : 0.95) * strokeScale;
  const stateOutlineWidth = 1.25 * strokeScale;
  const activeStrokeWidth = 2.0 * strokeScale;

  // Strictly only show tooltip for regions the player has ALREADY guessed (or revealed on give-up)
  const activeTooltip = hoveredId ? guessedRegionTooltips?.[hoveredId] : null;
  const activeTooltipMeta = activeTooltip ? PROXIMITY_BY_ID[activeTooltip.bestProximityId] : null;

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--map-bg)] select-none"
      style={{ aspectRatio: '16 / 17', maxHeight: '72vh' }}
    >
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-medium text-[var(--text-secondary)]">
          Loading India map…
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[var(--danger)]">
          <p className="font-semibold">Map failed to load</p>
          <p>{loadError}</p>
        </div>
      )}

      {projected && (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
          role="img"
          aria-label={
            isDistrictLevel
              ? 'Interactive map of India with district and state boundaries'
              : 'Interactive map of India with state and union territory boundaries'
          }
          data-testid="india-map-svg"
        >
          <g transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
            {/* Primary playable polygons */}
            <g>
              {projected.regionPaths.map((p) => {
                const proxId = regionColors[p.id];
                const proxMeta = proxId ? PROXIMITY_BY_ID[proxId] : null;
                const fill = proxMeta
                  ? theme === 'dark'
                    ? proxMeta.darkColor
                    : proxMeta.lightColor
                  : unguessedFill;
                const isPulsing = pulsingId === p.id;
                const isHoveredGuessed = hoveredId === p.id && Boolean(guessedRegionTooltips?.[p.id]);

                return (
                  <path
                    key={p.id}
                    d={p.d}
                    fill={fill}
                    stroke={
                      isPulsing || isHoveredGuessed
                        ? 'var(--text-primary)'
                        : 'var(--map-stroke-subtle)'
                    }
                    strokeWidth={isPulsing || isHoveredGuessed ? activeStrokeWidth : subtleStrokeWidth}
                    strokeLinejoin="round"
                    className={`map-polygon ${isPulsing ? 'map-polygon-focus' : ''}`}
                    data-region-state={proxId ? proxId : 'unguessed'}
                    onPointerEnter={() => {
                      if (guessedRegionTooltips?.[p.id]) {
                        setHoveredId(p.id);
                      }
                    }}
                    onPointerLeave={() => {
                      setHoveredId((cur) => (cur === p.id ? null : cur));
                    }}
                    onClick={() => {
                      if (guessedRegionTooltips?.[p.id]) {
                        setHoveredId((cur) => (cur === p.id ? null : p.id));
                      } else {
                        setHoveredId(null);
                      }
                    }}
                  />
                );
              })}
            </g>

            {/* Stronger state/UT borders for geographical orientation in Districtle & Cityle */}
            {isDistrictLevel && (
              <g pointerEvents="none">
                {projected.stateOutlinePaths.map((s) => (
                  <path
                    key={s.id}
                    d={s.d}
                    fill="none"
                    stroke="var(--map-stroke-state)"
                    strokeWidth={stateOutlineWidth}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={theme === 'dark' ? 0.72 : 0.65}
                  />
                ))}
              </g>
            )}
          </g>
        </svg>
      )}

      {/* Non-spoiler hover/tap readout strictly for already-guessed regions */}
      {activeTooltip && activeTooltipMeta && (
        <div
          className="pointer-events-none absolute top-3 left-3 z-10 flex max-w-[75%] items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 py-1.5 text-xs shadow-sm"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
            style={{
              backgroundColor:
                theme === 'dark' ? activeTooltipMeta.darkColor : activeTooltipMeta.lightColor,
            }}
            aria-hidden="true"
          />
          <span className="truncate font-semibold text-[var(--text-primary)]">
            {activeTooltip.labels.join(', ')}
          </span>
          <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
            {activeTooltipMeta.label}
          </span>
        </div>
      )}

      {/* Compact touch-friendly map zoom controls */}
      <div
        className="absolute right-2.5 bottom-2.5 z-10 flex flex-col gap-1"
        aria-label="Map zoom controls"
      >
        <button
          type="button"
          onClick={() => handleZoomBy(1.6)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)]/95 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus className="h-4 w-4" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={() => handleZoomBy(0.625)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)]/95 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus className="h-4 w-4" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)]/95 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          aria-label="Reset map view"
          title="Reset view"
          disabled={transform.k <= 1.01 && Math.abs(transform.x) < 1 && Math.abs(transform.y) < 1}
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
});
