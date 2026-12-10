// 把遊戲狀態轉成渲染層的 RenderFrame。
import { DecalKind, EntityAction, EntityKind, EntityMode, type Camera, type Decal, type EntityInstance, type PointLight, type RenderFrame } from '../gfx';
import { CHUNK_WORLD } from '../world';
import { TIERS } from './content/items';
import { HERBS, HERB_IDS } from './content/alchemy';
import { GLYPHS } from './content/abilities';
import type { MonsterBody } from './content/monsters';
import { CLASS_IDS } from './content/classes';
import { MERCHANT_POS, type Game } from './game';
import { skyNight } from './time';
import type { PlayerAction } from './types';

const ACTION_CODE: Record<PlayerAction, number> = {
  idle: EntityAction.None,
  swing: EntityAction.Swing,
  thrust: EntityAction.Thrust,
  cast: EntityAction.Cast,
  guard: EntityAction.Guard,
  dodge: EntityAction.Dodge,
};

/** 平滑的動作進度：0–1，以 smoothstep 去掉線性起止的生硬感（命中當幀仍為 0）。 */
export function actionProgress(t: number, dur: number): number {
  if (dur <= 0) return 0;
  const x = Math.min(1, Math.max(0, t / dur));
  return x * x * (3 - 2 * x);
}

const BODY_KIND: Record<MonsterBody, number> = {
  beast: EntityKind.Beast,
  ape: EntityKind.Ape,
  bird: EntityKind.Bird,
  serpent: EntityKind.Serpent,
  wisp: EntityKind.Wisp,
  golem: EntityKind.Golem,
  toad: EntityKind.Toad,
  deer: EntityKind.Deer,
  blade: EntityKind.Blade,
};
const CORE_H: Record<MonsterBody, number> = {
  beast: 0.5, ape: 0.55, bird: 0.55, serpent: 0.42, wisp: 0.6, golem: 0.5, toad: 0.32, deer: 0.5, blade: 0.32,
};

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function ent(partial: Partial<EntityInstance> & Pick<EntityInstance, 'x' | 'y' | 'z' | 'w' | 'h' | 'kind'>): EntityInstance {
  return { color: [1, 1, 1], angle: 1, phase: 0, flash: 0, extra: 0, coreH: 0, alpha: 1, mode: EntityMode.Upright, ...partial };
}

const glyphIdx = (g?: string): number => Math.max(0, GLYPHS.indexOf((g ?? '定') as (typeof GLYPHS)[number]));

