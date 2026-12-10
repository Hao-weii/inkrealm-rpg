// 功法神通（V2 設計稿）：七大功法分支頁籤、五排縱向功法鏈（內部捲動，不被視窗底邊切斷）、悟道點。
import { useState } from 'preact/hooks';
import { BRANCHES, BRANCH_TIERS, SKILL_NODES } from '../../game/content/skilltree';
import { canAllocate, pointsAvailable } from '../../game/rules/skilltree';
import { CLASSES } from '../../game/content/classes';
import { ABILITIES } from '../../game/content/abilities';
import type { Game } from '../../game/game';
import { drawAbilityIcon, drawBranchIcon } from '../art';
import { InkCanvas } from '../components/InkCanvas';
import { Modal } from './Modal';

interface Props {
  game: Game;
  onClose: () => void;
  onChange: () => void;
  onAction: () => void;
}

/** 功法節點對應的水墨神通圖示（沒有對應者以分支朱印代替） */
const NODE_ICON: Record<string, string> = {
  'sword.cloud': 'flying_sword',
  'sword.vertical': 'sword_qi_storm',
  'sword.edge': 'sword_slash',
  'sword.heaven': 'heaven_split',
  'sword.myriad': 'wall_myriad',
  'thunder.summon': 'evil_thunder',
  'thunder.chain': 'nine_tribulation',
  'thunder.purple': 'nine_tribulation',
  'formation.mastery': 'five_element_array',
  'formation.net': 'flag_seal',
  'formation.eye': 'bee_cloud_array',
  'formation.inverse': 'five_element_array',
  'body.golden': 'golden_ward',
  'body.righteous': 'righteous_song',
  'body.vajra': 'immortal_body',
  'movement.hundred': 'golden_ward',
};

export function SkillsPanel({ game, onClose, onChange, onAction }: Props) {
  const [, force] = useState(0);
  const [msg, setMsg] = useState('');
  const p = game.player;
  const cls = CLASSES[p.classId];
  const [branch, setBranch] = useState<string>(cls.affinity[0] ?? 'sword');
  const avail = cls.sandbox ? 0 : pointsAvailable(p.level, p.skills);
  const b = BRANCHES.find((x) => x.id === branch) ?? BRANCHES[0];
  const nodes = SKILL_NODES.filter((n) => n.branch === b.id);

  return (
    <Modal
      title="功法神通"
      seal="法"
      onClose={onClose}
      extra={<span class="points">{cls.sandbox ? '散仙圓滿' : `悟道點：${avail}`}</span>}
    >
      <div class="ability-strip" aria-label="本流派神通">
        {[cls.basic, ...cls.slots, cls.guard].map((id, i) => {
          const a = ABILITIES[id];
          return (
            <div key={id} class="ability-chip" title={`${a.desc}${a.cost > 0 ? `（${cls.resource.name} ${a.cost}）` : ''}`}>
              <InkCanvas width={34} draw={(c, w) => drawAbilityIcon(c, id, w)} label={a.name} />
              <span>
                <small>{i === 0 ? '普攻' : i === 5 ? '守勢' : `神通 ${i}`}</small>
                {a.name}
              </span>
            </div>
          );
        })}
      </div>

      <div class="branch-tabs" role="tablist" aria-label="七大功法分支">
        {BRANCHES.map((x) => (
          <button
            key={x.id}
            role="tab"
            class={`tab ${x.id === b.id ? 'active' : ''}`}
            aria-selected={x.id === b.id}
            onClick={() => {
              setBranch(x.id);
              onAction();
            }}
          >
            {x.name}
          </button>
        ))}
      </div>
      <p class="skill-msg" aria-live="polite">
        {cls.sandbox ? '散仙天生大乘，七大功法皆已圓滿。' : '每升一層得一點悟道點；同分支投入越多，越能參悟高階功法。'}
        {msg && <span style={{ color: 'var(--seal-text)', marginLeft: 10 }}>{msg}</span>}
      </p>

      <div class="tree" role="tabpanel" aria-label={`${b.name}功法`}>
        {Array.from({ length: BRANCH_TIERS }, (_, tier) => (
          <div class="tier-row" key={tier} data-tier={tier}>
            {nodes
              .filter((n) => n.tier === tier)
              .map((n) => {
                const rank = p.skills[n.id] ?? 0;
                const chk = canAllocate(p.level, p.skills, n.id);
                const maxed = rank >= n.maxRank;
                const locked = !chk.ok && rank === 0 && !maxed;
                const icon = NODE_ICON[n.id];
                return (
                  <button
                    key={n.id}
                    class={`node ${maxed ? 'maxed' : ''} ${locked ? 'locked' : ''}`}
                    data-tier={tier}
                    aria-disabled={!chk.ok}
                    aria-label={`${n.name}，第 ${tier + 1} 階，Lv.${rank}/${n.maxRank}，${n.desc}${chk.ok ? '' : `，${chk.reason}`}`}
                    title={chk.ok ? '點擊修習' : chk.reason}
                    onClick={() => {
                      const r = game.allocateSkill(n.id);
                      if (!r.ok) setMsg(r.reason);
                      else {
                        setMsg('');
                        onAction();
                      }
                      force((x) => x + 1);
                      onChange();
                    }}
                  >
                    <InkCanvas width={40} draw={(c, w) => (icon ? drawAbilityIcon(c, icon, w) : drawBranchIcon(c, b.name[0], b.color, w))} deps={[n.id]} />
                    <span class="node-text">
                      <span class="nm">{n.name}</span>
                      <span class="lv">
                        Lv.{rank}/{n.maxRank}
                      </span>
                      <span class="desc">{n.desc}</span>
                    </span>
                  </button>
                );
              })}
          </div>
        ))}
      </div>
    </Modal>
  );
}
