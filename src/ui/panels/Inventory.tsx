// 儲物袋（V2 設計稿）：左側「道行」與本命飛劍、掌天瓶、養劍葫；中央四欄宣紙格（空格保持空白）；
// 下方詳情與操作（祭煉、出售、催熟靈草、溫養法寶、煉丹、服丹）。
import { useState } from 'preact/hooks';
import { SLOTS, SLOT_NAMES, TIERS, type Slot } from '../../game/content/items';
import { NATAL_SWORDS } from '../../game/content/classes';
import { HERBS, HERB_IDS, PILLS, PILL_IDS, RECIPES, VIAL_MAX_DEW, type PillId } from '../../game/content/alchemy';
import { itemPower, sellValue, type Item } from '../../game/rules/loot';
import { realmStage } from '../../game/rules/realm';
import type { HerbKind } from '../../world';
import type { Game } from '../../game/game';
import { INVENTORY_MAX } from '../../game/game';
import { drawGourdIcon, drawHerbIcon, drawItemIcon, drawNatalSwordIcon, drawPillIcon, drawVialIcon } from '../art';
import { InkCanvas } from '../components/InkCanvas';
import { Modal } from './Modal';
import { affixText, itemSummary, pct } from './format';

interface Props {
  game: Game;
  canSell: boolean;
  touch?: boolean;
  onClose: () => void;
  onChange: () => void;
  onAction: () => void;
}

type Sel =
  | { kind: 'bag'; uid: string }
  | { kind: 'slot'; slot: Slot }
  | { kind: 'herb'; id: HerbKind }
  | { kind: 'pill'; id: PillId }
  | { kind: 'vial' }
  | { kind: 'gourd' }
  | { kind: 'natal' }
  | null;

/** 儲物袋格數（四欄）：至少顯示四排宣紙格 */
const MIN_CELLS = 16;

