// 妖獸屬性與狀態機（純邏輯）。
import type { MonsterAttack, MonsterDef } from '../content/monsters';
import { ELEMENTS, zeroElements, type Stats } from './types';
import { clampLevel } from './realm';

export function monsterStats(def: MonsterDef, level: number): Stats {
  const L = clampLevel(level);
  const resist = zeroElements();
  for (const e of ELEMENTS) resist[e] = def.resist?.[e] ?? 0;
  return {
    maxHp: Math.round((30 + 14 * L + 0.9 * L * L) * def.hpMul),
    maxRes: 0,
    atk: (5 + 2.4 * L) * def.atkMul,
    def: (3 + 1.6 * L) * def.defMul,
    crit: def.boss ? 0.1 : 0.05,
    critDmg: 1.5,
    speed: def.speed,
    cdr: 0,
    hpRegen: 0,
    resRegen: 0,
    lifesteal: 0,
    armorPen: 0,
    resist,
    dmgBonus: zeroElements(),
    magicFind: 0,
  };
}

export type AIState = 'idle' | 'wander' | 'chase' | 'telegraph' | 'attack' | 'recover' | 'disabled' | 'return' | 'dead';

export interface Brain {
  state: AIState;
  timer: number;
  attackCd: number;
  attackIndex: number;
  home: [number, number];
  wanderTarget: [number, number] | null;
  /** 預警鎖定的攻擊落點 */
  lockedTarget: [number, number] | null;
  facing: number;
}

export function createBrain(home: [number, number], facing = 0): Brain {
  return { state: 'idle', timer: 1, attackCd: 0.5, attackIndex: 0, home: [home[0], home[1]], wanderTarget: null, lockedTarget: null, facing };
}

export interface AIContext {
  dt: number;
  pos: [number, number];
  target: [number, number] | null;
  def: MonsterDef;
  rand: () => number;
  /** 子時狂暴 */
  enraged: boolean;
  disabled: boolean;
  hpFrac: number;
}

export type AIEvent =
  | { type: 'telegraph'; attack: MonsterAttack; at: [number, number]; duration: number }
  | { type: 'attack'; attack: MonsterAttack; at: [number, number] }
  | { type: 'aggro' };

export interface AIOutput {
  /** 單位方向向量，null 表示不動 */
  move: [number, number] | null;
  speedMul: number;
  events: AIEvent[];
}

const dist = (a: [number, number], b: [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dirTo = (a: [number, number], b: [number, number]): [number, number] => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l = Math.hypot(dx, dz);
  return l > 1e-6 ? [dx / l, dz / l] : [0, 0];
};

export const ENRAGE_TELEGRAPH_MUL = 0.7;
export const ENRAGE_COOLDOWN_MUL = 0.6;
export const ENRAGE_SPEED_MUL = 1.3;

export function stepBrain(b: Brain, ctx: AIContext): AIOutput {
  const out: AIOutput = { move: null, speedMul: 1, events: [] };
  if (b.state === 'dead') return out;
  const { dt, pos, target, def } = ctx;
  b.attackCd = Math.max(0, b.attackCd - dt);
  b.timer -= dt;
  const speedMul = ctx.enraged ? ENRAGE_SPEED_MUL : 1;
  const aggroR = def.aggro * (ctx.enraged ? 1.5 : 1);

  if (ctx.disabled) {
    if (b.state !== 'disabled') b.lockedTarget = null;
    b.state = 'disabled';
    return out;
  }
  if (b.state === 'disabled') {
    b.state = target ? 'chase' : 'idle';
    b.timer = 0.3;
  }

  const dTarget = target ? dist(pos, target) : Infinity;
  const dHome = dist(pos, b.home);
  const attack = def.attacks[b.attackIndex % def.attacks.length];

  switch (b.state) {
    case 'idle': {
      if (dTarget < aggroR) {
        b.state = 'chase';
        out.events.push({ type: 'aggro' });
        break;
      }
      if (b.timer <= 0) {
        const a = ctx.rand() * Math.PI * 2;
        const r = 3 + ctx.rand() * 8;
        b.wanderTarget = [b.home[0] + Math.cos(a) * r, b.home[1] + Math.sin(a) * r];
        b.state = 'wander';
        b.timer = 6;
      }
      break;
    }
    case 'wander': {
      if (dTarget < aggroR) {
        b.state = 'chase';
        out.events.push({ type: 'aggro' });
        break;
      }
      if (!b.wanderTarget || dist(pos, b.wanderTarget) < 0.8 || b.timer <= 0) {
        b.state = 'idle';
        b.timer = 1 + ctx.rand() * 3;
        break;
      }
      out.move = dirTo(pos, b.wanderTarget);
      out.speedMul = 0.4;
      break;
    }
    case 'chase': {
      if (!target || dHome > def.leash * (ctx.enraged ? 1.5 : 1)) {
        b.state = 'return';
        break;
      }
      if (dTarget <= attack.range && b.attackCd <= 0) {
        const dur = attack.telegraph * (ctx.enraged ? ENRAGE_TELEGRAPH_MUL : 1);
        b.state = 'telegraph';
        b.timer = dur;
        // 遠程與衝鋒鎖定玩家當下位置；近戰與重擊鎖在自身周圍
        b.lockedTarget = attack.kind === 'ranged' || attack.kind === 'charge' ? [target[0], target[1]] : [pos[0], pos[1]];
        const at: [number, number] = attack.kind === 'melee' ? [pos[0], pos[1]] : b.lockedTarget;
        out.events.push({ type: 'telegraph', attack, at, duration: dur });
        break;
      }
      if (dTarget > attack.range * 0.8) {
        out.move = dirTo(pos, target);
        out.speedMul = speedMul;
      }
      break;
    }
    case 'telegraph': {
      if (b.timer <= 0) {
        b.state = 'attack';
        out.events.push({ type: 'attack', attack, at: b.lockedTarget ?? [pos[0], pos[1]] });
        b.state = 'recover';
        b.timer = attack.recover;
        b.attackCd = attack.cooldown * (ctx.enraged ? ENRAGE_COOLDOWN_MUL : 1);
        b.attackIndex++;
      }
      break;
    }
    case 'attack':
    case 'recover': {
      if (b.timer <= 0) {
        b.state = target ? 'chase' : 'idle';
        b.lockedTarget = null;
      }
      break;
    }
    case 'return': {
      if (dHome < 1.5) {
        b.state = 'idle';
        b.timer = 1;
        break;
      }
      if (target && dTarget < aggroR * 0.6 && dHome < def.leash) {
        b.state = 'chase';
        break;
      }
      out.move = dirTo(pos, b.home);
      out.speedMul = 1.2;
      break;
    }
  }
  if (out.move && (out.move[0] !== 0 || out.move[1] !== 0)) b.facing = Math.atan2(out.move[1], out.move[0]);
  else if (target && (b.state === 'chase' || b.state === 'telegraph')) {
    const d = dirTo(pos, target);
    if (b.state === 'chase') b.facing = Math.atan2(d[1], d[0]);
  }
  return out;
}

export function killBrain(b: Brain): void {
  b.state = 'dead';
  b.lockedTarget = null;
}