export function buildFrame(game: Game, camera: Camera, realTime: number): RenderFrame {
  const p = game.player;
  const entities: EntityInstance[] = [];
  const decals: Decal[] = [];
  const lights: PointLight[] = [];
  const right = camera.right;
  const camUp = camera.up;
  const faceSign = (ang: number): number => (Math.cos(ang) * right[0] + Math.sin(ang) * right[2] >= 0 ? 1 : -1);

  // 玩家
  if (p.alive || p.deathT > 2) {
    entities.push(
      ent({
        x: p.x, y: p.y, z: p.z, w: 1.5, h: 2.4, kind: EntityKind.Cultivator,
        color: p.cls.robe, angle: faceSign(p.facing), phase: p.animPhase, flash: p.flash,
        extra: CLASS_IDS.indexOf(p.classId), alpha: p.iframes > 0 && p.dodgeT > 0 ? 0.55 : 1,
        action: ACTION_CODE[p.action],
        actionT: actionProgress(p.actionT, p.actionDur),
        actionSide: p.actionSide,
        // 動作中面向出手方向，平時面向移動方向
        yaw: p.action !== 'idle' ? p.actionDir : p.facing,
      }),
    );
  } else {
    // 兵解：墨散
    entities.push(ent({ x: p.x, y: p.y + 1, z: p.z, w: 3, h: 3, kind: EntityKind.InkBurst, color: [0.1, 0.1, 0.1], phase: Math.min(0.95, (3 - p.deathT) / 1), mode: EntityMode.Facing, extra: 0.3 }));
  }
  if (p.statuses.some((s) => s.kind === 'shield')) {
    entities.push(ent({ x: p.x, y: p.y + 0.1, z: p.z, w: 2.6, h: 2.8, kind: EntityKind.Shield, color: [0.95, 0.82, 0.45], alpha: 0.7 }));
  }
  // 神行百變符：繞身飛旋的黃符
  if (p.cautiousT > 0 && p.alive) {
    for (let k = 0; k < 3; k++) {
      const a = realTime * 5 + (k / 3) * Math.PI * 2;
      entities.push(ent({ x: p.x + Math.cos(a) * 1.1, y: p.y + 1.3 + Math.sin(a * 2) * 0.2, z: p.z + Math.sin(a) * 1.1, w: 0.9, h: 0.9, kind: EntityKind.Talisman, color: [0.95, 0.85, 0.55], phase: realTime * 0.3 + k, mode: EntityMode.Facing, alpha: Math.min(1, p.cautiousT) }));
    }
  }
  lights.push({ x: p.x, y: p.y + 2, z: p.z, radius: 11 });

  // 坊市掌櫃
  if (game.src.realm === 'overworld') {
    const mx = MERCHANT_POS[0];
    const mz = MERCHANT_POS[1];
    if (Math.hypot(mx - p.x, mz - p.z) < 200) {
      entities.push(ent({ x: mx, y: game.groundY(mx, mz), z: mz, w: 1.5, h: 2.4, kind: EntityKind.Cultivator, color: [0.55, 0.45, 0.35], angle: -1, phase: realTime * 0.5, extra: 4 }));
      lights.push({ x: mx, y: game.groundY(mx, mz) + 2, z: mz, radius: 8 });
    }
  }

  // 靈草與血色禁制（只看玩家附近的區塊）
  if (game.src.realm === 'overworld') {
    const cx = Math.floor(p.x / CHUNK_WORLD);
    const cz = Math.floor(p.z / CHUNK_WORLD);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = game.src.getChunk(cx + dx, cz + dz);
        c.herbs.forEach((h, i) => {
          if (!game.herbAvailable(`${c.key}*${i}`) || Math.hypot(h.x - p.x, h.z - p.z) > 70) return;
          entities.push(ent({ x: h.x, y: game.groundY(h.x, h.z), z: h.z, w: 1.4, h: 1.4, kind: EntityKind.Herb, color: HERBS[h.kind].tint, phase: h.seed % 97, extra: HERB_IDS.indexOf(h.kind) }));
          lights.push({ x: h.x, y: game.groundY(h.x, h.z) + 0.8, z: h.z, radius: 4 });
        });
        c.hazards.forEach((h, i) => {
          if (game.hazardArmed(`${c.key}!${i}`) || Math.hypot(h.x - p.x, h.z - p.z) > 30) return;
          decals.push({ x: h.x, z: h.z, radius: h.radius, kind: DecalKind.Hazard, progress: -1, angle: 0, arc: 0, alpha: 1 });
        });
      }
    }
  }
  for (const h of game.hazards) {
    decals.unshift({ x: h.x, z: h.z, radius: h.radius, kind: DecalKind.Hazard, progress: 1 - Math.max(0, h.t) / h.dur, angle: 0, arc: 0, alpha: 1 });
  }
  if (game.dungeon) {
    for (const r of game.dungeon.rifts) {
      if (Math.hypot(r.x - p.x, r.z - p.z) > 60) continue;
      decals.push({ x: r.x, z: r.z, radius: r.radius + 2.5, kind: DecalKind.Rift, progress: 1, angle: 0, arc: 0, alpha: 1 });
      lights.push({ x: r.x, y: game.groundY(r.x, r.z) + 2, z: r.z, radius: 6 });
    }
  }

  // 妖獸
  for (const m of game.monsters) {
    const body = m.def.body;
    const h = m.def.size * 2.2;
    const fade = m.alive ? 1 : Math.max(0, 1 - m.deathT / 1.2);
    entities.push(
      ent({
        x: m.x, y: m.y, z: m.z, w: h * 1.6, h, kind: BODY_KIND[body], color: m.def.tint,
        angle: faceSign(m.brain.facing), phase: m.animPhase + realTime * (body === 'bird' || body === 'wisp' ? 2 : 0.3),
        flash: m.flash, coreH: CORE_H[body], alpha: fade,
        yaw: m.brain.facing,
        action: m.dash ? EntityAction.Lunge : m.telegraph ? EntityAction.Windup : EntityAction.None,
        actionT: m.telegraph ? 1 - Math.max(0, m.telegraph.t) / m.telegraph.dur : 0,
      }),
    );
    if (m.telegraph && m.alive) {
      const t = m.telegraph;
      const prog = 1 - Math.max(0, t.t) / t.dur;
      const k = t.attack.kind;
      if (k === 'slam') decals.push({ x: t.at[0], z: t.at[1], radius: t.attack.radius, kind: DecalKind.Telegraph, progress: prog, angle: 0, arc: 0, alpha: 1 });
      else if (k === 'melee') decals.push({ x: m.x, z: m.z, radius: t.attack.range + m.def.size * 0.5, kind: DecalKind.Telegraph, progress: prog, angle: 0, arc: 0, alpha: 0.9 });
      else {
        const len = Math.hypot(t.at[0] - m.x, t.at[1] - m.z) + 2;
        decals.push({ x: m.x, z: m.z, radius: Math.max(len, 4), kind: DecalKind.TelegraphCone, progress: prog, angle: t.dir, arc: k === 'charge' ? 0.35 : 0.22, alpha: 1 });
      }
    }
  }

  // 彈道
  for (const pr of game.projectiles) {
    const d3: [number, number, number] = [pr.dx, 0, pr.dz];
    const sx = d3[0] * right[0] + d3[2] * right[2];
    const sy = d3[0] * camUp[0] + d3[1] * camUp[1] + d3[2] * camUp[2];
    const dir = pr.dir3 ?? [pr.dx, 0, pr.dz];
    // 螢幕空間角度改用真正的 3D 飛行方向（含御劍弧線的俯仰與側擺）
    const sx3 = dir[0] * right[0] + dir[1] * right[1] + dir[2] * right[2];
    const sy3 = dir[0] * camUp[0] + dir[1] * camUp[1] + dir[2] * camUp[2];
    const big = pr.renderKind === EntityKind.PalmWave ? 3 : pr.renderKind === EntityKind.FireOrb ? 1.6 : 1.8;
    entities.push(ent({
      x: pr.x, y: pr.y, z: pr.z, w: big, h: big, kind: pr.renderKind, color: pr.color,
      angle: Math.hypot(sx3, sy3) > 1e-3 ? Math.atan2(sy3, sx3) : Math.atan2(sy, sx), phase: pr.traveled * 0.1, mode: EntityMode.Facing,
      yaw: Math.atan2(dir[2], dir[0]), dir: [dir[0], dir[1], dir[2]], trail: pr.trail ? pr.trail.map((q) => [q[0], q[1], q[2]] as [number, number, number]) : undefined,
    }));
    if (pr.element === 'fire') lights.push({ x: pr.x, y: pr.y, z: pr.z, radius: 6 });
  }

  // 天雷、陣法、陷阱
  for (const s of game.strikes) {
    const prog = 1 - s.t / s.total;
    const a = s.ability;
    if (a.glyph) {
      if (s.lead) decals.push({ x: s.x, z: s.z, radius: s.radius, kind: DecalKind.Glyph, progress: prog, angle: 0, arc: glyphIdx(a.glyph), alpha: 1 });
    } else if (a.visual === 'swordrain') {
      if (s.lead) decals.push({ x: s.x, z: s.z, radius: a.spread ?? s.radius, kind: DecalKind.Range, progress: prog, angle: 0, arc: 0, alpha: 0.9 });
    } else {
      decals.push({ x: s.x, z: s.z, radius: s.radius, kind: a.element === 'yin' ? DecalKind.Seal : DecalKind.Range, progress: prog, angle: 0, arc: 0, alpha: 0.8 });
    }
    if (a.visual === 'mountain' && s.lead) {
      const gy = game.groundY(s.x, s.z);
      entities.push(ent({ x: s.x, y: gy, z: s.z, w: s.radius * 2.6, h: s.radius * 2.2, kind: EntityKind.Mountain, color: [0.42, 0.44, 0.46], phase: prog }));
    }
  }
  for (const z of game.zones) {
    const a = z.ability;
    const fade = Math.min(1, z.t, (z.total - z.t) * 4 + 0.2);
    if (a.visual === 'bees') {
      // 青竹蜂雲劍陣：環身飛旋的青竹小劍
      const n = 9;
      for (let k = 0; k < n; k++) {
        const ang = realTime * 2.6 + (k / n) * Math.PI * 2;
        const r = z.radius * (0.55 + 0.25 * Math.sin(realTime * 1.7 + k));
        const tx = -Math.sin(ang);
        const tz = Math.cos(ang);
        const sx = tx * right[0] + tz * right[2];
        const sy = tx * camUp[0] + tz * camUp[2];
        const by = p.y + 1.1 + Math.sin(ang * 3) * 0.3;
        // 環繞飛劍的切線方向與兩點短拖尾（沿圓周往回取樣）
        const back = (dt: number): [number, number, number] => {
          const a2 = ang - dt * 2.6;
          return [z.x + Math.cos(a2) * r, p.y + 1.1 + Math.sin(a2 * 3) * 0.3, z.z + Math.sin(a2) * r];
        };
        entities.push(ent({
          x: z.x + Math.cos(ang) * r, y: by, z: z.z + Math.sin(ang) * r, w: 1.3, h: 1.3, kind: EntityKind.FlyingSword, color: [0.42, 0.66, 0.5],
          angle: Math.atan2(sy, sx), mode: EntityMode.Facing, alpha: fade,
          yaw: Math.atan2(tz, tx), dir: [tx, 0, tz], trail: [back(0.04), back(0.08), back(0.12)],
        }));
      }
      decals.push({ x: z.x, z: z.z, radius: z.radius, kind: DecalKind.Range, progress: 1, angle: 0, arc: 0, alpha: 0.6 * fade });
    } else if (a.visual === 'array') {
      decals.push({ x: z.x, z: z.z, radius: z.radius, kind: DecalKind.FiveElements, progress: 1, angle: 0, arc: 0, alpha: fade });
    } else if (a.glyph) {
      decals.push({ x: z.x, z: z.z, radius: z.radius, kind: DecalKind.Glyph, progress: 1, angle: 0, arc: glyphIdx(a.glyph), alpha: fade });
    } else {
      decals.push({ x: z.x, z: z.z, radius: z.radius, kind: DecalKind.Bagua, progress: 1, angle: 0, arc: 0, alpha: fade });
    }
  }
  for (const t of game.traps) decals.push({ x: t.x, z: t.z, radius: t.radius * 0.6, kind: DecalKind.Trap, progress: 1, angle: 0, arc: 0, alpha: 0.8 });

  // 特效
  for (const f of game.fx) {
    const prog = f.t / f.dur;
    if (f.kind === EntityKind.Lightning) {
      entities.push(ent({ x: f.x, y: f.y, z: f.z, w: f.w, h: f.h, kind: f.kind, color: f.color, alpha: 1 - prog }));
      lights.push({ x: f.x, y: f.y + 3, z: f.z, radius: 14 * (1 - prog) });
      continue;
    }
    const fe = ent({ x: f.x, y: f.y, z: f.z, w: f.w, h: f.w, kind: f.kind, color: f.color, angle: f.angle, phase: prog, mode: f.mode, extra: f.extra, alpha: f.kind === EntityKind.Shield ? 1 - prog : 1 });
    // 劍雨落劍：垂直向下的飛劍
    if (f.kind === EntityKind.FlyingSword) {
      fe.dir = [0, -1, 0];
      fe.trail = [[f.x, f.y + 0.8, f.z], [f.x, f.y + 1.6, f.z], [f.x, f.y + 2.4, f.z]];
    }
    // 刀光：extra 為揮劍側，轉成 actionSide 供渲染端判斷掃掠方向
    if (f.kind === EntityKind.Slash) {
      fe.actionSide = f.extra < 0 ? -1 : 1;
      fe.actionT = prog;
    }
    entities.push(fe);
  }

  // 掉落
  for (const d of game.drops) {
    if (d.kind === 'stones') {
      entities.push(ent({ x: d.x, y: d.y + 0.4, z: d.z, w: 0.7, h: 0.7, kind: EntityKind.SpiritStone, color: [0.45, 0.8, 0.62], phase: d.id, mode: EntityMode.Facing }));
    } else if (d.item) {
      entities.push(ent({ x: d.x, y: d.y, z: d.z, w: 1.2, h: 3.2, kind: EntityKind.Loot, color: hexToRgb(TIERS[d.item.tier].color), alpha: 0.9 }));
    }
  }

  // 兵解處
  if (game.corpse && game.src.realm === 'overworld') {
    const c = game.corpse;
    if (Math.hypot(c.x - p.x, c.z - p.z) < 220) {
      entities.push(ent({ x: c.x, y: game.groundY(c.x, c.z), z: c.z, w: 1.6, h: 1.8, kind: EntityKind.Corpse, color: [0.7, 0.68, 0.62] }));
      decals.push({ x: c.x, z: c.z, radius: 2.2, kind: DecalKind.Corpse, progress: 1, angle: 0, arc: 0, alpha: 1 });
    }
  }

  const night = skyNight(game.timeOfDay);
  return {
    camera,
    time: realTime,
    timeOfDay: game.timeOfDay,
    entities,
    decals,
    lights: night > 0 ? lights : [],
    danger: game.midnight ? 1 : 0,
    hurt: Math.min(1, p.hurtT + (p.alive ? Math.max(0, 0.3 - p.hp / p.stats.maxHp) * 2 : 1)),
  };
}
