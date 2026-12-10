// 法寶生成器：同一種子 + 等級 永遠生成同一件法寶。
import { Rng, hashInts } from '../../core/prng';
import { AFFIXES, AFFIX_MAP, BASE_MAP, ITEM_BASES, SLOTS, TIERS, UNIQUE_AFFIXES, type AffixDef, type Slot, type TierId } from '../content/items';
import { SPIRIT_ATK_PER_POINT, SPIRIT_MAX } from '../content/alchemy';
import type { Mods } from './types';

export interface RolledAffix {
  id: string;
  key: string;
  value: number;
}

export interface Item {
  uid: string;
  seed: number;
  level: number;
  tier: TierId;
  slot: Slot;
  baseId: string;
  name: string;
  implicit: RolledAffix;
  affixes: RolledAffix[];
  unique?: RolledAffix;
  /** 通天靈寶：虛天殿鎮守妖王的掉落 */
  lingbao?: boolean;
  /** 靈性：以參天造化露溫養，每點攻擊 +5% */
  spirit?: number;
}

export interface LootOptions {
  /** 強制品級 */
  tier?: TierId;
  slot?: Slot;
  /** 尋寶加成（提升高品級權重） */
  magicFind?: number;
  /** 首領掉落：提高品級 */
  boss?: boolean;
  /** 通天靈寶：至少仙器品級、必帶天道詞綴 */
  lingbao?: boolean;
}

const round = (v: number, pct: boolean): number => (pct ? Math.round(v * 1000) / 1000 : Math.round(v * 10) / 10);

export function rollTier(rng: Rng, level: number, mf = 0, boss = false): TierId {
  // 越高品級越受尋寶與等級加成影響
  const t = TIERS[rng.weighted(TIERS, (t) => t.weight * Math.pow(1 + mf + level / 120 + (boss ? 1.5 : 0), t.id)).id];
  let tier = t.id;
  if (boss && tier < 2) tier = 2;
  return tier as TierId;
}

function affixValue(a: AffixDef, level: number, mult: number, roll: number): number {
  return round((a.base + a.perLevel * level) * mult * (0.6 + 0.4 * roll), !!a.pct);
}

export function generateItem(seed: number, level: number, opts: LootOptions = {}): Item {
  const lvl = Math.max(1, Math.min(99, Math.floor(level)));
  const rng = new Rng(hashInts(seed, lvl, 0x1717));
  let tier = opts.tier ?? rollTier(rng, lvl, opts.magicFind ?? 0, !!opts.boss || !!opts.lingbao);
  if (opts.lingbao && tier < 3) tier = 3;
  const tierDef = TIERS[tier];
  const slot = opts.slot ?? rng.pick(SLOTS);
  const base = rng.pick(ITEM_BASES.filter((b) => b.slot === slot));

  const implicit: RolledAffix = {
    id: 'implicit',
    key: base.implicit.key,
    value: round((base.implicit.base + base.implicit.perLevel * lvl) * tierDef.mult, base.implicit.key === 'crit'),
  };

  const pool = AFFIXES.filter((a) => !a.slots || a.slots.includes(slot));
  const count = rng.int(tierDef.affixMin, tierDef.affixMax);
  const affixes: RolledAffix[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count && used.size < pool.length; i++) {
    const a = rng.weighted(
      pool.filter((p) => !used.has(p.id)),
      (p) => p.weight,
    );
    used.add(a.id);
    affixes.push({ id: a.id, key: a.key, value: affixValue(a, lvl, tierDef.mult, rng.next()) });
  }

  let unique: RolledAffix | undefined;
  if (tierDef.unique || opts.lingbao) {
    const u = rng.pick(UNIQUE_AFFIXES);
    unique = { id: u.id, key: u.key, value: affixValue(u, lvl, 1, rng.next()) };
  }

  const prefix = unique ? AFFIX_MAP[unique.id].prefix : affixes.length > 0 ? AFFIX_MAP[affixes[0].id].prefix : '';
  const plain = prefix ? `${prefix}·${base.name}` : base.name;
  const name = opts.lingbao ? `通天靈寶・${plain}` : plain;

  return {
    uid: `${(seed >>> 0).toString(36)}-${lvl}-${tier}`,
    seed: seed >>> 0,
    level: lvl,
    tier,
    slot,
    baseId: base.id,
    name,
    implicit,
    affixes,
    unique,
    ...(opts.lingbao ? { lingbao: true } : {}),
  };
}

export function itemMods(item: Item): Mods {
  const m: Mods = {};
  const add = (a: RolledAffix): void => {
    m[a.key] = (m[a.key] ?? 0) + a.value;
  };
  add(item.implicit);
  item.affixes.forEach(add);
  if (item.unique) add(item.unique);
  const sp = itemSpirit(item);
  if (sp > 0) m.atkPct = (m.atkPct ?? 0) + sp * SPIRIT_ATK_PER_POINT;
  return m;
}

export function mergeMods(...list: Mods[]): Mods {
  const m: Mods = {};
  for (const x of list) for (const k in x) m[k] = (m[k] ?? 0) + x[k];
  return m;
}

export function itemSpirit(item: Item): number {
  return Math.max(0, Math.min(SPIRIT_MAX, Math.floor(item.spirit ?? 0)));
}

/** 物品評分（用於比較與售價）。 */
export function itemPower(item: Item): number {
  return Math.round(item.level * (1 + item.tier * 0.6) * (1 + item.affixes.length * 0.25) * (item.unique ? 1.5 : 1) * (item.lingbao ? 1.3 : 1) * (1 + itemSpirit(item) * 0.08));
}

/** 出售換得的靈石。 */
export function sellValue(item: Item): number {
  return Math.max(1, Math.round(itemPower(item) * 0.6));
}

/** 驗證物品結構（讀檔用）。 */
export function isValidItem(x: unknown): x is Item {
  if (!x || typeof x !== 'object') return false;
  const it = x as Partial<Item>;
  return (
    typeof it.uid === 'string' &&
    typeof it.seed === 'number' &&
    typeof it.level === 'number' &&
    typeof it.tier === 'number' &&
    it.tier >= 0 &&
    it.tier <= 4 &&
    typeof it.slot === 'string' &&
    SLOTS.includes(it.slot) &&
    typeof it.baseId === 'string' &&
    !!BASE_MAP[it.baseId] &&
    typeof it.name === 'string' &&
    !!it.implicit &&
    Array.isArray(it.affixes) &&
    (it.spirit === undefined || typeof it.spirit === 'number')
  );
}
