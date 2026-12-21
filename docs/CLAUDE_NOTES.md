# Claude 交接筆記（非視覺任務：#2、#3、#4 HUD、#5/#6 資料）

未動到 `src/ui/art.ts`、`src/gfx/shaders/*`、`src/gfx/renderer.ts`。`npm run typecheck`、`npm test`（10 檔、132 項）與 `vite build` 皆通過。

## #2 流派文案去除小說書名

- `src/game/content/classes.ts`：`lineage` 改成遊戲世界內的師承稱號，符陣雙修的 `title` 從「韓立謹慎流」改為「藏鋒謹慎流」。
  - 劍修：孤城劍脈・劍氣長城一脈
  - 符陣：青竹符陣・藏鋒謹慎流
  - 儒修：書院浩然・文聖一脈・言出法隨
  - 散仙：十四境逍遙・大乘巔峰・滿級沙盒
- `src/ui/screens/TitleScreen.tsx`：標題與 `aria-label` 改成 `名稱・師承・稱號`。
- 新測試會擋住玩家可見文案裡出現「劍來／凡人修仙／《凡人》／韓立」。程式註解不受影響。

## #3 仙俠配樂（仍然零音檔）

- **`src/audio/score.ts`（新檔，純函式，可在 Node 測試）**：作曲器以四小節為一句，依起承轉合排列：A、A 的變奏（模進、節奏分割或尾音倒影）、對比句 B、收回主音的合句。同一種子會產生同一首曲子。
  - 六種情境：`title`（宮調、洞簫、古琴泛音）、`town`（徵調、竹笛、古箏流水音型、木魚）、`wild`（羽調、洞簫、古琴走手滑音）、`combat`（商調、108 bpm、古箏十六分音符固定音型、戰鼓）、`midnight`（低音羽調、心跳鼓、遠鐘）、`abyss`（角調、古琴獨奏、深沉鋪底、磬）。
  - 進入新情境時，第一句只有伴奏當前奏；每三句有一句由古琴接手旋律當間奏。
  - `chooseMood()` 的優先序：選單 → 戰鬥（含攻城、首領）→ 秘境 → 子時 → 坊市 → 荒野。
- **`src/audio/synth.ts`** 新增以下聲部，都用絕對時間排程：
  - `flute()`：洞簫／竹笛，有氣聲、起音吐氣、倚音滑入與延遲揉音
  - `guqin()`：暗沉撥弦加琴身共鳴、走手滑音、吟猱
  - `qinHarmonic()`、`zheng()`、`pad()`（雙鋸齒微走音、緩慢低通、長釋放）、`rim()`
  - `chime`、`woodblock`、`drum` 多了選填的 `at` 與 `dest` 參數，舊的呼叫方式照常可用。
- **`src/audio/director.ts`** 改用前瞻排程器（每 120ms 檢查一次，預排 0.5 秒）。每個小節各有自己的 GainNode，進出戰鬥或回選單這類急轉時，會淡出已排好的音並馬上接上新樂句。戰鬥判定有遲滯：最後一次交戰後 7 秒才離開戰鬥曲。
- **尚未實際試聽**。各聲部的音量比例是照數值估的，可能要在瀏覽器裡聽過再調 `playBar()` 裡的倍率。

## #4 HUD 左上狀態卷軸

`src/ui/styles.css`：左右木軸會蓋進卡片約 4px，再加上 5px 內框線，所以把左內距加到 24px、右內距 22px，卡片往右移到 `left: 22px`，改用 `box-sizing: border-box`。`.bar-name` 欄改成 `minmax(2.6em, max-content)` 並禁止換行。觸控模式也同樣加大內距。`GameScreen.tsx` 不必改。

## #5/#6 戰鬥演出資料（給渲染端用）

### 新增的 EntityInstance 選填欄位（`src/gfx/types.ts`，相容舊版）

| 欄位 | 說明 |
| --- | --- |
| `action?: number` | `EntityAction`：0 None、1 Swing、2 Thrust（御劍指訣）、3 Cast（掐訣）、4 Guard、5 Dodge、6 Windup（妖獸蓄勢）、7 Lunge（妖獸撲擊） |
| `actionT?: number` | 動作進度 0–1，已經過 smoothstep。**揮劍的傷害在 `actionT = 0` 當幀結算**，建議把 0–0.35 畫成快速揮出、0.35–1 畫成收勢。妖獸 Windup 的 `actionT` 是預警進度。 |
| `actionSide?: number` | 揮劍側：1 由右往左、-1 由左往右，連段時左右交替 |
| `yaw?: number` | 世界朝向 `atan2(dz, dx)`。玩家有動作時取出手方向，平時取移動方向；妖獸取 `brain.facing`。 |
| `dir?: [x,y,z]` | 投射物的 3D 單位飛行方向，含御劍弧線的俯仰與側擺 |
| `trail?: [x,y,z][]` | 拖尾點（世界座標，新到舊，最多 8 點，間距約 0.3） |

### 各種實體的約定

- **玩家（kind 0）**：帶 `action`、`actionT`、`actionSide`、`yaw`。`angle` 仍然是 ±1，供舊 shader 左右翻轉。
- **妖獸（kind 1–9）**：帶 `yaw`；有預警時為 `action = Windup`，`actionT` 是預警進度；衝刺時為 `Lunge`。
- **飛劍與彈道**：一律帶 `dir`、`yaw`、`trail`。原本的螢幕空間 `angle` 改用 3D 方向投影求得，所以舊 shader 也會跟著弧線轉向。
  - **御劍弧線**（`Projectile.arc`）：飛劍從肩後約 1.55m 處出手，前段（最多 9m，萬劍時 6m）往一側鼓出弧線並抬升，之後收回直線，以約 1.15m 高度平飛。多把劍時左右錯開、弧幅不同。命中判定跟著實際弧線位置走。
  - 青竹蜂雲劍陣的環繞小劍帶切線方向的 `dir` 與 3 點拖尾；劍雨落劍是 `dir = [0,-1,0]`，拖尾往上排。
- **刀光（Slash，kind 18）**：`Fx.extra` 與 `EntityInstance.actionSide` 是揮劍側，`actionT` 等於 `phase`。
- **命中特效**：一般命中**不再產生 InkBurst**，改成 3 點短命的墨點（`Particle`，kind 26，存活 0.18–0.28 秒，`angle` 沿受擊方向）。暴擊才有較小、較短的墨爆（0.22 秒）；打中弱點則是朱紅 `#c83c23` 的墨爆加朱紅墨點。閃避的墨團也改成腳下 3 點淡墨。
  - 給 agy：kind 26 目前在 shader 裡不會隨 `phase` 淡出，建議補上 `alpha *= 1.0 - phase`。

### 新的匯出

- `game.ts`：`actionFor(ability)`、`actionDuration(ability)`、`arcBulge(t)`
- `view.ts`：`actionProgress(t, dur)`
- 測試在 `tests/combat-view.test.ts`、`tests/audio-score.test.ts`
