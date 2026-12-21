import React from 'react';
import type { CardData, RichTextNode } from '../types';
import { ICON_LABELS, rarityCssVar, resolveIcon } from '../lib/icons';
import type { StatDeltaPart } from '../engine/stats';

export const SituationalCardsContext = React.createContext<Map<string, CardData>>(new Map());

export function TrendArrow({
  up,
  left = false,
  small = false,
}: {
  up: boolean;
  left?: boolean;
  small?: boolean;
}) {
  const src = resolveIcon(up ? 'arrow_upper' : 'arrow_lower');
  if (!src) return null;
  return (
    <img
      src={src}
      alt={up ? 'Increase' : 'Decrease'}
      className={[
        'inline',
        small ? '-my-1 -mr-1 size-3 translate-y-[0.1em] align-text-top' : '-m-1 -mt-1.5 size-4.5',
        left ? '-mr-1' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function SituationalSourceBadge({ source }: { source?: string }) {
  const cardsMap = React.useContext(SituationalCardsContext);
  const info = React.useMemo(() => {
    if (!source) return null;
    const card = cardsMap.get(source);
    return {
      rarity: card?.rarity ?? 'Standard',
      icon: card?.type ?? 'weapon',
    };
  }, [cardsMap, source]);

  if (!info) {
    return (
      <span
        role="img"
        aria-label="Situational"
        className="mr-0.5 inline-block size-2 bg-fg align-middle"
      />
    );
  }

  return (
    <span
      role="img"
      aria-label="Situational"
      className="mr-1 inline-flex size-3.5 items-center justify-center bg-(--rarity)"
      style={{ '--rarity': rarityCssVar(info.rarity) } as React.CSSProperties}
    >
      <img width={40} height={40} alt="" src={resolveIcon(info.icon)} className="w-2.75" />
    </span>
  );
}

export function DeltaPartsText({
  parts,
  parens = false,
}: {
  parts: StatDeltaPart[];
  parens?: boolean;
}) {
  if (!parts.length) return null;
  return (
    <>
      {parens && '('}
      {parts.map((part, idx) => (
        <span
          key={`${part.delta}-${idx}`}
          className={[idx > 0 ? 'ml-[1ch]' : '', part.up ? 'text-stat-up' : 'text-stat-down']
            .filter(Boolean)
            .join(' ')}
        >
          {part.situational && <SituationalSourceBadge source={part.source} />}
          {part.delta}
        </span>
      ))}
      {parens && ')'}
    </>
  );
}

export function RichText({ nodes }: { nodes?: RichTextNode[] | null }) {
  if (!nodes?.length) return null;
  return (
    <>
      {nodes.map((node, i) => {
        if (node.kind === 'br') return <br key={i} />;
        if (node.kind === 'glyph') {
          return <TrendArrow key={i} up={node.glyph === 'arrow_up'} left />;
        }
        if (node.kind === 'icon') {
          const iconUrl = resolveIcon(node.icon);
          return (
            <span
              key={i}
              role="img"
              aria-label={ICON_LABELS[node.icon] ?? node.icon}
              className="-mt-0.5 -mr-2 inline-block size-4.5 bg-current align-middle mask-contain mask-center mask-no-repeat"
              style={{
                color: node.color ?? undefined,
                maskImage: iconUrl ? `url(${iconUrl})` : undefined,
                WebkitMaskImage: iconUrl ? `url(${iconUrl})` : undefined,
              }}
            />
          );
        }
        return (
          <span key={i} style={node.color ? { color: node.color } : undefined}>
            {node.text}
          </span>
        );
      })}
    </>
  );
}
