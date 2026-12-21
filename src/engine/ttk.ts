import type {
  PvpShieldTier,
  PvpShieldsReference,
  WeaponDetail,
} from '../types';
import type { ComputedChargeStage, EvaluatedStatResult } from './stats';

export type ChargeFireMode = 'tap' | `stage-${number}`;
export type SpoolMode = 'ramping' | 'sustained';

export interface TtkSimulationOptions {
  distanceMeters: number;
  chargeMode: ChargeFireMode;
  includeInitialCharge: boolean;
  spoolMode: SpoolMode;
}

export interface TierTtkResult {
  tier: PvpShieldTier;
  /** Optimal (Headshot / minimum STK mix) */
  optimalTtk: number;
  optimalStk: number;
  critShotsRequired: number;
  bodyShotsAllowed: number;
  critRatioPct: number;
  optimalOneTap: boolean;
  /** All-Bodyshot baseline */
  bodyTtk: number;
  bodyStk: number;
  bodyOneTap: boolean;
  /** Stock weapon (no mods / no situational buffs) for live build delta */
  baseOptimalTtk: number;
  baseBodyTtk: number;
  optimalDelta: number; // optimalTtk - baseOptimalTtk (negative = faster = better!)
  bodyDelta: number;
  reloadsRequired: number;
}

export interface DistanceCurvePoint {
  distance: number;
  damageMultiplier: number;
  optimalByTier: Record<string, number>;
  bodyByTier: Record<string, number>;
}

export interface WeaponTtkSummary {
  pelletCount: number;
  perShotBodyDamage: number;
  perShotCritDamage: number;
  precisionMultiplier: number;
  effectiveRpm: number;
  startRpm: number;
  hasVariableRpm: boolean;
  burstSize: number;
  interBurstDelay: number;
  isMandatoryCharge: boolean;
  hasOptionalChargeStages: boolean;
  activeChargeSeconds: number;
  rangeStart: number;
  rangeEnd: number;
  distanceDamageScale: number;
  tiers: TierTtkResult[];
  maxChartSeconds: number;
  distanceCurve: DistanceCurvePoint[];
}

const FALLOFF_MIN_SCALE = 0.5;

export function computeDistanceMultiplier(
  distance: number,
  rangeStart: number,
  rangeEnd: number,
): number {
  if (distance <= 0 || rangeStart <= 0 || distance <= rangeStart) return 1;
  if (rangeEnd <= rangeStart) return FALLOFF_MIN_SCALE;
  if (distance >= rangeEnd) return FALLOFF_MIN_SCALE;
  const t = (distance - rangeStart) / (rangeEnd - rangeStart);
  return 1 - t * (1 - FALLOFF_MIN_SCALE);
}

interface InternalShotProfile {
  bodyDmg: number;
  critDmg: number;
  rpm: number;
  startRpm: number;
  burstSize: number;
  interBurstDelay: number;
  chargeSeconds: number;
  mandatoryChargeEachShot: boolean;
  includeInitialCharge: boolean;
  spoolMode: SpoolMode;
  magazineCapacity: number; // 0 = unlimited / battery percentage handled separately
  reloadSeconds: number;
}

function simulateTimeForShots(shots: number, p: InternalShotProfile): { seconds: number; reloads: number } {
  if (shots <= 0) return { seconds: 0, reloads: 0 };

  let t = p.includeInitialCharge && p.chargeSeconds > 0 ? p.chargeSeconds : 0;
  let reloads = 0;

  if (shots === 1) {
    return { seconds: t, reloads: 0 };
  }

  for (let i = 1; i < shots; i++) {
    // Check magazine depletion before shot (i + 1)
    if (p.magazineCapacity > 0 && i % p.magazineCapacity === 0) {
      t += p.reloadSeconds > 0 ? p.reloadSeconds : 2.0;
      reloads += 1;
      if (p.mandatoryChargeEachShot && p.chargeSeconds > 0) {
        t += p.chargeSeconds;
      }
      continue;
    }

    if (p.mandatoryChargeEachShot && p.chargeSeconds > 0) {
      // Railguns / staged charge shots must cycle bolt/cooldown AND charge the next shot
      const rofInterval = p.rpm > 0 ? 60 / p.rpm : 0;
      t += Math.max(rofInterval, p.chargeSeconds);
      continue;
    }

    if (p.burstSize > 1 && i % p.burstSize === 0) {
      t += p.interBurstDelay;
      continue;
    }

    // Determine instantaneous RPM on interval i (1-indexed gap between shot i and i+1)
    let curRpm = p.rpm;
    if (p.spoolMode === 'ramping' && Math.abs(p.startRpm - p.rpm) > 0.5) {
      // Spool/overheat curve across first 8 intervals
      const rampSteps = p.startRpm < p.rpm ? 7 : 12;
      const frac = Math.min(1, (i - 1) / rampSteps);
      curRpm = p.startRpm + (p.rpm - p.startRpm) * frac;
    } else if (p.spoolMode === 'sustained' && p.startRpm > p.rpm) {
      // For overheat weapons (V75 SCAR / V22 Volt Thrower), "Peak / Cold" uses cold RPM vs overheated floor
      curRpm = p.startRpm;
    }
    t += curRpm > 0 ? 60 / curRpm : 0;
  }

  return { seconds: t, reloads };
}

