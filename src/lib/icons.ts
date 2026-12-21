import type { RichTextNode } from '../types';

let iconsCache: Record<string, string> = {};

export function withBase(assetPath?: string | null): string | undefined {
  if (!assetPath) return undefined;
  if (/^(?:https?:|data:|blob:)/.test(assetPath)) return assetPath;
  const base = import.meta.env.BASE_URL || '/';
  if (base !== '/' && (assetPath === base.slice(0, -1) || assetPath.startsWith(base))) {
    return assetPath;
  }
  const clean = assetPath.startsWith('/') ? assetPath.slice(1) : assetPath;
  return `${base}${clean}`;
}

export async function loadIconsManifest(): Promise<Record<string, string>> {
  if (Object.keys(iconsCache).length > 0) return iconsCache;
  const resp = await fetch(withBase('/api/icons.json')!);
  iconsCache = await resp.json();
  return iconsCache;
}

export function setIconsManifest(map: Record<string, string>) {
  iconsCache = map;
}

export function resolveIcon(name?: string | null): string | undefined {
  if (!name) return undefined;
  if (name.startsWith('/')) return withBase(name);
  const raw = iconsCache[name] ?? iconsCache[`icon_${name}`];
  return withBase(raw);
}

export const ICON_LABELS: Record<string, string> = {
  status_emp: 'EMP',
  status_hack: 'Hack',
  status_immobil: 'Immobilize',
  status_overheat: 'Overheat',
  status_frost: 'Frost',
  status_toxin: 'Toxin',
  ammo_light: 'Light Rounds',
  ammo_heavy: 'Heavy Rounds',
  ammo_volt: 'Volt Battery',
  ammo_cell: 'Volt Cell',
  ammo_mips: 'MIPS Rounds',
  ammo_hyphatic: 'Hyphatic Rounds',
};

const PUA_ICONS: Record<string, string> = {
  '\uEF0F': 'ammo_light',
  '\uEF11': 'ammo_heavy',
  '\uEF12': 'ammo_volt',
  '\uEF13': 'ammo_cell',
  '\uEF14': 'ammo_mips',
  '\uEF36': 'status_toxin',
  '\uEF37': 'status_overheat',
  '\uEF87': 'status_emp',
  '\uEF88': 'status_frost',
  '\uEF89': 'status_hack',
  '\uEF90': 'status_immobil',
};

const PUA_GLYPHS: Record<string, 'arrow_up' | 'arrow_down'> = {
  '\uEF91': 'arrow_up',
  '\uEF92': 'arrow_down',
};

const TAG_REGEX =
  /<span style="color: (#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?);">|<\/span>|<br>|[\uE000-\uF8FF]/g;
const KEY_HOLD_REGEX = /&lt;[0-9A-F]{8}&gt;(?=\s*(?:Press|Hold)\b)/g;
const STRIP_KEY_REGEX = /\s*&lt;[0-9A-F]{8}&gt;/g;

function decodeEntities(s: string): string {
  return s
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

export function parseRichString(raw: string): RichTextNode[] {
  const cleaned = raw.replaceAll(KEY_HOLD_REGEX, '[Key]').replaceAll(STRIP_KEY_REGEX, '');
  const nodes: RichTextNode[] = [];
  const colorStack: string[] = [];
  let cursor = 0;

  const pushText = (chunk: string) => {
    if (!chunk) return;
    const prev = nodes.at(-1)?.kind ?? '';
    const spaced = ['glyph', 'icon'].includes(prev) && !/^\s/.test(chunk) ? ` ${chunk}` : chunk;
    nodes.push({ kind: 'text', text: decodeEntities(spaced), color: colorStack.at(-1) });
  };

  for (const match of cleaned.matchAll(TAG_REGEX)) {
    const idx = match.index ?? 0;
    pushText(cleaned.slice(cursor, idx));
    cursor = idx + match[0].length;
    const [token, hexColor] = match;
    if (hexColor) {
      colorStack.push(hexColor);
    } else if (token === '</span>') {
      colorStack.pop();
    } else if (token === '<br>') {
      nodes.push({ kind: 'br' });
    } else if (PUA_GLYPHS[token]) {
      nodes.push({ kind: 'glyph', glyph: PUA_GLYPHS[token] });
    } else if (token in PUA_ICONS) {
      nodes.push({ kind: 'icon', icon: PUA_ICONS[token], color: colorStack.at(-1) });
    } else {
      pushText(token);
    }
  }
  pushText(cleaned.slice(cursor));
  return nodes;
}

export function richNodesToPlainText(nodes?: RichTextNode[] | null): string {
  if (!nodes) return '';
  return nodes.map((n) => (n.kind === 'text' ? n.text : ' ')).join('');
}

export function rarityCssVar(rarity?: string | null): string {
  return `var(--color-rarity-${(rarity ?? 'Standard').toLowerCase()})`;
}
