import React from 'react';
import type { StatDeltaPart } from '../engine/stats';
import { DeltaPartsText, TrendArrow } from './RichText';

export interface StatBarChange {
  parts: StatDeltaPart[];
  up: boolean;
  fill?: number;
  builtFill?: number;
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
}: {
  label: string;
  value?: string;
  fill?: number;
  change?: StatBarChange;
  icon?: string;
  first?: boolean;
  animate?: boolean;
  small?: boolean;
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
        {value !== undefined && (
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
        )}
      </div>
      {fill !== undefined && (
        <div className="relative mt-1 h-1 w-full overflow-hidden bg-track">
          <div
            className={`absolute inset-0 origin-left bg-fg-muted ${animClass}`}
            style={{ transform: `translateX(0%) scaleX(${minBaseBuilt / 100})` }}
          />
          <div
            className={`absolute inset-0 origin-left ${builtBarClass} ${animClass}`}
            style={{
              transform: `translateX(${minBaseBuilt}%) scaleX(${(maxBaseBuilt - minBaseBuilt) / 100})`,
            }}
          />
          <div
            className={`absolute inset-0 origin-left ${sitBarClass} ${animClass}`}
            style={{
              transform: `translateX(${minBuiltFinal}%) scaleX(${(maxBuiltFinal - minBuiltFinal) / 100})`,
            }}
          />
        </div>
      )}
    </>
  );
}