function solveShotsAndMix(
  ehp: number,
  bodyDmg: number,
  critDmg: number,
): {
  bodyStk: number;
  optStk: number;
  critReq: number;
  bodyAllowed: number;
} {
  const safeBody = Math.max(0.01, bodyDmg);
  const safeCrit = Math.max(safeBody, critDmg);
  const eps = 1e-6;

  const bodyStk = Math.max(1, Math.ceil((ehp - eps) / safeBody));
  const optStk = Math.max(1, Math.ceil((ehp - eps) / safeCrit));

  let critReq = 0;
  const bonusPerCrit = safeCrit - safeBody;
  if (bonusPerCrit > eps) {
    const baseTotal = optStk * safeBody;
    if (baseTotal < ehp - eps) {
      critReq = Math.min(optStk, Math.max(0, Math.ceil((ehp - baseTotal - eps) / bonusPerCrit)));
    }
  }

  return {
    bodyStk,
    optStk,
    critReq,
    bodyAllowed: Math.max(0, optStk - critReq),
  };
}

function buildProfile(
  weapon: WeaponDetail,
  statGetter: (name: string) => number | undefined,
  chargeStages: ComputedChargeStage[],
  chargingMode: boolean,
  shieldsRef: PvpShieldsReference,
  options: TtkSimulationOptions,
  distScale: number,
): InternalShotProfile {
  const fpFactor = weapon.gear.stat_model.firepower_factor ?? 1;
  let rawDamage = statGetter('Damage') ?? 0;
  const precision = Math.max(1, statGetter('Precision') ?? 1);
  const rpm = statGetter('Rate of Fire') ?? 300;
  const startRpm = statGetter('Starting Rate of Fire') ?? rpm;
  const burstRaw = Math.round(statGetter('Rounds per Burst') ?? 0);
  const burstSize = burstRaw > 1 ? burstRaw : 1;
  const baseChargeStat = statGetter('Charge Time') ?? 0;

  // Determine if weapon is mandatory pre-charge (Railguns or active charged round)
  const isRailgun = weapon.card.typeText?.toLowerCase().includes('railgun') ?? false;
  const mandatoryCharge = isRailgun || (chargingMode && chargeStages.length <= 1 && baseChargeStat > 0.05);

  let roundsMult = 1;
  let chargeSeconds = mandatoryCharge ? baseChargeStat : 0;
  let chargeEachShot = mandatoryCharge;

  if (options.chargeMode.startsWith('stage-') && chargeStages.length > 0) {
    const stageNum = Number(options.chargeMode.replace('stage-', ''));
    const st = chargeStages.find((s) => s.stage === stageNum) ?? chargeStages[0];
    if (st) {
      if (st.damage !== undefined) {
        rawDamage = st.damage;
      }
      if (st.roundsMultiplier !== undefined) {
        roundsMult = st.roundsMultiplier;
      }
      chargeSeconds = st.seconds ?? baseChargeStat;
      chargeEachShot = true;
    }
  }

  const pelletCount = fpFactor * roundsMult;
  const bodyDmg = rawDamage * pelletCount * distScale;
  const critDmg = bodyDmg * precision;

  // Burst delay lookup & proportional RPM scaling
  const baseSlug = weapon.baseWeapon?.slug ?? weapon.slug;
  const refBurstDelay = shieldsRef.burstDelays[baseSlug];
  let interBurstDelay = 0;
  if (burstSize > 1) {
    const baseWeaponRpm =
      weapon.gear.stat_model.stats.find((s) => s.name === 'Rate of Fire')?.values[50] ?? rpm;
    const rpmScale = rpm > 0 && baseWeaponRpm && baseWeaponRpm > 0 ? baseWeaponRpm / rpm : 1;
    interBurstDelay =
      refBurstDelay !== undefined ? refBurstDelay * rpmScale : (60 / Math.max(1, rpm)) * 2.6;
  }

  // Magazine capacity (for Volt Drain weapons, shots before 100% drain)
  const magStat = Math.round(statGetter('Magazine') ?? 0);
  const ammoPerShot = Math.max(1, statGetter('Ammo per Shot') ?? 1);
  const voltDrain = statGetter('Volt Drain') ?? 0;
  let magazineCapacity = 0;
  if (magStat > 0) {
    magazineCapacity = Math.max(1, Math.floor(magStat / ammoPerShot));
  } else if (voltDrain > 0) {
    // In Marathon, Volt weapons can fire as long as remaining battery > 0% (emptying on the final shot)
    magazineCapacity = Math.max(1, Math.ceil((100 - 1e-6) / voltDrain));
  }
  const reloadSeconds = statGetter('Reload Time') ?? 2.2;

  return {
    bodyDmg,
    critDmg,
    rpm,
    startRpm,
    burstSize,
    interBurstDelay,
    chargeSeconds,
    mandatoryChargeEachShot: chargeEachShot,
    includeInitialCharge: options.includeInitialCharge,
    spoolMode: options.spoolMode,
    magazineCapacity,
    reloadSeconds,
  };
}

