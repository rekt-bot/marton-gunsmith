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
  const [viewMode, setViewMode] = React.useState<'bars' | 'distance'>('bars');
  const [distanceMeters, setDistanceMeters] = React.useState<number>(0);
  const [chargeMode, setChargeMode] = React.useState<ChargeFireMode>('tap');
  const [includeInitialCharge, setIncludeInitialCharge] = React.useState<boolean>(true);
  const [spoolMode, setSpoolMode] = React.useState<SpoolMode>('ramping');
  const [hoveredTierId, setHoveredTierId] = React.useState<string | null>(null);
  const [hoverDistIdx, setHoverDistIdx] = React.useState<number | null>(null);

  // Reset distance & charge stage when switching weapons
  React.useEffect(() => {
    setDistanceMeters(0);
    setChargeMode('tap');
    setIncludeInitialCharge(true);
    setSpoolMode('ramping');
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
  const hoveredTier = summary.tiers.find((t) => t.tier.id === hoveredTierId) ?? null;

  // Tick marks for horizontal bar scale
  const ticks = React.useMemo(() => {
    const maxS = summary.maxChartSeconds;
    const step = maxS <= 1.5 ? 0.25 : maxS <= 3.0 ? 0.5 : 1.0;
    const arr: number[] = [];
    for (let v = 0; v <= maxS + 1e-6; v += step) {
      arr.push(Number(v.toFixed(2)));
    }
    return arr;
  }, [summary.maxChartSeconds]);

  const toggleBtnClass = (active: boolean) =>
    [
      'cursor-pointer border px-2.5 py-1 text-sm transition-colors',
      active
        ? 'border-fg bg-fg text-bg font-semibold'
        : 'border-divider bg-surface text-fg-soft hover:border-fg-muted',
    ].join(' ');

  return (
    <section
      aria-labelledby="pvp-ttk-heading"
      className="mt-8 border border-divider bg-surface-dark p-4 sm:p-5 [grid-area:ttk]"
    >
      {/* Top Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-divider/60 pb-3.5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="inline-block size-2.5 bg-[#d0ff0b]" aria-hidden="true" />
            <h2
              id="pvp-ttk-heading"
              className="font-display text-lg tracking-wide text-fg uppercase"
            >
              PvP Time-To-Kill (TTK) vs Shield Tiers
            </h2>
          </div>
          <p className="mt-1 text-sm text-fg-subtle">
            Runner Base <span className="text-fg-soft">120 HP</span> + Modular Shields (
            <span className="text-fg-soft">+20 HP / slot</span>) ·{' '}
            <span className="text-fg">
              {Number(summary.perShotBodyDamage.toFixed(2))} body
            </span>{' '}
            /{' '}
            <span className="text-stat-up">
              {Number(summary.perShotCritDamage.toFixed(2))} crit ({summary.precisionMultiplier.toFixed(2)}×)
            </span>
            {summary.pelletCount > 1 && (
              <span className="text-fg-muted"> · {summary.pelletCount.toFixed(0)} pellets/shot</span>
            )}
            {summary.burstSize > 1 && (
              <span className="text-fg-muted">
                {' '}
                · {summary.burstSize}-rd burst ({(summary.interBurstDelay * 1000).toFixed(0)}ms delay)
              </span>
            )}
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="TTK chart view">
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
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-divider/40 pb-3.5 text-sm">
        {/* Distance Slider */}
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="ttk-distance-slider" className="text-fg-subtle">
            DISTANCE
          </label>
          <input
            id="ttk-distance-slider"
            type="range"
            min={0}
            max={maxDistSlider}
            step={1}
            value={distanceMeters}
            onChange={(e) => setDistanceMeters(e.currentTarget.valueAsNumber)}
            className="stacks w-36 sm:w-44"
            style={
              {
                '--fill': `${(distanceMeters / maxDistSlider) * 100}%`,
              } as React.CSSProperties
            }
          />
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

        {/* Archetype-specific controls */}
        <div className="flex flex-wrap items-center gap-2">
          {summary.hasOptionalChargeStages && (
            <div className="flex items-center gap-1" role="group" aria-label="Charge fire mode">
              <span className="mr-1 text-xs text-fg-subtle uppercase">FIRE MODE</span>
              <button
                type="button"
                onClick={() => setChargeMode('tap')}
                className={toggleBtnClass(chargeMode === 'tap')}
              >
                Tap-Fire
              </button>
              {chargeStages.map((st) => (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => setChargeMode(`stage-${st.stage}`)}
                  className={toggleBtnClass(chargeMode === `stage-${st.stage}`)}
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
              className={toggleBtnClass(includeInitialCharge)}
            >
              {includeInitialCharge
                ? `+ Pre-Charge (${summary.activeChargeSeconds.toFixed(2)}S)`
                : 'Pre-Charged Peek (0.00S)'}
            </button>
          )}

          {summary.hasVariableRpm && (
            <div className="flex items-center gap-1" role="group" aria-label="Rate of fire spool mode">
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
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-fg-subtle">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-5 bg-[#01df83]" />
            <span className="text-fg-soft">Optimal TTK (Precision)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-5 border border-fg-muted/60 bg-fg-muted/20" />
            <span className="text-fg-soft">Bodyshot TTK</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-0.5 bg-fg" />
            <span>Stock Base TTK (when modified)</span>
          </span>
        </div>
        <span>
          Effective Range: <strong className="text-fg-soft">{summary.rangeStart.toFixed(1)}M</strong> ·
          Falloff End: <strong className="text-fg-soft">{summary.rangeEnd.toFixed(1)}M</strong>
        </span>
      </div>

      {/* VIEW 1: SHIELD TIER GRAPH + BREAKPOINT MATRIX */}
      {viewMode === 'bars' ? (
        <div className="mt-4">
          {/* Scale Header */}
          <div className="grid grid-cols-[9.5rem_1fr] items-end gap-3 pb-1.5 text-xs text-fg-subtle sm:grid-cols-[13rem_1fr_11.5rem]">
            <span>SHIELD TIER / EHP</span>
            <div className="relative h-4">
              {ticks.map((tick) => {
                const leftPct = (tick / summary.maxChartSeconds) * 100;
                return (
                  <span
                    key={tick}
                    className="absolute bottom-0 -translate-x-1/2 font-uav text-[0.72rem] tabular-nums"
                    style={{ left: `${Math.min(98, Math.max(2, leftPct))}%` }}
                  >
                    {tick.toFixed(2)}S
                  </span>
                );
              })}
            </div>
            <span className="hidden text-right sm:block">OPTIMAL / MIX / BODY</span>
          </div>

          {/* Bars Rows */}
          <div className="flex flex-col divide-y divide-divider/35 border-t border-divider/60">
            {summary.tiers.map((row: TierTtkResult) => {
              const optPct = Math.min(100, (row.optimalTtk / summary.maxChartSeconds) * 100);
              const bodyPct = Math.min(100, (row.bodyTtk / summary.maxChartSeconds) * 100);
              const baseOptPct = Math.min(100, (row.baseOptimalTtk / summary.maxChartSeconds) * 100);
              const hasModDelta = Math.abs(row.optimalDelta) > 0.004;
              const isFaster = row.optimalDelta < -0.004;

              return (
                <div
                  key={row.tier.id}
                  onPointerEnter={() => setHoveredTierId(row.tier.id)}
                  onPointerLeave={() => setHoveredTierId((prev) => (prev === row.tier.id ? null : prev))}
                  className="group grid grid-cols-[9.5rem_1fr] items-center gap-3 py-2.5 transition-colors hover:bg-surface/60 sm:grid-cols-[13rem_1fr_11.5rem]"
                >
                  {/* Left: Shield Label & EHP */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-7 w-1.5 shrink-0"
                      style={{ backgroundColor: row.tier.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-fg">
                          {row.tier.shortLabel}
                        </span>
                      </div>
                      <p className="truncate text-xs text-fg-subtle">
                        <span className="font-uav text-fg-soft">{row.tier.totalEhp}</span> HP
                        {row.tier.effectiveShieldHp > 0 ? ` (120+${row.tier.effectiveShieldHp})` : ' (120)'}
                      </p>
                    </div>
                  </div>

                  {/* Center: Dual Bar Chart (Body background bar + Optimal foreground rarity bar + Stock baseline marker) */}
                  <div className="relative flex h-8 items-center bg-track/45 px-0">
                    {/* Vertical gridlines */}
                    {ticks.map((tick) => (
                      <div
                        key={tick}
                        className="pointer-events-none absolute top-0 bottom-0 w-px bg-divider/35"
                        style={{ left: `${(tick / summary.maxChartSeconds) * 100}%` }}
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
                        width: `${Math.max(row.optimalOneTap && row.optimalTtk === 0 ? 1.2 : 1.0, optPct)}%`,
                        backgroundColor: row.tier.color,
                      }}
                    />

                    {/* Stock Base Optimal TTK Marker (when mods or situational perks change TTK) */}
                    {hasModDelta && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-fg shadow-[0_0_4px_#000]"
                        style={{ left: `${baseOptPct}%` }}
                        title={`Base Stock Optimal TTK: ${fmtSec(row.baseOptimalTtk)}`}
                      />
                    )}

                    {/* Inline Badge on Bar */}
                    <div className="relative z-10 ml-2 flex items-center gap-2 text-xs drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      <span className="bg-surface-dark/85 px-1.5 py-0.5 font-uav text-fg tabular-nums">
                        {fmtSec(row.optimalTtk)}
                      </span>
                      {row.optimalOneTap && (
                        <span className="bg-[#d0ff0b] px-1.5 py-0.5 font-display text-[0.65rem] font-bold text-black uppercase">
                          1-TAP
                        </span>
                      )}
                      {hasModDelta && (
                        <span
                          className={[
                            'bg-surface-dark/90 px-1 py-0.5 font-uav text-xs tabular-nums',
                            isFaster ? 'text-stat-up' : 'text-stat-down',
                          ].join(' ')}
                        >
                          {fmtDelta(row.optimalDelta)}
                          <TrendArrow up={isFaster} small />
                        </span>
                      )}
                      {row.reloadsRequired > 0 && (
                        <span className="bg-stat-down/20 px-1 py-0.5 text-[0.68rem] text-stat-down">
                          +{row.reloadsRequired} RELOAD
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right: Exact STK & Headshot Ratio Readout */}
                  <div className="col-span-2 flex items-center justify-between gap-2 pl-4 text-xs sm:col-span-1 sm:flex-col sm:items-end sm:justify-center sm:gap-0.5 sm:pl-0">
                    <div className="flex items-center gap-1.5 font-uav text-sm text-fg tabular-nums">
                      <span>{fmtSec(row.optimalTtk)}</span>
                      <span className="text-xs text-fg-subtle">/</span>
                      <span className="text-xs text-fg-muted">{fmtSec(row.bodyTtk)}</span>
                    </div>
                    <div className="text-xs text-fg-subtle tabular-nums">
                      {summary.precisionMultiplier > 1.001 ? (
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
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Hover / Active Shield Implant Reference Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-divider/40 pt-2.5 text-xs text-fg-subtle">
            {hoveredTier ? (
              <p>
                <strong style={{ color: hoveredTier.tier.color }}>{hoveredTier.tier.label}</strong> (
                {hoveredTier.tier.totalEhp} EHP):{' '}
                {hoveredTier.tier.items.length > 0
                  ? hoveredTier.tier.items.join(' · ')
                  : 'Runner with depleted shields or no shield charge.'}{' '}
                — Optimal requires{' '}
                <strong className="text-fg">
                  {hoveredTier.critShotsRequired} head + {hoveredTier.bodyShotsAllowed} body
                </strong>{' '}
                ({hoveredTier.critRatioPct}% crit accuracy).
              </p>
            ) : (
              <p>
                Hover any shield row for matching Marathon shield implants (Protector V1–V3, Reinforced
                Shields V1–V2, Spectre Armor) & exact crit accuracy forgiveness.
              </p>
            )}
          </div>
        </div>
      ) : (
        /* VIEW 2: MULTI-SHIELD RANGE FALLOFF SVG CURVE */
        <div className="mt-4">
          <RangeFalloffChart
            summary={summary}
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
  hoverIdx,
  onHoverIdx,
  selectedDistance,
  onSelectDistance,
}: {
  summary: ReturnType<typeof computeWeaponPvpTtk>;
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

  const W = 780;
  const H = 264;
  const PAD_L = 76;
  const PAD_R = 24;
  const PAD_T = 18;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xOf = (d: number) => PAD_L + (d / Math.max(1, maxDist)) * plotW;
  const yOf = (sec: number) => PAD_T + plotH - (Math.min(maxY, sec) / Math.max(0.1, maxY)) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Number((maxY * f).toFixed(2)));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxDist * f));

  const activePoint = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative w-full overflow-x-auto border border-divider/50 bg-bg/60 p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Optimal PvP TTK across distance by shield tier"
          className="h-auto w-full min-w-[460px] select-none"
          onPointerLeave={() => onHoverIdx(null)}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const clamped = Math.max(0, Math.min(1, (relX - PAD_L) / plotW));
            const idx = Math.round(clamped * (pts.length - 1));
            onHoverIdx(idx);
          }}
          onClick={() => {
            if (activePoint) onSelectDistance(activePoint.distance);
          }}
        >
          {/* Horizontal Y gridlines */}
          {yTicks.map((yt) => (
            <g key={yt}>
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
                x={PAD_L - 6}
                y={yOf(yt) + 4}
                textAnchor="end"
                fill="#8a8e9b"
                fontSize={11}
                fontFamily="var(--font-uav)"
              >
                {yt.toFixed(2)}s
              </text>
            </g>
          ))}

          {/* X axis distance ticks */}
          {xTicks.map((xt) => (
            <g key={xt}>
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
                y={H - 10}
                textAnchor="middle"
                fill="#8a8e9b"
                fontSize={11}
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
                x1={xOf(summary.rangeStart)}
                x2={xOf(summary.rangeStart)}
                y1={PAD_T}
                y2={PAD_T + plotH}
                stroke="#00e3b9"
                strokeDasharray="4 3"
                strokeWidth={1.25}
              />
              <text
                x={xOf(summary.rangeStart) + 4}
                y={PAD_T + 11}
                fill="#00e3b9"
                fontSize={10}
                fontFamily="var(--font-sans)"
              >
                Range {summary.rangeStart.toFixed(0)}m
              </text>
            </g>
          )}

          {summary.rangeEnd <= maxDist && (
            <g>
              <line
                x1={xOf(summary.rangeEnd)}
                x2={xOf(summary.rangeEnd)}
                y1={PAD_T}
                y2={PAD_T + plotH}
                stroke="#e00254"
                strokeDasharray="4 3"
                strokeWidth={1.25}
              />
              <text
                x={xOf(summary.rangeEnd) - 4}
                y={PAD_T + 11}
                textAnchor="end"
                fill="#e00254"
                fontSize={10}
                fontFamily="var(--font-sans)"
              >
                Falloff End {summary.rangeEnd.toFixed(0)}m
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
                strokeWidth={2.2}
              />
            );
          })}

          {/* Hover Scrub Line & Dots */}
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
                  r={3.5}
                  fill={t.tier.color}
                  stroke="#08080a"
                  strokeWidth={1.5}
                />
              ))}
            </g>
          )}
        </svg>
      </div>

      {/* Live Scrub Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-subtle">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-uav text-fg">
              @ {activePoint.distance.toFixed(1)}M ({Math.round(activePoint.damageMultiplier * 100)}% DMG):
            </span>
            {plotTiers.map((t) => (
              <span key={t.tier.id} className="flex items-center gap-1">
                <span className="inline-block size-2" style={{ backgroundColor: t.tier.color }} />
                <span className="text-fg-soft">
                  {t.tier.id === 'superior' ? 'Sup/Prest (200)' : `${t.tier.totalEhp}`}:
                </span>
                <strong className="font-uav text-fg">
                  {(activePoint.optimalByTier[t.tier.id] ?? 0).toFixed(2)}S
                </strong>
              </span>
            ))}
          </div>
        ) : (
          <span>
            Move cursor across chart to inspect Optimal TTK at any engagement range (click to lock distance
            slider).
          </span>
        )}
      </div>
    </div>
  );
}
