import React from 'react';
import type {
  CardData,
  PvpShieldsReference,
  WeaponDetail,
  WeaponIndexEntry,
  WeaponModEntry,
  WeaponSlot,
} from '../types';
import {
  attachChipCardsToSlots,
  buildSituationalControls,
  computeBarFill,
  computeEffectiveWeaponPrice,
  computeEffectiveWeaponRarity,
  computeWeaponStatResults,
  type EvaluatedStatResult,
  formatModChange,
  formatStatNumber,
  type GameplayOwner,
  getRampingStartRof,
  getSelectedStateId,
  getStateStackLimit,
  getStatDeltaParts,
  getWeaponChargeStages,
  hasStatChanged,
  isStatImproved,
  isWeaponChargingMode,
  type MachineGroup,
  resolveActiveStates,
  SLOT_ICON_KEY,
  UNIQUE_SLOT_NAMES,
} from '../engine/stats';
import { rarityCssVar, resolveIcon, withBase } from '../lib/icons';
import { Combobox, type ComboboxOption } from '../components/Combobox';
import { ModSlotTile, PerksList, RarityRadioGroup, RheaCard } from '../components/Card';
import {
  DeltaPartsText,
  RichText,
  SituationalCardsContext,
  SituationalSourceBadge,
} from '../components/RichText';
import { StatBar } from '../components/StatBar';
import { WeaponCanvas } from '../components/WeaponCanvas';
import { PvpTtkPanel } from '../components/PvpTtkPanel';

const SKIN_STORAGE_KEY = 'weapon-skins';

function parseModsParam(modsParam: string | null, slots: WeaponSlot[]): Record<string, WeaponModEntry> {
  const result: Record<string, WeaponModEntry> = {};
  if (!modsParam) return result;
  const tokens = modsParam.toLowerCase().split(/[.,]/).filter(Boolean);
  for (const token of tokens) {
    for (const slot of slots) {
      if (!slot.locked && !result[slot.name]) {
        const match = slot.mods.find((m) => m.slug.toLowerCase() === token);
        if (match) {
          result[slot.name] = match;
          break;
        }
      }
    }
  }
  return result;
}