export function InventoryPanel({ game, canSell, onClose, onChange, onAction }: Props) {
  const [sel, setSel] = useState<Sel>(null);
  const [, force] = useState(0);
  const p = game.player;
  const s = p.stats;
  const isSword = p.classId === 'sword';
  const refresh = (): void => {
    force((x) => x + 1);
    onChange();
    onAction();
  };

  // 袋中物：丹藥、靈草、法寶依序排入格子
  type Cell = { key: string; label: string; draw: (c: CanvasRenderingContext2D, w: number) => void; count?: number; tierColor?: string; sel: Sel };
  const cells: Cell[] = [];
  for (const id of PILL_IDS) {
    const n = id === 'spring_pill' ? p.potions : (p.pills[id] ?? 0);
    if (n > 0) cells.push({ key: `pill-${id}`, label: `${PILLS[id].name} ×${n}`, draw: (c, w) => drawPillIcon(c, PILLS[id].color, w, id), count: n, sel: { kind: 'pill', id } });
  }
  for (const id of HERB_IDS) {
    const n = p.herbs[id] ?? 0;
    if (n > 0) cells.push({ key: `herb-${id}`, label: `${HERBS[id].name} ×${n}`, draw: (c, w) => drawHerbIcon(c, id, w), count: n, sel: { kind: 'herb', id } });
  }
  for (const it of p.inventory) {
    cells.push({ key: it.uid, label: `${it.name}，${itemSummary(it)}`, draw: (c, w) => drawItemIcon(c, it, w), tierColor: TIERS[it.tier].color, sel: { kind: 'bag', uid: it.uid } });
  }
  const total = Math.max(MIN_CELLS, Math.ceil((cells.length + 1) / 4) * 4);
  const same = (a: Sel, b: Sel): boolean => JSON.stringify(a) === JSON.stringify(b);

  const selected: Item | undefined = sel?.kind === 'bag' ? p.inventory.find((i) => i.uid === sel.uid) : sel?.kind === 'slot' ? p.equipped[sel.slot] : undefined;
  const compare = selected && sel?.kind === 'bag' ? p.equipped[selected.slot] : undefined;
  const natal = game.natalSword();

  return (
    <Modal title="儲物袋" seal="囊" onClose={onClose}>
      <div class="inv-layout">
        <aside class="dao" aria-label="道行">
          <h3 class="frame-title">道行</h3>
          <dl class="stat-grid dao-stats">
            <dt>境界</dt>
            <dd>{realmStage(p.level)}</dd>
            <dt>氣血</dt>
            <dd>{Math.round(s.maxHp)}</dd>
            <dt>{p.cls.resource.name}</dt>
            <dd>{Math.round(s.maxRes)}</dd>
            <dt>靈石</dt>
            <dd>{p.stones}</dd>
            <dt>攻擊</dt>
            <dd>{Math.round(s.atk)}</dd>
            <dt>防禦</dt>
            <dd>{Math.round(s.def)}</dd>
            <dt>會心</dt>
            <dd>{pct(s.crit)}</dd>
          </dl>
          <div class="treasures">
            <button class="treasure" aria-pressed={same(sel, { kind: 'natal' })} onClick={() => setSel({ kind: 'natal' })} aria-label={isSword ? `本命飛劍：${natal.name}` : `本命法寶：${p.equipped.weapon?.name ?? '無'}`}>
              {isSword ? (
                <InkCanvas width={52} draw={(c, w) => drawNatalSwordIcon(c, natal.id, w)} deps={[natal.id]} />
              ) : p.equipped.weapon ? (
                <InkCanvas width={52} draw={(c, w) => drawItemIcon(c, p.equipped.weapon!, w)} deps={[p.equipped.weapon.uid]} />
              ) : (
                <span class="empty-cell" />
              )}
              <span>{isSword ? '本命飛劍' : '本命法寶'}</span>
            </button>
            <button class="treasure" aria-pressed={same(sel, { kind: 'vial' })} onClick={() => setSel({ kind: 'vial' })} aria-label={`掌天瓶：造化露 ${p.dew} 滴`}>
              <InkCanvas width={52} draw={(c, w) => drawVialIcon(c, w, p.dew)} deps={[p.dew > 0]} />
              <span>掌天瓶</span>
            </button>
            {isSword && (
              <button class="treasure" aria-pressed={same(sel, { kind: 'gourd' })} onClick={() => setSel({ kind: 'gourd' })} aria-label={`養劍葫：劍意 ${Math.floor(p.gourd)}`}>
                <InkCanvas width={52} draw={(c, w) => drawGourdIcon(c, w)} />
                <span>養劍葫</span>
              </button>
            )}
          </div>
        </aside>

        <div class="bag-col">
          <section class="equip-row" aria-label="已祭煉法寶">
            {SLOTS.map((slot) => {
              const it = p.equipped[slot];
              return (
                <button
                  key={slot}
                  class="equip-slot"
                  aria-pressed={same(sel, { kind: 'slot', slot })}
                  onClick={() => setSel({ kind: 'slot', slot })}
                  aria-label={`${SLOT_NAMES[slot]}：${it ? it.name : '空'}`}
                  title={SLOT_NAMES[slot]}
                >
                  {it ? <InkCanvas width={40} draw={(c, w) => drawItemIcon(c, it, w)} deps={[it.uid]} /> : <span class="empty-cell" />}
                  <span class="slot-name">{SLOT_NAMES[slot]}</span>
                </button>
              );
            })}
          </section>

          <div class="bag" role="group" aria-label={`儲物袋 ${p.inventory.length}/${INVENTORY_MAX}`}>
            {Array.from({ length: total }, (_, i) => {
              const c = cells[i];
              if (!c) return <span key={`empty-${i}`} class="bag-cell empty" aria-hidden="true" />;
              return (
                <button
                  key={c.key}
                  class="bag-cell"
                  aria-pressed={same(sel, c.sel)}
                  aria-label={c.label}
                  style={c.tierColor ? { borderColor: c.tierColor } : undefined}
                  onClick={() => setSel(c.sel)}
                  onDblClick={() => {
                    if (c.sel?.kind === 'bag') {
                      game.equip(c.sel.uid);
                      refresh();
                    }
                  }}
                >
                  <InkCanvas width={60} draw={c.draw} deps={[c.key]} />
                  {c.count !== undefined && <span class="count">{c.count}</span>}
                </button>
              );
            })}
          </div>
          <p class="bag-cap">
            法寶 {p.inventory.length}/{INVENTORY_MAX}
          </p>

          <section class="item-detail" aria-live="polite">
            {selected ? (
              <>
                <div class="name" style={{ color: selected.tier === 4 || selected.lingbao ? 'var(--seal-text)' : 'var(--ink)' }}>
                  {selected.name}
                </div>
                <div class="sub">
                  {itemSummary(selected)}
                  {(selected.spirit ?? 0) > 0 && `・靈性 ${selected.spirit}`}
                </div>
                <ul>
                  <li>
                    <strong>{affixText(selected.implicit)}</strong>
                  </li>
                  {selected.affixes.map((a) => (
                    <li key={a.id}>{affixText(a)}</li>
                  ))}
                  {selected.unique && <li class="unique">天道・{affixText(selected.unique)}</li>}
                </ul>
                <div class="sub">
                  品評 {itemPower(selected)}
                  {compare && `（現裝備 ${itemPower(compare)}）`}
                </div>
                <div class="row" style={{ marginTop: 6 }}>
                  {sel?.kind === 'bag' && (
                    <button
                      class="btn primary small"
                      onClick={() => {
                        game.equip(selected.uid);
                        setSel({ kind: 'slot', slot: selected.slot });
                        refresh();
                      }}
                    >
                      祭煉裝備
                    </button>
                  )}
                  {sel?.kind === 'slot' && (
                    <button
                      class="btn small"
                      disabled={p.inventory.length >= INVENTORY_MAX}
                      onClick={() => {
                        game.unequip(sel.slot);
                        setSel(null);
                        refresh();
                      }}
                    >
                      卸下
                    </button>
                  )}
                  {sel?.kind === 'bag' && canSell && (
                    <button
                      class="btn seal small"
                      onClick={() => {
                        game.sell(selected.uid);
                        setSel(null);
                        refresh();
                      }}
                    >
                      出售（{sellValue(selected)} 靈石）
                    </button>
                  )}
                </div>
                {sel?.kind === 'bag' && !canSell && <p class="sub">回到驪珠洞天坊市可向掌櫃出售法寶。</p>}
              </>
            ) : sel?.kind === 'pill' ? (
              <>
                <div class="name" style={{ color: 'var(--seal-text)' }}>
                  {PILLS[sel.id].name}
                </div>
                <p>{PILLS[sel.id].desc}</p>
                <button
                  class="btn primary small"
                  disabled={sel.id === 'spring_pill' ? p.potions <= 0 : (p.pills[sel.id] ?? 0) <= 0}
                  onClick={() => {
                    game.takePill(sel.id);
                    refresh();
                  }}
                >
                  服用
                </button>
              </>
            ) : sel?.kind === 'herb' ? (
              <>
                <div class="name" style={{ color: 'var(--stone-green)' }}>
                  {HERBS[sel.id].name}
                </div>
                <p>{HERBS[sel.id].desc}</p>
                <button
                  class="btn small"
                  disabled={p.dew < 1}
                  onClick={() => {
                    game.ripenHerb(sel.id);
                    refresh();
                  }}
                >
                  以造化露催熟（+3）
                </button>
              </>
            ) : sel?.kind === 'vial' ? (
              <>
                <div class="name">掌天瓶・參天造化露 {p.dew}/{VIAL_MAX_DEW}</div>
                <p>
                  每逢子時月圓，瓶中自凝一滴參天造化露（{game.fullMoonTonight() ? '今夜月圓' : '今夜非月圓'}）。可催熟靈草、溫養本命法寶，或作築基丹藥引。
                </p>
                <div class="row">
                  <button
                    class="btn small"
                    disabled={p.dew < 1 || !p.equipped.weapon}
                    onClick={() => {
                      game.nurtureWeapon();
                      refresh();
                    }}
                  >
                    溫養本命法寶（靈性 {p.equipped.weapon?.spirit ?? 0}）
                  </button>
                </div>
                <h4>開爐煉丹</h4>
                <div class="recipes">
                  {RECIPES.map((r) => {
                    const chk = game.canBrew(r.pill);
                    const need = Object.entries(r.herbs)
                      .map(([k, n]) => `${HERBS[k as HerbKind].name}×${n}`)
                      .concat(r.dew > 0 ? [`造化露×${r.dew}`] : [])
                      .join('、');
                    return (
                      <button
                        key={r.pill}
                        class="btn small recipe"
                        aria-disabled={!chk.ok}
                        title={chk.ok ? '開爐' : chk.reason}
                        onClick={() => {
                          game.brewPill(r.pill);
                          refresh();
                        }}
                      >
                        <strong>{PILLS[r.pill].name}</strong>
                        <span>{need}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : sel?.kind === 'gourd' ? (
              <>
                <div class="name">養劍葫・溫養劍意 {Math.floor(p.gourd)}/{game.gourdCap()}</div>
                <p>脫戰時劍意不散，收入葫中溫養；再度出手時，葫中劍意源源回流。劍氣長城一帶劍意回復加倍。</p>
              </>
            ) : sel?.kind === 'natal' ? (
              isSword ? (
                <>
                  <div class="name">本命飛劍・{natal.name}</div>
                  <p>{natal.desc}</p>
                  <div class="natal-row" role="radiogroup" aria-label="擇一本命飛劍">
                    {NATAL_SWORDS.map((n) => {
                      const ok = game.natalSwordUnlocked(n.id);
                      return (
                        <button
                          key={n.id}
                          class="natal"
                          role="radio"
                          aria-checked={p.natalSword === n.id}
                          aria-disabled={!ok}
                          title={ok ? n.desc : `第 ${n.unlock} 層解鎖`}
                          onClick={() => {
                            if (game.setNatalSword(n.id)) refresh();
                          }}
                        >
                          <InkCanvas width={40} draw={(c, w) => drawNatalSwordIcon(c, n.id, w)} />
                          <span>{n.name}</span>
                          {!ok && <small>{n.unlock} 層</small>}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div class="name">本命法寶・{p.equipped.weapon?.name ?? '尚未祭煉'}</div>
                  <p>以掌天瓶的造化露溫養本命法寶，每點靈性攻擊 +5%。目前靈性 {p.equipped.weapon?.spirit ?? 0}。</p>
                </>
              )
            ) : (
              <p class="sub">選擇一格查看詳情。雙擊法寶可直接祭煉裝備。</p>
            )}
          </section>
        </div>
      </div>
    </Modal>
  );
}
