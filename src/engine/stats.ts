import type {
  CardData,
  ChargeLevel,
  FormattedModChange,
  GameplayControl,
  GameplayData,
  GameplayLayer,
  GameplayRound,
  GameplayState,
  GameplayStrength,
  ModChange,
  Rarity,
  SpriteLayerBox,
  SkinLayers,
  StatBound,
  WeaponDetail,
  WeaponModEntry,
} from '../types';

/** Exact port of Rhea's CXVpygqa.js stat, situational, charge, and sprite-layer engine */

export const STAT_META: Record<string, { unit: string; digits: [number, number] }> = {
  Firepower: { unit: '', digits: [1, 1] },
  Accuracy: { unit: '', digits: [1, 1] },
  Handling: { unit: '', digits: [0, 0] },
  Damage: { unit: '', digits: [1, 1] },
  Precision: { unit: '', digits: [0, 2] },
  'Rate of Fire': { unit: 'RPM', digits: [0, 0] },
  'Starting Rate of Fire': { unit: 'RPM', digits: [0, 0] },
  'Rounds per Burst': { unit: '', digits: [0, 0] },
  'Charge Time': { unit: 'S', digits: [2, 2] },
  'Hipfire Spread': { unit: '°', digits: [2, 2] },
  'Spread Angle': { unit: '°', digits: [2, 2] },
  'ADS Spread': { unit: '°', digits: [2, 2] },
  'Crouch Spread Bonus': { unit: '%', digits: [1, 1] },
  'Moving Inaccuracy': { unit: '%', digits: [1, 1] },
  'Equip Time': { unit: 'S', digits: [0, 2] },
  'ADS Time': { unit: 'S', digits: [0, 2] },
  Weight: { unit: '%', digits: [1, 1] },
  Recoil: { unit: '%', digits: [1, 1] },
  'Aim Assist': { unit: '°', digits: [2, 2] },
  'Reload Time': { unit: 'S', digits: [2, 2] },
  Range: { unit: 'M', digits: [0, 2] },
  Magazine: { unit: '', digits: [0, 0] },
  'Ammo per Shot': { unit: '', digits: [0, 1] },
  'Volt Drain': { unit: '%', digits: [2, 2] },
  Zoom: { unit: 'X', digits: [1, 1] },
};

export const LOWER_IS_BETTER_STATS = new Set([
  'Hipfire Spread',
  'ADS Spread',
  'Spread Angle',
  'Crouch Spread Bonus',
  'Moving Inaccuracy',
  'Charge Time',
  'Equip Time',
  'ADS Time',
  'Weight',
  'Recoil',
  'Reload Time',
  'Ammo per Shot',
  'Volt Drain',
]);

export const SLOT_ICON_KEY: Record<string, string> = {
  Chip: 'chip',
  Magazine: 'mag',
  Grip: 'grip',
  Optic: 'optic',
  Barrel: 'barrel',
  Shield: 'shield',
  Stock: 'stock',
  Generator: 'generator',
};

export const UNIQUE_SLOT_NAMES = ['Unique'];

const RARITY_POINTS: Record<string, number> = {
  Standard: 0,
  Enhanced: 1,
  Deluxe: 2,
  Superior: 3,
  Prestige: 10,
};

const RARITY_THRESHOLDS: [Rarity, number][] = [
  ['Prestige', 13],
  ['Superior', 9],
  ['Deluxe', 5],
  ['Enhanced', 3],
];

export function getStatMeta(name: string): { unit: string; digits: [number, number] } {
  if (name.includes(' Falloff ')) return STAT_META.Range;
  return STAT_META[name] ?? { unit: '', digits: [0, 2] };
}

export function formatStatNumber(
  value: number,
  unit: string,
  [minDigits, maxDigits]: [number, number],
  signed = false,
): string {
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
    signDisplay: signed ? 'exceptZero' : 'auto',
    roundingMode: 'halfEven',
  });
  return unit === 'RPM' ? `${formatted} ${unit}` : `${formatted}${unit}`;
}

