import React from 'react';
import type { CardData, ItemEntry, ItemsCategoryPayload } from '../types';
import { parseRichString, rarityCssVar, resolveIcon, richNodesToPlainText, withBase } from '../lib/icons';
import { Combobox, type ComboboxOption } from '../components/Combobox';
import { PerksList, RarityRadioGroup, MartonCard } from '../components/Card';
import { RichText } from '../components/RichText';

const UNLOCKS_DIVIDER_WEBP =
  'data:image/webp;base64,UklGRjoDAABXRUJQVlA4WAoAAAAQAAAABwIAkgAAQUxQSMoBAAABgGNtm+rEbRIOVdxTwwZYhEOZiio7YAXaORUrSOdo6269lSzAYQ7zT+b+cP7i/heZiIDktpEkSZa6Z59EHusJDZ7BrP9Y//lRZPL19XXSE2BaSjlt/cf6j+dGY1Z8KyLbyNZ6b4sCDarSTU8jV7v/eCsKLKjePu6Zasvmh5RvJYEEUflNyo/1Fp6+JK+lJg5c8jrJ1U9TV2BFoMB1meLrD6YudTHg46sXYFV8EVGBLiDGmtSsCWcwJVW89RxcE444dw4x10SdaERVK6Fisw44dQYx2PgZuO4zg4nFxuo04lBcxWVPwQ2fI6JmiM1GTzT9BkydxlTsdtNfj1OsNnKs2WVArEEnURW3PdLVMcdvD8Gtbg2944iK4+6D2yuKeVMsN7wHPioeoUOI75p2GFax3dCugX2I8QZ3zfHeHY09iPl2+mHiM89g1n+s/1j/sf5j/cf6z28jJohuCMkQhYMTnTu4e0l0BSQFCgcnuv+V776P6PI7uOUpHJzo3MHdNxDdmMRtjMLBie5/pLsPEF3uAbcchYMTnTu4e+/gucX/iawS3ew4brMUDk507uDuvYPnV/8nUiS6uX7c5igcnOjcwd17B8+v/k1EAlZQOCBKAQAAcB4AnQEqCAKTAD5RJJBGI6IhoSV/aABwCglpbuFxHiv+Aep7oD8AP0A/gCO3rdwVKw2B818Nuq3uxDqxb3Yh1Yt7sQ6sW0lbdVvdiHVi3uxDqxb3XbBu+feM2urEWbIq3uxDqxb3Yh1Yt7sOX9fRpvR8KU0ndiHVi3uxDqxb3YhcObqKtWLe7EOrFvdiHVi3uxDqxb3Yh1Yt7sQ6sW92IdWLe7EOrFvdhzBxIkSDq0i4EmaMuoMC1V0SuNll1BmZMmTJkyZMll0V61c26rmWVBH83H6JI6XNfDbqt7sQ6sCo5Dqxb3YcXQ1G2kI0V5G4VasW912xhNTd4w0gAP7OVADN1XdgWBA8RBHuJv/6C4Dh//Z7v9n/9nw//+zgAAAAE5tb7P//6HGZ9N///6HGZ8pbvtC/V7wDB1bNgXzaMSdxMn0Hi/xwUAAA';

const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatCellPrice(price?: number): string {
  if (price === undefined || price === null) return '0';
  return price >= 1000 ? compactFormatter.format(price).toLowerCase() : price.toLocaleString('en-US');
}

