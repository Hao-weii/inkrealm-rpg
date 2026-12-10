// 仙門坊市：買回春丹、洗髓重修、開啟儲物袋出售法寶。
import { useState } from 'preact/hooks';
import { POTION_PRICE, type Game } from '../../game/game';
import { drawPotionIcon } from '../art';
import { InkCanvas } from '../components/InkCanvas';
import { Modal } from './Modal';
import { sellValue } from '../../game/rules/loot';

interface Props {
  game: Game;
  onClose: () => void;
  onOpenInventory: () => void;
  onChange: () => void;
  onAction: () => void;
}

export function ShopPanel({ game, onClose, onOpenInventory, onChange, onAction }: Props) {
  const [, force] = useState(0);
  const [msg, setMsg] = useState('');
  const p = game.player;
  const done = (text: string): void => {
    setMsg(text);
    force((x) => x + 1);
    onChange();
    onAction();
  };
  const junk = p.inventory.filter((i) => i.tier === 0);
  return (
    <Modal title="驪珠洞天坊市" seal="市" onClose={onClose}>
      <p>掌櫃拱手：「道友遠來辛苦。靈石在手，丹藥法寶任選。」</p>
      <p>
        身上靈石：<strong>{p.stones}</strong>
      </p>
      <div class="row" style={{ gap: 16, alignItems: 'flex-start' }}>
        <div class="row" style={{ gap: 8 }}>
          <InkCanvas width={56} draw={(c, w) => drawPotionIcon(c, w)} label="回春丹" />
          <div>
            <strong>回春丹</strong>（現有 {p.potions}）
            <br />
            立即回復 45% 氣血。按 R 服用。
            <br />
            <button class="btn small" disabled={p.stones < POTION_PRICE} onClick={() => done(game.buyPotion() ? '購得回春丹一枚' : '靈石不足')}>
              購買（{POTION_PRICE} 靈石）
            </button>
          </div>
        </div>
        {!p.cls.sandbox && (
          <div>
            <strong>洗髓伐脈</strong>
            <br />
            散去全部功法點重新修習。
            <br />
            <button class="btn small seal" disabled={p.stones < game.respecCost()} onClick={() => done(game.respec() ? '經脈已重塑，功法點全數歸還' : '靈石不足')}>
              洗髓（{game.respecCost()} 靈石）
            </button>
          </div>
        )}
        <div>
          <strong>出售法寶</strong>
          <br />
          在儲物袋中選擇法寶出售。
          <br />
          <div class="row">
            <button class="btn small" onClick={onOpenInventory}>
              開啟儲物袋
            </button>
            <button
              class="btn small"
              disabled={junk.length === 0}
              onClick={() => {
                const total = junk.reduce((s, i) => s + sellValue(i), 0);
                junk.forEach((i) => game.sell(i.uid));
                done(`售出凡品 ${junk.length} 件，得 ${total} 靈石`);
              }}
            >
              一鍵出售凡品（{junk.length}）
            </button>
          </div>
        </div>
      </div>
      <p aria-live="polite" style={{ color: 'var(--stone-green)', minHeight: '1.5em' }}>
        {msg}
      </p>
    </Modal>
  );
}