function interpPoints(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1 && x1 > x0) {
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return points[points.length - 1][1];
}

function evalStrength(strength: GameplayStrength, inputs: Record<string, number>): number {
  const pts = strength.kind === 'scaled' ? (strength.points ?? []) : [];
  if (pts.length === 0) return 1;
  const inp = strength.kind === 'scaled' ? strength.input : undefined;
  if (!inp || pts.length === 1) return pts[0][1];
  const val = (inp.role ? inputs[inp.role] : undefined) ?? inputs[inp.name] ?? inp.rest_value ?? 0;
  return interpPoints(pts, val);
}

function interpCurve(values: (number | null)[], rating: number): number | null {
  const clamped = Math.min(100, Math.max(0, rating));
  const lo = Math.floor(clamped);
  const hi = Math.ceil(clamped);
  const v0 = values[lo];
  const v1 = values[hi];
  if (v0 === null || v1 === null || v0 === undefined || v1 === undefined) return null;
  return v0 + (v1 - v0) * (clamped - lo);
}

function sumRatings(
  gear: WeaponDetail['gear'],
  equippedMods: WeaponModEntry[],
  activeStates: GameplayState[],
  inputs: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (id: string | number, v: number) => {
    const key = String(id);
    out[key] = (out[key] ?? 0) + v;
  };
  for (const r of gear.base_ratings ?? []) add(r.rating_id, r.value);
  for (const mod of [...(gear.preset_mods ?? []), ...equippedMods]) {
    for (const r of mod.ratings ?? []) add(r.rating_id, r.value);
  }
  for (const layer of activeStates.flatMap((s) => s.layers ?? []).filter((l) => !l.reaches)) {
    const str = evalStrength(layer.strength, inputs);
    for (const [id, v] of Object.entries(layer.ratings ?? {})) {
      add(id, v * str);
    }
  }
  return out;
}

function computeCompositeScore(bounds: StatBound[] | undefined, stats: Record<string, number>): number | undefined {
  if (!bounds?.length) return undefined;
  const total = bounds.reduce((acc, { stat, min, max, lower_is_better }) => {
    const val = stats[stat] ?? 0;
    return acc + (lower_is_better ? (max - val) / (max + min) : (val - min) / (max - min));
  }, 0);
  return (total / bounds.length) * 100;
}

export function computeBarFill(bound: StatBound, val: number): number {
  const raw = bound.lower_is_better
    ? (bound.max - val) / (bound.max + bound.min)
    : (val + bound.min) / (bound.max + bound.min);
  return Math.min(1, Math.max(0, raw));
}

function effectAppliesToCard(state: GameplayState, eff: { applies_to_card?: boolean }): boolean {
  return typeof eff.applies_to_card === 'boolean' ? eff.applies_to_card : state.activation.kind !== 'always';
}

