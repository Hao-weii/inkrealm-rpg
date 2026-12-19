// 遊戲模擬核心：玩家、妖獸、神通、掉落、晝夜、秘境與兵解處；V2 加入劍氣長城攻城、掌天瓶靈液、
// 煉丹採藥、謹慎流保命、血色禁地禁制與墜魔谷空間裂縫。不依賴 DOM，可在 Node 測試。
import { EventBus } from '../core/events';
import { Rng, hashInts, hashToUnit } from '../core/prng';
import { angleDiff, clamp } from '../core/math';
import {
  BIOMES,
  CHUNK_WORLD,
  DungeonSource,
  OverworldSource,
  Tile,
  WATER_LEVEL,
  biomeAt,
  chunkAt,
  generateDungeon,
  heightAt,
  isBlocking,
  tileAt,
  LOCUST_POS,
  swordWallDist,
  swordWallZ,
  SWORD_WALL,
  type BiomeId,
  type ChunkSource,
  type Dungeon,
  type HerbKind,
  type HerbNode,
  type Prop,
  type SpawnPoint,
} from '../world';
import { EntityKind } from '../gfx/types';
import { CLASSES, NATAL_SWORDS, NATAL_SWORD_MAP, type NatalSwordDef } from './content/classes';
import { getAbility, type AbilityDef } from './content/abilities';
import { MONSTERS, SIEGE_MONSTERS, bossForBiome, type MonsterAttack, type MonsterDef } from './content/monsters';
import { HERBS, PILLS, VIAL_MAX_DEW, type PillId } from './content/alchemy';
import { GOURD_BASE_CAP } from './rules/resource';
import { SLOTS, type Slot } from './content/items';
import * as R from './rules';
import type { GameEvents } from './events';
import type { InputState } from './input';
import type { ActiveHazard, Drop, Fx, MonsterState, PlayerAction, PlayerState, Projectile, Strike, Trap, Zone } from './types';

export const HOURS_PER_SECOND = 1 / 40;
export const MERCHANT_POS: [number, number] = [7, 5];
export const RESPAWN_POS: [number, number] = [0, 3];
export const INVENTORY_MAX = 40;
export const POTION_PRICE = 25;
export const ACTIVE_RADIUS_CHUNKS = 2;
export const RESPAWN_DELAY = 150;
export const MONSTER_CAP = 40;
/** 靈草重生秒數 */
export const HERB_REGROW = 240;
/** 古槐樹下求機緣的距離 */
export const LOCUST_RANGE = 5;
/** 空間裂縫每秒侵蝕氣血比例 */
export const RIFT_DRAIN = 0.06;
/** 戰鬥中養劍葫回流劍意的速度（每秒） */
export const GOURD_FLOW = 12;

/** 古槐樹機緣 */
const FORTUNES: readonly { text: string; kind: 'stones' | 'herb' | 'dew' | 'potion' | 'xp' }[] = [
  { text: '古槐落葉，葉下藏著一小袋靈石', kind: 'stones' },
  { text: '樹根旁生出一株靈草', kind: 'herb' },
  { text: '槐蔭夜露滴入掌天瓶，凝成一滴造化露', kind: 'dew' },
  { text: '老槐樹下有前人遺留的回春丹', kind: 'potion' },
  { text: '樹下靜坐片刻，心有所悟', kind: 'xp' },
];

/** 顛倒五行陣的五面陣旗：金木水火土 */
const FIVE_ELEMENT_COLORS: [number, number, number][] = [
  [0.85, 0.75, 0.45],
  [0.3, 0.52, 0.36],
  [0.22, 0.32, 0.46],
  [0.78, 0.24, 0.14],
  [0.55, 0.42, 0.26],
];

const glyphIndex = (g: string): number => Math.max(0, ['定', '鎮', '誅', '浩'].indexOf(g));

export interface GameOptions {
  seed: number;
  classId: R.ClassId;
  save?: R.SaveData;
}

/** 子時：23:00–01:00 */
export function isMidnight(tod: number): boolean {
  return tod >= 23 || tod < 1;
}

const HOUR_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
/** 時辰名稱（例：子時）。 */
export function shichen(tod: number): string {
  const idx = Math.floor(((tod + 1) % 24) / 2);
  return `${HOUR_NAMES[idx]}時`;
}

/** 神通 → 角色動作（渲染姿勢）。 */
export function actionFor(a: Pick<AbilityDef, 'shape'>): PlayerAction {
  switch (a.shape) {
    case 'melee':
    case 'cone':
      return 'swing';
    case 'projectile':
    case 'barrage':
      return 'thrust';
    case 'stance':
      return 'guard';
    case 'blink':
      return 'dodge';
    default:
      return 'cast';
  }
}

/** 動作總長（秒）：揮劍短促、扇形劍氣較長、掐訣施法最長。 */
export function actionDuration(a: Pick<AbilityDef, 'shape' | 'duration'>): number {
  switch (a.shape) {
    case 'melee':
      return 0.32;
    case 'cone':
      return 0.45;
    case 'projectile':
    case 'barrage':
      return 0.36;
    case 'stance':
      return Math.max(0.3, a.duration ?? 0.6);
    case 'blink':
      return 0.25;
    default:
      return 0.5;
  }
}

/** 御劍弧線的形狀函式：t∈[0,1] 時 0 → 1 → 0 的平滑鼓起，t ≥ 1 為 0。 */
export function arcBulge(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  return Math.sin(Math.PI * t) * (1 - t * 0.35);
}

const PROJECTILE_LOOK: Record<string, { kind: number; color: [number, number, number] }> = {
  flying_sword: { kind: EntityKind.FlyingSword, color: [0.75, 0.82, 0.9] },
  bee_swords: { kind: EntityKind.FlyingSword, color: [0.42, 0.66, 0.5] },
  ink_dot: { kind: EntityKind.YinOrb, color: [0.1, 0.09, 0.09] },
  palm_wave: { kind: EntityKind.PalmWave, color: [0.95, 0.85, 0.55] },
  myriad_swords: { kind: EntityKind.FlyingSword, color: [0.8, 0.88, 0.95] },
};
const ELEMENT_LOOK: Record<R.Element, { kind: number; color: [number, number, number] }> = {
  physical: { kind: EntityKind.YinOrb, color: [0.5, 0.45, 0.4] },
  sword: { kind: EntityKind.FlyingSword, color: [0.7, 0.72, 0.78] },
  thunder: { kind: EntityKind.YinOrb, color: [0.6, 0.55, 0.9] },
  fire: { kind: EntityKind.FireOrb, color: [0.95, 0.45, 0.2] },
  ice: { kind: EntityKind.IceShard, color: [0.75, 0.9, 1.0] },
  yin: { kind: EntityKind.YinOrb, color: [0.3, 0.3, 0.4] },
  holy: { kind: EntityKind.YinOrb, color: [0.1, 0.09, 0.09] },
};

export class Game {
  readonly bus = new EventBus<GameEvents>();
  readonly seed: number;
  readonly overworld: OverworldSource;
  src: ChunkSource;
  dungeon: Dungeon | null = null;
  dungeonGate: { x: number; z: number } | null = null;
  player: PlayerState;
  monsters: MonsterState[] = [];
  projectiles: Projectile[] = [];
  strikes: Strike[] = [];
  zones: Zone[] = [];
  traps: Trap[] = [];
  fx: Fx[] = [];
  drops: Drop[] = [];
  corpse: R.CorpseMarker | null = null;
  time = 0;
  timeOfDay = 8;
  hitStop = 0;
  shake = 0;
  midnight = false;
  /** 第幾個遊戲日（月相） */
  day = 0;
  currentBiome = -1;
  bossUid: number | null = null;
  /** 劍氣長城攻城波次（0 = 未攻城） */
  siegeWave = 0;
  /** 已被觸發、即將爆發的禁制 */
  hazards: ActiveHazard[] = [];
  private siegeTimer = 0;
  private herbState = new Map<string, number>();
  private hazardState = new Map<string, number>();
  private riftAcc = 0;
  private rng: Rng;
  private spawnState = new Map<string, number>();
  private nextUid = 1;
  private lastSwingAt = -99;
  private spawnTimer = 0;
  private stepAcc = 0;
  private toastCd = 0;

  constructor(opts: GameOptions) {
    this.seed = opts.seed >>> 0;
    this.rng = new Rng(hashInts(this.seed, 99));
    this.overworld = new OverworldSource(this.seed);
    this.src = this.overworld;
    const cls = CLASSES[opts.classId];
    const s = opts.save;
    const level = cls.sandbox ? R.MAX_LEVEL : s ? s.level : 1;
    this.player = {
      classId: opts.classId,
      cls,
      level,
      xp: s?.xp ?? 0,
      hp: 1,
      res: 0,
      stats: R.computeStats(cls, level),
      mods: {},
      x: s?.pos[0] ?? RESPAWN_POS[0],
      z: s?.pos[1] ?? RESPAWN_POS[1],
      y: 0,
      facing: Math.PI / 2,
      moving: false,
      animPhase: 0,
      cooldowns: {},
      statuses: [],
      dodgeCd: 0,
      dodgeT: 0,
      dodgeDir: [0, 1],
      iframes: 0,
      parryT: 0,
      castLock: 0,
      action: 'idle',
      actionT: 0,
      actionDur: 0,
      actionSide: 1,
      actionDir: Math.PI / 2,
      combatT: 99,
      flash: 0,
      hurtT: 0,
      stones: s?.stones ?? 30,
      potions: 3,
      potionCd: 0,
      inventory: s?.inventory ?? [],
      equipped: s?.equipped ?? {},
      skills: cls.sandbox ? R.fullRanks() : R.sanitizeRanks(level, s?.skills ?? {}),
      dew: s?.dew ?? (cls.sandbox ? 3 : 0),
      herbs: { ...(s?.herbs ?? {}) },
      pills: { ...(s?.pills ?? {}) },
      natalSword: s?.natalSword ?? 'chuyi',
      gourd: s?.gourd ?? 0,
      cautiousCd: 0,
      cautiousT: 0,
      fortuneDay: s?.fortuneDay ?? -1,
      alive: true,
      deathT: 0,
      kills: s?.kills ?? 0,
      deepestDungeon: s?.deepestDungeon ?? 0,
      playtime: s?.playtime ?? 0,
    };
    if (!s && !cls.sandbox) {
      // 新入門弟子：一把凡品兵刃
      const starter = R.generateItem(hashInts(this.seed, 1), 1, { tier: 0, slot: 'weapon' });
      this.player.equipped.weapon = starter;
    }
    if (s) this.player.potions = s.potions;
    if (!this.natalSwordUnlocked(this.player.natalSword)) this.player.natalSword = 'chuyi';
    this.corpse = s?.corpse ?? null;
    this.timeOfDay = s?.timeOfDay ?? 8;
    this.day = s?.day ?? 0;
    this.recomputeStats();
    const p = this.player;
    p.hp = s ? Math.min(s.hp, p.stats.maxHp) : p.stats.maxHp;
    p.res = s ? Math.min(s.resource, p.stats.maxRes) : p.stats.maxRes * cls.resource.startFrac;
    if (this.isBlocked(p.x, p.z)) [p.x, p.z] = RESPAWN_POS;
    p.y = this.groundY(p.x, p.z);
    this.midnight = isMidnight(this.timeOfDay);
  }

