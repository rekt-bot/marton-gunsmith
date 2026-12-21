import React from 'react';
import type { PvpShieldsReference, WeaponDetail } from '../types';
import type { ComputedChargeStage, EvaluatedStatResult } from '../engine/stats';
import {
  type ChargeFireMode,
  computeWeaponPvpTtk,
  type SpoolMode,
  type TierTtkResult,
} from '../engine/ttk';
import { TrendArrow } from './RichText';

function useIsMobile(query = '(max-width: 639px)'): boolean {
  const [matches, setMatches] = React.useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );

  React.useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

export function PvpTtkPanel({
  weapon,
  results,
  chargeStages,
  chargingMode,
  shieldsRef,
}: {
  weapon: WeaponDetail;
  results: EvaluatedStatResult[];
  chargeStages: ComputedChargeStage[];
  chargingMode: boolean;
  shieldsRef: PvpShieldsReference;
}) {
  const isMobile = useIsMobile();
  const [viewMode, setViewMode] = React.useState<'bars' | 'distance'>('bars');
  const [distanceMeters, setDistanceMeters] = React.useState<number>(0);
  const [chargeMode, setChargeMode] = React.useState<ChargeFireMode>('tap');
  const [includeInitialCharge, setIncludeInitialCharge] = React.useState<boolean>(true);
  const [spoolMode, setSpoolMode] = React.useState<SpoolMode>('ramping');
  const [activeTierId, setActiveTierId] = React.useState<string | null>(null);
  const [hoverDistIdx, setHoverDistIdx] = React.useState<number | null>(null);

  // Reset distance & charge stage when switching weapons
  React.useEffect(() => {
    setDistanceMeters(0);
    setChargeMode('tap');
    setIncludeInitialCharge(true);
    setSpoolMode('ramping');
    setHoverDistIdx(null);
  }, [weapon.hash]);

  const summary = React.useMemo(
    () =>
      computeWeaponPvpTtk(weapon, results, chargeStages, chargingMode, shieldsRef, {
        distanceMeters,
        chargeMode,
        includeInitialCharge,
        spoolMode,
      }),
    [
      weapon,
      results,
      chargeStages,
      chargingMode,
      shieldsRef,
      distanceMeters,
      chargeMode,
      includeInitialCharge,
      spoolMode,
    ],
  );

  const fmtSec = (s: number) => `${s.toFixed(2)}S`;
  const fmtDelta = (d: number) => `${d > 0 ? '+' : ''}${d.toFixed(2)}S`;

  const maxDistSlider = Math.max(20, Math.ceil(summary.rangeEnd * 1.15));
  const activeTier = summary.tiers.find((t) => t.tier.id === activeTierId) ?? null;

  // Responsive evenly-spaced tick marks & chart ceiling so ticks never collide at any viewport width
  const { ticks, scaleMaxSeconds } = React.useMemo(() => {
    const rawMax = summary.maxChartSeconds;
    const niceSteps = [0.25, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0];
    const maxIntervals = isMobile ? 3 : 5;
    const step =
      niceSteps.find((s) => Math.ceil(rawMax / s) <= maxIntervals) ??
      Math.ceil(rawMax / maxIntervals);
    const count = Math.max(2, Math.ceil(rawMax / step));
    const scaleMax = Number((count * step).toFixed(2));
    const arr: number[] = [];
    for (let i = 0; i <= count; i++) {
      arr.push(Number((i * step).toFixed(2)));
    }
    return { ticks: arr, scaleMaxSeconds: scaleMax };
  }, [summary.maxChartSeconds, isMobile]);

  const toggleBtnClass = (active: boolean, extra = '') =>
    [
      'cursor-pointer border px-2.5 py-1.5 sm:py-1 text-xs sm:text-sm transition-colors text-center',
      active
        ? 'border-fg bg-fg text-bg font-semibold'
        : 'border-divider bg-surface text-fg-soft hover:border-fg-muted',
      extra,
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <section
      aria-labelledby="pvp-ttk-heading"
      className="mt-8 min-w-0 border border-divider bg-surface-dark p-3.5 sm:p-5 [grid-area:ttk]"
    >
      {/* Top Header Row */}
      <div className="flex flex-col gap-3 border-b border-divider/60 pb-3.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-block size-2.5 shrink-0 bg-[#d0ff0b]" aria-hidden="true" />
            <h2
              id="pvp-ttk-heading"
              className="font-display text-base leading-snug tracking-wide text-fg uppercase sm:text-lg"
            >
              PvP Time-To-Kill (TTK) vs Shield Tiers
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-fg-subtle sm:text-sm">
            Runner Base <span className="text-fg-soft">120 HP</span> + Shields (
            <span className="text-fg-soft">+20/slot</span>) ·{' '}
            <span className="text-fg">{Number(summary.perShotBodyDamage.toFixed(2))} body</span> /{' '}
            <span className="text-stat-up">
              {Number(summary.perShotCritDamage.toFixed(2))} crit ({summary.precisionMultiplier.toFixed(2)}×)
            </span>
            {summary.pelletCount > 1 && (
              <span className="text-fg-muted"> · {summary.pelletCount.toFixed(0)} pellets</span>
            )}
            {summary.burstSize > 1 && (
              <span className="text-fg-muted">
                {' '}
                · {summary.burstSize}-rd burst ({(summary.interBurstDelay * 1000).toFixed(0)}ms)
              </span>
            )}
          </p>
        </div>

        {/* View Mode Switcher (Full-width 2-col segmented control on mobile) */}
        <div
          className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center"
          role="group"
          aria-label="TTK chart view"
        >
          <button
            type="button"
            onClick={() => setViewMode('bars')}
            className={toggleBtnClass(viewMode === 'bars')}
          >
            Shield Breakpoints
          </button>
          <button
            type="button"
            onClick={() => setViewMode('distance')}
            className={toggleBtnClass(viewMode === 'distance')}
          >
            Range Falloff Curve
          </button>
        </div>
      </div>

      {/* Interactive Controls Bar (Distance, Charge Stages, Spool Mode) */}
      <div className="mt-3.5 flex flex-col gap-3 border-b border-divider/40 pb-3.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        {/* Distance Slider (2-line full-width thumb slider on mobile, inline on desktop) */}
        <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-3">
            <label htmlFor="ttk-distance-slider" className="text-xs text-fg-subtle sm:text-sm">
              DISTANCE
            </label>
            <div className="flex items-center gap-2 sm:hidden">
              <span className="font-uav text-xs text-fg tabular-nums">
                {distanceMeters === 0 ? 'POINT-BLANK' : `${distanceMeters}M`}
              </span>
              {distanceMeters > summary.rangeStart && (
                <span className="border border-stat-down/50 bg-stat-down/10 px-1.5 py-0.5 text-[0.68rem] text-stat-down">
                  {Math.round(summary.distanceDamageScale * 100)}% DMG
                </span>
              )}
              {distanceMeters > 0 && (
                <button
                  type="button"
                  onClick={() => setDistanceMeters(0)}
                  className="cursor-pointer text-xs text-fg-subtle underline hover:text-fg"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <input
            id="ttk-distance-slider"
            type="range"
            min={0}
            max={maxDistSlider}
            step={1}
            value={distanceMeters}
            onChange={(e) => setDistanceMeters(e.currentTarget.valueAsNumber)}
            className="stacks w-full sm:w-44"
            style={
              {
                '--fill': `${(distanceMeters / maxDistSlider) * 100}%`,
              } as React.CSSProperties
            }
          />

          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="font-uav text-sm text-fg tabular-nums">
              {distanceMeters === 0 ? 'POINT-BLANK' : `${distanceMeters}M`}
            </span>
            {distanceMeters > summary.rangeStart && (
              <span className="border border-stat-down/50 bg-stat-down/10 px-1.5 py-0.5 text-xs text-stat-down">
                {Math.round(summary.distanceDamageScale * 100)}% DMG FALLOFF
              </span>
            )}
            {distanceMeters > 0 && (
              <button
                type="button"
                onClick={() => setDistanceMeters(0)}
                className="cursor-pointer text-xs text-fg-subtle underline hover:text-fg"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Archetype-specific controls */}
        {(summary.hasOptionalChargeStages ||
          ((summary.isMandatoryCharge || chargeMode !== 'tap') && summary.activeChargeSeconds > 0) ||
          summary.hasVariableRpm) && (
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2">
            {summary.hasOptionalChargeStages && (
              <div
                className="flex w-full flex-wrap items-center gap-1 sm:w-auto"
                role="group"
                aria-label="Charge fire mode"
              >
                <span className="mr-1 w-full text-[0.7rem] text-fg-subtle uppercase sm:w-auto sm:text-xs">
                  FIRE MODE
                </span>
                <button
                  type="button"
                  onClick={() => setChargeMode('tap')}
                  className={toggleBtnClass(chargeMode === 'tap', 'flex-1 sm:flex-initial')}
                >
                  Tap-Fire
                </button>
                {chargeStages.map((st) => (
                  <button
                    key={st.stage}
                    type="button"
                    onClick={() => setChargeMode(`stage-${st.stage}`)}
                    className={toggleBtnClass(
                      chargeMode === `stage-${st.stage}`,
                      'flex-1 sm:flex-initial',
                    )}
                  >
                    Stage {st.stage}
                    {st.seconds !== undefined ? ` (${st.seconds.toFixed(2)}s)` : ''}
                  </button>
                ))}
              </div>
            )}

            {(summary.isMandatoryCharge || chargeMode !== 'tap') && summary.activeChargeSeconds > 0 && (
              <button
                type="button"
                aria-pressed={includeInitialCharge}
                onClick={() => setIncludeInitialCharge((v) => !v)}
                className={toggleBtnClass(includeInitialCharge, 'w-full sm:w-auto')}
              >
                {includeInitialCharge
                  ? `+ Pre-Charge (${summary.activeChargeSeconds.toFixed(2)}S)`
                  : 'Pre-Charged Peek (0.00S)'}
              </button>
            )}

            {summary.hasVariableRpm && (
              <div
                className="grid w-full grid-cols-2 gap-1 sm:flex sm:w-auto sm:items-center"
                role="group"
                aria-label="Rate of fire spool mode"
              >
                <button
                  type="button"
                  onClick={() => setSpoolMode('ramping')}
                  className={toggleBtnClass(spoolMode === 'ramping')}
                >
                  From Cold ({Math.round(summary.startRpm)}→{Math.round(summary.effectiveRpm)})
                </button>
                <button
                  type="button"
                  onClick={() => setSpoolMode('sustained')}
                  className={toggleBtnClass(spoolMode === 'sustained')}
                >
                  {summary.startRpm > summary.effectiveRpm ? 'Cold Peak RPM' : 'Spun-Up Max RPM'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-col gap-1.5 text-xs text-fg-subtle sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 shrink-0 bg-[#01df83]" />
            <span className="text-fg-soft">Optimal (Crit)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 shrink-0 border border-fg-muted/60 bg-fg-muted/20" />
            <span className="text-fg-soft">Bodyshot</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-0.5 shrink-0 bg-fg" />
            <span>Stock Base</span>
          </span>
        </div>
        <span className="text-[0.72rem] sm:text-xs">
          Range: <strong className="text-fg-soft">{summary.rangeStart.toFixed(1)}M</strong> · Falloff End:{' '}
          <strong className="text-fg-soft">{summary.rangeEnd.toFixed(1)}M</strong>
        </span>
      </div>

      {/* VIEW 1: SHIELD TIER GRAPH + BREAKPOINT MATRIX */}
      {viewMode === 'bars' ? (
        <div className="mt-3.5 sm:mt-4">
          {/* Scale Header: Full-width scale on mobile (< md), 3-column aligned on >= md */}
          <div className="grid grid-cols-1 items-end gap-3 pb-1.5 text-xs text-fg-subtle md:grid-cols-[12.5rem_1fr_11.5rem]">
            <span className="hidden md:block">SHIELD TIER / EHP</span>
            <div className="relative h-4 w-full">
              {ticks.map((tick, idx) => {
                const leftPct = (tick / scaleMaxSeconds) * 100;
                const isFirst = idx === 0;
                const isLast = idx === ticks.length - 1;
                return (
                  <span
                    key={tick}
                    className={[
                      'absolute bottom-0 font-uav text-[0.68rem] whitespace-nowrap tabular-nums sm:text-[0.72rem]',
                      isFirst ? 'left-0' : isLast ? 'right-0' : '-translate-x-1/2',
                    ].join(' ')}
                    style={isFirst || isLast ? undefined : { left: `${leftPct}%` }}
                  >
                    {tick.toFixed(isMobile && (tick * 2) % 1 === 0 ? 1 : 2)}S
                  </span>
                );
              })}
            </div>
            <span className="hidden text-right md:block">OPTIMAL / MIX / BODY</span>
          </div>

          {/* Bars Rows: Stacked full-width bar cards on mobile (< md), 3-column table rows on >= md */}
          <div className="flex flex-col divide-y divide-divider/35 border-t border-divider/60">
            {summary.tiers.map((row: TierTtkResult) => {
              const optPct = Math.min(100, (row.optimalTtk / scaleMaxSeconds) * 100);
              const bodyPct = Math.min(100, (row.bodyTtk / scaleMaxSeconds) * 100);
              const baseOptPct = Math.min(100, (row.baseOptimalTtk / scaleMaxSeconds) * 100);
              const hasModDelta = Math.abs(row.optimalDelta) > 0.004;
              const isFaster = row.optimalDelta < -0.004;
              const isSelected = activeTierId === row.tier.id;

              const shotsMetaText =
                summary.precisionMultiplier > 1.001 ? (
                  <span>
                    <strong className="text-fg-soft">{row.optimalStk}</strong> shots (
                    <span className="text-stat-up">{row.critShotsRequired}H</span>{' '}
                    <span>{row.bodyShotsAllowed}B</span>) · Body{' '}
                    <strong className="text-fg-soft">{row.bodyStk}B</strong>
                  </span>
                ) : (
                  <span>
                    <strong className="text-fg-soft">{row.bodyStk}</strong>{' '}
                    {row.bodyStk === 1 ? 'shot' : 'shots'} (No Crit Mult)
                  </span>
                );

              return (
                <div
                  key={row.tier.id}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setActiveTierId(row.tier.id);
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') {
                      setActiveTierId((prev) => (prev === row.tier.id ? null : prev));
                    }
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') {
                      setActiveTierId((prev) => (prev === row.tier.id ? null : row.tier.id));
                    }
                  }}
                  className={[
                    'group grid grid-cols-1 gap-1.5 py-2.5 transition-colors hover:bg-surface/60 md:grid-cols-[12.5rem_1fr_11.5rem] md:items-center md:gap-3',
                    isSelected ? 'bg-surface/40' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {/* Top (Mobile) / Left (Desktop): Shield Label, EHP & Mobile Optimal/Body Readout */}
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-5 w-1.5 shrink-0 md:h-7"
                        style={{ backgroundColor: row.tier.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="truncate text-sm font-semibold text-fg">
                            {row.tier.shortLabel}
                          </span>
                          <span className="text-xs text-fg-subtle md:hidden">
                            <span className="font-uav text-fg-soft">{row.tier.totalEhp}</span> HP
                          </span>
                        </div>
                        <p className="hidden truncate text-xs text-fg-subtle md:block">
                          <span className="font-uav text-fg-soft">{row.tier.totalEhp}</span> HP
                          {row.tier.effectiveShieldHp > 0
                            ? ` (120+${row.tier.effectiveShieldHp})`
                            : ' (120)'}
                        </p>
                      </div>
                    </div>

                    {/* Mobile-only right-aligned Optimal / Body time readout */}
                    <div className="flex shrink-0 items-center gap-1 font-uav text-xs text-fg tabular-nums md:hidden">
                      <span>{fmtSec(row.optimalTtk)}</span>
                      <span className="text-fg-subtle">/</span>
                      <span className="text-fg-muted">{fmtSec(row.bodyTtk)}</span>
                    </div>
                  </div>

                  {/* Center: Full-Width Dual Bar Chart */}
                  <div className="relative flex min-h-7 items-center overflow-hidden bg-track/45 py-1 md:h-8 md:py-0">
                    {/* Vertical gridlines */}
                    {ticks.map((tick) => (
                      <div
                        key={tick}
                        className="pointer-events-none absolute top-0 bottom-0 w-px bg-divider/35"
                        style={{ left: `${(tick / scaleMaxSeconds) * 100}%` }}
                      />
                    ))}

                    {/* Body TTK Outer Bar */}
                    <div
                      className="absolute top-1 bottom-1 left-0 border-r-2 border-fg-muted/80 bg-fg-muted/20 transition-all duration-200 ease-out"
                      style={{ width: `${Math.max(0.8, bodyPct)}%` }}
                      title={`Body TTK: ${fmtSec(row.bodyTtk)} (${row.bodyStk}B)`}
                    />

                    {/* Optimal TTK Inner Rarity-Colored Bar */}
                    <div
                      className="absolute top-1.5 bottom-1.5 left-0 transition-all duration-200 ease-out"
                      style={{
                        width: `${Math.max(row.optimalOneTap && row.optimalTtk === 0 ? 1.5 : 1.0, optPct)}%`,
                        backgroundColor: row.tier.color,
                      }}
                    />

                    {/* Stock Base Optimal TTK Marker */}
                    {hasModDelta && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-fg shadow-[0_0_4px_#000]"
                        style={{ left: `${baseOptPct}%` }}
                        title={`Base Stock Optimal TTK: ${fmtSec(row.baseOptimalTtk)}`}
                      />
                    )}

                    {/* Inline Badges on Bar */}
                    <div className="relative z-10 mx-1.5 flex flex-wrap items-center gap-1.5 text-[0.7rem] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:ml-2 sm:gap-2 sm:text-xs">
                      <span className="bg-surface-dark/85 px-1.5 py-0.5 font-uav text-fg tabular-nums">
                        {fmtSec(row.optimalTtk)}
                      </span>
                      {row.optimalOneTap && (
                        <span className="bg-[#d0ff0b] px-1.5 py-0.5 font-display text-[0.62rem] font-bold text-black uppercase sm:text-[0.65rem]">
                          1-TAP
                        </span>
                      )}
                      {hasModDelta && (
                        <span
                          className={[
                            'bg-surface-dark/90 px-1 py-0.5 font-uav tabular-nums',
                            isFaster ? 'text-stat-up' : 'text-stat-down',
                          ].join(' ')}
                        >
                          {fmtDelta(row.optimalDelta)}
                          <TrendArrow up={isFaster} small />
                        </span>
                      )}
                      {row.reloadsRequired > 0 && (
                        <span className="bg-surface-dark/90 px-1 py-0.5 text-[0.65rem] text-stat-down">
                          +{row.reloadsRequired} RELOAD
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Mobile Sub-row: STK Mix + Expandable Implant Details on Tap */}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[0.72rem] text-fg-subtle tabular-nums md:hidden">
                    {shotsMetaText}
                    <span className="text-[0.68rem] text-fg-subtle/80">
                      {row.tier.effectiveShieldHp > 0 ? `120 + ${row.tier.effectiveShieldHp} Shield` : 'Base HP'}
                    </span>
                  </div>

                  {/* Desktop Right Column: Exact STK & Headshot Ratio Readout */}
                  <div className="hidden md:flex md:flex-col md:items-end md:justify-center md:gap-0.5">
                    <div className="flex items-center gap-1.5 font-uav text-sm text-fg tabular-nums">
                      <span>{fmtSec(row.optimalTtk)}</span>
                      <span className="text-xs text-fg-subtle">/</span>
                      <span className="text-xs text-fg-muted">{fmtSec(row.bodyTtk)}</span>
                    </div>
                    <div className="text-xs text-fg-subtle tabular-nums">{shotsMetaText}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Hover / Tap Shield Implant Reference Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-divider/40 pt-2.5 text-xs leading-relaxed text-fg-subtle">
            {activeTier ? (
              <p>
                <strong style={{ color: activeTier.tier.color }}>{activeTier.tier.label}</strong> (
                {activeTier.tier.totalEhp} EHP):{' '}
                {activeTier.tier.items.length > 0
                  ? activeTier.tier.items.join(' · ')
                  : 'Runner with depleted shields or no shield charge.'}{' '}
                — Optimal requires{' '}
                <strong className="text-fg">
                  {activeTier.critShotsRequired} head + {activeTier.bodyShotsAllowed} body
                </strong>{' '}
                ({activeTier.critRatioPct}% crit accuracy).
              </p>
            ) : (
              <p>
                {isMobile ? 'Tap' : 'Hover'} any shield row for matching Marathon shield implants
                (Protector V1–V3, Reinforced Shields V1–V2, Spectre Armor) &amp; crit accuracy forgiveness.
              </p>
            )}
          </div>
        </div>
      ) : (
        /* VIEW 2: MULTI-SHIELD RANGE FALLOFF SVG CURVE */
        <div className="mt-3.5 sm:mt-4">
          <RangeFalloffChart
            summary={summary}
            isMobile={isMobile}
            hoverIdx={hoverDistIdx}
            onHoverIdx={setHoverDistIdx}
            selectedDistance={distanceMeters}
            onSelectDistance={(d) => setDistanceMeters(Math.round(d))}
          />
        </div>
      )}
    </section>
  );
}

function RangeFalloffChart({
  summary,
  isMobile,
  hoverIdx,
  onHoverIdx,
  selectedDistance,
  onSelectDistance,
}: {
  summary: ReturnType<typeof computeWeaponPvpTtk>;
  isMobile: boolean;
  hoverIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
  selectedDistance: number;
  onSelectDistance: (dist: number) => void;
}) {
  const pts = summary.distanceCurve;
  const maxDist = pts[pts.length - 1]?.distance ?? 100;

  // Deduplicate 200 EHP Superior & Prestige line by plotting distinct shield EHP curves (120, 140, 160, 180, 200)
  const plotTiers = summary.tiers.filter((t) => t.tier.id !== 'prestige');

  const maxY = React.useMemo(() => {
    let m = 0.8;
    for (const p of pts) {
      for (const t of plotTiers) {
        m = Math.max(m, p.optimalByTier[t.tier.id] ?? 0);
      }
    }
    return Math.ceil(m * 4) / 4;
  }, [pts, plotTiers]);

  // Adaptive SVG viewBox: compact 400x236 on mobile (no horizontal scroll, crisp native text sizes!), 780x264 on desktop
  const W = isMobile ? 400 : 780;
  const H = isMobile ? 236 : 264;
  const PAD_L = isMobile ? 54 : 76;
  const PAD_R = isMobile ? 14 : 24;
  const PAD_T = isMobile ? 22 : 18;
  const PAD_B = isMobile ? 30 : 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xOf = (d: number) => PAD_L + (d / Math.max(1, maxDist)) * plotW;
  const yOf = (sec: number) => PAD_T + plotH - (Math.min(maxY, sec) / Math.max(0.1, maxY)) * plotH;

  const yFracs = isMobile ? [0, 0.3333, 0.6667, 1] : [0, 0.25, 0.5, 0.75, 1];
  const xFracs = isMobile ? [0, 0.3333, 0.6667, 1] : [0, 0.25, 0.5, 0.75, 1];
  const yTicks = yFracs.map((f) => Number((maxY * f).toFixed(2)));
  const xTicks = xFracs.map((f) => Math.round(maxDist * f));

  const activePoint = hoverIdx !== null ? pts[hoverIdx] : null;

  const scrubAtClientX = (svgEl: SVGSVGElement, clientX: number) => {
    const rect = svgEl.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(0, Math.min(1, (relX - PAD_L) / plotW));
    const idx = Math.round(clamped * (pts.length - 1));
    onHoverIdx(idx);
    return pts[idx];
  };

  // Prevent Range & Falloff End labels from overlapping on narrow charts
  const rangeX = xOf(summary.rangeStart);
  const falloffX = xOf(summary.rangeEnd);
  const markersClose = Math.abs(falloffX - rangeX) < (isMobile ? 95 : 110);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative w-full overflow-hidden border border-divider/50 bg-bg/60 p-1.5 sm:p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Optimal PvP TTK across distance by shield tier"
          className="h-auto w-full touch-pan-y select-none"
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') onHoverIdx(null);
          }}
          onPointerDown={(e) => {
            const pt = scrubAtClientX(e.currentTarget, e.clientX);
            if (e.pointerType !== 'mouse' && pt) {
              onSelectDistance(pt.distance);
            }
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' || e.buttons > 0) {
              const pt = scrubAtClientX(e.currentTarget, e.clientX);
              if (e.pointerType !== 'mouse' && pt) {
                onSelectDistance(pt.distance);
              }
            }
          }}
          onClick={(e) => {
            const pt = scrubAtClientX(e.currentTarget, e.clientX);
            if (pt) onSelectDistance(pt.distance);
          }}
        >
          {/* Horizontal Y gridlines */}
          {yTicks.map((yt, idx) => (
            <g key={`${yt}-${idx}`}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={yOf(yt)}
                y2={yOf(yt)}
                stroke="#3f3f47"
                strokeOpacity={0.45}
                strokeWidth={1}
              />
              <text
                x={PAD_L - 5}
                y={yOf(yt) + 3.5}
                textAnchor="end"
                fill="#8a8e9b"
                fontSize={isMobile ? 9.5 : 11}
                fontFamily="var(--font-uav)"
              >
                {yt.toFixed(2)}s
              </text>
            </g>
          ))}

          {/* X axis distance ticks */}
          {xTicks.map((xt, idx) => (
            <g key={`${xt}-${idx}`}>
              <line
                x1={xOf(xt)}
                x2={xOf(xt)}
                y1={PAD_T}
                y2={PAD_T + plotH}
                stroke="#3f3f47"
                strokeOpacity={0.25}
                strokeWidth={1}
              />
              <text
                x={xOf(xt)}
                y={H - 8}
                textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
                fill="#8a8e9b"
                fontSize={isMobile ? 9.5 : 11}
                fontFamily="var(--font-uav)"
              >
                {xt}M
              </text>
            </g>
          ))}

          {/* Falloff Start & Falloff End vertical markers */}
          {summary.rangeStart <= maxDist && (
            <g>
              <line
                x1={rangeX}
                x2={rangeX}
                y1={PAD_T}
                y2={PAD_T + plotH}
                stroke="#00e3b9"
                strokeDasharray="4 3"
                strokeWidth={1.25}
              />
              <text
                x={markersClose ? Math.max(PAD_L + 2, rangeX - 4) : rangeX + 4}
                y={PAD_T - 5}
                textAnchor={markersClose ? 'end' : 'start'}
                fill="#00e3b9"
                fontSize={isMobile ? 9.5 : 10}
                fontFamily="var(--font-sans)"
              >
                {isMobile ? `${summary.rangeStart.toFixed(0)}m` : `Range ${summary.rangeStart.toFixed(0)}m`}
              </text>
            </g>
          )}

          {summary.rangeEnd <= maxDist && (
            <g>
              <line
                x1={falloffX}
                x2={falloffX}
                y1={PAD_T}
                y2={PAD_T + plotH}
                stroke="#e00254"
                strokeDasharray="4 3"
                strokeWidth={1.25}
              />
              <text
                x={markersClose ? Math.min(W - PAD_R - 2, falloffX + 4) : falloffX - 4}
                y={PAD_T - 5}
                textAnchor={markersClose ? 'start' : 'end'}
                fill="#e00254"
                fontSize={isMobile ? 9.5 : 10}
                fontFamily="var(--font-sans)"
              >
                {isMobile
                  ? `End ${summary.rangeEnd.toFixed(0)}m`
                  : `Falloff End ${summary.rangeEnd.toFixed(0)}m`}
              </text>
            </g>
          )}

          {/* Selected distance indicator */}
          {selectedDistance > 0 && selectedDistance <= maxDist && (
            <line
              x1={xOf(selectedDistance)}
              x2={xOf(selectedDistance)}
              y1={PAD_T}
              y2={PAD_T + plotH}
              stroke="#d0ff0b"
              strokeWidth={1.5}
            />
          )}

          {/* Shield Tier Step/Polyline Curves */}
          {plotTiers.map((t) => {
            const pathD = pts
              .map((p, idx) => {
                const x = xOf(p.distance);
                const y = yOf(p.optimalByTier[t.tier.id] ?? 0);
                return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <path
                key={t.tier.id}
                d={pathD}
                fill="none"
                stroke={t.tier.color}
                strokeWidth={isMobile ? 2.0 : 2.2}
              />
            );
          })}

          {/* Hover / Touch Scrub Line & Dots */}
          {activePoint && (
            <g>
              <line
                x1={xOf(activePoint.distance)}
                x2={xOf(activePoint.distance)}
                y1={PAD_T}
                y2={PAD_T + plotH}
                stroke="#e3e5e4"
                strokeOpacity={0.7}
                strokeWidth={1}
              />
              {plotTiers.map((t) => (
                <circle
                  key={t.tier.id}
                  cx={xOf(activePoint.distance)}
                  cy={yOf(activePoint.optimalByTier[t.tier.id] ?? 0)}
                  r={isMobile ? 3 : 3.5}
                  fill={t.tier.color}
                  stroke="#08080a"
                  strokeWidth={1.5}
                />
              ))}
            </g>
          )}
        </svg>
      </div>

      {/* Live Scrub Readout (Responsive Grid on Mobile!) */}
      <div className="flex flex-col gap-2 text-xs text-fg-subtle">
        {activePoint ? (
          <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <span className="font-uav text-fg">
              @ {activePoint.distance.toFixed(1)}M ({Math.round(activePoint.damageMultiplier * 100)}% DMG):
            </span>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              {plotTiers.map((t) => (
                <span key={t.tier.id} className="flex items-center gap-1.5">
                  <span className="inline-block size-2 shrink-0" style={{ backgroundColor: t.tier.color }} />
                  <span className="text-fg-soft">
                    {t.tier.id === 'superior' ? '200 HP' : `${t.tier.totalEhp} HP`}:
                  </span>
                  <strong className="font-uav text-fg tabular-nums">
                    {(activePoint.optimalByTier[t.tier.id] ?? 0).toFixed(2)}S
                  </strong>
                </span>
              ))}
            </div>
          </div>
        ) : (
          <span>
            {isMobile
              ? 'Tap or drag across chart to inspect Optimal TTK at any engagement distance.'
              : 'Move cursor across chart to inspect Optimal TTK at any engagement range (click to lock distance slider).'}
          </span>
        )}
      </div>
    </div>
  );
}