export function evaluateGearStats(
  gear: WeaponDetail['gear'],
  equippedMods: WeaponModEntry[],
  activeStates: GameplayState[],
  inputs: Record<string, number> = {},
  opts?: { cardOnly?: boolean },
): Record<string, number> {
  const sm = gear.stat_model;
  const ratings = sumRatings(gear, equippedMods, activeStates, inputs);
  const stats: Record<string, number> = {};

  for (const sc of sm.stats) {
    let val =
      sc.values.length === 1
        ? sc.values[0]
        : interpCurve(sc.values, ratings[String(sc.rating_id ?? '')] ?? 0);
    for (const [otherId, factorCurve] of Object.entries(sc.also_factors ?? {})) {
      const f = interpCurve(factorCurve, ratings[String(otherId)] ?? 0);
      val = val === null || f === null ? null : val * f;
    }
    if (val !== null && val !== undefined) {
      stats[sc.name] = val;
    }
  }

  const effects = activeStates.flatMap((st) =>
    (st.layers ?? [])
      .filter((l) => !l.reaches)
      .flatMap((l) =>
        (l.stat_effects ?? [])
          .filter((eff) => !opts?.cardOnly || effectAppliesToCard(st, eff))
          .map((effect) => ({ effect, strength: evalStrength(l.strength, inputs) })),
      ),
  );

  for (const { effect, strength } of effects) {
    if (effect.op === 'add') {
      stats[effect.stat] = (stats[effect.stat] ?? 0) + (effect.amount ?? 0) * strength;
    }
  }
  for (const { effect, strength } of effects) {
    if (effect.op === 'multiply' && effect.stat in stats) {
      const about = effect.about ?? 0;
      const share = effect.share ?? 1;
      const factor = effect.factor ?? 1;
      stats[effect.stat] = about + (stats[effect.stat] - about) * (1 + (factor - 1) * strength * share);
    }
  }

  if (stats.Damage !== undefined && stats.Precision !== undefined && sm.firepower_factor != null) {
    stats.Firepower = stats.Damage * stats.Precision * sm.firepower_factor;
  }

  const acc = computeCompositeScore(sm.card?.accuracy, stats);
  const hnd = computeCompositeScore(sm.card?.handling, stats);
  if (acc !== undefined) stats.Accuracy = acc;
  if (hnd !== undefined) stats.Handling = hnd;
  return stats;
}

export interface GameplayOwner {
  key: string;
  name: string;
  gameplay: GameplayData;
}

export interface MachineGroup {
  key: string;
  machine: string;
  options: GameplayState[];
  start: string | null;
  positions: boolean;
}

function hasRelevantEffects(s: GameplayState): boolean {
  return !!(s.layers?.some((l) => !l.reaches) || s.fires_round || s.damage_bonus);
}

function isRoleThreshold(s: GameplayState): boolean {
  return !!s.activation.threshold?.input.role;
}

const OPS: Record<string, (a: number, b: number) => boolean> = {
  '>': (a, b) => a > b,
  '≥': (a, b) => a >= b,
  '<': (a, b) => a < b,
  '≤': (a, b) => a <= b,
  '=': (a, b) => a === b,
};

function checkTriggers(state: GameplayState, sets: Record<string, number>): boolean {
  const { threshold, triggers } = state.activation;
  if (!triggers?.length) return true;
  return triggers.some(({ conditions }) =>
    (conditions ?? []).every((cond) => {
      const m = /^(\S+) (>|≥|<|≤|=) (-?[\d.]+)$/.exec(cond);
      if (!m) return true;
      const [, name, op, numStr] = m;
      if (!name || name === threshold?.input.name) return true;
      return OPS[op](sets[name] ?? 0, Number(numStr));
    }),
  );
}

function isStackableLayer(l: GameplayLayer): boolean {
  return (
    l.strength.kind === 'scaled' &&
    l.strength.input !== undefined &&
    !l.strength.input.role &&
    (l.strength.points?.length ?? 0) > 1
  );
}

export function getStateStackLimit(state: GameplayState): number | undefined {
  const ptsList = (state.layers ?? [])
    .filter(isStackableLayer)
    .map((l) => l.strength.points!)
    .filter(Boolean);
  if (!ptsList.length) return undefined;
  return Math.max(
    ...ptsList.map((pts) => {
      const lastVal = pts[pts.length - 1][1];
      let lastDiffIdx = -1;
      for (let i = pts.length - 1; i >= 0; i--) {
        if (pts[i][1] !== lastVal) {
          lastDiffIdx = i;
          break;
        }
      }
      return Math.ceil(pts[lastDiffIdx + 1][0]);
    }),
  );
}

function applyStackOverride(state: GameplayState, stackCount: number): GameplayState {
  return {
    ...state,
    layers: state.layers?.map((l) =>
      isStackableLayer(l)
        ? {
            ...l,
            strength: {
              kind: 'scaled',
              points: [[0, interpPoints(l.strength.points!, stackCount)]],
            },
          }
        : l,
    ),
  };
}