  // ───────────────────────── 屬性與存檔 ─────────────────────────

  recomputeStats(): void {
    const p = this.player;
    const itemMods = SLOTS.map((s) => p.equipped[s]).filter((x): x is R.Item => !!x).map(R.itemMods);
    p.mods = R.mergeMods(R.skillMods(p.skills), ...itemMods);
    const prevMax = p.stats.maxHp;
    p.stats = R.computeStats(p.cls, p.level, p.mods);
    if (prevMax > 0 && p.hp > 0) p.hp = Math.min(p.stats.maxHp, p.hp);
    p.res = Math.min(p.res, p.stats.maxRes);
  }

  mod(key: string): number {
    return this.player.mods[key] ?? 0;
  }

  toSave(): R.SaveData {
    const p = this.player;
    const pos: [number, number] = this.dungeonGate ? [this.dungeonGate.x + 3, this.dungeonGate.z + 3] : [p.x, p.z];
    return {
      version: R.SAVE_VERSION,
      seed: this.seed,
      classId: p.classId,
      level: p.level,
      xp: p.xp,
      hp: Math.max(1, p.alive ? p.hp : p.stats.maxHp),
      resource: p.res,
      pos: p.alive ? pos : RESPAWN_POS,
      stones: p.stones,
      inventory: p.inventory,
      equipped: p.equipped,
      skills: p.skills,
      corpse: this.corpse,
      timeOfDay: this.timeOfDay,
      day: this.day,
      playtime: p.playtime,
      kills: p.kills,
      deepestDungeon: p.deepestDungeon,
      potions: p.potions,
      dew: p.dew,
      herbs: p.herbs,
      pills: p.pills,
      natalSword: p.natalSword,
      gourd: p.gourd,
      fortuneDay: p.fortuneDay,
      savedAt: Date.now(),
    };
  }

  // ───────────────────────── 地形查詢 ─────────────────────────

  groundY(x: number, z: number): number {
    const h = heightAt(this.src, x, z);
    return this.src.realm === 'overworld' ? Math.max(h, WATER_LEVEL - 0.8) : h;
  }

  isBlocked(x: number, z: number): boolean {
    return isBlocking(tileAt(this.src, x, z));
  }

  private inWater(x: number, z: number): boolean {
    return this.src.realm === 'overworld' && tileAt(this.src, x, z) === Tile.Water;
  }

  /** 可滑牆的移動。 */
  private moveEntity(e: { x: number; z: number }, dx: number, dz: number): void {
    const nx = e.x + dx;
    const nz = e.z + dz;
    if (!this.isBlocked(nx, nz)) {
      e.x = nx;
      e.z = nz;
      return;
    }
    if (!this.isBlocked(nx, e.z)) e.x = nx;
    else if (!this.isBlocked(e.x, nz)) e.z = nz;
  }

  // ───────────────────────── 主迴圈 ─────────────────────────