export function WeaponsPage({
  searchParams,
  onUpdateSearch,
  shieldsRef,
}: {
  searchParams: URLSearchParams;
  onUpdateSearch: (next: URLSearchParams, replace?: boolean) => void;
  shieldsRef: PvpShieldsReference;
}) {
  const [weaponsList, setWeaponsList] = React.useState<WeaponIndexEntry[]>([]);
  const [cardsPayload, setCardsPayload] = React.useState<{
    weapons: Record<string, CardData>;
    chips: Record<string, CardData>;
  } | null>(null);
  const [rawWeapon, setRawWeapon] = React.useState<WeaponDetail | null>(null);
  const [weaponSlotsCache, setWeaponSlotsCache] = React.useState<Record<string, WeaponSlot[]>>({});
  const [loadingWeapon, setLoadingWeapon] = React.useState(false);

  const [expanded, setExpanded] = React.useState(false);
  const [savedSkins, setSavedSkins] = React.useState<Record<string, string>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(SKIN_STORAGE_KEY) ?? '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  });

  // Per-weapon mod selections, active inspected slot, situational state selections & stacks
  const [modsCollapsed, setModsCollapsed] = React.useState(false);
  const [selectedModNames, setSelectedModNames] = React.useState<Record<string, string>>({});
  const [selectedModHashes, setSelectedModHashes] = React.useState<Record<string, string>>({});
  const [activeSlotName, setActiveSlotName] = React.useState<string | undefined>(undefined);
  const [sitSelection, setSitSelection] = React.useState<Record<string, string | null | undefined>>({});
  const [sitStacks, setSitStacks] = React.useState<Record<string, number>>({});
  const [inputs] = React.useState<Record<string, number>>({ heat: 0 });

  const requestedSlug = searchParams.get('id') ?? 'overrun-ar';
  const requestedModsParam = searchParams.get('mods');
  const requestedSkinParam = searchParams.get('skin');

  // Initial fetch of weapons index & cards.json
  React.useEffect(() => {
    Promise.all([
      fetch(withBase('/api/weapons/index.json')!).then((r) => r.json()),
      fetch(withBase('/api/weapons/cards.json')!).then((r) => r.json()),
    ]).then(([idx, cards]) => {
      setWeaponsList(idx);
      setCardsPayload(cards);
    });
  }, []);

  // Fetch active weapon detail & compatible mods JSON
  React.useEffect(() => {
    let cancelled = false;
    setLoadingWeapon(true);
    fetch(withBase(`/api/weapons/${encodeURIComponent(requestedSlug)}.json`)!)
      .then((r) =>
        r.ok ? r.json() : fetch(withBase('/api/weapons/overrun-ar.json')!).then((r2) => r2.json()),
      )
      .then(async (w: WeaponDetail) => {
        if (cancelled) return;
        let slots = weaponSlotsCache[w.hash];
        if (!slots) {
          try {
            const modResp = await fetch(withBase(`/api/weapon-mods/${w.hash}.json`)!);
            if (modResp.ok) {
              slots = await modResp.json();
              setWeaponSlotsCache((prev) => ({ ...prev, [w.hash]: slots }));
            }
          } catch {
            // fallback to w.slots
          }
        }
        if (cancelled) return;
        const mergedSlots = slots ?? w.slots ?? [];
        const hydrated = { ...w, slots: mergedSlots };
        setRawWeapon(hydrated);

        // Initialize mod selection from ?mods= URL parameter
        const parsed = parseModsParam(requestedModsParam, mergedSlots);
        setSelectedModNames(Object.fromEntries(Object.entries(parsed).map(([k, m]) => [k, m.name])));
        setSelectedModHashes(Object.fromEntries(Object.entries(parsed).map(([k, m]) => [k, m.hash])));
        setActiveSlotName(undefined);
        setSitSelection({});
        setSitStacks({});
        setLoadingWeapon(false);
        document.title = `${w.name} | Rhea`;
      })
      .catch(() => {
        if (!cancelled) setLoadingWeapon(false);
      });
    return () => {
      cancelled = true;
    };
    // Only re-fetch when weapon slug changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedSlug]);

  const weapon = React.useMemo(() => {
    if (!rawWeapon) return null;
    if (!cardsPayload) return rawWeapon;
    return attachChipCardsToSlots(rawWeapon, cardsPayload.chips);
  }, [rawWeapon, cardsPayload]);

  // Group mods by slot -> mod.name (for multi-rarity tiers of the same mod)
  const groupedModsBySlot = React.useMemo(() => {
    const map = new Map<string, Map<string, WeaponModEntry[]>>();
    if (!weapon) return map;
    for (const slot of weapon.slots) {
      const byName = new Map<string, WeaponModEntry[]>();
      for (const m of slot.mods) {
        const arr = byName.get(m.name) ?? [];
        arr.push(m);
        byName.set(m.name, arr);
      }
      map.set(slot.name, byName);
    }
    return map;
  }, [weapon]);

  const pickTierForModGroup = React.useCallback(
    (slot: WeaponSlot, variants: WeaponModEntry[]): WeaponModEntry | undefined => {
      if (!variants.length) return undefined;
      const targetHash = selectedModHashes[slot.name];
      const exact = slot.mods.find((m) => m.hash === targetHash);
      if (exact && variants.includes(exact)) return exact;
      if (exact) {
        const sameRarity = [...variants].reverse().find((v) => v.rarity === exact.rarity);
        if (sameRarity) return sameRarity;
      }
      return variants[0];
    },
    [selectedModHashes],
  );

  // Active equipped mods across all slots (including locked preset slots)
  const equippedSlots = React.useMemo(() => {
    if (!weapon) return [];
    return weapon.slots.flatMap((slot) => {
      if (slot.locked) {
        return [{ slot: slot.name, mod: slot.locked, options: [slot.locked], locked: true }];
      }
      const chosenName = selectedModNames[slot.name] ?? '';
      const variants = groupedModsBySlot.get(slot.name)?.get(chosenName) ?? [];
      const chosen = pickTierForModGroup(slot, variants);
      return chosen ? [{ slot: slot.name, mod: chosen, options: variants, locked: false }] : [];
    });
  }, [weapon, selectedModNames, groupedModsBySlot, pickTierForModGroup]);

  const equippedBySlotMap = React.useMemo(
    () => new Map(equippedSlots.map((e) => [e.slot, e])),
    [equippedSlots],
  );

  // Sync ?mods= query param shallowly when unlocked mods change
  React.useEffect(() => {
    if (!weapon || weapon.slug !== requestedSlug) return;
    const modSlugs = equippedSlots
      .filter((e) => !e.locked)
      .map((e) => e.mod.slug)
      .join('.');
    const currentMods = searchParams.get('mods') ?? '';
    if (currentMods === modSlugs) return;
    const next = new URLSearchParams(searchParams);
    if (modSlugs) next.set('mods', modSlugs);
    else next.delete('mods');
    onUpdateSearch(next, true);
  }, [equippedSlots, weapon, requestedSlug, searchParams, onUpdateSearch]);

  const inspectedSlot = React.useMemo(() => {
    if (activeSlotName && equippedBySlotMap.has(activeSlotName)) {
      return equippedBySlotMap.get(activeSlotName)!;
    }
    return equippedSlots[0];
  }, [activeSlotName, equippedBySlotMap, equippedSlots]);

  // Gameplay owners, active states, and computed weapon stats
  const owners: GameplayOwner[] = React.useMemo(() => {
    if (!weapon) return [];
    return [
      { key: weapon.hash, name: weapon.name, gameplay: weapon.gameplay },
      ...equippedSlots.map(({ mod }) => ({ key: mod.hash, name: mod.name, gameplay: mod.gameplay })),
    ];
  }, [weapon, equippedSlots]);

  const activeGameplay = React.useMemo(
    () => resolveActiveStates(owners, sitSelection, inputs, sitStacks),
    [owners, sitSelection, inputs, sitStacks],
  );

  const unlockedMods = React.useMemo(
    () => equippedSlots.filter((e) => !e.locked).map((e) => e.mod),
    [equippedSlots],
  );

  const statResults = React.useMemo(() => {
    if (!weapon) return [];
    return computeWeaponStatResults(
      weapon,
      unlockedMods,
      activeGameplay.map((a) => a.state),
      inputs,
      activeGameplay.map((a) => a.owner.key),
    );
  }, [weapon, unlockedMods, activeGameplay, inputs]);

  const situCardsMap = React.useMemo(() => {
    const m = new Map<string, CardData>();
    for (const { mod } of equippedSlots) {
      if (mod.card) m.set(mod.hash, mod.card);
    }
    return m;
  }, [equippedSlots]);

  const chargingMode = React.useMemo(() => {
    const map = Object.fromEntries(statResults.map((r) => [r.name, r.value]));
    return isWeaponChargingMode(activeGameplay, map);
  }, [activeGameplay, statResults]);

  const chargeStages = React.useMemo(
    () => (weapon ? getWeaponChargeStages(weapon, owners) : []),
    [weapon, owners],
  );

  const effectiveRarity = React.useMemo(
    () => (weapon ? computeEffectiveWeaponRarity(weapon, equippedSlots.map((e) => e.mod)) : 'Standard'),
    [weapon, equippedSlots],
  );

  const effectivePrice = React.useMemo(
    () => (weapon ? computeEffectiveWeaponPrice(weapon, unlockedMods) : undefined),
    [weapon, unlockedMods],
  );

  // Weapon & Skin Combobox options
  const weaponOptions: ComboboxOption[] = React.useMemo(
    () =>
      weaponsList.map((w) => ({
        value: w.slug,
        label: w.name,
        group: w.group,
        prefix: w.variant ? '└' : undefined,
        rarities: [w.rarity],
        icons: w.ammo
          ? [
              {
                src: resolveIcon(`ammo_${w.ammo}`),
                alt: `${w.ammo} ammo`,
                filter: 'invert(1) brightness(0.5)',
              },
            ]
          : [],
        card: cardsPayload?.weapons?.[w.hash],
      })),
    [weaponsList, cardsPayload],
  );

  const availableSkins = React.useMemo(
    () => ((weapon?.skins?.length ?? 0) > 1 ? weapon!.skins! : []),
    [weapon],
  );

  const baseWeaponHash = weapon?.baseWeapon?.hash ?? weapon?.hash ?? '';
  const activeSkinSlug = React.useMemo(() => {
    const candidate = requestedSkinParam ?? savedSkins[baseWeaponHash] ?? null;
    if (candidate && availableSkins.some((s) => s.slug === candidate)) return candidate;
    return availableSkins[0]?.slug ?? '';
  }, [requestedSkinParam, savedSkins, baseWeaponHash, availableSkins]);

  const activeSkinLayers = React.useMemo(() => {
    if (!weapon?.skins?.length) return null;
    const found = weapon.skins.find((s) => s.slug === activeSkinSlug) ?? weapon.skins[0];
    return found?.layers ?? null;
  }, [weapon, activeSkinSlug]);

  const skinOptions: ComboboxOption[] = React.useMemo(
    () =>
      availableSkins.map((s) => ({
        value: s.slug,
        label: s.name,
        rarities: [s.rarity],
      })),
    [availableSkins],
  );

  const handleWeaponChange = (newSlug: string) => {
    const next = new URLSearchParams();
    if (newSlug !== 'overrun-ar') next.set('id', newSlug);
    onUpdateSearch(next, false);
  };

  const handleSkinChange = (newSkinSlug: string) => {
    const isDefault = newSkinSlug === availableSkins[0]?.slug;
    const next = new URLSearchParams(searchParams);
    if (isDefault) next.delete('skin');
    else next.set('skin', newSkinSlug);
    onUpdateSearch(next, true);

    setSavedSkins((prev) => {
      const copy = { ...prev };
      if (isDefault) delete copy[baseWeaponHash];
      else copy[baseWeaponHash] = newSkinSlug;
      try {
        localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(copy));
      } catch {
        // ignore
      }
      return copy;
    });
  };

  const handleToggleExpand = () => {
    const run = () => setExpanded((v) => !v);
    if ('startViewTransition' in document && typeof document.startViewTransition === 'function') {
      document.startViewTransition(run);
    } else {
      run();
    }
  };

  // Pad mod slots to multiples of 4 (regular slots first, then Unique slots)
  const paddedSlotGrid = React.useMemo(() => {
    if (!weapon) return [];
    const pad4 = (arr: WeaponSlot[]) =>
      Array.from({ length: Math.max(1, Math.ceil(arr.length / 4)) * 4 }, (_, i) => arr[i]);
    const normal = weapon.slots.filter((s) => !UNIQUE_SLOT_NAMES.includes(s.name));
    const unique = weapon.slots.filter((s) => UNIQUE_SLOT_NAMES.includes(s.name));
    return [...pad4(normal), ...(unique.length ? pad4(unique) : [])];
  }, [weapon]);

  const enrichModCard = React.useCallback(
    (mod: WeaponModEntry): CardData | undefined => {
      if (!weapon || !mod.card) return mod.card;
      const compat = mod.card.compatibleWeapons ?? [];
      const currentWeapon = compat.includes(weapon.name) ? weapon.name : weapon.baseWeapon?.name;
      return {
        ...mod.card,
        changes: (mod.changes ?? [])
          .filter((c) => !c.name.includes(' Falloff '))
          .map((c) => formatModChange(c, weapon.gear.stat_model.card?.rows ?? [])),
        currentWeapon,
      };
    },
    [weapon],
  );

  const buildSlotOptions = React.useCallback(
    (slot: WeaponSlot): ComboboxOption[] => {
      const byName = groupedModsBySlot.get(slot.name);
      const opts: ComboboxOption[] = [{ value: '', label: 'None' }];
      if (!byName) return opts;
      for (const [modName, variants] of byName.entries()) {
        const previewMod = pickTierForModGroup(slot, variants);
        opts.push({
          value: modName,
          label: modName,
          rarities: variants.map((v) => v.rarity),
          card: previewMod ? enrichModCard(previewMod) : undefined,
        });
      }
      return opts;
    },
    [groupedModsBySlot, pickTierForModGroup, enrichModCard],
  );

  if (!weapon) {
    return (
      <div className="py-12 text-lg text-fg-subtle" aria-busy="true">
        Loading weapon telemetry...
      </div>
    );
  }

  return (
    <SituationalCardsContext.Provider value={situCardsMap}>
      <div className="flex flex-col gap-6">
        {/* Top Weapon Selector */}
        <div className="flex max-w-90 flex-col gap-1">
          <span id="weapon-label" className="sr-only">
            Weapon
          </span>
          {weaponOptions.length > 0 && (
            <Combobox
              labelledBy="weapon-label"
              value={weapon.slug}
              options={weaponOptions}
              onChange={handleWeaponChange}
            />
          )}
        </div>

        {/* Skin Selector */}
        {availableSkins.length > 0 && (
          <div className="-mt-4 flex max-w-90 flex-col gap-1">
            <span id="skin-label" className="sr-only">
              Skin
            </span>
            <Combobox
              labelledBy="skin-label"
              value={activeSkinSlug}
              options={skinOptions}
              onChange={handleSkinChange}
            />
          </div>
        )}

        {/* Main 2-Column Weapon Builder (Left: Image + Stats, Right: Collapsible Mods + PvP TTK) */}
        <div
          className={`transition-opacity duration-150 ${loadingWeapon ? 'opacity-50' : ''}`}
          aria-busy={loadingWeapon}
        >
          <div className={`builder grid items-start gap-x-10 ${expanded ? 'expanded' : ''}`}>
            {/* Area 1: Layered Weapon Image Canvas */}
            {activeSkinLayers && (
              <div className="vt-image mb-4 [grid-area:image]">
                <WeaponCanvas
                  layers={activeSkinLayers}
                  equippedModHashes={equippedSlots.map((e) => e.mod.hash)}
                  alt={weapon.name}
                  expanded={expanded}
                  onToggleExpand={handleToggleExpand}
                />
              </div>
            )}

            {/* Area 2: Weapon Detail, Stat Bars, Charge Stages & Situational Toggles */}
            <div className="vt-detail min-w-0 [grid-area:detail]">
              <WeaponDetailStatsSection
                weapon={weapon}
                results={statResults}
                rarity={effectiveRarity}
                price={effectivePrice}
                charging={chargingMode}
                chargeStages={chargeStages}
                owners={owners}
                situCards={situCardsMap}
                sitSelection={sitSelection}
                onSelectSit={(key, val) => setSitSelection((prev) => ({ ...prev, [key]: val }))}
                sitStacks={sitStacks}
                onChangeStacks={(keys, count) =>
                  setSitStacks((prev) => {
                    const next = { ...prev };
                    for (const k of keys) next[k] = count;
                    return next;
                  })
                }
              />
            </div>

            {/* Area 3: Right Column — Collapsible Mod Slots & Active Mod Inspector + Live PvP TTK Graph */}
            <div className="vt-mods flex min-w-0 flex-col gap-6 [grid-area:mods] max-lg:mt-10">
              <section aria-labelledby="mods-label" className="w-90 max-w-full">
                <button
                  type="button"
                  id="mods-label"
                  aria-expanded={!modsCollapsed}
                  aria-controls="weapon-mods-panel"
                  onClick={() => setModsCollapsed((v) => !v)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-2 py-0.5 text-left text-fg-subtle transition-colors hover:text-fg focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-fg-muted"
                >
                  <span className="flex items-center gap-2">
                    <span>MODS</span>
                    <svg
                      viewBox="0 0 10 6"
                      aria-hidden="true"
                      className={[
                        'w-2.5 shrink-0 fill-current transition-transform duration-150 motion-reduce:transition-none',
                        modsCollapsed ? '-rotate-90' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <path d="M0 0h10L5 6z" />
                    </svg>
                  </span>
                  {equippedSlots.length > 0 && (
                    <span
                      className="flex items-center gap-1.5 text-xs text-fg-muted"
                      aria-label={`${equippedSlots.length} mod${equippedSlots.length === 1 ? '' : 's'} equipped`}
                    >
                      <span className="flex items-center gap-1">
                        {equippedSlots.map((e) => (
                          <span
                            key={e.slot}
                            title={`${e.slot}: ${e.mod.name} (${e.mod.rarity})`}
                            className="size-2 bg-(--rarity)"
                            style={{ '--rarity': rarityCssVar(e.mod.rarity) } as React.CSSProperties}
                          />
                        ))}
                      </span>
                      {modsCollapsed && (
                        <span className="font-uav tabular-nums">{equippedSlots.length}</span>
                      )}
                    </span>
                  )}
                </button>

                {!modsCollapsed && (
                  <div id="weapon-mods-panel" className="mt-1 flex flex-col gap-3">
                    <div
                      role="group"
                      aria-labelledby="mods-label"
                      className="relative grid grid-cols-4 gap-2"
                    >
                      {paddedSlotGrid.map((slot, idx) => {
                        if (!slot) {
                          return (
                            <img
                              key={`empty-${idx}`}
                              width={40}
                              height={40}
                              alt="Mod"
                              src={resolveIcon('mod_plus')}
                              className="w-full"
                            />
                          );
                        }

                        const slotId = `slot-${slot.name.replace(' ', '-')}`;
                        const equippedMod = equippedBySlotMap.get(slot.name)?.mod;
                        const isShown = inspectedSlot?.slot === slot.name;
                        const slotKey = SLOT_ICON_KEY[slot.name] ?? 'chip';

                        const renderTile = () => (
                          <span
                            className={[
                              'block',
                              isShown && equippedMod ? 'outline outline-offset-2 outline-(--rarity)' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            style={
                              equippedMod
                                ? ({ '--rarity': rarityCssVar(equippedMod.rarity) } as React.CSSProperties)
                                : undefined
                            }
                          >
                            <ModSlotTile
                              tile
                              slot={slotKey}
                              mod={
                                equippedMod?.card
                                  ? {
                                      rarity: equippedMod.card.rarity,
                                      type: equippedMod.card.type,
                                      image: equippedMod.card.image,
                                    }
                                  : equippedMod
                                    ? { rarity: equippedMod.rarity, type: `mod_${slotKey}` }
                                    : null
                              }
                            />
                          </span>
                        );

                        return (
                          <React.Fragment key={slot.name}>
                            <span id={slotId} className="sr-only">
                              {`${slot.name}: ${equippedMod?.name ?? 'Empty'}${
                                slot.locked || slot.blocked ? ' (locked)' : ''
                              }${isShown ? ' (shown)' : ''}`}
                            </span>

                            {slot.blocked ? (
                              <div className="relative" role="img" aria-labelledby={slotId}>
                                <ModSlotTile tile slot={slotKey} />
                                <img
                                  width={40}
                                  height={40}
                                  alt=""
                                  src={resolveIcon('locked')}
                                  className="absolute top-[85%] left-1/2 w-4 -translate-1/2"
                                  style={{ filter: 'brightness(0.5)' }}
                                />
                              </div>
                            ) : slot.locked ? (
                              <button
                                type="button"
                                aria-labelledby={slotId}
                                onClick={() => setActiveSlotName(slot.name)}
                                className="relative block w-full cursor-pointer [transition:filter_150ms_ease,scale_160ms_var(--ease-out)] enabled:hover:brightness-125 motion-safe:enabled:active:scale-97"
                              >
                                {renderTile()}
                                <span
                                  className="absolute bottom-0 left-0 flex size-5 items-center justify-center bg-(--rarity)"
                                  style={
                                    {
                                      '--rarity': equippedMod
                                        ? rarityCssVar(equippedMod.rarity)
                                        : '#b3ee00',
                                    } as React.CSSProperties
                                  }
                                >
                                  <img
                                    width={40}
                                    height={40}
                                    alt="Locked"
                                    src={resolveIcon('locked')}
                                    className="inline w-4"
                                    style={{ filter: 'brightness(0)' }}
                                  />
                                </span>
                              </button>
                            ) : (
                              <Combobox
                                labelledBy={slotId}
                                value={selectedModNames[slot.name] ?? ''}
                                options={buildSlotOptions(slot)}
                                onPress={() => {
                                  // Exact Rhea UX: clicking an equipped non-active slot focuses its card first; clicking again opens dropdown
                                  if (equippedBySlotMap.has(slot.name) && inspectedSlot?.slot !== slot.name) {
                                    setActiveSlotName(slot.name);
                                    return false;
                                  }
                                  return true;
                                }}
                                onChange={(newModName) => {
                                  setSelectedModNames((prev) => ({ ...prev, [slot.name]: newModName }));
                                  setActiveSlotName(slot.name);
                                }}
                              >
                                {renderTile()}
                              </Combobox>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>

                    {/* Active Mod Rarity Tier Selector + Full Mod Card + Perks */}
                    {inspectedSlot && (
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-col gap-2">
                          {inspectedSlot.options.length > 1 && (
                            <RarityRadioGroup
                              options={inspectedSlot.options}
                              selected={inspectedSlot.mod.hash}
                              name={inspectedSlot.mod.name}
                              onSelect={(hash) =>
                                setSelectedModHashes((prev) => ({ ...prev, [inspectedSlot.slot]: hash }))
                              }
                            />
                          )}
                          {enrichModCard(inspectedSlot.mod) && (
                            <RheaCard card={enrichModCard(inspectedSlot.mod)!} className="w-full" />
                          )}
                        </div>
                        <PerksList groups={inspectedSlot.mod.perks} />
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Live PvP TTK Graph & Breakpoint Analysis */}
              <PvpTtkPanel
                weapon={weapon}
                results={statResults}
                chargeStages={chargeStages}
                chargingMode={chargingMode}
                shieldsRef={shieldsRef}
              />
            </div>
          </div>
        </div>
      </div>
    </SituationalCardsContext.Provider>
  );
}

function WeaponDetailStatsSection({
  weapon,
  results,
  rarity,
  price,
  charging,
  chargeStages,
  owners,
  situCards,
  sitSelection,
  onSelectSit,
  sitStacks,
  onChangeStacks,
}: {
  weapon: WeaponDetail;
  results: EvaluatedStatResult[];
  rarity: string;
  price?: number;
  charging: boolean;
  chargeStages: ReturnType<typeof getWeaponChargeStages>;
  owners: GameplayOwner[];
  situCards: Map<string, CardData>;
  sitSelection: Record<string, string | null | undefined>;
  onSelectSit: (key: string, val: string | null) => void;
  sitStacks: Record<string, number>;
  onChangeStacks: (keys: string[], val: number) => void;
}) {
  const [collapsedSections, setCollapsedSections] = React.useState<Record<string, boolean>>({});
  const COLLAPSIBLE_SECTIONS = React.useMemo(
    () => new Set(['Firepower', 'Accuracy', 'Handling']),
    [],
  );

  const extraDetailsMap: Record<string, string[]> = {
    Firepower: ['Rounds per Burst'],
    Handling: ['Charge Time'],
    Magazine: ['Ammo per Shot'],
  };

  const rows = weapon.gear.stat_model.card?.rows ?? [];
  const resultsMap = React.useMemo(() => new Map(results.map((r) => [r.name, r])), [results]);
  const rampingStartRof = React.useMemo(() => getRampingStartRof(results), [results]);
  const standaloneMag = React.useMemo(
    () => (rows.some((r) => r.stat === 'Magazine') ? undefined : results.find((r) => r.name === 'Magazine')),
    [rows, results],
  );

  const ammoIcon = weapon.card.weapon?.ammo ? resolveIcon(`ammo_${weapon.card.weapon.ammo}`) : undefined;
  const AMMO_ICON_STATS = new Set(['Magazine', 'Volt Drain']);

  const shouldShowSubStat = (st: EvaluatedStatResult) => {
    if (st.name === 'Rounds per Burst') return st.value > 1 || st.base > 1;
    if (st.name === 'Ammo per Shot') return hasStatChanged(st) && resultsMap.has('Magazine');
    if (st.name === 'Rate of Fire' && charging) return false;
    return true;
  };

  // Situational controls
  const sitRows = React.useMemo(() => buildSituationalControls(owners), [owners]);

  const isConditionActive = (entries: { group: MachineGroup; option: string }[]) =>
    entries.every(({ group, option }) => getSelectedStateId(group, sitSelection) === option);

  const toggleCondition = (
    entries: { group: MachineGroup; option: string }[],
    positions: boolean,
  ) => {
    const active = isConditionActive(entries);
    if (active && positions) return;
    for (const { group, option } of entries) {
      onSelectSit(group.key, active ? null : option);
    }
  };

  const getStackSpec = (cond: {
    entries: { group: MachineGroup; option: string }[];
    sources: GameplayOwner[];
  }) => {
    if (cond.sources.every((s) => situCards.get(s.key)?.type === 'mod_stock')) return undefined;
    const found = cond.entries.flatMap(({ group, option }) => {
      const optObj = group.options.find((o) => o.id === option);
      const limit = optObj ? getStateStackLimit(optObj) : undefined;
      return limit === undefined ? [] : [{ key: group.key, limit }];
    });
    if (!found.length) return undefined;
    return {
      keys: found.map((f) => f.key),
      limit: Math.max(...found.map((f) => f.limit)),
    };
  };

  return (
    <section style={{ '--rarity': rarityCssVar(rarity) } as React.CSSProperties}>
      <h1 className="font-serif text-4xl font-normal">{weapon.card.name.toUpperCase()}</h1>
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-12 items-center justify-center bg-(--rarity) transition-colors">
            <img width={40} height={40} alt="" src={resolveIcon(weapon.card.type)} className="w-5" />
          </span>
          <p className="text-lg">
            {rarity} {weapon.card.typeText ?? ''}
          </p>
        </div>
        {price !== undefined && (
          <div className="flex items-center gap-1">
            <img width={40} height={40} alt="Credits" src={resolveIcon('credit')} className="w-5 invert" />
            <p className="text-lg">{price.toLocaleString('en-US')}</p>
          </div>
        )}
      </div>

      {weapon.card.description && weapon.card.description.length > 0 && (
        <p className="mt-3 text-lg text-fg-muted">
          <RichText nodes={weapon.card.description} />
        </p>
      )}

      {/* Primary Stat Rows & Sub-stats */}
      {rows.map((row) => {
        const primary = resultsMap.get(row.stat);
        const subNames = [
          ...new Set([...(row.details ?? []).map((d) => d.stat), ...(extraDetailsMap[row.stat] ?? [])]),
        ];
        const subStats = subNames
          .flatMap((n) => (resultsMap.has(n) ? [resultsMap.get(n)!] : []))
          .filter(shouldShowSubStat);

        if (!primary && !subStats.length) return null;

        const primaryChange =
          primary && hasStatChanged(primary)
            ? {
                parts: getStatDeltaParts(primary),
                up: isStatImproved(primary.name, primary.value, primary.base),
                fill: computeBarFill(row, primary.value) * 100,
                builtFill: computeBarFill(row, primary.built) * 100,
              }
            : undefined;

        const isCollapsibleSection = COLLAPSIBLE_SECTIONS.has(row.stat) && subStats.length > 0;
        const isSectionCollapsed = isCollapsibleSection && Boolean(collapsedSections[row.stat]);
        const subListId = `stat-details-${row.stat.toLowerCase().replace(/\s+/g, '-')}`;
        const toggleSection = () =>
          setCollapsedSections((prev) => ({ ...prev, [row.stat]: !prev[row.stat] }));

        return (
          <div key={row.stat} className="mt-4">
            {primary ? (
              <StatBar
                label={row.stat}
                value={formatStatNumber(primary.value, primary.unit, primary.digits)}
                fill={computeBarFill(row, primary.base) * 100}
                change={primaryChange}
                icon={AMMO_ICON_STATS.has(row.stat) ? ammoIcon : undefined}
                animate
                first
                collapsible={
                  isCollapsibleSection
                    ? {
                        collapsed: isSectionCollapsed,
                        onToggle: toggleSection,
                        controlsId: subListId,
                      }
                    : undefined
                }
              />
            ) : isCollapsibleSection ? (
              <button
                type="button"
                aria-expanded={!isSectionCollapsed}
                aria-controls={subListId}
                onClick={toggleSection}
                className="group flex w-full cursor-pointer items-center gap-2 text-left text-lg transition-colors hover:text-white"
              >
                <span>{row.stat}</span>
                <svg
                  viewBox="0 0 10 6"
                  aria-hidden="true"
                  className={[
                    'w-2.5 shrink-0 fill-current text-fg-subtle transition-transform duration-150 group-hover:text-fg motion-reduce:transition-none',
                    isSectionCollapsed ? '-rotate-90' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <path d="M0 0h10L5 6z" />
                </svg>
              </button>
            ) : (
              <p className="text-lg">{row.stat}</p>
            )}

            {subStats.length > 0 && !isSectionCollapsed && (
              <ul id={subListId} className="mt-2 space-y-1 pl-5 text-lg text-fg-muted">
                {subStats.map((sub) => {
                  const subParts = getStatDeltaParts(sub);
                  const isRampingRow = rampingStartRof && sub.name === 'Rate of Fire';

                  return (
                    <li key={sub.name} className="flex flex-wrap items-baseline gap-x-2">
                      <span className="whitespace-nowrap">{sub.name}</span>
                      <span>
                        {isRampingRow ? (
                          <>
                            <span className="text-fg">
                              {`${formatStatNumber(
                                rampingStartRof.value,
                                '',
                                rampingStartRof.digits,
                              )} → ${formatStatNumber(sub.value, sub.unit, sub.digits)}`}
                            </span>{' '}
                            {(hasStatChanged(rampingStartRof) || hasStatChanged(sub)) && (
                              <span
                                className={
                                  isStatImproved(sub.name, sub.value, sub.base) ||
                                  isStatImproved(
                                    rampingStartRof.name,
                                    rampingStartRof.value,
                                    rampingStartRof.base,
                                  )
                                    ? 'text-stat-up'
                                    : 'text-stat-down'
                                }
                              >
                                (
                                {[...getStatDeltaParts(rampingStartRof), ...subParts]
                                  .filter((p) => p.situational)
                                  .slice(0, 1)
                                  .map((p, i) => (
                                    <SituationalSourceBadge key={i} source={p.source} />
                                  ))}{' '}
                                {`${formatStatNumber(
                                  rampingStartRof.value - rampingStartRof.base,
                                  '',
                                  rampingStartRof.digits,
                                  true,
                                )} → ${formatStatNumber(
                                  sub.value - sub.base,
                                  '',
                                  sub.digits,
                                  true,
                                )})`}
                              </span>
                            )}
                          </>
                        ) : subParts.length > 0 ? (
                          <>
                            <span className="text-fg">
                              {formatStatNumber(sub.value, sub.unit, sub.digits)}
                            </span>{' '}
                            <span>
                              <DeltaPartsText parts={subParts} parens />
                            </span>
                          </>
                        ) : (
                          <span className="text-fg">
                            {formatStatNumber(sub.value, sub.unit, sub.digits)}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      {standaloneMag && (
        <div className="mt-4">
          <StatBar
            label="Magazine"
            value={formatStatNumber(standaloneMag.value, standaloneMag.unit, standaloneMag.digits)}
            icon={ammoIcon}
            first
          />
        </div>
      )}

      {/* Charge Table */}
      {chargeStages.length > 0 && (
        <div className="mt-6 flex flex-col gap-5 text-lg">
          <div>
            <p className="text-fg-subtle">Charge</p>
            <dl className="mt-1 grid grid-cols-[1fr_auto_auto] gap-x-4 text-fg-muted">
              {chargeStages.map((st) => (
                <React.Fragment key={st.stage}>
                  <dt>{`Stage ${st.stage}`}</dt>
                  <dd className="text-right text-fg">
                    {st.seconds === undefined ? '—' : formatStatNumber(st.seconds, 'S', [2, 2])}
                  </dd>
                  <dd className="text-right text-fg">
                    {st.roundsMultiplier !== undefined
                      ? `×${st.roundsMultiplier} rounds`
                      : st.damage !== undefined
                        ? `${formatStatNumber(st.damage, '', [0, 1])} damage`
                        : '—'}
                  </dd>
                </React.Fragment>
              ))}
              {weapon.charge?.autoFireSeconds && (
                <>
                  <dt className="col-span-2">Max Hold</dt>
                  <dd className="text-right text-fg">
                    {formatStatNumber(weapon.charge.autoFireSeconds, 'S', [0, 2])}
                  </dd>
                </>
              )}
            </dl>
          </div>
        </div>
      )}

      {/* Situational Buff / Stance / Scope Toggles */}
      {sitRows.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 text-lg">
          <div role="group" aria-labelledby="conditions-label">
            <div id="conditions-label" className="text-fg-subtle">
              SITUATIONAL
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              {sitRows.map((row) => (
                <div key={row.key} className="flex">
                  {row.conditions.map((cond, cIdx) => {
                    const active = isConditionActive(cond.entries);
                    const stackSpec = getStackSpec(cond);
                    const curStacks = stackSpec
                      ? active
                        ? (sitStacks[stackSpec.keys[0]] ?? stackSpec.limit)
                        : 0
                      : 0;

                    const baseBoxClass = [
                      'border [transition:color_150ms_ease,background-color_150ms_ease,border-color_150ms_ease,scale_160ms_var(--ease-out)]',
                      cIdx > 0 ? '-ml-px' : '',
                      active
                        ? 'relative border-fg bg-fg text-bg'
                        : 'border-divider bg-surface text-fg-soft hover:border-fg-muted',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    const sourceBadges =
                      cIdx === 0
                        ? cond.sources.map((src) => {
                            const c = situCards.get(src.key);
                            const r = c?.rarity ?? 'Standard';
                            const ic = c?.type ?? 'weapon';
                            return (
                              <span
                                key={src.key}
                                className="flex size-5 shrink-0 items-center justify-center bg-(--rarity)"
                                style={{ '--rarity': rarityCssVar(r) } as React.CSSProperties}
                              >
                                <img width={40} height={40} alt="" src={resolveIcon(ic)} className="w-4" />
                              </span>
                            );
                          })
                        : null;

                    const ariaLabel = `${cond.label}, from ${cond.sources.map((s) => s.name).join(' and ')}`;

                    if (stackSpec) {
                      return (
                        <div key={cond.label} className={`flex flex-wrap items-center pr-2 ${baseBoxClass}`}>
                          <button
                            type="button"
                            aria-pressed={active}
                            aria-label={ariaLabel}
                            onClick={() => {
                              const nextCount = active ? 0 : stackSpec.limit;
                              onChangeStacks(stackSpec.keys, nextCount);
                              if (nextCount > 0 !== active) toggleCondition(cond.entries, false);
                            }}
                            className="flex cursor-pointer items-center gap-1.5 py-0.5 pl-2 text-left whitespace-nowrap"
                          >
                            {sourceBadges} {cond.label}
                          </button>
                          <span className="flex items-center py-0.5 pl-2">
                            <input
                              type="range"
                              min={0}
                              max={stackSpec.limit}
                              step={1}
                              value={curStacks}
                              aria-label={`${cond.label} stacks`}
                              onChange={(e) => {
                                const val = e.currentTarget.valueAsNumber;
                                onChangeStacks(stackSpec.keys, val);
                                if (val > 0 !== active) toggleCondition(cond.entries, false);
                              }}
                              className={`stacks w-24 ${active ? 'on' : ''}`}
                              style={
                                {
                                  '--fill': `${(curStacks / stackSpec.limit) * 100}%`,
                                } as React.CSSProperties
                              }
                            />
                            <span className="w-[2ch] text-right tabular-nums">{curStacks}</span>
                          </span>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={cond.label}
                        type="button"
                        aria-pressed={active}
                        aria-label={ariaLabel}
                        onClick={() => toggleCondition(cond.entries, row.positions)}
                        className={[
                          'flex cursor-pointer items-center gap-1.5 px-2 py-0.5 text-left',
                          baseBoxClass,
                          row.conditions.length === 1 ? 'motion-safe:active:scale-97' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {sourceBadges} {cond.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
