import React from 'react';
import type { StatDeltaPart } from '../engine/stats';
import { DeltaPartsText, TrendArrow } from './RichText';

export interface StatBarChange {
  parts: StatDeltaPart[];
  up: boolean;
  fill?: number;
  builtFill?: number;
}

export interface StatBarCollapsible {
  collapsed: boolean;
  onToggle: () => void;
  controlsId: string;
}

export function StatBar({
  label,
  value,
  fill,
  change,
  icon,
  first = false,
  animate = false,
  small = false,
  collapsible,
}: {
  label: string;
  value?: string;
  fill?: number;
  change?: StatBarChange;
  icon?: string;
  first?: boolean;
  animate?: boolean;
  small?: boolean;
  collapsible?: StatBarCollapsible;
}) {
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const baseFill = clamp(fill ?? 0);
  const finalFill = clamp(change?.fill ?? fill ?? 0);
  const builtFill = clamp(change?.builtFill ?? change?.fill ?? fill ?? 0);

  const builtUp = builtFill === finalFill ? (change?.up ?? true) : builtFill > baseFill;
  const builtBarClass = builtUp ? 'bg-stat-up' : 'bg-stat-down';
  const sitBarClass = finalFill >= builtFill ? 'bg-stat-up' : 'bg-stat-down';

  const animClass = animate ? 'transition-transform duration-200 ease-out motion-reduce:transition-none' : '';

  const minBaseBuilt = Math.min(baseFill, builtFill);
  const maxBaseBuilt = Math.max(baseFill, builtFill);
  const minBuiltFinal = Math.min(builtFill, finalFill);
  const maxBuiltFinal = Math.max(builtFill, finalFill);

  const valueNode = value !== undefined && (
    <span
      className={[
        'font-uav',
        small ? 'text-[0.93rem]' : 'text-[1.08rem]',
        icon ? 'flex items-center gap-0.75' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && <img width={40} height={40} alt="" src={icon} className="w-5 invert" />}
      <span>
        {value}
        {change && <TrendArrow up={change.up} small />}
      </span>
    </span>
  );

  const barNode = fill !== undefined && (
    <span className="relative mt-1 block h-1 w-full overflow-hidden bg-track">
      <span
        className={`absolute inset-0 block origin-left bg-fg-muted ${animClass}`}
        style={{ transform: `translateX(0%) scaleX(${minBaseBuilt / 100})` }}
      />
      <span
        className={`absolute inset-0 block origin-left ${builtBarClass} ${animClass}`}
        style={{
          transform: `translateX(${minBaseBuilt}%) scaleX(${(maxBaseBuilt - minBaseBuilt) / 100})`,
        }}
      />
      <span
        className={`absolute inset-0 block origin-left ${sitBarClass} ${animClass}`}
        style={{
          transform: `translateX(${minBuiltFinal}%) scaleX(${(maxBuiltFinal - minBuiltFinal) / 100})`,
        }}
      />
    </span>
  );

  if (collapsible) {
    return (
      <button
        type="button"
        aria-expanded={!collapsible.collapsed}
        aria-controls={collapsible.controlsId}
        onClick={collapsible.onToggle}
        className={[
          'group block w-full cursor-pointer text-left focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-fg-muted',
          !first ? 'mt-1.5' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span className="flex items-end justify-between gap-2">
          <span className="flex flex-wrap items-center gap-x-2 text-lg">
            <span className="inline-flex items-center gap-2 transition-colors group-hover:text-white">
              <span>{label}</span>
              <svg
                viewBox="0 0 10 6"
                aria-hidden="true"
                className={[
                  'w-2.5 shrink-0 fill-current text-fg-subtle transition-transform duration-150 group-hover:text-fg motion-reduce:transition-none',
                  collapsible.collapsed ? '-rotate-90' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <path d="M0 0h10L5 6z" />
              </svg>
            </span>
            {change && change.parts.length > 0 && (
              <span>
                <DeltaPartsText parts={change.parts} />
              </span>
            )}
          </span>
          {valueNode}
        </span>
        {barNode}
      </button>
    );
  }

  return (
    <>
      <div className={['flex items-end justify-between', !first ? 'mt-1.5' : ''].filter(Boolean).join(' ')}>
        <p className="text-lg">
          {label}{' '}
          {change && change.parts.length > 0 && (
            <span className="ml-0.5">
              <DeltaPartsText parts={change.parts} />
            </span>
          )}
        </p>
        {valueNode}
      </div>
      {barNode}
    </>
  );
}