  update(dtReal: number, input: InputState): void {
    dtReal = Math.min(dtReal, 0.1);
    // 命中頓幀：模擬時間幾乎停止，畫面持續繪製
    const dt = this.hitStop > 0 ? dtReal * 0.06 : dtReal;
    this.hitStop = Math.max(0, this.hitStop - dtReal);
    this.shake = Math.max(0, this.shake - dtReal * 3);
    this.toastCd = Math.max(0, this.toastCd - dtReal);
    this.time += dt;
    this.player.playtime += dtReal;

    this.advanceTime(dt * HOURS_PER_SECOND);

    this.updatePlayer(dt, input);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.5;
      this.manageSpawns();
    }
    this.updateMonsters(dt);
    this.updateProjectiles(dt);
    this.updateStrikes(dt);
    this.updateZonesAndTraps(dt);
    this.updateHazards(dt);
    this.updateDrops(dt);
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.dur);
  }

  /** 推進晝夜（小時）；處理子時、日期與掌天瓶凝露。 */
  advanceTime(hours: number): void {
    const t = this.timeOfDay + hours;
    if (t >= 24) this.day += Math.floor(t / 24);
    this.timeOfDay = ((t % 24) + 24) % 24;
    const mid = isMidnight(this.timeOfDay);
    if (mid !== this.midnight) {
      this.midnight = mid;
      this.bus.emit('midnight', { active: mid });
      const fullMoon = R.isFullMoon(this.dayForMidnight());
      this.bus.emit('toast', { text: mid ? (fullMoon ? '子時月圓，妖獸狂暴！' : '子時已至，妖獸狂暴！') : '子時已過，妖氣漸散', tone: mid ? 'warn' : 'info' });
      if (mid) this.onMidnight();
      else if (this.siegeWave > 0) this.endSiege();
    }
  }

  /** 子時跨日：23 點屬於隔天的子時，以隔天的月相判定。 */
  dayForMidnight(): number {
    return this.timeOfDay >= 23 ? this.day + 1 : this.day;
  }

  /** 下一個（或目前的）子時是否月圓（介面顯示用）。 */
  fullMoonTonight(): boolean {
    return R.isFullMoon(this.timeOfDay >= 1 ? this.day + 1 : this.day);
  }

  private onMidnight(): void {
    const p = this.player;
    const r = R.condenseDew(p.dew, this.dayForMidnight());
    if (r.condensed) {
      p.dew = r.dew;
      this.bus.emit('vial', { dew: p.dew });
      this.bus.emit('toast', { text: '子時月圓，掌天瓶凝聚了一滴參天造化露', tone: 'good' });
    }
  }

  // ───────────────────────── 玩家 ─────────────────────────

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    p.flash = Math.max(0, p.flash - dt * 4);
    p.hurtT = Math.max(0, p.hurtT - dt * 1.5);
    if (!p.alive) {
      p.deathT -= dt;
      if (p.deathT <= 0) this.respawn();
      return;
    }

    const { burn } = R.tickStatuses(p.statuses, dt);
    if (burn > 0) this.damagePlayerRaw(burn);
    p.combatT += dt;
    for (const k in p.cooldowns) p.cooldowns[k] = Math.max(0, p.cooldowns[k] - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    p.iframes = Math.max(0, p.iframes - dt);
    p.parryT = Math.max(0, p.parryT - dt);
    p.castLock = Math.max(0, p.castLock - dt);
    if (p.action !== 'idle') {
      p.actionT += dt;
      if (p.actionT >= p.actionDur) {
        p.action = 'idle';
        p.actionT = 0;
      }
    }
    p.potionCd = Math.max(0, p.potionCd - dt);
    p.cautiousCd = Math.max(0, p.cautiousCd - dt);
    p.cautiousT = Math.max(0, p.cautiousT - dt);

    p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.hpRegen * dt * (p.combatT > 5 ? 3 : 1));
    const inCombat = p.combatT < 4;
    const inWall = this.inSwordWall();
    if (p.cls.resource.decaysOutOfCombat && !inWall) {
      // 養劍葫：脫戰時劍意收入葫中，再戰時回流
      const g = R.tickGourd(p.res, p.gourd, { dt, max: p.stats.maxRes, cap: this.gourdCap(), inCombat, decay: p.stats.resRegen, flow: GOURD_FLOW * (1 + this.mod('gourdFlow')) });
      p.res = g.intent;
      p.gourd = g.gourd;
    }
    p.res = R.tickResource(p.cls.resource, p.res, {
      dt,
      max: p.stats.maxRes,
      regen: p.stats.resRegen,
      inCombat,
      still: !p.moving,
      inSwordWall: inWall,
    });

    // 謹慎流：氣血低於兩成，自動催動神行百變符
    if (R.shouldTriggerCautious(p.hp / p.stats.maxHp, p.cautiousCd, p.alive)) this.triggerCautious();

    // 移動方向（相機相對 → 世界）
    const mv = input.move;
    const mlen = Math.hypot(mv[0], mv[1]);
    const moveDir: [number, number] = mlen > 0.05 ? [mv[0] / Math.max(1, mlen), mv[1] / Math.max(1, mlen)] : [0, 0];

    // 身法閃避
    if (input.dodge && p.dodgeCd <= 0 && p.castLock <= 0) {
      const d: [number, number] = mlen > 0.05 ? [moveDir[0] / Math.hypot(...moveDir), moveDir[1] / Math.hypot(...moveDir)] : [Math.cos(p.facing), Math.sin(p.facing)];
      p.dodgeDir = d;
      p.dodgeT = 0.26;
      p.iframes = 0.34 + this.mod('dodgeInvuln');
      p.dodgeCd = 1.0 * (1 - Math.min(0.6, this.mod('dodgeCdr')));
      this.bus.emit('dodge', {});
      this.startAction('dodge', 0.3, Math.atan2(d[1], d[0]));
      // 閃避：腳下揚起幾點淡墨（短暫，不留大塊墨團）
      for (let k = 0; k < 3; k++) {
        const ang = Math.atan2(-d[1], -d[0]) + (k - 1) * 0.5;
        this.spawnFx(EntityKind.Particle, p.x + Math.cos(ang) * 0.6, p.y + 0.25, p.z + Math.sin(ang) * 0.6, 0.28, 0.5, ang, [0.35, 0.33, 0.3], 2, k);
      }
    }

    const prevX = p.x;
    const prevZ = p.z;
    if (p.dodgeT > 0) {
      p.dodgeT -= dt;
      this.moveEntity(p, p.dodgeDir[0] * 22 * dt, p.dodgeDir[1] * 22 * dt);
    } else if (mlen > 0.05) {
      const water = this.inWater(p.x, p.z) ? 0.6 : 1;
      const lock = p.castLock > 0 ? 0.35 : 1;
      const sp = p.stats.speed * R.moveFactor(p.statuses) * water * lock * Math.min(1, mlen);
      this.moveEntity(p, moveDir[0] * sp * dt, moveDir[1] * sp * dt);
    }
    const moved = Math.hypot(p.x - prevX, p.z - prevZ);
    p.moving = moved > 1e-4;
    p.animPhase += moved * 1.3;
    p.y = this.groundY(p.x, p.z);
    if (p.moving) {
      this.stepAcc += moved;
      if (this.stepAcc > 1.6) {
        this.stepAcc = 0;
        this.bus.emit('footstep', { biome: this.biomeHere() });
      }
    }

    // 朝向：施法朝瞄準點，否則朝移動方向
    const aim = input.aim;
    const wantsCast = input.attack || input.abilities.some(Boolean);
    if (wantsCast && aim) p.facing = Math.atan2(aim[1] - p.z, aim[0] - p.x);
    else if (mlen > 0.05) p.facing = Math.atan2(moveDir[1], moveDir[0]);

    const target: [number, number] = aim ?? [p.x + Math.cos(p.facing) * 8, p.z + Math.sin(p.facing) * 8];
    if (p.dodgeT <= 0) {
      if (input.attack) this.tryCast(p.cls.basic, null, target);
      input.abilities.forEach((pressed, i) => {
        if (pressed) this.tryCast(p.cls.slots[i], i, target);
      });
      if (input.guard) this.tryCast(p.cls.guard, -1, target);
    }

    if (input.potion) this.drinkPotion();
    if (input.interact) this.interact();

    this.checkHazardsAndRifts(dt);

    // 地貌切換提示
    const b = this.biomeHere();
    if (b !== this.currentBiome && this.src.realm === 'overworld') {
      this.currentBiome = b;
      this.bus.emit('biomeEnter', { biome: b, name: BIOMES[b].name });
    }

    // 兵解處：靠近即取回靈石
    if (this.corpse && this.src.realm === 'overworld' && Math.hypot(this.corpse.x - p.x, this.corpse.z - p.z) < 2.5) {
      const st = this.corpse.stones;
      p.stones += st;
      this.corpse = null;
      this.bus.emit('corpseRecovered', { stones: st });
      this.bus.emit('toast', { text: `尋回兵解處遺落的 ${st} 枚靈石`, tone: 'good' });
    }
  }

  biomeHere(): BiomeId {
    return biomeAt(this.src, this.player.x, this.player.z).id;
  }

  /** 位於劍氣長城戰場（城牆與牆南的劍意區）。 */
  inSwordWall(x = this.player.x, z = this.player.z): boolean {
    if (this.src.realm !== 'overworld') return false;
    const d = swordWallDist(x, z);
    return d > -12 && d < SWORD_WALL.zone;
  }

  gourdCap(): number {
    return GOURD_BASE_CAP + this.mod('gourdCap');
  }

  private triggerCautious(): void {
    const p = this.player;
    const cp = R.cautiousParams(this.mod('cautiousCdr'), this.mod('cautiousHaste'));
    p.cautiousCd = cp.cooldown;
    p.cautiousT = cp.duration;
    R.addStatus(p.statuses, { kind: 'haste', remaining: cp.duration, magnitude: cp.haste });
    p.iframes = Math.max(p.iframes, 0.5);
    p.dodgeCd = 0;
    this.bus.emit('cautious', {});
    this.bus.emit('toast', { text: '氣血告急！神行百變符自行催動，速速脫身（空白鍵閃避）', tone: 'warn' });
    this.spawnFx(EntityKind.Talisman, p.x, p.y + 1.6, p.z, 1.2, 1.6, 0, [0.95, 0.85, 0.55], 0);
    this.spawnFx(EntityKind.NovaRing, p.x, p.y + 0.1, p.z, 0.6, 5, 0, [0.78, 0.24, 0.14], 1);
  }

  // ── 血色禁地禁制、墜魔谷空間裂縫 ──

  private checkHazardsAndRifts(dt: number): void {
    const p = this.player;
    if (!p.alive) return;
    if (this.src.realm === 'overworld') {
      const cx = Math.floor(p.x / CHUNK_WORLD);
      const cz = Math.floor(p.z / CHUNK_WORLD);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const c = this.src.getChunk(cx + dx, cz + dz);
          c.hazards.forEach((h, i) => {
            const key = `${c.key}!${i}`;
            if (this.hazardArmed(key)) return;
            if (Math.hypot(h.x - p.x, h.z - p.z) > h.radius * 0.7) return;
            this.hazardState.set(key, this.time + 90);
            this.hazards.push({ key, x: h.x, z: h.z, radius: h.radius, t: 0.8, dur: 0.8 });
            this.bus.emit('telegraph', { x: h.x, z: h.z, kind: 'slam', boss: false });
            this.toastOnce('觸動禁制！快退開');
          });
        }
      }
    } else if (this.dungeon) {
      let inRift = false;
      for (const r of this.dungeon.rifts) if (Math.hypot(r.x - p.x, r.z - p.z) < r.radius + 1.2) inRift = true;
      if (inRift && p.iframes <= 0) {
        this.riftAcc += dt;
        p.hurtT = Math.min(1, p.hurtT + dt);
        if (this.riftAcc > 1) {
          this.riftAcc = 0;
          this.toastOnce('空間裂縫中魔氣侵體');
        }
        this.damagePlayerRaw(p.stats.maxHp * RIFT_DRAIN * dt);
      }
    }
  }

  private updateHazards(dt: number): void {
    const p = this.player;
    const keep: ActiveHazard[] = [];
    for (const h of this.hazards) {
      h.t -= dt;
      if (h.t > 0) {
        keep.push(h);
        continue;
      }
      const gy = this.groundY(h.x, h.z);
      if (p.alive && p.iframes <= 0 && Math.hypot(p.x - h.x, p.z - h.z) <= h.radius) {
        const amt = Math.round(p.stats.maxHp * 0.22);
        p.flash = 1;
        p.combatT = 0;
        this.bus.emit('hit', { x: p.x, y: p.y + 2.2, z: p.z, amount: amt, crit: false, weakpoint: false, element: 'fire', toPlayer: true });
        this.damagePlayerRaw(amt);
      }
      this.bus.emit('hazard', { x: h.x, z: h.z });
      this.spawnFx(EntityKind.FireOrb, h.x, gy + 0.6, h.z, 0.45, h.radius * 1.8, 0, [0.85, 0.25, 0.12], 2);
      this.spawnFx(EntityKind.NovaRing, h.x, gy + 0.2, h.z, 0.4, h.radius * 2.4, 0, [0.6, 0.12, 0.08], 1);
      this.shake = Math.max(this.shake, 0.35);
    }
    this.hazards = keep;
  }

  /** 禁制是否處於觸發後的冷卻中。 */
  hazardArmed(key: string): boolean {
    return (this.hazardState.get(key) ?? 0) > this.time;
  }

  // ── 靈草 ──

  herbAvailable(key: string): boolean {
    return (this.herbState.get(key) ?? 0) <= this.time;
  }

  nearbyHerb(): { node: HerbNode; key: string } | null {
    const p = this.player;
    if (this.src.realm !== 'overworld') return null;
    const cx = Math.floor(p.x / CHUNK_WORLD);
    const cz = Math.floor(p.z / CHUNK_WORLD);
    let best: { node: HerbNode; key: string } | null = null;
    let bd = 2.6;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.src.getChunk(cx + dx, cz + dz);
        c.herbs.forEach((h, i) => {
          const key = `${c.key}*${i}`;
          const d = Math.hypot(h.x - p.x, h.z - p.z);
          if (d < bd && this.herbAvailable(key)) {
            bd = d;
            best = { node: h, key };
          }
        });
      }
    }
    return best;
  }

  pickHerb(): boolean {
    const n = this.nearbyHerb();
    if (!n) return false;
    const p = this.player;
    p.herbs[n.node.kind] = (p.herbs[n.node.kind] ?? 0) + 1;
    this.herbState.set(n.key, this.time + HERB_REGROW);
    const name = HERBS[n.node.kind].name;
    this.bus.emit('herb', { kind: n.node.kind, name, amount: 1 });
    this.bus.emit('toast', { text: `採得「${name}」`, tone: 'good' });
    this.spawnFx(EntityKind.InkBurst, n.node.x, this.groundY(n.node.x, n.node.z) + 0.4, n.node.z, 0.4, 1.6, 0, HERBS[n.node.kind].tint, 2);
    return true;
  }

  // ── 掌天瓶、煉丹、本命法寶 ──

  /** 以一滴造化露催熟靈草。 */
  ripenHerb(kind: HerbKind): boolean {
    const p = this.player;
    const r = R.ripenHerb(p.herbs, kind, p.dew);
    if (!r.ok) {
      this.toastOnce(r.reason);
      return false;
    }
    p.herbs = r.value;
    p.dew = r.dew;
    this.bus.emit('toast', { text: `一滴造化露催熟了三株「${HERBS[kind].name}」`, tone: 'good' });
    this.bus.emit('vial', { dew: p.dew });
    return true;
  }

  /** 以一滴造化露溫養本命法寶（裝備中的兵刃），靈性 +1。 */
  nurtureWeapon(): boolean {
    const p = this.player;
    const w = p.equipped.weapon;
    if (!w) {
      this.toastOnce('尚未裝備本命法寶');
      return false;
    }
    const r = R.nurtureSpirit(w.spirit ?? 0, p.dew);
    if (!r.ok) {
      this.toastOnce(r.reason);
      return false;
    }
    w.spirit = r.value;
    p.dew = r.dew;
    this.recomputeStats();
    this.bus.emit('toast', { text: `「${w.name}」靈性提升至 ${r.value}`, tone: 'good' });
    this.bus.emit('vial', { dew: p.dew });
    return true;
  }

  canBrew(pill: PillId): R.BrewCheck {
    const p = this.player;
    return R.canBrew(R.recipeFor(pill), p.herbs, p.dew);
  }

  brewPill(pill: PillId): boolean {
    const p = this.player;
    const recipe = R.recipeFor(pill);
    const chk = R.canBrew(recipe, p.herbs, p.dew);
    if (!chk.ok) {
      this.toastOnce(chk.reason);
      return false;
    }
    const r = R.brew(recipe, p.herbs, p.dew, () => this.rng.next(), this.mod('alchemyBonus'));
    p.herbs = r.herbs;
    p.dew = r.dew;
    if (pill === 'spring_pill') p.potions = Math.min(99, p.potions + r.made);
    else p.pills[pill] = (p.pills[pill] ?? 0) + r.made;
    this.bus.emit('brew', { pill, name: PILLS[pill].name, made: r.made });
    this.bus.emit('toast', { text: `丹成！得「${PILLS[pill].name}」×${r.made}`, tone: 'good' });
    return true;
  }

  /** 服用丹藥（築基丹、黃龍丹）；回春丹走 drinkPotion。 */
  takePill(pill: PillId): boolean {
    const p = this.player;
    if (pill === 'spring_pill') {
      this.drinkPotion();
      return true;
    }
    if ((p.pills[pill] ?? 0) <= 0) return false;
    if (p.cls.sandbox) {
      this.toastOnce('散仙已臻圓滿，丹藥無益');
      return false;
    }
    p.pills[pill] = (p.pills[pill] ?? 0) - 1;
    const need = R.xpToNext(p.level);
    const xp = pill === 'foundation' ? Math.round(need * (R.atBottleneck(p.level) ? 1.5 : 0.5)) : Math.round(need * 0.25);
    this.bus.emit('toast', { text: `服下「${PILLS[pill].name}」，真元充盈`, tone: 'good' });
    this.gainXp(xp);
    return true;
  }

  natalSwordUnlocked(id: string): boolean {
    const n = NATAL_SWORD_MAP[id];
    return !!n && (this.player.cls.sandbox || this.player.level >= n.unlock);
  }

  setNatalSword(id: string): boolean {
    if (this.player.classId !== 'sword' || !this.natalSwordUnlocked(id)) return false;
    this.player.natalSword = id;
    this.bus.emit('toast', { text: `本命飛劍換作「${NATAL_SWORD_MAP[id].name}」`, tone: 'info' });
    return true;
  }

  natalSword(): NatalSwordDef {
    return NATAL_SWORD_MAP[this.player.natalSword] ?? NATAL_SWORDS[0];
  }

  /** 古槐樹下求機緣：每日一次。 */
  seekFortune(): string | null {
    const p = this.player;
    if (p.fortuneDay === this.day) {
      this.toastOnce('今日機緣已盡，明日再來');
      return null;
    }
    p.fortuneDay = this.day;
    const f = FORTUNES[Math.floor(hashToUnit(hashInts(this.seed, this.day, 77)) * FORTUNES.length)];
    switch (f.kind) {
      case 'stones':
        p.stones += 20 + p.level * 3;
        break;
      case 'herb': {
        const kinds: HerbKind[] = ['spring_grass', 'yellow_dragon', 'jade_marrow', 'purple_monkey'];
        const k = kinds[Math.floor(hashToUnit(hashInts(this.seed, this.day, 78)) * kinds.length)];
        p.herbs[k] = (p.herbs[k] ?? 0) + 1;
        break;
      }
      case 'dew':
        p.dew = Math.min(VIAL_MAX_DEW, p.dew + 1);
        break;
      case 'potion':
        p.potions += 1;
        break;
      case 'xp':
        this.gainXp(Math.round(R.xpToNext(p.level) * 0.15));
        break;
    }
    this.bus.emit('fortune', { text: f.text });
    this.bus.emit('toast', { text: `機緣：${f.text}`, tone: 'good' });
    return f.text;
  }

  drinkPotion(): void {
    const p = this.player;
    if (p.potionCd > 0 || !p.alive) return;
    if (p.potions <= 0) {
      this.toastOnce('回春丹已用盡');
      return;
    }
    if (p.hp >= p.stats.maxHp) {
      this.toastOnce('氣血已滿');
      return;
    }
    p.potions--;
    p.potionCd = 6;
    const amt = Math.round(p.stats.maxHp * 0.45);
    p.hp = Math.min(p.stats.maxHp, p.hp + amt);
    this.bus.emit('potion', { remaining: p.potions });
    this.bus.emit('heal', { amount: amt });
    this.spawnFx(EntityKind.Shield, p.x, p.y, p.z, 0.6, 2.6, 0, [0.6, 0.85, 0.6], 0);
  }

  private toastOnce(text: string): void {
    if (this.toastCd > 0) return;
    this.toastCd = 1.2;
    this.bus.emit('toast', { text, tone: 'warn' });
  }

  /** 互動：坊市商人、採藥、古槐機緣、秘境入口與出口。回傳互動對象。 */
  interact(): 'shop' | 'enter' | 'exit' | 'herb' | 'fortune' | null {
    const p = this.player;
    if (this.src.realm === 'overworld') {
      if (Math.hypot(p.x - MERCHANT_POS[0], p.z - MERCHANT_POS[1]) < 4) {
        this.bus.emit('shop', {});
        return 'shop';
      }
      if (this.pickHerb()) return 'herb';
      if (Math.hypot(p.x - LOCUST_POS[0], p.z - LOCUST_POS[1]) < LOCUST_RANGE) {
        this.seekFortune();
        return 'fortune';
      }
      const gate = this.nearbyGate();
      if (gate) {
        this.enterDungeon(gate);
        return 'enter';
      }
    } else if (this.dungeon) {
      const [ex, ez] = this.dungeon.entrance;
      if (Math.hypot(p.x - ex, p.z - ez) < 4) {
        this.exitDungeon();
        return 'exit';
      }
    }
    return null;
  }

  /** 附近可互動的東西（介面提示用）。 */
  interactHint(): string | null {
    const p = this.player;
    if (!p.alive) return null;
    if (this.src.realm === 'overworld') {
      if (Math.hypot(p.x - MERCHANT_POS[0], p.z - MERCHANT_POS[1]) < 4) return '與坊市掌櫃交易';
      const herb = this.nearbyHerb();
      if (herb) return `採摘「${HERBS[herb.node.kind].name}」`;
      if (Math.hypot(p.x - LOCUST_POS[0], p.z - LOCUST_POS[1]) < LOCUST_RANGE) return p.fortuneDay === this.day ? '古槐樹（今日機緣已盡）' : '於古槐樹下求機緣';
      if (this.nearbyGate()) return '踏入秘境洞府';
    } else if (this.dungeon) {
      const [ex, ez] = this.dungeon.entrance;
      if (Math.hypot(p.x - ex, p.z - ez) < 4) return '離開秘境';
    }
    return null;
  }

  nearbyGate(): Prop | null {
    const p = this.player;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.src.getChunk(Math.floor(p.x / CHUNK_WORLD) + dx, Math.floor(p.z / CHUNK_WORLD) + dz);
        for (const pr of c.props) if (pr.kind === 'gate' && Math.hypot(pr.x - p.x, pr.z - p.z) < 5) return pr;
      }
    }
    return null;
  }

  // ───────────────────────── 秘境 ─────────────────────────

  enterDungeon(gate: { x: number; z: number; seed: number }): void {
    const spirit = this.overworld.spiritAt(gate.x, gate.z);
    const biome = biomeAt(this.overworld, gate.x, gate.z).id;
    const level = clamp(Math.round(3 + spirit.sectDist * 85 + 4), 1, 99);
    const depth = Math.max(1, Math.round(spirit.sectDist * 10));
    const d = generateDungeon(gate.seed, depth, { level, biome });
    this.endSiege(true);
    this.dungeon = d;
    this.dungeonGate = { x: gate.x, z: gate.z };
    this.src = new DungeonSource(d);
    this.clearField();
    const p = this.player;
    [p.x, p.z] = [d.entrance[0], d.entrance[1] + 3];
    p.y = this.groundY(p.x, p.z);
    for (const c of d.chunks) c.spawns.forEach((sp, i) => this.spawnMonster(sp, `${c.key}#${i}`));
    this.bus.emit('realmChange', { realm: 'dungeon', depth, name: d.name });
    this.bus.emit('toast', { text: `踏入${d.name}`, tone: 'info' });
  }

  exitDungeon(): void {
    if (!this.dungeon || !this.dungeonGate) return;
    const g = this.dungeonGate;
    this.dungeon = null;
    this.dungeonGate = null;
    this.src = this.overworld;
    this.clearField();
    const p = this.player;
    p.x = g.x + 3;
    p.z = g.z + 3;
    if (this.isBlocked(p.x, p.z)) [p.x, p.z] = [g.x, g.z];
    p.y = this.groundY(p.x, p.z);
    this.bus.emit('realmChange', { realm: 'overworld', depth: 0, name: BIOMES[this.biomeHere()].name });
  }

  private clearField(): void {
    this.monsters = [];
    this.projectiles = [];
    this.strikes = [];
    this.zones = [];
    this.traps = [];
    this.drops = [];
    this.fx = [];
    this.hazards = [];
    this.spawnState.clear();
    this.bossUid = null;
    this.currentBiome = -1;
  }

  // ───────────────────────── 生死 ─────────────────────────

  private die(): void {
    const p = this.player;
    if (!p.alive) return;
    p.alive = false;
    p.deathT = 3;
    p.hp = 0;
    const lost = Math.floor(p.stones * 0.5);
    p.stones -= lost;
    // 兵解處：死在秘境則標記在秘境入口外
    const [cx, cz] = this.dungeonGate ? [this.dungeonGate.x + 2, this.dungeonGate.z + 2] : [p.x, p.z];
    this.corpse = { x: cx, z: cz, realm: 'overworld', stones: lost };
    this.bus.emit('playerDeath', { stonesLost: lost });
    this.bus.emit('toast', { text: `兵解！遺落 ${lost} 枚靈石於兵解處`, tone: 'warn' });
    this.hitStop = 0.4;
  }

  private respawn(): void {
    if (this.dungeon) this.exitDungeon();
    const p = this.player;
    [p.x, p.z] = RESPAWN_POS;
    p.y = this.groundY(p.x, p.z);
    p.alive = true;
    p.hp = p.stats.maxHp;
    p.res = p.stats.maxRes * p.cls.resource.startFrac;
    p.statuses = [];
    p.iframes = 2;
  }

  private damagePlayerRaw(amount: number): void {
    const p = this.player;
    p.hp -= amount;
    if (p.hp <= 0) this.die();
  }

  // ───────────────────────── 神通施放 ─────────────────────────

  tryCast(id: string, slot: number | null, target: [number, number]): boolean {
    const p = this.player;
    if (!p.alive || p.castLock > 0) return false;
    const a = getAbility(id);
    if ((p.cooldowns[id] ?? 0) > 0) return false;
    if (!R.canAfford(p.res, a.cost)) {
      if (slot !== null) this.toastOnce(`${p.cls.resource.name}不足`);
      return false;
    }
    p.res -= a.cost;
    const natal = id === 'flying_sword' ? this.natalSword() : null;
    p.cooldowns[id] = a.cooldown * (1 - p.stats.cdr) * (natal ? natal.cooldown : 1);
    p.castLock = a.shape === 'melee' ? 0.16 : 0.1;
    p.combatT = 0;
    p.facing = Math.atan2(target[1] - p.z, target[0] - p.x);
    this.startAction(actionFor(a), actionDuration(a), p.facing);
    this.bus.emit('cast', { ability: id, element: a.element, shape: a.shape });
    if (a.castGain) p.res = R.gainOnHit(p.res, p.stats.maxRes, a.castGain, this.intentGainPct(), this.intentMul());
    this.execute(a, target, 1);
    const echo = this.mod('echo');
    if (echo > 0 && slot !== null && slot >= 0 && this.rng.chance(echo)) {
      this.execute(a, target, 0.7);
      this.spawnFx(EntityKind.NovaRing, p.x, p.y + 0.1, p.z, 0.5, 4, 0, [0.8, 0.3, 0.2], 1);
    }
    return true;
  }

  /** 開始一個渲染用動作；短時間內連續揮劍會左右交替。 */
  private startAction(action: PlayerAction, dur: number, dir: number): void {
    const p = this.player;
    if (action === 'swing') {
      const chain = p.action === 'swing' || this.time - this.lastSwingAt < 0.75;
      p.actionSide = chain ? (p.actionSide === 1 ? -1 : 1) : 1;
      this.lastSwingAt = this.time;
    }
    p.action = action;
    p.actionT = 0;
    p.actionDur = dur;
    p.actionDir = dir;
  }

  private intentGainPct(): number {
    return this.player.classId === 'sword' ? this.mod('intentGain') : 0;
  }

  private intentMul(): number {
    return R.intentMultiplier(this.player.cls.resource.kind, this.inSwordWall());
  }

  private execute(a: AbilityDef, target: [number, number], mult: number): void {
    const p = this.player;
    let dx = target[0] - p.x;
    let dz = target[1] - p.z;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;
    const dir = Math.atan2(dz, dx);
    const clampTarget = (range: number): [number, number] => {
      const d = Math.min(dl, range);
      return [p.x + dx * d, p.z + dz * d];
    };
    const power = a.power * mult;

    switch (a.shape) {
      case 'melee': {
        const arc = a.arc ?? 2;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d > a.range + m.def.size) continue;
          if (Math.abs(angleDiff(dir, Math.atan2(m.z - p.z, m.x - p.x))) > arc / 2 && d > m.def.size + 0.5) continue;
          this.hitMonster(m, a, power, this.rng.chance(0.2));
        }
        // 刀光：貼地劍弧，extra = 揮劍側（1／-1），與角色揮劍動作同向
        this.spawnFx(EntityKind.Slash, p.x + dx * 0.8, p.y + 0.15, p.z + dz * 0.8, 0.22, a.range * 2.2, dir, [0.15, 0.15, 0.15], 1, p.actionSide);
        break;
      }
      case 'projectile':
      case 'barrage': {
        // 本命飛劍改變「飛劍穿雲」：數量、威力、速度、破甲與劍籠
        const natal = a.id === 'flying_sword' ? this.natalSword() : null;
        const n = (a.count ?? 1) * (natal ? natal.count : 1) + (natal ? Math.round(this.mod('extraSword')) : 0);
        const spread = natal && n > 1 ? 0.22 * (n - 1) : a.arc ?? 0;
        const look = PROJECTILE_LOOK[a.id] ?? ELEMENT_LOOK[a.element];
        const color = natal ? natal.glow : look.color;
        const pw = power * (natal ? natal.power : 1);
        const status = natal?.cage ? { kind: 'slow' as const, duration: natal.cage.duration, magnitude: natal.cage.magnitude, chance: 1 } : a.status;
        const sword = look.kind === EntityKind.FlyingSword;
        for (let i = 0; i < n; i++) {
          const off = n > 1 ? (i / (n - 1) - 0.5) * spread : 0;
          const ang = dir + off;
          const ox = p.x + Math.cos(ang) * 0.6;
          const oz = p.z + Math.sin(ang) * 0.6;
          // 御劍起手：飛劍自肩後升起，向一側劃出弧線後收回直線（多劍時左右錯開，弧幅遞減）
          const rel = n > 1 ? i / (n - 1) - 0.5 : 0;
          const side = n > 1 ? (rel === 0 ? p.actionSide : Math.sign(rel)) * (0.5 + Math.abs(rel)) : p.actionSide;
          const many = n > 4;
          this.projectiles.push({
            owner: 'player',
            x: ox,
            z: oz,
            y: p.y + (sword ? 1.55 : 1.2),
            arc: sword
              ? { ox, oz, oy: p.y + 1.55, len: Math.min(many ? 6 : 9, a.range * 0.45), side: side * (many ? 0.7 : 1.3), lift: many ? 0.6 + (i % 3) * 0.35 : 1.1, cruise: p.y + 1.15 }
              : undefined,
            trail: [],
            dx: Math.cos(ang),
            dz: Math.sin(ang),
            speed: (a.speed ?? 25) * (natal ? natal.speed : 1),
            maxDist: a.range,
            traveled: 0,
            radius: a.element === 'fire' ? 0.7 : a.radius,
            explode: a.element === 'fire' ? a.radius : 0,
            renderKind: look.kind,
            color,
            element: a.element,
            power: pw,
            pierce: !!a.pierce,
            hits: new Set(),
            status,
            gain: a.gain,
            source: a,
            armorPen: natal?.armorPen,
          });
        }
        break;
      }
      case 'strike': {
        const [tx, tz] = clampTarget(a.range);
        const hits = a.hits ?? 1;
        const spread = a.spread ?? a.radius * 1.2;
        const gap = a.visual === 'swordrain' ? 0.07 : 0.16;
        for (let k = 0; k < hits; k++) {
          const ox = k === 0 ? 0 : (this.rng.next() - 0.5) * spread * 2;
          const oz = k === 0 ? 0 : (this.rng.next() - 0.5) * spread * 2;
          const delay = (a.delay ?? 0.5) + k * gap;
          this.strikes.push({ x: tx + ox, z: tz + oz, radius: a.radius, t: delay, total: delay, ability: a, power, lead: k === 0 });
        }
        if (a.glyph) this.bus.emit('glyph', { char: a.glyph, x: tx, z: tz });
        if (a.id === 'flag_seal') {
          // 五面陣旗插地圍住落點
          for (let k = 0; k < 5; k++) {
            const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
            const fx = tx + Math.cos(ang) * a.radius;
            const fz = tz + Math.sin(ang) * a.radius;
            this.spawnFx(EntityKind.Flag, fx, this.groundY(fx, fz), fz, (a.delay ?? 0.8) + 0.6, 2.2, ang, [0.78, 0.24, 0.14], 0, k);
          }
        }
        break;
      }
      case 'nova': {
        if (a.pull) {
          for (const m of this.monsters) {
            if (!m.alive || m.boss) continue;
            const d = Math.hypot(m.x - p.x, m.z - p.z);
            if (d > a.radius || d < 1.5) continue;
            const k = Math.min(a.pull, d - 1.5) / d;
            this.moveEntity(m, (p.x - m.x) * k, (p.z - m.z) * k);
          }
        }
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - p.x, m.z - p.z) <= a.radius + m.def.size) this.hitMonster(m, a, power, false);
        }
        if (a.heal) {
          const h = p.stats.maxHp * a.heal;
          p.hp = Math.min(p.stats.maxHp, p.hp + h);
          this.bus.emit('heal', { amount: Math.round(h) });
        }
        if (a.glyph) {
          this.bus.emit('glyph', { char: a.glyph, x: p.x, z: p.z });
          this.spawnFx(EntityKind.Glyph, p.x, p.y + 2.6, p.z, 1.1, 3.6, 0, [0.82, 0.66, 0.3], 2, glyphIndex(a.glyph));
        }
        const ringCol: [number, number, number] = a.element === 'holy' ? [0.7, 0.56, 0.25] : [0.1, 0.1, 0.1];
        this.spawnFx(EntityKind.NovaRing, p.x, p.y + 0.15, p.z, 0.5, a.radius * 2.2, 0, ringCol, 1);
        this.shake = Math.max(this.shake, 0.4);
        break;
      }
      case 'cone': {
        const arc = a.arc ?? 1;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d > a.range + m.def.size) continue;
          if (Math.abs(angleDiff(dir, Math.atan2(m.z - p.z, m.x - p.x))) > arc / 2 + 0.15) continue;
          this.hitMonster(m, a, power, this.rng.chance(0.25));
        }
        const steps = Math.ceil(a.range / 2.5);
        for (let i = 1; i <= steps; i++) {
          const r = (i / steps) * a.range;
          const col: [number, number, number] = a.element === 'ice' ? [0.75, 0.9, 1] : [0.12, 0.12, 0.12];
          this.spawnFx(a.element === 'ice' ? EntityKind.IceShard : EntityKind.Slash, p.x + dx * r, p.y + (a.element === 'ice' ? 1 : 0.2), p.z + dz * r, 0.3 + i * 0.04, a.element === 'ice' ? 1.4 : 4 + r * 0.2, dir, col, a.element === 'ice' ? 2 : 1);
        }
        if (a.id === 'heaven_split') this.shake = Math.max(this.shake, 0.8);
        break;
      }
      case 'trap': {
        const [tx, tz] = clampTarget(a.range);
        this.placeTrap(tx, tz, a);
        break;
      }
      case 'zone': {
        const [tx, tz] = a.follow ? [p.x, p.z] : clampTarget(a.range);
        const dur = (a.duration ?? 5) * (1 + this.mod('zoneDuration'));
        if (a.follow) this.zones = this.zones.filter((z) => z.ability.id !== a.id);
        if (a.preplace) {
          // 預先佈設的陣法：超過上限時撤去最早的一座
          const max = a.preplace + Math.round(this.mod('trapCount'));
          const mine = this.zones.filter((z) => z.ability.id === a.id);
          while (mine.length >= max) {
            const old = mine.shift()!;
            this.zones.splice(this.zones.indexOf(old), 1);
          }
        }
        this.zones.push({ x: tx, z: tz, radius: a.radius, t: dur, total: dur, tick: 0, ability: a, follow: !!a.follow });
        if (a.glyph) this.bus.emit('glyph', { char: a.glyph, x: tx, z: tz });
        if (a.visual === 'array') {
          for (let k = 0; k < 5; k++) {
            const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
            const fx = tx + Math.cos(ang) * a.radius;
            const fz = tz + Math.sin(ang) * a.radius;
            this.spawnFx(EntityKind.Flag, fx, this.groundY(fx, fz), fz, dur, 2.2, ang, FIVE_ELEMENT_COLORS[k], 0, k);
          }
        }
        break;
      }
      case 'shield': {
        const amt = p.stats.atk * (a.shieldPower ?? 3) * (1 + this.mod('shieldPct')) * mult;
        R.addStatus(p.statuses, { kind: 'shield', remaining: a.duration ?? 8, magnitude: amt });
        if (a.heal) {
          const h = p.stats.maxHp * a.heal;
          p.hp = Math.min(p.stats.maxHp, p.hp + h);
          this.bus.emit('heal', { amount: Math.round(h) });
        }
        this.spawnFx(EntityKind.Shield, p.x, p.y, p.z, 0.8, 3, 0, [0.95, 0.8, 0.4], 0);
        break;
      }
      case 'blink': {
        const ox = p.x;
        const oz = p.z;
        const steps = 20;
        for (let i = 0; i < steps; i++) {
          const nx = p.x + (dx * a.range) / steps;
          const nz = p.z + (dz * a.range) / steps;
          if (this.isBlocked(nx, nz)) break;
          p.x = nx;
          p.z = nz;
        }
        p.iframes = Math.max(p.iframes, 0.25);
        this.placeTrap(ox, oz, a);
        this.spawnFx(EntityKind.InkBurst, ox, p.y + 0.5, oz, 0.5, 3, 0, [0.2, 0.2, 0.2], 2);
        break;
      }
      case 'stance': {
        p.parryT = a.duration ?? 1;
        p.combatT = 0;
        this.spawnFx(EntityKind.Shield, p.x, p.y, p.z, a.duration ?? 1, 2.8, 0, [0.7, 0.75, 0.85], 0);
        break;
      }
    }
  }

  private placeTrap(x: number, z: number, a: AbilityDef): void {
    const max = 2 + Math.round(this.mod('trapCount'));
    while (this.traps.length >= max) this.traps.shift();
    this.traps.push({ x, z, radius: a.radius, t: (a.duration ?? 20) * (1 + this.mod('zoneDuration')), ability: a });
  }

  // ───────────────────────── 傷害結算 ─────────────────────────

  private playerCombatant(armorPen = 0): R.Combatant {
    const p = this.player;
    const stats = armorPen > 0 ? { ...p.stats, armorPen: Math.min(0.75, p.stats.armorPen + armorPen) } : p.stats;
    return { level: p.level, stats, statuses: p.statuses };
  }

  private monsterCombatant(m: MonsterState): R.Combatant {
    return { level: m.level, stats: m.stats, statuses: m.statuses };
  }

  hitMonster(m: MonsterState, a: AbilityDef, power: number, weakpoint: boolean, armorPen = 0): void {
    if (!m.alive) return;
    const p = this.player;
    // 辟邪：對陰邪妖物（幽冥抗性 > 0）增傷
    const yin = (m.def.resist?.yin ?? 0) > 0;
    const vsYin = yin ? (a.bonusVsYin ?? 0) + this.mod('vsYin') : 0;
    const zoneBonus = a.shape === 'zone' || a.glyph ? this.mod('zonePct') : 0;
    const res = R.computeDamage(this.playerCombatant(armorPen), this.monsterCombatant(m), {
      power,
      element: a.element,
      weakpoint,
      weakpointBonus: this.mod('weakpointDmg'),
      bonusPct: vsYin + zoneBonus,
    }, () => this.rng.next());
    this.applyDamageToMonster(m, res);
    // 資源（劍意、靈力、浩然正氣）；劍氣長城中劍意加倍
    if (a.gain) p.res = R.gainOnHit(p.res, p.stats.maxRes, a.gain, this.intentGainPct(), this.intentMul());
    if (a.status) this.applyStatus(m, a.status);
    if (res.crit && this.mod('thunderOnCrit') > 0 && m.alive) {
      const tr = R.computeDamage(this.playerCombatant(), this.monsterCombatant(m), { power: this.mod('thunderOnCrit'), element: 'thunder', canCrit: false }, () => this.rng.next());
      this.spawnFx(EntityKind.Lightning, m.x, m.y, m.z, 0.25, 2.5, 0, [0.7, 0.65, 1], 0, 14);
      this.applyDamageToMonster(m, tr);
    }
    this.hitStop = Math.max(this.hitStop, a.shape === 'melee' || a.shape === 'cone' ? (res.crit ? 0.085 : 0.045) : res.crit ? 0.05 : 0);
    if (res.crit) this.shake = Math.max(this.shake, 0.25);
  }

  private applyDamageToMonster(m: MonsterState, res: R.DamageResult): void {
    const p = this.player;
    m.hp -= res.amount;
    m.flash = 1;
    this.bus.emit('hit', { x: m.x, y: m.y + m.def.size * 1.6, z: m.z, amount: res.amount, crit: res.crit, weakpoint: res.weakpoint, element: res.element, toPlayer: false });
    this.hitFx(m, res);
    if (p.stats.lifesteal > 0) p.hp = Math.min(p.stats.maxHp, p.hp + res.amount * p.stats.lifesteal);
    if (m.brain.state === 'idle' || m.brain.state === 'wander') m.brain.state = 'chase';
    if (m.hp <= 0) this.killMonster(m);
  }

  private applyStatus(m: MonsterState, st: NonNullable<AbilityDef['status']>): void {
    let chance = st.chance;
    if (st.kind === 'freeze') chance += this.mod('freezeChance');
    if (!this.rng.chance(chance)) return;
    let duration = st.duration;
    let magnitude = st.magnitude;
    if (st.kind === 'burn') magnitude = this.player.stats.atk * st.magnitude * (1 + this.mod('burnPct'));
    if (st.kind === 'stun' || st.kind === 'freeze') {
      duration *= 1 + this.mod('stunDuration');
      if (m.boss) duration *= 0.4;
    }
    R.addStatus(m.statuses, { kind: st.kind, remaining: duration, magnitude });
  }

  private killMonster(m: MonsterState): void {
    m.alive = false;
    m.hp = 0;
    m.deathT = 0;
    m.telegraph = null;
    m.dash = null;
    R.killBrain(m.brain);
    const p = this.player;
    p.kills++;
    const xp = R.xpForKill(m.level, p.level, m.boss);
    if (!m.siege) this.spawnState.set(m.spawnKey, this.time + RESPAWN_DELAY);
    this.hitStop = Math.max(this.hitStop, m.boss ? 0.35 : 0.11);
    this.shake = Math.max(this.shake, m.boss ? 1 : 0.35);
    this.bus.emit('kill', { x: m.x, z: m.z, name: m.def.name, boss: m.boss, level: m.level, xp });
    this.gainXp(xp);
    const heal = this.mod('killHeal');
    if (heal > 0) p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * heal);

    // 掉落：靈石必掉，法寶機率
    const stones = Math.round((3 + m.level * 1.5) * (0.7 + this.rng.next() * 0.6) * (m.boss ? 10 : 1));
    this.addDrop('stones', m.x, m.z, stones);
    const itemChance = m.boss ? 1 : 0.16 + p.stats.magicFind * 0.1;
    const count = m.boss ? 2 : 1;
    for (let i = 0; i < count; i++) {
      if (this.rng.next() < itemChance) {
        // 秘境鎮守妖王：第一件必為通天靈寶
        const lingbao = m.boss && !!this.dungeon && i === 0;
        const item = R.generateItem(hashInts(this.seed, this.nextUid++, Math.floor(this.time * 1000)), m.level, { magicFind: p.stats.magicFind, boss: m.boss, lingbao });
        this.addDrop('item', m.x + (this.rng.next() - 0.5) * 2, m.z + (this.rng.next() - 0.5) * 2, 0, item);
      }
    }
    if (m.boss) {
      p.potions += 2;
      if (this.dungeon) {
        p.deepestDungeon = Math.max(p.deepestDungeon, this.dungeon.depth);
        this.bus.emit('dungeonCleared', { depth: this.dungeon.depth });
        this.bus.emit('toast', { text: `秘境首領「${m.def.name}」伏誅！`, tone: 'good' });
      }
      this.bossUid = null;
    }
  }

  gainXp(xp: number): void {
    const p = this.player;
    if (p.cls.sandbox) return;
    const before = R.realmOf(p.level);
    const r = R.addXp(p.level, p.xp, xp);
    p.xp = r.xp;
    if (r.levelsGained > 0) {
      p.level = r.level;
      this.recomputeStats();
      p.hp = p.stats.maxHp;
      p.res = Math.max(p.res, p.stats.maxRes * p.cls.resource.startFrac);
      const after = R.realmOf(p.level);
      this.bus.emit('levelUp', { level: p.level, realm: R.realmLabel(p.level), realmChanged: after !== before });
      this.spawnFx(EntityKind.NovaRing, p.x, p.y + 0.1, p.z, 1.2, 10, 0, [0.78, 0.24, 0.14], 1);
    }
  }

  private addDrop(kind: 'stones' | 'item', x: number, z: number, amount: number, item?: R.Item): void {
    this.drops.push({ id: this.nextUid++, kind, x, z, y: this.groundY(x, z), amount, item, t: 0 });
  }

  /** 妖獸攻擊命中玩家。 */
  private hitPlayer(m: { level: number; stats: R.Stats; statuses: R.StatusEffect[]; x: number; z: number }, atk: MonsterAttack): void {
    const p = this.player;
    if (!p.alive) return;
    if (p.iframes > 0) {
      this.bus.emit('miss', { x: p.x, y: p.y + 2.2, z: p.z, text: '閃' });
      return;
    }
    const res = R.computeDamage({ level: m.level, stats: m.stats, statuses: m.statuses }, this.playerCombatant(), { power: atk.power, element: atk.element }, () => this.rng.next());
    let amount = res.amount;
    let blocked = false;
    if (p.parryT > 0) {
      amount = Math.round(amount * 0.2);
      blocked = true;
      const guard = getAbility(p.cls.guard);
      p.res = R.gainOnHit(p.res, p.stats.maxRes, guard.gain ?? 18, this.intentGainPct(), this.intentMul());
      this.bus.emit('parry', {});
      this.hitStop = Math.max(this.hitStop, 0.07);
    }
    const sh = R.absorbWithShield(p.statuses, amount);
    amount = Math.round(sh.remaining);
    const reflect = this.mod('reflect');
    if (reflect > 0) {
      const mm = this.monsters.find((x) => x === m);
      if (mm && mm.alive) {
        mm.hp -= Math.round(res.amount * reflect);
        mm.flash = 1;
        if (mm.hp <= 0) this.killMonster(mm);
      }
    }
    p.combatT = 0;
    p.flash = 1;
    p.hurtT = Math.min(1, p.hurtT + amount / Math.max(1, p.stats.maxHp) * 3);
    this.shake = Math.max(this.shake, 0.3);
    this.bus.emit('hit', { x: p.x, y: p.y + 2.2, z: p.z, amount, crit: res.crit, weakpoint: false, element: res.element, toPlayer: true, blocked });
    this.damagePlayerRaw(amount);
  }

  // ───────────────────────── 妖獸 ─────────────────────────

  private manageSpawns(): void {
    const p = this.player;
    // 移除過遠妖獸
    this.monsters = this.monsters.filter((m) => {
      if (!m.alive && m.deathT > 1.2) return false;
      if (this.src.realm === 'overworld' && Math.hypot(m.x - p.x, m.z - p.z) > 200) {
        if (m.alive) this.spawnState.delete(m.spawnKey);
        return false;
      }
      return true;
    });
    if (this.src.realm !== 'overworld') return;
    this.manageSiege(0.5);
    const pcx = Math.floor(p.x / CHUNK_WORLD);
    const pcz = Math.floor(p.z / CHUNK_WORLD);
    const R2 = ACTIVE_RADIUS_CHUNKS;
    for (let dz = -R2; dz <= R2; dz++) {
      for (let dx = -R2; dx <= R2; dx++) {
        if (this.monsters.length >= MONSTER_CAP) return;
        const c = this.src.getChunk(pcx + dx, pcz + dz);
        c.spawns.forEach((sp, i) => {
          const key = `${c.key}#${i}`;
          const st = this.spawnState.get(key);
          if (st !== undefined && (st < 0 || st > this.time)) return;
          if (Math.hypot(sp.x - p.x, sp.z - p.z) < 18) return;
          this.spawnMonster(sp, key);
        });
      }
    }
  }

  // ── 劍氣長城：子時蠻荒妖族攻城 ──

  private manageSiege(dt: number): void {
    const p = this.player;
    const active = R.siegeActive(this.midnight, this.inSwordWall()) && p.alive;
    if (!active) {
      if (this.siegeWave > 0 && !this.midnight) this.endSiege();
      return;
    }
    this.siegeTimer -= dt;
    if (this.siegeTimer > 0) return;
    const alive = this.monsters.filter((m) => m.alive && m.siege).length;
    if (alive >= R.SIEGE_MAX_ALIVE) {
      this.siegeTimer = 3;
      return;
    }
    this.siegeWave++;
    this.siegeTimer = R.SIEGE_INTERVAL;
    this.spawnSiegeWave(this.siegeWave);
  }

  /** 生成一波攻城妖族：從城牆北側（雲海方向）翻牆躍下。回傳生成數量。 */
  spawnSiegeWave(wave: number): number {
    const p = this.player;
    const n = R.siegeWaveSize(wave);
    const lvl = R.siegeLevel(p.level, wave);
    let made = 0;
    for (let i = 0; i < n * 4 && made < n; i++) {
      const x = p.x + (this.rng.next() - 0.5) * 36;
      const wz = swordWallZ(x);
      const z = Math.max(wz + SWORD_WALL.halfThick + 2, Math.min(p.z - 8, wz + 6 + this.rng.next() * 10));
      if (this.isBlocked(x, z) || Math.hypot(x - p.x, z - p.z) < 6) continue;
      const def = MONSTERS[SIEGE_MONSTERS[made % SIEGE_MONSTERS.length]];
      const seed = hashInts(this.seed, wave, i, 515);
      const m = this.spawnMonster({ x, z, biome: 9 as BiomeId, level: lvl, seed, boss: false }, `siege#${wave}#${i}`, def);
      if (m) {
        m.siege = true;
        m.brain.state = 'chase';
        made++;
      }
    }
    this.bus.emit('siege', { wave, active: true });
    this.bus.emit('toast', { text: `蠻荒妖族攻城！第 ${wave} 波`, tone: 'warn' });
    return made;
  }

  private endSiege(silent = false): void {
    if (this.siegeWave === 0) return;
    const waves = this.siegeWave;
    this.siegeWave = 0;
    this.siegeTimer = 0;
    this.bus.emit('siege', { wave: waves, active: false });
    if (!silent) this.bus.emit('toast', { text: `子時已過，蠻荒妖族退去（守住 ${waves} 波）`, tone: 'good' });
  }

  spawnMonster(sp: SpawnPoint, key: string, forced?: MonsterDef): MonsterState | null {
    let def: MonsterDef;
    if (forced) def = forced;
    else if (sp.boss) def = MONSTERS[bossForBiome(sp.biome)];
    else {
      const list = BIOMES[sp.biome].monsters.length > 0 ? BIOMES[sp.biome].monsters : ['bamboo_wolf'];
      def = MONSTERS[list[Math.floor(hashToUnit(sp.seed) * list.length)]];
    }
    if (!def) return null;
    const stats = R.monsterStats(def, sp.level);
    const m: MonsterState = {
      uid: this.nextUid++,
      def,
      level: sp.level,
      x: sp.x,
      z: sp.z,
      y: this.groundY(sp.x, sp.z),
      hp: stats.maxHp,
      stats,
      statuses: [],
      brain: R.createBrain([sp.x, sp.z], hashToUnit(sp.seed) * Math.PI * 2),
      flash: 0,
      alive: true,
      deathT: 0,
      boss: !!def.boss,
      spawnKey: key,
      siege: false,
      telegraph: null,
      dash: null,
      animPhase: hashToUnit(sp.seed) * 10,
    };
    this.spawnState.set(key, -1);
    this.monsters.push(m);
    if (m.boss) this.bossUid = m.uid;
    return m;
  }

  private updateMonsters(dt: number): void {
    const p = this.player;
    const target: [number, number] | null = p.alive ? [p.x, p.z] : null;
    for (const m of this.monsters) {
      if (!m.alive) {
        m.deathT += dt;
        continue;
      }
      m.flash = Math.max(0, m.flash - dt * 5);
      // 子時狂暴
      if (this.midnight) R.addStatus(m.statuses, { kind: 'enrage', remaining: 1, magnitude: 0.35 });
      const { burn } = R.tickStatuses(m.statuses, dt);
      if (burn > 0) {
        m.hp -= burn;
        if (m.hp <= 0) {
          this.killMonster(m);
          continue;
        }
      }
      const disabled = R.isDisabled(m.statuses);
      if (disabled) {
        m.telegraph = null;
        m.dash = null;
      }

      // 衝鋒中
      if (m.dash) {
        m.dash.t -= dt;
        const sp = 20;
        const px = m.x;
        const pz = m.z;
        this.moveEntity(m, m.dash.dx * sp * dt, m.dash.dz * sp * dt);
        if (!m.dash.hit && target && Math.hypot(m.x - p.x, m.z - p.z) < m.def.size + 0.8) {
          m.dash.hit = true;
          this.hitPlayer(m, m.dash.attack);
        }
        if (m.dash.t <= 0 || (px === m.x && pz === m.z)) m.dash = null;
        m.y = this.groundY(m.x, m.z);
        continue;
      }

      const out = R.stepBrain(m.brain, {
        dt,
        pos: [m.x, m.z],
        target,
        def: m.def,
        rand: () => this.rng.next(),
        enraged: this.midnight,
        disabled,
        hpFrac: m.hp / m.stats.maxHp,
      });
      if (out.move) {
        const sp = m.def.speed * out.speedMul * R.moveFactor(m.statuses);
        const px = m.x;
        const pz = m.z;
        this.moveEntity(m, out.move[0] * sp * dt, out.move[1] * sp * dt);
        m.animPhase += Math.hypot(m.x - px, m.z - pz) * 1.2;
      }
      // 妖獸彼此分開
      for (const o of this.monsters) {
        if (o === m || !o.alive) continue;
        const ddx = m.x - o.x;
        const ddz = m.z - o.z;
        const d = Math.hypot(ddx, ddz);
        const minD = (m.def.size + o.def.size) * 0.8;
        if (d > 1e-3 && d < minD) this.moveEntity(m, (ddx / d) * (minD - d) * 0.5, (ddz / d) * (minD - d) * 0.5);
      }
      m.y = this.groundY(m.x, m.z) + (m.def.body === 'bird' || m.def.body === 'wisp' || m.def.body === 'blade' ? 0.8 : 0);

      for (const ev of out.events) {
        if (ev.type === 'telegraph') {
          const dir = Math.atan2(ev.at[1] - m.z, ev.at[0] - m.x);
          m.telegraph = { attack: ev.attack, at: ev.at, t: ev.duration, dur: ev.duration, dir };
          this.bus.emit('telegraph', { x: ev.at[0], z: ev.at[1], kind: ev.attack.kind, boss: m.boss });
        } else if (ev.type === 'attack') {
          this.resolveMonsterAttack(m, ev.attack, ev.at);
          m.telegraph = null;
        }
      }
      if (m.telegraph) m.telegraph.t -= dt;
    }
  }

  private resolveMonsterAttack(m: MonsterState, atk: MonsterAttack, at: [number, number]): void {
    const p = this.player;
    switch (atk.kind) {
      case 'melee': {
        if (p.alive && Math.hypot(p.x - m.x, p.z - m.z) <= atk.range + m.def.size * 0.5 + 0.4) this.hitPlayer(m, atk);
        this.spawnFx(EntityKind.Slash, m.x, m.y + 0.2, m.z, 0.25, atk.range * 2.2, m.telegraph?.dir ?? 0, [0.5, 0.15, 0.1], 1);
        break;
      }
      case 'slam': {
        if (p.alive && Math.hypot(p.x - at[0], p.z - at[1]) <= atk.radius) this.hitPlayer(m, atk);
        this.spawnFx(EntityKind.NovaRing, at[0], this.groundY(at[0], at[1]) + 0.2, at[1], 0.45, atk.radius * 2.2, 0, [0.4, 0.1, 0.05], 1);
        this.shake = Math.max(this.shake, m.boss ? 0.6 : 0.25);
        break;
      }
      case 'charge': {
        const dx = at[0] - m.x;
        const dz = at[1] - m.z;
        const d = Math.hypot(dx, dz) || 1;
        m.dash = { dx: dx / d, dz: dz / d, t: Math.min(0.9, (d + 3) / 20), hit: false, attack: atk };
        break;
      }
      case 'ranged': {
        const dx = at[0] - m.x;
        const dz = at[1] - m.z;
        const look = ELEMENT_LOOK[atk.element];
        const shots = m.boss ? 3 : 1;
        for (let i = 0; i < shots; i++) {
          const ang = Math.atan2(dz, dx) + (shots > 1 ? (i - 1) * 0.25 : 0);
          this.projectiles.push({
            owner: 'monster',
            trail: [],
            x: m.x,
            z: m.z,
            y: m.y + m.def.size,
            dx: Math.cos(ang),
            dz: Math.sin(ang),
            speed: atk.projectileSpeed ?? 14,
            maxDist: atk.range * 1.3,
            traveled: 0,
            radius: atk.radius,
            explode: 0,
            renderKind: look.kind,
            color: look.color,
            element: atk.element,
            power: atk.power,
            pierce: false,
            hits: new Set(),
            attack: atk,
            sourceLevel: m.level,
            sourceUid: m.uid,
          });
        }
        break;
      }
    }
  }

  /**
   * 命中特效：一般命中只濺出幾點沿受擊方向飛散的短命墨點（不再留下大片黑色墨團）；
   * 暴擊才有較大的墨爆，打中妖丹弱點則是朱紅印泥（#c83c23）飛濺。
   */
  private hitFx(m: MonsterState, res: R.DamageResult): void {
    const p = this.player;
    const away = Math.atan2(m.z - p.z, m.x - p.x);
    const y = m.y + m.def.size;
    if (res.weakpoint) {
      this.spawnFx(EntityKind.InkBurst, m.x, y, m.z, 0.24, m.def.size * 1.1, 0, [0.78, 0.24, 0.14], 2, this.rng.next());
    } else if (res.crit) {
      this.spawnFx(EntityKind.InkBurst, m.x, y, m.z, 0.22, m.def.size * 1.0, 0, [0.1, 0.1, 0.1], 2, this.rng.next());
    }
    const n = res.crit || res.weakpoint ? 4 : 3;
    const col: [number, number, number] = res.weakpoint ? [0.78, 0.24, 0.14] : [0.12, 0.11, 0.1];
    for (let k = 0; k < n; k++) {
      const ang = away + (this.rng.next() - 0.5) * 1.2;
      const r = m.def.size * (0.4 + this.rng.next() * 0.5);
      this.spawnFx(EntityKind.Particle, m.x + Math.cos(ang) * r, y + (this.rng.next() - 0.3) * 0.6, m.z + Math.sin(ang) * r, 0.18 + this.rng.next() * 0.1, 0.35 + this.rng.next() * 0.25, ang, col, 2, k);
    }
  }

  // ───────────────────────── 彈道、天雷、陣法 ─────────────────────────

  private updateProjectiles(dt: number): void {
    const p = this.player;
    const keep: Projectile[] = [];
    for (const pr of this.projectiles) {
      const step = pr.speed * dt;
      const px0 = pr.x;
      const py0 = pr.y;
      const pz0 = pr.z;
      pr.traveled += step;
      if (pr.arc) {
        // 御劍弧線：沿直線前進，加上側向弧幅與起手抬升，最後平飛於巡航高度
        const c = pr.arc;
        const t = pr.traveled / c.len;
        const b = arcBulge(t);
        const along = pr.traveled + 0.6;
        pr.x = c.ox - pr.dx * 0.6 + pr.dx * along - pr.dz * c.side * b;
        pr.z = c.oz - pr.dz * 0.6 + pr.dz * along + pr.dx * c.side * b;
        const k = Math.min(1, t);
        pr.y = c.cruise + (c.oy - c.cruise) * (1 - k) * (1 - k) + c.lift * b;
      } else {
        pr.x += pr.dx * step;
        pr.z += pr.dz * step;
      }
      let dead = pr.traveled > pr.maxDist || this.isBlocked(pr.x, pr.z);
      const gy = this.groundY(pr.x, pr.z);
      pr.y = Math.max(pr.y, gy + 0.8);
      // 3D 飛行方向與拖尾（供渲染端畫立體劍身與墨跡劍氣）
      const mx = pr.x - px0;
      const my = pr.y - py0;
      const mz = pr.z - pz0;
      const ml = Math.hypot(mx, my, mz);
      if (ml > 1e-5) pr.dir3 = [mx / ml, my / ml, mz / ml];
      else if (!pr.dir3) pr.dir3 = [pr.dx, 0, pr.dz];
      if (pr.trail) {
        const last = pr.trail[0];
        if (!last || Math.hypot(last[0] - px0, last[1] - py0, last[2] - pz0) > 0.3) {
          pr.trail.unshift([px0, py0, pz0]);
          if (pr.trail.length > 8) pr.trail.length = 8;
        }
      }
      if (gy > pr.y + 1.5) dead = true;
      if (!dead && pr.owner === 'player') {
        for (const m of this.monsters) {
          if (!m.alive || pr.hits.has(m.uid)) continue;
          const d = Math.hypot(m.x - pr.x, m.z - pr.z);
          if (d > m.def.size + pr.radius) continue;
          pr.hits.add(m.uid);
          if (pr.explode > 0) {
            this.explode(pr);
            dead = true;
            break;
          }
          const a = { ...(pr.source ?? {}), id: 'proj', element: pr.element, power: pr.power, status: pr.status, gain: pr.gain, shape: 'projectile' } as AbilityDef;
          this.hitMonster(m, a, pr.power, d < m.def.size * 0.45, pr.armorPen ?? 0);
          if (!pr.pierce) {
            dead = true;
            break;
          }
        }
        if (dead && pr.explode > 0 && pr.hits.size === 0) this.explode(pr);
      } else if (!dead && pr.owner === 'monster' && p.alive) {
        if (Math.hypot(p.x - pr.x, p.z - pr.z) < pr.radius + 0.5) {
          const src = this.monsters.find((m) => m.uid === pr.sourceUid);
          const stats = src?.stats ?? R.monsterStats(MONSTERS.bamboo_wolf, pr.sourceLevel ?? 1);
          this.hitPlayer({ level: pr.sourceLevel ?? 1, stats, statuses: src?.statuses ?? [], x: pr.x, z: pr.z }, pr.attack!);
          dead = true;
        }
      }
      if (!dead) keep.push(pr);
    }
    this.projectiles = keep;
  }

  private explode(pr: Projectile): void {
    const a = { id: 'boom', element: pr.element, power: pr.power, status: pr.status, shape: 'nova' } as AbilityDef;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (Math.hypot(m.x - pr.x, m.z - pr.z) <= pr.explode + m.def.size) this.hitMonster(m, a, pr.power, false);
    }
    this.spawnFx(EntityKind.FireOrb, pr.x, pr.y, pr.z, 0.4, pr.explode * 1.6, 0, [0.95, 0.5, 0.2], 2);
    this.spawnFx(EntityKind.NovaRing, pr.x, this.groundY(pr.x, pr.z) + 0.2, pr.z, 0.4, pr.explode * 2.2, 0, [0.3, 0.1, 0.05], 1);
  }

  private updateStrikes(dt: number): void {
    const keep: Strike[] = [];
    for (const s of this.strikes) {
      s.t -= dt;
      if (s.t > 0) {
        keep.push(s);
        continue;
      }
      const a = s.ability;
      const gy = this.groundY(s.x, s.z);
      const victims = this.monsters.filter((m) => m.alive && Math.hypot(m.x - s.x, m.z - s.z) <= s.radius + m.def.size);
      for (const m of victims) this.hitMonster(m, a, s.power, Math.hypot(m.x - s.x, m.z - s.z) < s.radius * 0.3);
      if (a.element === 'thunder') {
        this.spawnFx(EntityKind.Lightning, s.x, gy, s.z, 0.3, 3, 0, [0.72, 0.68, 1], 0, 18);
        this.spawnFx(EntityKind.NovaRing, s.x, gy + 0.2, s.z, 0.35, s.radius * 2.2, 0, [0.2, 0.15, 0.4], 1);
        // 雷霆連鎖
        const chain = Math.round(this.mod('chain'));
        if (chain > 0 && victims.length > 0) {
          let from = victims[0];
          const hit = new Set(victims.map((v) => v.uid));
          for (let k = 0; k < chain; k++) {
            const next = this.monsters.filter((m) => m.alive && !hit.has(m.uid)).sort((x, y) => Math.hypot(x.x - from.x, x.z - from.z) - Math.hypot(y.x - from.x, y.z - from.z))[0];
            if (!next || Math.hypot(next.x - from.x, next.z - from.z) > 8) break;
            hit.add(next.uid);
            this.hitMonster(next, a, s.power * 0.6, false);
            this.spawnFx(EntityKind.Lightning, next.x, next.y, next.z, 0.25, 2, 0, [0.72, 0.68, 1], 0, 10);
            from = next;
          }
        }
        this.shake = Math.max(this.shake, 0.3);
      } else if (a.visual === 'swordrain') {
        this.spawnFx(EntityKind.FlyingSword, s.x, gy + 1.2, s.z, 0.35, 2.6, -Math.PI / 2, [0.85, 0.9, 0.98], 2);
        this.spawnFx(EntityKind.NovaRing, s.x, gy + 0.2, s.z, 0.3, s.radius * 1.6, 0, [0.15, 0.15, 0.2], 1);
        this.shake = Math.max(this.shake, 0.2);
      } else if (a.visual === 'mountain') {
        this.spawnFx(EntityKind.InkBurst, s.x, gy + 1, s.z, 0.7, s.radius * 2.6, 0, [0.12, 0.12, 0.14], 2, this.rng.next());
        this.spawnFx(EntityKind.NovaRing, s.x, gy + 0.2, s.z, 0.6, s.radius * 2.6, 0, [0.12, 0.1, 0.1], 1);
        this.shake = Math.max(this.shake, 0.9);
      } else if (a.glyph) {
        if (s.lead) this.spawnFx(EntityKind.Glyph, s.x, gy + 2.2, s.z, 0.9, 3.4, 0, a.id === 'glyph_zhu' ? [0.78, 0.24, 0.14] : [0.17, 0.15, 0.14], 2, glyphIndex(a.glyph));
        this.spawnFx(EntityKind.NovaRing, s.x, gy + 0.2, s.z, 0.5, s.radius * 2.2, 0, [0.17, 0.15, 0.14], 1);
        this.spawnFx(EntityKind.InkBurst, s.x, gy + 0.5, s.z, 0.5, s.radius * 1.6, 0, [0.1, 0.1, 0.1], 2, this.rng.next());
        if (a.id === 'glyph_zhu') this.shake = Math.max(this.shake, 0.6);
      } else {
        this.spawnFx(EntityKind.NovaRing, s.x, gy + 0.2, s.z, 0.5, s.radius * 2.2, 0, [0.15, 0.15, 0.2], 1);
      }
    }
    this.strikes = keep;
  }

  private updateZonesAndTraps(dt: number): void {
    const p = this.player;
    for (const z of this.zones) {
      z.t -= dt;
      z.tick -= dt;
      if (z.follow) {
        z.x = p.x;
        z.z = p.z;
      }
      if (z.tick <= 0) {
        z.tick = z.ability.tick ?? 0.5;
        for (const m of this.monsters) {
          if (m.alive && Math.hypot(m.x - z.x, m.z - z.z) <= z.radius + m.def.size) this.hitMonster(m, z.ability, z.ability.power, false);
        }
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0);

    const keep: Trap[] = [];
    for (const t of this.traps) {
      t.t -= dt;
      if (t.t <= 0) continue;
      const trig = this.monsters.find((m) => m.alive && Math.hypot(m.x - t.x, m.z - t.z) <= t.radius * 0.6 + m.def.size);
      if (!trig) {
        keep.push(t);
        continue;
      }
      const a = { ...t.ability, status: t.ability.status ?? { kind: 'slow' as const, duration: 2, magnitude: 0.5, chance: 1 } };
      for (const m of this.monsters) {
        if (m.alive && Math.hypot(m.x - t.x, m.z - t.z) <= t.radius + m.def.size) this.hitMonster(m, a, a.power, true);
      }
      this.spawnFx(EntityKind.InkBurst, t.x, this.groundY(t.x, t.z) + 0.4, t.z, 0.45, t.radius * 2, 0, [0.12, 0.12, 0.12], 2, this.rng.next());
      this.spawnFx(EntityKind.NovaRing, t.x, this.groundY(t.x, t.z) + 0.2, t.z, 0.4, t.radius * 2.4, 0, [0.12, 0.12, 0.12], 1);
    }
    this.traps = keep;
  }

  private updateDrops(dt: number): void {
    const p = this.player;
    const keep: Drop[] = [];
    for (const d of this.drops) {
      d.t += dt;
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (p.alive && d.t > 0.4 && dist < 2) {
        if (d.kind === 'stones') {
          p.stones += d.amount;
          this.bus.emit('stones', { amount: d.amount, total: p.stones });
          continue;
        }
        if (d.item) {
          if (p.inventory.length >= INVENTORY_MAX) {
            this.toastOnce('儲物袋已滿');
            keep.push(d);
            continue;
          }
          p.inventory.push(d.item);
          this.bus.emit('loot', { item: d.item });
          continue;
        }
      }
      // 靈石自動吸附
      if (d.kind === 'stones' && dist < 5 && d.t > 0.4) {
        d.x += ((p.x - d.x) / dist) * dt * 8;
        d.z += ((p.z - d.z) / dist) * dt * 8;
      }
      if (d.t < 240) keep.push(d);
    }
    this.drops = keep;
  }

  spawnFx(kind: number, x: number, y: number, z: number, dur: number, size: number, angle: number, color: [number, number, number], mode: number, extra = 0): void {
    const h = kind === EntityKind.Lightning ? extra || 16 : size;
    this.fx.push({ kind, x, y, z, t: 0, dur, angle, w: size, h, color, mode, extra: kind === EntityKind.Lightning ? 0 : extra });
    if (this.fx.length > 300) this.fx.shift();
  }

  // ───────────────────────── 裝備、商店、功法 ─────────────────────────

  equip(uid: string): void {
    const p = this.player;
    const idx = p.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return;
    const item = p.inventory[idx];
    const prev = p.equipped[item.slot];
    p.inventory.splice(idx, 1);
    if (prev) p.inventory.push(prev);
    p.equipped[item.slot] = item;
    this.recomputeStats();
  }

  unequip(slot: Slot): void {
    const p = this.player;
    const it = p.equipped[slot];
    if (!it || p.inventory.length >= INVENTORY_MAX) return;
    delete p.equipped[slot];
    p.inventory.push(it);
    this.recomputeStats();
  }

  sell(uid: string): number {
    const p = this.player;
    const idx = p.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return 0;
    const v = R.sellValue(p.inventory[idx]);
    p.inventory.splice(idx, 1);
    p.stones += v;
    this.bus.emit('stones', { amount: v, total: p.stones });
    return v;
  }

  buyPotion(): boolean {
    const p = this.player;
    if (p.stones < POTION_PRICE) return false;
    p.stones -= POTION_PRICE;
    p.potions++;
    this.bus.emit('potion', { remaining: p.potions });
    return true;
  }

  respecCost(): number {
    return 20 + this.player.level * 5;
  }

  respec(): boolean {
    const p = this.player;
    if (p.cls.sandbox || p.stones < this.respecCost()) return false;
    p.stones -= this.respecCost();
    p.skills = {};
    this.recomputeStats();
    return true;
  }

  allocateSkill(nodeId: string): R.AllocateCheck {
    const p = this.player;
    if (p.cls.sandbox) return { ok: false, reason: '散仙已臻圓滿' };
    const chk = R.canAllocate(p.level, p.skills, nodeId);
    if (!chk.ok) return chk;
    p.skills = R.allocate(p.level, p.skills, nodeId);
    this.recomputeStats();
    return chk;
  }

  /** 供介面顯示：目前所在區塊（測試也會用）。 */
  chunkHere() {
    return chunkAt(this.src, this.player.x, this.player.z);
  }
}