export function InventoryCell({
  card,
  size,
  selected = false,
  count = 1,
  id,
  onClick,
  onHoverCard,
  onLeaveCard,
}: {
  card: CardData;
  size: { width: number; height: number };
  selected?: boolean;
  count?: number;
  id?: string;
  onClick?: () => void;
  onHoverCard?: (e: React.PointerEvent | React.FocusEvent, card: CardData) => void;
  onLeaveCard?: () => void;
}) {
  const imgSrc = withBase(card.image) ?? (card.implantIcon ? resolveIcon(card.implantIcon) : undefined);
  const style: React.CSSProperties = {
    gridColumn: `span ${size.width}`,
    gridRow: `span ${size.height}`,
    '--rarity': rarityCssVar(card.rarity ?? 'Standard'),
  } as React.CSSProperties;

  const className = [
    'relative flex min-w-0 cursor-pointer items-center justify-center overflow-hidden bg-linear-150 from-(--rarity)/20 to-surface to-75% text-left',
    '[transition:filter_150ms_ease,scale_160ms_var(--ease-out)] hover:brightness-125 motion-safe:active:scale-97',
    selected ? 'outline-2 outline-offset-1 outline-(--rarity)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {imgSrc && (
        <img
          alt=""
          width={80}
          height={80}
          loading="lazy"
          src={imgSrc}
          className={[
            'max-h-full max-w-full object-contain',
            card.image ? 'scale-110 p-1' : 'w-2/5 max-w-10',
          ].join(' ')}
        />
      )}
      <span className="absolute top-0 left-0 flex h-5 w-fit items-center justify-center gap-0.5 bg-(--rarity) px-1 py-2.5 text-black [-webkit-text-stroke:0.025em_currentColor]">
        <img width={40} height={40} alt="Credits" src={resolveIcon('credit')} className="w-4" />
        <p className="whitespace-nowrap">{formatCellPrice(card.price)}</p>
      </span>
      {count > 1 && <span className="absolute right-1 bottom-0.5">{`×${count}`}</span>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        id={id}
        aria-label={card.name}
        aria-pressed={selected}
        onClick={onClick}
        onPointerEnter={onHoverCard ? (e) => onHoverCard(e, card) : undefined}
        onPointerLeave={onLeaveCard}
        onFocus={onHoverCard ? (e) => onHoverCard(e, card) : undefined}
        onBlur={onLeaveCard}
        className={className}
        style={style}
      >
        {content}
      </button>
    );
  }

  return (
    <div id={id} role="img" aria-label={card.name} className={className} style={style}>
      {content}
    </div>
  );
}