function hasToggleablePayload(s: GameplayState): boolean {
  return !!(
    s.fires_round ||
    s.damage_bonus ||
    s.layers?.some((l) => Object.keys(l.ratings ?? {}).length > 0 || (l.stat_effects?.length ?? 0) > 0)
  );
}

export function getOwnerMachines(owner: GameplayOwner): MachineGroup[] {
  const candidates = (owner.gameplay?.states ?? []).filter(
    (s) => hasRelevantEffects(s) && hasToggleablePayload(s) && s.activation.kind !== 'always' && !isRoleThreshold(s),
  );
  const byMachine = new Map<string, GameplayState[]>();
  for (const st of candidates) {
    const arr = byMachine.get(st.machine) ?? [];
    arr.push(st);
    byMachine.set(st.machine, arr);
  }
  return [...byMachine.entries()].map(([machine, states]) => {
    const seen = new Set<string>();
    const options = states.filter((s) => {
      const sig = JSON.stringify([s.layers, s.fires_round, s.damage_bonus]);
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
    const start = options.find((s) => s.activation.default_on)?.id ?? null;
    return {
      key: `${owner.key}:${machine}`,
      machine,
      options,
      start,
      positions: start !== null && options.length > 1,
    };
  });
}

export function getSelectedStateId(
  group: MachineGroup,
  selection: Record<string, string | null | undefined>,
): string | null {
  return selection[group.key] === undefined ? group.start : (selection[group.key] ?? null);
}

function mergeGameplaySets(owners: GameplayOwner[]): Record<string, number> {
  return Object.assign({}, ...owners.map((o) => o.gameplay?.sets ?? {}));
}

export interface ActiveGameplayState {
  owner: GameplayOwner;
  state: GameplayState;
}

export function resolveActiveStates(
  owners: GameplayOwner[],
  selection: Record<string, string | null | undefined>,
  inputs: Record<string, number>,
  stacks: Record<string, number> = {},
): ActiveGameplayState[] {
  const sets = mergeGameplaySets(owners);
  return owners.flatMap((owner) => {
    const activeMachines = getOwnerMachines(owner).filter((g) => getSelectedStateId(g, selection) !== null);
    const idToGroupKey = new Map(
      activeMachines.filter((g) => !g.positions).map((g) => [getSelectedStateId(g, selection)!, g.key]),
    );
    const selectedIds = new Set(activeMachines.map((g) => getSelectedStateId(g, selection)!));
    const overriddenMachines = new Set(activeMachines.map((g) => g.machine));

    return (owner.gameplay?.states ?? []).filter(hasRelevantEffects).flatMap((st) => {
      const { kind, threshold } = st.activation;
      const isActive = threshold?.input.role
        ? OPS[threshold.op](inputs[threshold.input.role] ?? 0, threshold.value) && checkTriggers(st, sets)
        : kind === 'always'
          ? !overriddenMachines.has(st.machine)
          : selectedIds.has(st.id);
      if (!isActive) return [];
      const gKey = idToGroupKey.get(st.id);
      const limit = gKey === undefined ? undefined : getStateStackLimit(st);
      return [
        {
          owner,
          state: limit === undefined ? st : applyStackOverride(st, stacks[gKey!] ?? limit),
        },
      ];
    });
  });
}

function computeSituationalDamageMultiplier(states: GameplayState[]): number {
  return states
    .filter((s) => s.activation.kind !== 'always')
    .flatMap((s) => s.damage_bonus ?? [])
    .reduce((acc, b) => acc * (b.multiplier ?? 1), 1);
}

export interface EvaluatedStatResult {
  name: string;
  unit: string;
  digits: [number, number];
  base: number;
  built: number;
  value: number;
  steps?: { key: string; value: number }[];
}

export function computeWeaponStatResults(
  weapon: WeaponDetail,
  unlockedMods: WeaponModEntry[],
  activeStates: GameplayState[] = [],
  inputs: Record<string, number> = {},
  ownerKeys?: string[],
): EvaluatedStatResult[] {
  const baseStats = evaluateGearStats({ ...weapon.gear, preset_mods: [] }, [], []);
  const applyBonus = (s: Record<string, number>, states: GameplayState[]) => {
    const mult = computeSituationalDamageMultiplier(states);
    if (mult === 1) return s;
    const copy = { ...s };
    if ('Damage' in copy) copy.Damage *= mult;
    if ('Firepower' in copy) copy.Firepower *= mult;
    return copy;
  };

  const fullStats = applyBonus(evaluateGearStats(weapon.gear, unlockedMods, activeStates, inputs), activeStates);
  const alwaysStates = activeStates.filter((s) => s.activation.kind === 'always' && !isRoleThreshold(s));
  const builtStats = evaluateGearStats(weapon.gear, unlockedMods, alwaysStates, {}, { cardOnly: true });

  const steps =
    ownerKeys &&
    (() => {
      const paired = activeStates.map((state, idx) => ({ state, key: ownerKeys[idx] }));
      const alwaysPaired = paired.filter(({ state }) => state.activation.kind === 'always' && !isRoleThreshold(state));
      const alwaysKeys = [...new Set(alwaysPaired.map((p) => p.key))];
      const sitPaired = paired.filter(({ state }) => !(state.activation.kind === 'always' && !isRoleThreshold(state)));
      const sitKeys = [...new Set(sitPaired.map((p) => p.key))];

      const evalAlwaysStep = (count: number) => {
        const activeSet = new Set(alwaysKeys.slice(0, count));
        const filtered = alwaysPaired.map(({ state, key }) =>
          activeSet.has(key)
            ? state
            : {
                ...state,
                layers: state.layers?.map((l) => ({
                  ...l,
                  stat_effects: l.stat_effects?.filter((eff) => effectAppliesToCard(state, eff)),
                })),
              },
        );
        return evaluateGearStats(weapon.gear, unlockedMods, filtered);
      };

      const sitSlice = (count: number) => [
        ...alwaysStates,
        ...sitPaired.filter(({ key }) => sitKeys.indexOf(key) < count).map((p) => p.state),
      ];

      return [
        ...alwaysKeys.map((key, idx) => ({ key, card: evalAlwaysStep(idx + 1) })),
        { key: '', card: applyBonus(evaluateGearStats(weapon.gear, unlockedMods, alwaysStates, inputs), alwaysStates) },
        ...sitKeys.map((key, idx) => ({
          key,
          card: applyBonus(evaluateGearStats(weapon.gear, unlockedMods, sitSlice(idx + 1), inputs), sitSlice(idx + 1)),
        })),
      ];
    })();

  return Object.entries(fullStats).map(([name, value]) => ({
    name,
    ...getStatMeta(name),
    base: baseStats[name] ?? 0,
    built: builtStats[name] ?? 0,
    value,
    ...(steps && {
      steps: steps.map(({ key, card }) => ({ key, value: card[name] ?? 0 })),
    }),
  }));
}

export interface StatDeltaPart {
  delta: string;
  up: boolean;
  situational: boolean;
  source?: string;
}

export function isStatImproved(name: string, value: number, base: number): boolean {
  return LOWER_IS_BETTER_STATS.has(name) ? value < base : value > base;
}

export function hasStatChanged(stat: { value: number; base: number }): boolean {
  return Math.abs(stat.value - stat.base) > 1e-9;
}

export function getStatDeltaParts(stat: EvaluatedStatResult): StatDeltaPart[] {
  const { name, unit, digits, base, built, value, steps } = stat;
  const makePart = (from: number, to: number, situational: boolean, source?: string): StatDeltaPart[] => {
    const delta = formatStatNumber(to - from, unit, digits, true);
    if (Math.abs(to - from) > 1e-9 && /^[+-]/.test(delta)) {
      return [
        {
          delta,
          up: isStatImproved(name, to, from),
          situational,
          ...(source !== undefined && source !== '' ? { source } : {}),
        },
      ];
    }
    return [];
  };
  const sitParts = steps
    ? steps.flatMap((step, idx) => makePart(idx === 0 ? built : steps[idx - 1].value, step.value, true, step.key))
    : makePart(built, value, true);
  return [...makePart(base, built, false), ...sitParts];
}

export function getRampingStartRof(results: EvaluatedStatResult[]): EvaluatedStatResult | undefined {
  const start = results.find((r) => r.name === 'Starting Rate of Fire');
  const end = results.find((r) => r.name === 'Rate of Fire');
  if (start && end && Math.round(start.value) !== Math.round(end.value)) {
    return start;
  }
  return undefined;
}

export function getActiveRound(active: ActiveGameplayState[]): GameplayRound | undefined {
  for (let i = active.length - 1; i >= 0; i--) {
    const { owner, state } = active[i];
    if (state.fires_round) {
      const round = owner.gameplay?.rounds?.find((r) => r.id === state.fires_round);
      if (round) return round;
    }
  }
  return undefined;
}

export function isWeaponChargingMode(active: ActiveGameplayState[], statsMap: Record<string, number>): boolean {
  return !!(getActiveRound(active)?.charged && (statsMap['Charge Time'] ?? 0) > 0);
}

export interface ComputedChargeStage {
  stage: number;
  seconds?: number;
  damage?: number;
  roundsMultiplier?: number;
}

export function getWeaponChargeStages(
  weapon: WeaponDetail,
  owners: GameplayOwner[],
): ComputedChargeStage[] {
  const sets = mergeGameplaySets(owners);
  const activeLevels: ChargeLevel[] = (weapon.gameplay?.chargeLevels ?? []).filter((lvl) => {
    const st = weapon.gameplay?.states?.find((s) => s.id === lvl.state);
    return !st || checkTriggers(st, sets);
  });
  if (activeLevels.length > 0) {
    return activeLevels.map((l) => ({
      stage: l.level,
      seconds: l.seconds,
      roundsMultiplier: l.rounds_multiplier,
    }));
  }
  const modNames = owners.slice(1).map((o) => o.name);
  const variantSeconds = weapon.charge?.variants?.find((v) => modNames.includes(v.source))?.seconds;
  return (weapon.charge?.stages ?? []).map((st, idx) => ({
    stage: st.level,
    seconds: variantSeconds?.[idx] ?? st.seconds,
    damage: st.damage ?? undefined,
  }));
}

export interface SituationalControlCondition {
  controlId?: string;
  holdSeconds?: number;
  label: string;
  sources: GameplayOwner[];
  entries: { group: MachineGroup; option: string }[];
}

export interface SituationalControlRow {
  key: string;
  positions: boolean;
  conditions: SituationalControlCondition[];
}

function findControlLabel(controls: GameplayControl[] | null | undefined, stateId: string) {
  for (const ctrl of controls ?? []) {
    if (ctrl.kind === 'condition' && ctrl.state_id === stateId) {
      return { control: ctrl, label: ctrl.label };
    }
    const opt = ctrl.options?.find((o) => o.state_id === stateId);
    if (opt) return { control: ctrl, label: opt.label };
  }
  return undefined;
}

export function buildSituationalControls(owners: GameplayOwner[]): SituationalControlRow[] {
  const rows: SituationalControlRow[] = [];
  for (const [ownerIdx, owner] of owners.entries()) {
    for (const group of getOwnerMachines(owner)) {
      const conds: SituationalControlCondition[] = group.options.map((opt) => {
        const found = findControlLabel(owner.gameplay?.controls, opt.id);
        return {
          controlId: found?.control.id,
          holdSeconds: found?.control.hold_seconds,
          label: found?.label ?? owner.name,
          sources: [owner],
          entries: [{ group, option: opt.id }],
        };
      });
      if (group.positions) {
        rows.push({ key: group.key, positions: true, conditions: conds });
      } else {
        for (const c of conds) {
          const existingFlat = rows.flatMap((r) => (r.positions ? [] : r.conditions));
          const match = existingFlat.find((ex) =>
            c.controlId === undefined
              ? ex.label === c.label
              : ex.controlId === c.controlId && ex.holdSeconds === c.holdSeconds,
          );
          if (match) {
            if (!match.entries.some((e) => e.group === group)) {
              match.entries.push(...c.entries);
              if (!match.sources.includes(owner)) match.sources.push(owner);
            }
          } else {
            if (
              ownerIdx > 0 &&
              c.controlId?.startsWith('stance.') &&
              existingFlat.some((ex) => ex.controlId === c.controlId)
            ) {
              c.label = owner.name;
            }
            rows.push({
              key: `${group.key}:${c.entries[0].option}`,
              positions: false,
              conditions: [c],
            });
          }
        }
      }
    }
  }
  return rows;
}

export function computeEffectiveWeaponRarity(weapon: WeaponDetail, allMods: WeaponModEntry[]): Rarity {
  if (!weapon.baseWeapon && weapon.card.rarity === 'Standard') {
    const score = allMods.reduce((acc, m) => acc + (RARITY_POINTS[m.rarity ?? 'Standard'] ?? 0), 0);
    return RARITY_THRESHOLDS.find(([, req]) => score >= req)?.[0] ?? 'Standard';
  }
  return weapon.card.rarity;
}

export function computeEffectiveWeaponPrice(
  weapon: WeaponDetail,
  unlockedMods: WeaponModEntry[],
): number | undefined {
  const basePrice = typeof weapon.card.price === 'number' ? weapon.card.price : undefined;
  if (basePrice === undefined) return undefined;
  return unlockedMods.reduce(
    (acc, m) => acc + (typeof m.card?.price === 'number' ? m.card.price : 0),
    basePrice,
  );
}

export function formatModChange(change: ModChange, rows: StatBound[]): FormattedModChange {
  const { unit, digits } = getStatMeta(change.name);
  const bound = rows.flatMap((r) => [r, ...(r.details ?? [])]).find((b) => b.stat === change.name);
  const up = change.rating ? change.rating.modified > change.rating.base : change.delta > 0;
  return {
    name: change.name,
    delta: formatStatNumber(change.delta, unit, digits, true),
    up,
    fill: bound
      ? {
          before: computeBarFill(bound, change.before) * 100,
          after: computeBarFill(bound, change.after) * 100,
        }
      : undefined,
  };
}

export function resolveWeaponSpriteLayers(layers: SkinLayers, equippedModHashes: string[]): SpriteLayerBox[] {
  const modSprites = equippedModHashes.flatMap((h) => layers.mods?.[h] ?? []);
  const overriddenFamilies = new Set(modSprites.map((m) => m.family));
  const combined = [
    ...(layers.defaults ?? []).filter((d) => !overriddenFamilies.has(d.family)),
    ...modSprites,
  ]
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.layer);
  return [layers.frame, ...combined].filter((x): x is SpriteLayerBox => !!x);
}

export function computeSpriteCenterOffset(
  [canvasW, canvasH]: [number, number],
  boxes: { x: number; y: number; w: number; h: number }[],
): { x: number; y: number } {
  if (!boxes.length) return { x: 0, y: 0 };
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h));
  return {
    x: Math.round((canvasW - minX - maxX) / 2),
    y: Math.round((canvasH - minY - maxY) / 2),
  };
}

export function attachChipCardsToSlots(
  weapon: WeaponDetail,
  chipsDictionary: Record<string, CardData>,
): WeaponDetail {
  return {
    ...weapon,
    slots: (weapon.slots ?? []).map((slot) => ({
      ...slot,
      mods: (slot.mods ?? []).map((mod) => ({
        ...mod,
        card: mod.card ?? chipsDictionary[mod.hash],
      })),
    })),
  };
}
