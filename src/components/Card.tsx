import React from 'react';
import type { CardData, PerkGroup, Rarity } from '../types';
import { rarityCssVar, resolveIcon, withBase } from '../lib/icons';
import { formatStatNumber, getStatMeta } from '../engine/stats';
import { RichText, TrendArrow } from './RichText';
import { StatBar } from './StatBar';

export function ItemThumbTile({
  rarity = 'Standard',
  type,
  image,
  fill = false,
  compact = false,
  alt = '',
  className = '',
}: {
  rarity?: Rarity;
  type: string;
  image?: string | null;
  fill?: boolean;
  compact?: boolean;
  alt?: string;
  className?: string;
}) {
  return (
    <div
      className={[
        'relative bg-linear-120 from-(--rarity)/20 to-surface',
        compact ? 'to-80%' : 'to-70%',
        compact || fill ? 'aspect-square w-full' : 'size-18',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--rarity': rarityCssVar(rarity) } as React.CSSProperties}
    >
      {image && (
        <img
          src={withBase(image)}
          alt={alt}
          className={`absolute inset-0 m-auto ${compact ? 'size-9' : 'size-18 pt-1.75'} object-contain`}
        />
      )}
      {compact ? (
        <span
          role={alt && !image ? 'img' : undefined}
          aria-label={!image && alt ? alt : undefined}
          className="relative block size-2 bg-(--rarity)"
        />
      ) : (
        <span className="relative flex h-5 w-12 items-center justify-center bg-(--rarity)">
          <img width={40} height={40} src={resolveIcon(type)} alt={image ? '' : alt} className="w-5/12" />
        </span>
      )}
    </div>
  );
}

export function ModSlotTile({
  slot,
  mod,
  tile = false,
}: {
  slot: string;
  mod?: { rarity: Rarity; type: string; image?: string | null } | null;
  tile?: boolean;
}) {
  if (mod) {
    return (
      <ItemThumbTile
        compact={!tile}
        fill={tile}
        rarity={mod.rarity}
        type={mod.type}
        image={mod.image}
        alt={slot}
      />
    );
  }
  const emptyIcon = resolveIcon(`mod_${slot}_big`);
  if (tile) {
    return (
      <div className="flex aspect-square w-full items-center justify-center bg-surface">
        <img width={40} height={40} src={emptyIcon} alt={slot} className="w-2/5" />
      </div>
    );
  }
  return <img width={40} height={40} src={emptyIcon} alt={slot} className="mx-auto w-[64%]" />;
}

export function PerksList({ groups }: { groups?: PerkGroup[] | null }) {
  if (!groups?.length) return null;
  return (
    <div className="flex flex-col divide-y divide-divider/60 border-t border-divider/60">
      {groups.map((group) => (
        <section key={group.id} className="flex flex-col gap-2 py-2.5 first:pt-2 last:pb-0">
          {(group.name || (group.meta && group.meta.length > 0)) && (
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              {group.name && (
                <h4 className="font-display text-xs tracking-wide text-fg-soft uppercase">{group.name}</h4>
              )}
              {group.meta && group.meta.length > 0 && (
                <p className="text-xs text-fg-subtle">{group.meta.join(' · ')}</p>
              )}
            </div>
          )}
          {group.rules.map((rule) => (
            <div key={rule.id} className="flex flex-col gap-0.5">
              {(rule.passive || rule.meta.length > 0) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-fg-subtle">
                  {rule.passive && (
                    <span className="border border-divider px-1 text-xs tracking-wide text-fg-soft uppercase">
                      Passive
                    </span>
                  )}
                  {rule.meta.length > 0 && <span>{rule.meta.join(' · ')}</span>}
                </div>
              )}
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 text-fg-muted">
                {rule.effects.map((eff, idx) => (
                  <React.Fragment key={`${eff.label}-${idx}`}>
                    <dt className="min-w-0">{`└ ${eff.label}`}</dt>
                    <dd
                      className={[
                        'text-right tabular-nums',
                        eff.polarity === 'up'
                          ? 'text-stat-up'
                          : eff.polarity === 'down'
                            ? 'text-stat-down'
                            : 'text-fg',
                      ].join(' ')}
                    >
                      {eff.amount}
                    </dd>
                  </React.Fragment>
                ))}
              </dl>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function RarityRadioGroup<T extends { hash: string; rarity: Rarity }>({
  options,
  selected,
  name,
  disabled = false,
  onSelect,
}: {
  options: T[];
  selected: string;
  name?: string;
  disabled?: boolean;
  onSelect: (hash: string) => void;
}) {
  const getLabel = (opt: T) => {
    const same = options.filter((o) => o.rarity === opt.rarity);
    return same.length > 1 ? `${opt.rarity} ${same.indexOf(opt) + 1}` : opt.rarity;
  };
  return (
    <div className="flex sm:-mx-1" role="radiogroup" aria-label={`${name ?? ''} rarity`}>
      {options.map((opt) => {
        const checked = opt.hash === selected;
        const lbl = getLabel(opt);
        return (
          <button
            key={opt.hash}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={lbl}
            title={lbl}
            disabled={disabled}
            onClick={() => onSelect(opt.hash)}
            className="group cursor-pointer p-1"
            style={{ '--rarity': rarityCssVar(opt.rarity) } as React.CSSProperties}
          >
            <span
              className={[
                'block size-3 transition-opacity',
                checked
                  ? 'bg-(--rarity) outline outline-offset-2 outline-(--rarity)'
                  : disabled
                    ? 'opacity-35 outline -outline-offset-1 outline-(--rarity)'
                    : 'bg-(--rarity) opacity-35 group-hover:opacity-100',
              ].join(' ')}
            />
          </button>
        );
      })}
    </div>
  );
}

const OMIT_MOD_CHANGES = new Set(['Accuracy', 'Handling']);

export function RheaCard({ card, className = '' }: { card: CardData; className?: string }) {
  const rarity = card.rarity ?? 'Standard';
  const filteredChanges = React.useMemo(
    () => (card.changes ?? []).filter((c) => !OMIT_MOD_CHANGES.has(c.name)),
    [card.changes],
  );

  const weaponRows = React.useMemo(() => {
    const w = card.weapon;
    if (!w) return [];
    const fmt = (stat: string, val: number) => {
      const { unit, digits } = getStatMeta(stat);
      return formatStatNumber(val, unit, digits);
    };
    const isVolt = w.voltDrain !== undefined && w.voltDrain !== null;
    const list: { label: string; value: string; fill?: number; icon?: string }[] = [
      { label: 'Firepower', value: fmt('Firepower', w.firepower), fill: w.fills?.Firepower },
    ];
    if (w.accuracy !== undefined && w.accuracy !== null) {
      list.push({ label: 'Accuracy', value: fmt('Accuracy', w.accuracy), fill: w.fills?.Accuracy });
    }
    list.push({ label: 'Handling', value: fmt('Handling', w.handling), fill: w.fills?.Handling });
    if (w.spreadAngle !== undefined && w.spreadAngle !== null) {
      list.push({ label: 'Spread Angle', value: fmt('Spread Angle', w.spreadAngle) });
    }
    list.push({ label: 'Range', value: fmt('Range', w.range), fill: w.fills?.Range });
    list.push({
      label: isVolt ? 'Volt Drain' : 'Magazine',
      value: isVolt ? fmt('Volt Drain', w.voltDrain!) : fmt('Magazine', w.magazine ?? 0),
      icon: w.ammo ? resolveIcon(`ammo_${w.ammo}`) : undefined,
    });
    if (w.zoom !== undefined && w.zoom !== null) {
      list.push({ label: 'Zoom', value: fmt('Zoom', w.zoom) });
    }
    return list;
  }, [card.weapon]);

  const compatibleIcon = resolveIcon('compatible');

  return (
    <article
      className={[
        'max-w-90 overflow-hidden bg-surface-dark bg-linear-125 from-(--rarity)/15 via-(--rarity)/5 via-30% to-transparent',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--rarity': rarityCssVar(rarity) } as React.CSSProperties}
    >
      <header className="flex min-h-8 items-stretch justify-between bg-(--rarity) text-black [-webkit-text-stroke:0.025em_currentColor]">
        <div className="flex min-w-0 items-center">
          <div className="flex min-w-9 shrink-0 items-center justify-center gap-1 self-stretch border-r border-surface px-2">
            <img width={40} height={40} alt="" src={resolveIcon(card.type)} className="w-5" />
            {card.factionIcon && (
              <img width={40} height={40} alt="" src={resolveIcon(card.factionIcon)} className="w-5" />
            )}
          </div>
          <p className="min-w-0 translate-y-px px-2.5 py-1.5 text-lg">
            {rarity} {card.typeText ?? ''}
          </p>
        </div>
        {card.price !== undefined && card.price !== null && (
          <div className="flex shrink-0 items-center gap-0.75 py-1.5 pr-3">
            <img width={40} height={40} alt="Credits" src={resolveIcon('credit')} className="w-5" />
            <p className="translate-y-px text-lg whitespace-nowrap">{card.price.toLocaleString('en-US')}</p>
          </div>
        )}
      </header>

      <div className="p-3 text-fg">
        <div className="flex items-end gap-3">
          {card.implantIcon && (
            <img
              width={40}
              height={40}
              alt=""
              src={resolveIcon(card.implantIcon)}
              className="mt-3 w-7 self-start"
            />
          )}
          <h3 className="mt-2.5 font-display text-xl">{card.name.toUpperCase()}</h3>
          {card.stack && <span className="text-xl font-bold text-fg-subtle">{`×${card.stack}`}</span>}
        </div>

        {card.description && card.description.length > 0 && (
          <>
            <hr className="my-3 border-transparent" />
            <p className="text-lg text-fg-muted">
              <RichText nodes={card.description} />
            </p>
          </>
        )}

        {card.weapon && (
          <>
            <hr className="my-3 border-transparent" />
            {weaponRows.map((row, idx) => {
              const trend = card.weapon?.trends?.[row.label];
              const fill = trend?.baseFill ?? row.fill;
              const change = trend
                ? {
                    parts: [],
                    up: trend.up,
                    fill: trend.baseFill === undefined ? undefined : row.fill,
                  }
                : undefined;
              return (
                <div key={row.label} className="mb-2.5">
                  <StatBar
                    label={row.label}
                    value={row.value}
                    fill={fill}
                    change={change}
                    icon={row.icon}
                    first={idx === 0}
                    small
                  />
                </div>
              );
            })}
            <div className="mt-4 grid grid-cols-6 items-center gap-1">
              {card.weapon.mods.map((m, i) => (
                <ModSlotTile
                  key={`${m.slot}-${i}`}
                  slot={m.slot}
                  mod={m.preset ? { ...m.preset, type: `mod_${m.slot}` } : null}
                />
              ))}
              <img width={40} height={40} alt="" src={resolveIcon('mod_plus')} className="w-full" />
              <img
                width={40}
                height={40}
                alt="Ammo"
                src={resolveIcon(card.weapon.ammo ? `ammo_${card.weapon.ammo}_big` : 'ammo_empty_big')}
                className="w-full"
              />
            </div>
          </>
        )}

        {(card.traitName || (card.traitDescription && card.traitDescription.length > 0)) && (
          <>
            <hr className="my-3 border-transparent" />
            {card.traitName && <p className="text-lg text-(--rarity)">{card.traitName}</p>}
            {card.traitDescription && card.traitDescription.length > 0 && (
              <p className="text-lg leading-6 text-fg-muted">
                <RichText nodes={card.traitDescription} />
              </p>
            )}
          </>
        )}

        {filteredChanges.length > 0 ? (
          <>
            <hr className="my-3 border-transparent" />
            {filteredChanges.map((ch, idx) => (
              <div key={ch.name} className="mb-3">
                <StatBar
                  label={ch.name}
                  fill={ch.fill?.before}
                  change={{
                    parts: [{ delta: ch.delta, up: ch.up, situational: false }],
                    up: ch.up,
                    fill: ch.fill?.after,
                  }}
                  first={idx === 0}
                />
              </div>
            ))}
          </>
        ) : (
          card.ratings &&
          card.ratings.length > 0 && (
            <>
              <hr className="my-3 border-transparent" />
              <ul className="space-y-0.5">
                {card.ratings.map((rt) => (
                  <li key={rt.name} className="flex items-center gap-2">
                    <p className="text-lg">{rt.name}</p>
                    <TrendArrow up={rt.value > 0} />
                  </li>
                ))}
              </ul>
            </>
          )
        )}

        {card.compatibleWeapons && card.compatibleWeapons.length > 0 && (
          <>
            <hr className="my-3 border-transparent" />
            <p className="text-lg">Compatible Weapons</p>
            <div className="flex flex-col text-lg text-fg-muted">
              {card.compatibleWeapons.map((wName) => (
                <p key={wName} className="flex items-center justify-between gap-2">
                  {wName === card.currentWeapon ? (
                    <>
                      <span className="text-fg-soft">{wName}</span>
                      <span
                        className="size-4 shrink-0 bg-fg [mask:var(--icon)_center/contain_no-repeat]"
                        title="Current weapon"
                        style={{ '--icon': compatibleIcon ? `url(${compatibleIcon})` : undefined } as React.CSSProperties}
                      />
                    </>
                  ) : (
                    wName
                  )}
                </p>
              ))}
            </div>
          </>
        )}

        {card.stats && card.stats.length > 0 && (
          <>
            <hr className="my-3 border-transparent" />
            {card.stats.map((st) => (
              <div key={st.name} className="flex gap-1.25 text-lg">
                {st.name}{' '}
                <span className={st.value < 0 ? 'text-stat-down' : 'text-stat-up'}>
                  {st.value > 0 ? `+${st.value}` : st.value}
                </span>
              </div>
            ))}
          </>
        )}

        {card.sources && card.sources.length > 0 && (
          <>
            <hr className="my-3 border-transparent" />
            <p className="text-lg">Sources</p>
            <ul className="text-lg">
              {card.sources.map((src, idx) => (
                <li key={idx}>
                  <span className="text-fg-muted">
                    <RichText nodes={src.name} />
                  </span>
                  {src.regions && src.regions.length > 0 && (
                    <ul className="pl-3">
                      {src.regions.map((reg, rIdx) => (
                        <li
                          key={rIdx}
                          className="before:relative before:top-[-0.2rem] before:mr-2.5 before:ml-1 before:text-[0.4rem] before:content-['•']"
                        >
                          <RichText nodes={reg} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        {card.uses && card.uses.length > 0 && (
          <>
            <hr className="my-3 border-transparent" />
            <p className="text-lg">Usage</p>
            <ul className="text-lg text-fg-muted">
              {card.uses.map((u, idx) => (
                <li key={idx}>
                  <RichText nodes={u} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </article>
  );
}
