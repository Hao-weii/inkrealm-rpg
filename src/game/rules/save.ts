// 存檔序列化：版本化、驗證、可遷移；儲存介面抽象化以便在 Node 測試。
import { CLASSES, NATAL_SWORD_MAP } from '../content/classes';
import { SLOTS, type Slot } from '../content/items';
import { HERB_IDS, PILL_IDS, VIAL_MAX_DEW } from '../content/alchemy';
import { isValidItem, type Item } from './loot';
import { clampLevel } from './realm';
import type { ClassId } from './types';
import type { SkillRanks } from './skilltree';
import type { HerbBag } from './vial';
import type { PillBag } from './alchemy';

export const SAVE_KEY = 'inkrealm_xianxia_save_v2';
/** V1 存檔鍵：讀不到 V2 存檔時嘗試遷移 */
export const LEGACY_SAVE_KEY = 'inkrealm_xianxia_save_v1';
export const SAVE_VERSION = 2;

/** V1 流派 id 對應到 V2 */
const LEGACY_CLASS: Record<string, ClassId> = { formation: 'talisman' };

export interface CorpseMarker {
  x: number;
  z: number;
  realm: 'overworld' | 'dungeon';
  stones: number;
}

export interface SaveData {
  version: number;
  seed: number;
  classId: ClassId;
  level: number;
  xp: number;
  hp: number;
  resource: number;
  pos: [number, number];
  /** 靈石 */
  stones: number;
  inventory: Item[];
  equipped: Partial<Record<Slot, Item>>;
  skills: SkillRanks;
  corpse: CorpseMarker | null;
  /** 一天中的時刻 0–24 */
  timeOfDay: number;
  /** 第幾個遊戲日（月相） */
  day: number;
  playtime: number;
  kills: number;
  deepestDungeon: number;
  /** 回春丹 */
  potions: number;
  /** 掌天瓶中的參天造化露 */
  dew: number;
  herbs: HerbBag;
  pills: PillBag;
  /** 本命飛劍（劍修） */
  natalSword: string;
  /** 養劍葫中的劍意 */
  gourd: number;
  /** 上次在古槐樹下獲得機緣的日子（-1 為從未） */
  fortuneDay: number;
  savedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}

export function serializeSave(data: SaveData): string {
  return JSON.stringify({ ...data, version: SAVE_VERSION });
}

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const count = (v: unknown): number => Math.max(0, Math.floor(num(v, 0)));

function bag<K extends string>(raw: unknown, keys: readonly K[]): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of keys) {
    const v = count((raw as Record<string, unknown>)[k]);
    if (v > 0) out[k] = Math.min(999, v);
  }
  return out;
}

export type LoadResult = { ok: true; data: SaveData; migrated?: boolean } | { ok: false; error: string };

/** 解析並驗證存檔；任何結構錯誤都回傳 ok:false，不拋例外。V1 存檔自動遷移。 */
export function deserializeSave(text: string): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: '存檔損毀：無法解析' };
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: '存檔格式錯誤' };
  const r = raw as Record<string, unknown>;
  const version = num(r.version, 0);
  if (version < 1) return { ok: false, error: '存檔版本不明' };
  if (version > SAVE_VERSION) return { ok: false, error: '存檔來自較新版本' };
  const rawClass = typeof r.classId === 'string' ? r.classId : '';
  const classId = (LEGACY_CLASS[rawClass] ?? rawClass) as ClassId;
  if (!(classId in CLASSES)) return { ok: false, error: '未知流派' };
  if (typeof r.seed !== 'number') return { ok: false, error: '缺少世界種子' };

  const inventory = Array.isArray(r.inventory) ? r.inventory.filter(isValidItem) : [];
  const equipped: Partial<Record<Slot, Item>> = {};
  if (r.equipped && typeof r.equipped === 'object') {
    for (const s of SLOTS) {
      const it = (r.equipped as Record<string, unknown>)[s];
      if (isValidItem(it) && it.slot === s) equipped[s] = it;
    }
  }
  const skills: SkillRanks = {};
  if (r.skills && typeof r.skills === 'object') {
    for (const [k, v] of Object.entries(r.skills as Record<string, unknown>)) if (typeof v === 'number' && v > 0) skills[k] = Math.floor(v);
  }
  const pos = Array.isArray(r.pos) && r.pos.length === 2 ? [num(r.pos[0], 0), num(r.pos[1], 0)] : [0, 0];
  let corpse: CorpseMarker | null = null;
  if (r.corpse && typeof r.corpse === 'object') {
    const c = r.corpse as Record<string, unknown>;
    if (typeof c.x === 'number' && typeof c.z === 'number') {
      corpse = { x: c.x, z: c.z, realm: c.realm === 'dungeon' ? 'dungeon' : 'overworld', stones: Math.max(0, num(c.stones, 0)) };
    }
  }

  const level = CLASSES[classId].sandbox ? 99 : clampLevel(num(r.level, 1));
  const natal = typeof r.natalSword === 'string' && NATAL_SWORD_MAP[r.natalSword] ? r.natalSword : 'chuyi';
  return {
    ok: true,
    migrated: version < SAVE_VERSION || undefined,
    data: {
      version: SAVE_VERSION,
      seed: r.seed >>> 0,
      classId,
      level,
      xp: Math.max(0, num(r.xp, 0)),
      hp: Math.max(1, num(r.hp, 1)),
      resource: Math.max(0, num(r.resource, 0)),
      pos: pos as [number, number],
      stones: count(r.stones),
      inventory,
      equipped,
      skills,
      corpse,
      timeOfDay: ((num(r.timeOfDay, 8) % 24) + 24) % 24,
      day: count(r.day),
      playtime: Math.max(0, num(r.playtime, 0)),
      kills: count(r.kills),
      deepestDungeon: count(r.deepestDungeon),
      potions: Math.min(99, count(num(r.potions, 3))),
      dew: Math.min(VIAL_MAX_DEW, count(r.dew)),
      herbs: bag(r.herbs, HERB_IDS),
      pills: bag(r.pills, PILL_IDS),
      natalSword: natal,
      gourd: Math.max(0, num(r.gourd, 0)),
      fortuneDay: Math.floor(num(r.fortuneDay, -1)),
      savedAt: num(r.savedAt, 0),
    },
  };
}

export function writeSave(storage: StorageLike, data: SaveData): void {
  storage.setItem(SAVE_KEY, serializeSave(data));
}

export function readSave(storage: StorageLike): LoadResult {
  const t = storage.getItem(SAVE_KEY) ?? storage.getItem(LEGACY_SAVE_KEY);
  if (t === null) return { ok: false, error: '沒有存檔' };
  return deserializeSave(t);
}

export function clearSave(storage: StorageLike): void {
  storage.removeItem(SAVE_KEY);
  storage.removeItem(LEGACY_SAVE_KEY);
}
