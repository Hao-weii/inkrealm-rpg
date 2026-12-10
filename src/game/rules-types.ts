// 讓 game 層型別檔集中引用規則層型別。
export type { Brain } from './rules/monster';
export type { ClassId, Element, Mods, Stats, StatusEffect } from './rules/types';
export type { Item } from './rules/loot';
export type { SkillRanks } from './rules/skilltree';
export type { StatusApply } from './content/abilities';
