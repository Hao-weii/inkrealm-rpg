// 功法神通樹的配點規則。
import { SKILL_NODES, SKILL_NODE_MAP, TIER_REQUIREMENT } from '../content/skilltree';
import { skillPointsForLevel } from './realm';
import type { Mods } from './types';

export type SkillRanks = Record<string, number>;

export function pointsSpent(ranks: SkillRanks): number {
  let s = 0;
  for (const k in ranks) s += ranks[k] ?? 0;
  return s;
}

export function branchPoints(ranks: SkillRanks, branch: string): number {
  let s = 0;
  for (const n of SKILL_NODES) if (n.branch === branch) s += ranks[n.id] ?? 0;
  return s;
}

export function pointsAvailable(level: number, ranks: SkillRanks): number {
  return skillPointsForLevel(level) - pointsSpent(ranks);
}

export type AllocateCheck = { ok: true } | { ok: false; reason: string };

export function canAllocate(level: number, ranks: SkillRanks, nodeId: string): AllocateCheck {
  const node = SKILL_NODE_MAP[nodeId];
  if (!node) return { ok: false, reason: '無此功法' };
  if (pointsAvailable(level, ranks) <= 0) return { ok: false, reason: '功法點數不足' };
  const cur = ranks[nodeId] ?? 0;
  if (cur >= node.maxRank) return { ok: false, reason: '已臻圓滿' };
  // 計算時排除本節點與更高階節點，避免自己滿足自己的門檻
  let lower = 0;
  for (const n of SKILL_NODES) if (n.branch === node.branch && n.tier < node.tier) lower += ranks[n.id] ?? 0;
  if (lower < node.tier * TIER_REQUIREMENT) return { ok: false, reason: `需先於此分支投入 ${node.tier * TIER_REQUIREMENT} 點` };
  if (node.requires && (ranks[node.requires] ?? 0) <= 0) return { ok: false, reason: `需先修習「${SKILL_NODE_MAP[node.requires].name}」` };
  return { ok: true };
}

export function allocate(level: number, ranks: SkillRanks, nodeId: string): SkillRanks {
  const chk = canAllocate(level, ranks, nodeId);
  if (!chk.ok) throw new Error(chk.reason);
  return { ...ranks, [nodeId]: (ranks[nodeId] ?? 0) + 1 };
}

/** 滿級全解鎖（散仙沙盒）。 */
export function fullRanks(): SkillRanks {
  const r: SkillRanks = {};
  for (const n of SKILL_NODES) r[n.id] = n.maxRank;
  return r;
}

export function skillMods(ranks: SkillRanks): Mods {
  const m: Mods = {};
  for (const n of SKILL_NODES) {
    const r = ranks[n.id] ?? 0;
    if (r <= 0) continue;
    for (const k in n.perRank) m[k] = (m[k] ?? 0) + n.perRank[k] * Math.min(r, n.maxRank);
  }
  return m;
}

/** 清除無效配點（版本變動後的存檔）。 */
export function sanitizeRanks(level: number, ranks: SkillRanks): SkillRanks {
  const out: SkillRanks = {};
  const ordered = [...SKILL_NODES].sort((a, b) => a.tier - b.tier);
  for (const n of ordered) {
    const want = Math.max(0, Math.floor(ranks[n.id] ?? 0));
    for (let i = 0; i < want; i++) {
      if (!canAllocate(level, out, n.id).ok) break;
      out[n.id] = (out[n.id] ?? 0) + 1;
    }
  }
  return out;
}
