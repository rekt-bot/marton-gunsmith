export type Rarity =
  | 'Standard'
  | 'Enhanced'
  | 'Deluxe'
  | 'Superior'
  | 'Prestige'
  | 'Contraband'
  | 'Priority';

export type RichTextNode =
  | { kind: 'text'; text: string; color?: string | null }
  | { kind: 'br' }
  | { kind: 'glyph'; glyph: 'arrow_up' | 'arrow_down' }
  | { kind: 'icon'; icon: string; color?: string | null };

export interface WeaponIndexEntry {
  hash: string;
  slug: string;
  name: string;
  group: string;
  ammo?: string;
  rarity: Rarity;
  unique: boolean;
  variant: boolean;
}

export interface StatBound {
  stat: string;
  min: number;
  max: number;
  lower_is_better?: boolean;
  details?: StatBound[];
}

export interface StatCurve {
  name: string;
  rating_id?: number | string | null;
  values: (number | null)[];
  also_factors?: Record<string, (number | null)[]>;
}

export interface StatModel {
  firepower_factor?: number | null;
  stats: StatCurve[];
  card?: {
    rows?: StatBound[];
    accuracy?: StatBound[];
    handling?: StatBound[];
  };
}

export interface RatingEntry {
  name?: string;
  rating_id: number | string;
  value: number;
}

export interface ModChange {
  name: string;
  before: number;
  after: number;
  delta: number;
  rating?: { base: number; modified: number } | null;
}

export interface PerkEffect {
  label: string;
  amount: string | number;
  polarity?: 'up' | 'down' | null;
}

export interface PerkRule {
  id: string;
  passive?: boolean;
  meta: string[];
  effects: PerkEffect[];
}

export interface PerkGroup {
  id: string;
  name?: string | null;
  meta?: string[];
  rules: PerkRule[];
}

export interface SourceNode {
  name: RichTextNode[];
  regions?: RichTextNode[][];
}

export interface WeaponCardSummary {
  fills: Record<string, number>;
  firepower: number;
  accuracy?: number | null;
  handling: number;
  range: number;
  spreadAngle?: number | null;
  magazine?: number | null;
  voltDrain?: number | null;
  zoom?: number | null;
  ammo?: string | null;
  trends?: Record<string, { up: boolean; baseFill?: number }> | null;
  mods: { slot: string; preset?: { rarity: Rarity; image?: string | null } | null }[];
}

export interface CardData {
  rarity: Rarity;
  type: string;
  factionIcon?: string | null;
  implantIcon?: string | null;
  typeText?: string | null;
  price?: number;
  image?: string | null;
  name: string;
  stack?: number | null;
  description?: RichTextNode[] | null;
  traitName?: string | null;
  traitDescription?: RichTextNode[] | null;
  ratings?: { name: string; value: number }[] | null;
  changes?: FormattedModChange[] | null;
  compatibleWeapons?: string[] | null;
  currentWeapon?: string | null;
  stats?: { name: string; value: number }[] | null;
  perks?: PerkGroup[] | null;
  weapon?: WeaponCardSummary | null;
  sources?: SourceNode[] | null;
  uses?: RichTextNode[][] | null;
}

export interface FormattedModChange {
  name: string;
  delta: string;
  up: boolean;
  fill?: { before: number; after: number };
}

export interface GameplayStrength {
  kind: 'full' | 'scaled';
  input?: { name: string; role?: string; rest_value?: number };
  points?: [number, number][];
}

export interface StatEffect {
  stat: string;
  op: 'add' | 'multiply';
  amount?: number;
  factor?: number;
  about?: number;
  share?: number;
  applies_to_card?: boolean;
}

export interface GameplayLayer {
  name?: string;
  reaches?: unknown;
  ratings?: Record<string, number> | null;
  stat_effects?: StatEffect[] | null;
  strength: GameplayStrength;
}

export interface GameplayState {
  id: string;
  machine: string;
  label?: string;
  activation: {
    kind: string;
    default_on?: boolean;
    threshold?: {
      input: { name: string; role?: string };
      op: '>' | '≥' | '<' | '≤' | '=';
      value: number;
    };
    triggers?: { conditions?: string[] }[];
  };
  layers?: GameplayLayer[] | null;
  fires_round?: string | null;
  damage_bonus?: { multiplier?: number }[] | null;
}

export interface GameplayRound {
  id: string;
  name?: string;
  charged?: boolean;
  damage_scale?: [number, number];
  labels?: string[];
}

export interface ChargeLevel {
  level: number;
  at_charge?: number;
  seconds?: number;
  rounds_multiplier?: number;
  state?: string;
}

export interface GameplayControl {
  id: string;
  kind: string;
  label?: string;
  state_id?: string;
  hold_seconds?: number;
  options?: { state_id: string; label: string }[];
}

export interface GameplayData {
  states: GameplayState[];
  rounds: GameplayRound[];
  chargeLevels?: ChargeLevel[] | null;
  controls?: GameplayControl[] | null;
  sets?: Record<string, number> | null;
}

export interface WeaponModEntry {
  hash: string;
  slug: string;
  name: string;
  rarity: Rarity;
  ratings?: RatingEntry[];
  changes: ModChange[];
  perks: PerkGroup[];
  gameplay: GameplayData;
  card?: CardData;
}

export interface WeaponSlot {
  name: string;
  locked?: WeaponModEntry | null;
  blocked?: boolean;
  mods: WeaponModEntry[];
}

export interface SpriteLayerBox {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SkinLayers {
  url: string;
  canvas: [number, number];
  frame?: SpriteLayerBox | null;
  anim?: {
    video: string;
    mask: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null;
  defaults: { family: string; order: number; layer: SpriteLayerBox }[];
  mods: Record<string, { family: string; order: number; layer: SpriteLayerBox }[]>;
}

export interface WeaponSkin {
  slug: string;
  name: string;
  rarity: Rarity;
  layers?: SkinLayers | null;
}

export interface WeaponChargeStage {
  level: number;
  seconds?: number;
  damage?: number | null;
}

export interface WeaponDetail {
  hash: string;
  slug: string;
  name: string;
  card: CardData;
  baseWeapon?: { hash: string; slug: string; name: string } | null;
  gear: {
    base_ratings?: RatingEntry[];
    preset_mods?: WeaponModEntry[];
    stat_model: StatModel;
  };
  gameplay: GameplayData;
  charge?: {
    stages: WeaponChargeStage[];
    autoFireSeconds?: number | null;
    variants: { source: string; seconds: number[] }[];
  } | null;
  slots: WeaponSlot[];
  skins?: WeaponSkin[];
}

export interface ItemEntry {
  hash: string;
  name: string;
  slug: string;
  rarity: Rarity;
  size: { width: number; height: number };
  card: CardData;
  unlocks?: {
    card: CardData;
    size: { width: number; height: number };
    link: { weapon: string } | { type: string; slug: string; hash: string };
  } | null;
}

export interface ItemsCategoryPayload {
  types: { slug: string; label: string; icon: string }[];
  type: string;
  sections: { name: string; items: ItemEntry[] }[];
}

export interface PvpShieldTier {
  id: string;
  label: string;
  shortLabel: string;
  subLabel: string;
  rarity: string;
  color: string;
  baseHp: number;
  shieldHp: number;
  damageReduction: number;
  effectiveShieldHp: number;
  totalEhp: number;
  items: string[];
}

export interface PvpShieldsReference {
  runnerBaseHp: number;
  shieldSlotHp: number;
  maxShieldSlots: number;
  patchNote: string;
  tiers: PvpShieldTier[];
  burstDelays: Record<string, number>;
}