export function ItemsPage({
  searchParams,
  onUpdateSearch,
  onNavigate,
}: {
  searchParams: URLSearchParams;
  onUpdateSearch: (next: URLSearchParams, replace?: boolean) => void;
  onNavigate: (pathAndQuery: string) => void;
}) {
  const activeType = searchParams.get('type') ?? 'implant';
  const requestedItemSlug = searchParams.get('item');

  const [data, setData] = React.useState<ItemsCategoryPayload | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedRarities, setSelectedRarities] = React.useState<Record<string, string>>({});
  const [mobileSheetOpen, setMobileSheetOpen] = React.useState(!!requestedItemSlug);
  const [hoverCard, setHoverCard] = React.useState<{ card: CardData; left: number; top: number } | null>(
    null,
  );
  const [infoTooltipOpen, setInfoTooltipOpen] = React.useState(false);
  const hoverTimerRef = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    let cancelled = false;
    fetch(withBase(`/api/items/${encodeURIComponent(activeType)}.json`)!)
      .then((r) =>
        r.ok ? r.json() : fetch(withBase('/api/items/implant.json')!).then((r2) => r2.json()),
      )
      .then((payload: ItemsCategoryPayload) => {
        if (cancelled) return;
        setData(payload);
      });
    return () => {
      cancelled = true;
    };
  }, [activeType]);

  const clearHover = React.useCallback(() => {
    window.clearTimeout(hoverTimerRef.current);
    setHoverCard(null);
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
        clearHover();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', clearHover, { capture: true, passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', clearHover, { capture: true });
    };
  }, [clearHover]);

  const typeOptions: ComboboxOption[] = React.useMemo(
    () =>
      (data?.types ?? []).map((t) => ({
        value: t.slug,
        label: t.label,
        icons: [
          {
            src: resolveIcon(t.icon),
            alt: '',
            filter: 'invert(1) brightness(0.5)',
          },
        ],
      })),
    [data],
  );

  // Group items within each section by slug (combining multi-rarity variants into one grid cell)
  const groupedSections = React.useMemo(() => {
    if (!data) return [];
    return data.sections.map((sec) => {
      const bySlug = new Map<string, ItemEntry[]>();
      for (const item of sec.items) {
        const arr = bySlug.get(item.slug) ?? [];
        arr.push(item);
        bySlug.set(item.slug, arr);
      }
      return {
        name: sec.name,
        groups: [...bySlug.entries()].map(([slug, options]) => ({
          slug,
          name: options[0].name,
          options,
        })),
      };
    });
  }, [data]);

  const filteredSections = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groupedSections.filter((s) => s.groups.length > 0);
    const itemText = (it: ItemEntry) =>
      [
        it.name,
        richNodesToPlainText(it.card.description),
        it.card.traitName ?? '',
        richNodesToPlainText(it.card.traitDescription),
      ]
        .join('\n')
        .toLowerCase();
    return groupedSections
      .map((sec) => ({
        ...sec,
        groups: sec.groups.filter((g) => g.options.some((opt) => itemText(opt).includes(q))),
      }))
      .filter((sec) => sec.groups.length > 0);
  }, [groupedSections, searchQuery]);

  const selectedGroup = React.useMemo(() => {
    if (requestedItemSlug) {
      const found = groupedSections.flatMap((s) => s.groups).find((g) => g.slug === requestedItemSlug);
      if (found) return found;
    }
    return filteredSections[0]?.groups[0];
  }, [requestedItemSlug, groupedSections, filteredSections]);

  const getActiveOption = React.useCallback(
    (grp: { slug: string; options: ItemEntry[] }) =>
      grp.options.find((o) => o.hash === selectedRarities[grp.slug]) ?? grp.options[0],
    [selectedRarities],
  );

  const selectedItem = React.useMemo(
    () => (selectedGroup ? getActiveOption(selectedGroup) : undefined),
    [selectedGroup, getActiveOption],
  );

  React.useEffect(() => {
    const typeLabel = data?.types.find((t) => t.slug === data.type)?.label ?? 'Items';
    document.title = `${requestedItemSlug && selectedGroup ? `${selectedGroup.name} | ` : ''}${typeLabel} | Marathon Database`;
  }, [data, requestedItemSlug, selectedGroup]);

  const handleSelectType = (newType: string) => {
    clearHover();
    const next = new URLSearchParams();
    if (newType !== 'implant') next.set('type', newType);
    onUpdateSearch(next, false);
  };

  const handleSelectCell = (slug: string) => {
    clearHover();
    const next = new URLSearchParams(searchParams);
    if (activeType !== 'implant') next.set('type', activeType);
    next.set('item', slug);
    onUpdateSearch(next, true);
    setMobileSheetOpen(true);
  };

  const handleUnlockJump = (unlocks: NonNullable<ItemEntry['unlocks']>) => {
    clearHover();
    if ('weapon' in unlocks.link) {
      onNavigate(`/weapons?id=${encodeURIComponent(unlocks.link.weapon)}`);
      return;
    }
    const { type, slug, hash } = unlocks.link;
    setSearchQuery('');
    setSelectedRarities((prev) => ({ ...prev, [slug]: hash }));
    const params = new URLSearchParams({ type, item: slug });
    onUpdateSearch(params, false);
    setTimeout(() => {
      document.getElementById(`cell-${slug}`)?.scrollIntoView({ block: 'center' });
    }, 100);
  };

  const handleCellHover = (e: React.PointerEvent | React.FocusEvent, card: CardData) => {
    if ('pointerType' in e && e.pointerType !== 'mouse') return;
    const target = e.currentTarget as HTMLElement;
    window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      if (!target.isConnected) return;
      const rect = target.getBoundingClientRect();
      const cardW = 360;
      const cardH = 380;
      const fitsRight = rect.right + 10 + cardW <= window.innerWidth;
      const left = fitsRight ? rect.right + 10 : Math.max(10, rect.left);
      const top = fitsRight
        ? Math.max(10, Math.min(rect.top, window.innerHeight - cardH - 10))
        : Math.max(10, rect.top - cardH - 10);
      setHoverCard({ card, left, top });
    }, 400);
  };

  if (!data) {
    return (
      <div className="py-12 text-lg text-fg-subtle" aria-busy="true">
        Loading Marathon item registry...
      </div>
    );
  }

  return (
    <>
      {hoverCard && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-30 w-90 shadow-2xl"
          style={{ left: `${hoverCard.left}px`, top: `${hoverCard.top}px` }}
        >
          <MartonCard card={hoverCard.card} className="w-full" />
        </div>
      )}

      <div className="flex flex-col gap-6">
        {/* Sticky Top Category & Search Filter Bar */}
        <search className="sticky top-0 z-20 -mx-4 -my-2 flex flex-wrap items-start gap-2 bg-bg px-4 py-2">
          <div className="flex w-90 max-w-full flex-col gap-1">
            <span id="type-label" className="sr-only">
              Item type
            </span>
            <Combobox
              labelledBy="type-label"
              value={data.type}
              options={typeOptions}
              onChange={handleSelectType}
            />
          </div>
          <input
            id="items-search"
            name="q"
            type="search"
            placeholder="Search"
            aria-label="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.currentTarget.value)}
            className="w-full border border-divider bg-surface px-2 py-1.5 placeholder:text-fg-subtle sm:w-60"
          />
        </search>

        {/* 2-Column Inventory Detail + Dense Tetris Grid */}
        <div className="inventory grid items-start gap-x-10">
          <aside
            aria-label="Item details"
            className={[
              'flex flex-col gap-2 [grid-area:detail]',
              'lg:sticky lg:top-16 lg:-mx-1 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:px-1',
              'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:max-h-[40dvh] max-lg:overflow-y-auto max-lg:overscroll-y-contain max-lg:border-t max-lg:border-divider max-lg:bg-bg max-lg:p-4 max-lg:shadow-[0_-8px_24px_#0008]',
              !mobileSheetOpen ? 'max-lg:hidden' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {selectedGroup && selectedItem && (
              <>
                {selectedGroup.options.length > 1 && (
                  <div className="flex min-h-7 items-center gap-2">
                    <RarityRadioGroup
                      options={selectedGroup.options}
                      selected={selectedItem.hash}
                      name={selectedGroup.name}
                      onSelect={(hash) =>
                        setSelectedRarities((prev) => ({ ...prev, [selectedGroup.slug]: hash }))
                      }
                    />
                  </div>
                )}

                <MartonCard card={selectedItem.card} className="w-full" />
                <PerksList groups={selectedItem.card.perks ?? []} />

                {/* Schema Unlocks Preview */}
                {selectedItem.unlocks && (
                  <>
                    <img
                      alt="Unlocks"
                      src={UNLOCKS_DIVIDER_WEBP}
                      className="mt-2 mb-3"
                      style={{ filter: 'brightness(0.2)' }}
                    />
                    <div
                      className="unlock grid"
                      style={{ '--columns': selectedItem.unlocks.size.width } as React.CSSProperties}
                    >
                      <InventoryCell
                        card={selectedItem.unlocks.card}
                        size={selectedItem.unlocks.size}
                        onClick={() => handleUnlockJump(selectedItem.unlocks!)}
                        onHoverCard={handleCellHover}
                        onLeaveCard={clearHover}
                      />
                    </div>
                    <div className="relative mt-1 w-fit">
                      <div
                        tabIndex={0}
                        onPointerEnter={() => setInfoTooltipOpen(true)}
                        onPointerLeave={() => setInfoTooltipOpen(false)}
                        onFocus={() => setInfoTooltipOpen(true)}
                        onBlur={() => setInfoTooltipOpen(false)}
                        className="inline-flex items-center gap-2 rounded-md bg-surface p-1.5 select-none"
                      >
                        <span className="block rounded-sm bg-fg-subtle px-2.5 py-1 font-mono text-sm leading-none text-bg uppercase">
                          INVENTORY VIEW
                        </span>
                        <img
                          width={40}
                          height={40}
                          alt="Info"
                          src={resolveIcon('info')}
                          className="inline w-4"
                          style={{ filter: 'brightness(0.5)' }}
                        />
                      </div>
                      {infoTooltipOpen && (
                        <div
                          role="tooltip"
                          className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 w-72 border border-divider bg-surface-dark p-3 shadow-xl"
                        >
                          <h3 className="mb-2 font-display text-lg">INVENTORY VIEW</h3>
                          <p className="text-lg leading-6 text-fg-muted">
                            <RichText
                              nodes={parseRichString(
                                'Not an actual barter — appears the same as it does in your inventory.',
                              )}
                            />
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </aside>

          {/* Right Inventory Sections */}
          <div
            className="flex min-w-0 flex-col gap-6 self-stretch [grid-area:grid]"
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest('button, a')) {
                setMobileSheetOpen(false);
              }
            }}
          >
            {filteredSections.length > 0 ? (
              filteredSections.map((sec, sIdx) => (
                <section
                  key={sec.name || `sec-${sIdx}`}
                  aria-labelledby={sec.name ? `section-${sIdx}` : undefined}
                  className="flex flex-col gap-2"
                >
                  {sec.name && (
                    <h2 id={`section-${sIdx}`} className="text-xl font-semibold text-fg-subtle">
                      {sec.name}
                    </h2>
                  )}
                  <div className="cells grid gap-2.5">
                    {sec.groups.map((grp) => {
                      const activeOpt = getActiveOption(grp);
                      const isSelected = grp === selectedGroup;
                      return (
                        <InventoryCell
                          key={grp.slug}
                          id={`cell-${grp.slug}`}
                          card={activeOpt.card}
                          size={activeOpt.size}
                          selected={isSelected}
                          onClick={() => handleSelectCell(grp.slug)}
                          onHoverCard={isSelected ? undefined : handleCellHover}
                          onLeaveCard={isSelected ? undefined : clearHover}
                        />
                      );
                    })}
                  </div>
                </section>
              ))
            ) : (
              <div className="text-fg-subtle">
                SYS_SCAN (YES) <br />
                ... <br />
                ... <br />
                ... <br />
                <br />
                SEGFAULT <br />
                // CORE_DUMPED
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