export function computeWeaponPvpTtk(
  weapon: WeaponDetail,
  results: EvaluatedStatResult[],
  chargeStages: ComputedChargeStage[],
  chargingMode: boolean,
  shieldsRef: PvpShieldsReference,
  options: TtkSimulationOptions,
): WeaponTtkSummary {
  const curMap = new Map(results.map((r) => [r.name, r.value]));
  const baseMap = new Map(results.map((r) => [r.name, r.base]));

  const rangeStart = curMap.get('Range') ?? 30;
  // Estimate Damage Falloff End from weapon stat model
  const falloffCurve = weapon.gear.stat_model.stats.find((s) => s.name === 'Damage Falloff End');
  const rangeRating =
    weapon.gear.base_ratings?.find((r) => String(r.name) === 'Range' || Number(r.rating_id) === 16)
      ?.value ?? 20;
  const baseFalloffEnd =
    curMap.get('Damage Falloff End') ??
    (falloffCurve
      ? (falloffCurve.values[Math.min(100, Math.max(0, Math.round(rangeRating)))] ?? rangeStart * 1.65)
      : rangeStart * 1.65);
  const rangeEnd = Math.max(rangeStart + 1, baseFalloffEnd);

  const distScale = computeDistanceMultiplier(options.distanceMeters, rangeStart, rangeEnd);
  const baseRangeStart = baseMap.get('Range') ?? rangeStart;
  const baseDistScale = computeDistanceMultiplier(
    options.distanceMeters,
    baseRangeStart,
    Math.max(baseRangeStart + 1, rangeEnd * (baseRangeStart / Math.max(1, rangeStart))),
  );

  const curProfile = buildProfile(
    weapon,
    (n) => curMap.get(n),
    chargeStages,
    chargingMode,
    shieldsRef,
    options,
    distScale,
  );
  const baseProfile = buildProfile(
    weapon,
    (n) => baseMap.get(n),
    chargeStages,
    chargingMode,
    shieldsRef,
    options,
    baseDistScale,
  );

  const tiers: TierTtkResult[] = shieldsRef.tiers.map((tier) => {
    const curMix = solveShotsAndMix(tier.totalEhp, curProfile.bodyDmg, curProfile.critDmg);
    const curOptSim = simulateTimeForShots(curMix.optStk, curProfile);
    const curBodySim = simulateTimeForShots(curMix.bodyStk, curProfile);

    const baseMix = solveShotsAndMix(tier.totalEhp, baseProfile.bodyDmg, baseProfile.critDmg);
    const baseOptSim = simulateTimeForShots(baseMix.optStk, baseProfile);
    const baseBodySim = simulateTimeForShots(baseMix.bodyStk, baseProfile);

    return {
      tier,
      optimalTtk: curOptSim.seconds,
      optimalStk: curMix.optStk,
      critShotsRequired: curMix.critReq,
      bodyShotsAllowed: curMix.bodyAllowed,
      critRatioPct: Math.round((curMix.critReq / curMix.optStk) * 100),
      optimalOneTap: curMix.optStk === 1,
      bodyTtk: curBodySim.seconds,
      bodyStk: curMix.bodyStk,
      bodyOneTap: curMix.bodyStk === 1,
      baseOptimalTtk: baseOptSim.seconds,
      baseBodyTtk: baseBodySim.seconds,
      optimalDelta: curOptSim.seconds - baseOptSim.seconds,
      bodyDelta: curBodySim.seconds - baseBodySim.seconds,
      reloadsRequired: curOptSim.reloads,
    };
  });

  const rawMax = Math.max(1.2, ...tiers.map((t) => Math.max(t.bodyTtk, t.baseBodyTtk, t.optimalTtk)));
  const maxChartSeconds = Math.ceil(rawMax * 4) / 4;

  // Build distance curve (25 sample points from 0m to 1.2 * rangeEnd)
  const maxPlotDist = Math.max(20, Math.ceil((rangeEnd * 1.2) / 5) * 5);
  const sampleCount = 28;
  const distanceCurve: DistanceCurvePoint[] = [];
  for (let s = 0; s <= sampleCount; s++) {
    const d = (maxPlotDist * s) / sampleCount;
    const mult = computeDistanceMultiplier(d, rangeStart, rangeEnd);
    const prof = buildProfile(
      weapon,
      (n) => curMap.get(n),
      chargeStages,
      chargingMode,
      shieldsRef,
      options,
      mult,
    );
    const optimalByTier: Record<string, number> = {};
    const bodyByTier: Record<string, number> = {};
    for (const tier of shieldsRef.tiers) {
      const mix = solveShotsAndMix(tier.totalEhp, prof.bodyDmg, prof.critDmg);
      optimalByTier[tier.id] = simulateTimeForShots(mix.optStk, prof).seconds;
      bodyByTier[tier.id] = simulateTimeForShots(mix.bodyStk, prof).seconds;
    }
    distanceCurve.push({
      distance: d,
      damageMultiplier: mult,
      optimalByTier,
      bodyByTier,
    });
  }

  const fpFactor = weapon.gear.stat_model.firepower_factor ?? 1;
  const selectedStage =
    options.chargeMode.startsWith('stage-')
      ? chargeStages.find((s) => s.stage === Number(options.chargeMode.replace('stage-', '')))
      : undefined;
  const pelletCount = fpFactor * (selectedStage?.roundsMultiplier ?? 1);
  const isRailgun = weapon.card.typeText?.toLowerCase().includes('railgun') ?? false;
  const isMandatoryCharge =
    isRailgun || (chargingMode && chargeStages.length <= 1 && (curMap.get('Charge Time') ?? 0) > 0.05);
  const hasOptionalChargeStages =
    !isMandatoryCharge &&
    chargeStages.some((s) => s.damage !== undefined || s.roundsMultiplier !== undefined);

  return {
    pelletCount,
    perShotBodyDamage: curProfile.bodyDmg,
    perShotCritDamage: curProfile.critDmg,
    precisionMultiplier: Math.max(1, curMap.get('Precision') ?? 1),
    effectiveRpm: curProfile.rpm,
    startRpm: curProfile.startRpm,
    hasVariableRpm: Math.abs(curProfile.startRpm - curProfile.rpm) > 0.5,
    burstSize: curProfile.burstSize,
    interBurstDelay: curProfile.interBurstDelay,
    isMandatoryCharge,
    hasOptionalChargeStages,
    activeChargeSeconds: curProfile.chargeSeconds,
    rangeStart,
    rangeEnd,
    distanceDamageScale: distScale,
    tiers,
    maxChartSeconds,
    distanceCurve,
  };
}
