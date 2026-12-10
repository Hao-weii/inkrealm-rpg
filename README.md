# 墨境 Inkrealm

**繁體中文** | [English](README.en.md)

畫在古宣紙上的水墨仙俠動作 RPG。世界觀取自《凡人修仙傳》與《劍來》：從驪珠洞天的青石板老街出發，往北走到劍氣長城，往深處闖墜魔谷與虛天殿，一路採藥、煉丹、佈陣、養劍。

山水、城牆、妖獸與飛劍全由 WebGL 2 Shader 即時算出來，法寶圖示與流派立繪用 Canvas 2D 在執行期畫，音樂與音效由 Web Audio API 合成。整個遊戲不帶任何圖片、模型或音檔：打包後的 `dist/` 只有一個 HTML、一支 JS、一份 CSS。

畫面以宣紙米白 `#f4efe4` 打底、濃淡墨 `#2b2623` 勾線，再點上石青石綠淡彩。朱紅印泥 `#c83c23` 只留給少數東西：印章、妖獸預警陣紋，以及每隻妖獸身上那顆妖丹，也就是打下去最痛的弱點。

| | |
|---|---|
| ![標題畫面](docs/screenshots/title.png) | ![擇道入世・四大流派](docs/screenshots/classes.png) |
| ![驪珠洞天](docs/screenshots/lizhu-town.png) | ![劍氣長城子時攻城](docs/screenshots/siege-midnight.png) |

> 截圖取自 `npm run check:dist` 以無頭瀏覽器實際遊玩的結果。`.screenshots/` 是每次檢查都會重新產生的暫存目錄，不進版控；README 使用的是挑選後放在 `docs/screenshots/` 的版本。

## 可以做什麼

- **四大修仙流派。** 每一派有自己的真元資源與一招守勢：
  - **本命劍修**（劍意）：普攻與格擋累積劍意，脫戰時收進養劍葫溫養。本命飛劍有籠中雀、井中月、十五、初一，依境界解鎖。
  - **符陣雙修**（靈力）：以韓立的謹慎流為底，預先佈下顛倒五行陣困敵，再用青竹蜂雲劍陣與辟邪神雷遠距風箏。
  - **文聖儒修**（浩然正氣）：言出法隨，寫下「定」「鎮」「誅」，字跡落地化成墨跡法陣；靜坐時正氣回得快。
  - **十四境散仙**（仙元）：開局就是 99 層，神通全開，適合純粹想玩沙盒的人。
- **1–99 層境界。** 煉氣、築基、金丹、元嬰、化神、煉虛、合體、大乘渡劫。大境界前有瓶頸，築基丹在瓶頸時藥效三倍。
- **七大功法分支。** 劍道、雷法、離火、玄冰、陣道、身法、護體，每支五階，同一分支投入越多點數，越能參悟高階功法。
- **五階法寶與隨機詞綴。** 凡品、靈器、法寶、仙器、先天至寶。秘境鎮守妖王必掉「通天靈寶」。
- **掌天瓶。** 每逢子時月圓，儲物袋裡的小瓶自己凝一滴參天造化露。可以拿來催熟靈草、溫養本命法寶的靈性，或當築基丹的藥引。
- **採藥煉丹。** 血色禁地長玉髓芝、紫猴花，用來煉築基丹；另外還有黃龍丹與回春丹。
- **謹慎流。** 氣血掉到兩成以下時，神行百變符會自己催動，給一段加速讓你脫身。打不過就跑，回去煉丹佈陣再來。
- **劍氣長城。** 牆內劍意回復加倍；每到子時，蠻荒妖族一波一波翻牆攻城。
- **子時與兵解。** 子時妖獸狂暴。陣亡會在原地留下一半靈石，標記為「兵解處」，回去就能撿回來。
- **打擊感。** 命中頓幀、地面朱紅陣紋預警、會心與弱點傷害數字。

## 開始遊玩

需要 Node.js 20.19 以上。

```bash
npm install
npm run dev
```

開啟終端機顯示的網址（預設 `http://localhost:5173`）。存檔放在瀏覽器的 localStorage，鍵名為 `inkrealm_xianxia_save_v2`；舊版 `v1` 存檔讀取時會自動遷移。

網址參數：

| 參數 | 作用 |
|---|---|
| `?new` | 直接進入選擇流派畫面（不讀存檔） |
| `?new&class=sword` | 直接以指定流派開新局：`sword`、`talisman`、`scholar`、`ascendant` |
| `?seed=12345` | 指定世界種子 |
| `?touch` | 在桌機上模擬手機觸控介面 |
| `?debug` | 顯示效能資訊 |

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發伺服器 |
| `npm test` | 單元測試（Vitest） |
| `npm run typecheck` | TypeScript 型別檢查 |
| `npm run build` | 型別檢查後打包到 `dist/` |
| `npm run preview` | 在本機提供 `dist/` |
| `npm run check:shaders` | 在無頭 Chrome 編譯全部 Shader，必須零警告 |
| `npm run check:dist` | 把 `dist/` 掛在 `/rpg/` 子路徑，以無頭 Chrome 實際遊玩並截圖到 `.screenshots/` |
| `npm run check:all` | 打包、單元測試、Shader 與 dist 檢查一次跑完 |

`check:shaders` 與 `check:dist` 需要本機安裝 Chrome 或 Edge；路徑不在預設位置時，用環境變數 `CHROME_PATH` 指定。

### 部署到子路徑

`vite.config.ts` 設定 `base: './'`，打包產物全用相對路徑，可以直接放進作品集網站的子目錄（例如 `https://domain.com/rpg/`）。選單與遊戲畫面右上角都有「← 返回作品集」，預設連到 `../`。

## 操作

**鍵盤與滑鼠**

| 按鍵 | 動作 |
|---|---|
| `W` `A` `S` `D` 或方向鍵 | 移動 |
| 滑鼠左鍵或 `J` | 普攻，朝游標方向 |
| `1` – `4` | 神通 |
| 滑鼠右鍵或 `C` | 守勢（劍修格擋，其餘流派護體） |
| `Space` 或 `Shift` | 身法閃避，短暫無敵 |
| `F` 或 `Enter` | 互動：坊市掌櫃、採藥、古槐求機緣、秘境月門 |
| `R` | 服用回春丹 |
| `Q` / `E`、滾輪 | 旋轉視角、拉近拉遠 |
| `I` 或 `B` | 儲物袋 |
| `K` | 功法神通 |
| `Esc` | 暫停 |
| `H` 或 `F1` | 操作說明 |

**手把**

| 按鍵 | 動作 |
|---|---|
| 左搖桿／右搖桿 | 移動／瞄準 |
| `RT` 或 `X` | 普攻 |
| `RB` `LB` `Y` `B` | 神通 1–4 |
| `A` | 閃避 |
| `LT` | 回春丹 |
| 十字鍵上 | 互動 |
| 十字鍵左右 | 旋轉視角 |
| `Start` ／ `Back` | 暫停／儲物袋 |

**觸控**：左下虛擬搖桿移動，右下是普攻、神通、閃避、守勢、丹藥與互動按鈕，普攻與神通會自動瞄準最近的妖獸。觸控模式下會隱藏桌面版技能列與鍵盤提示。執行 `npm run check:dist` 後，觸控介面截圖會存在 `.screenshots/12-touch.png`。

## 怎麼畫出來的

每一幀分四個 Pass：

1. **World Pass**：一次全螢幕 Raymarching，處理高度場地形、SDF 造景（竹林、劍塚、亭台、廊橋、古槐、劍氣長城）、水面與秘境牆體，輸出 G-buffer。解析度會依幀時間自動縮放。
2. **Ink Contour & Dry Brush Pass**：依深度與法線的落差勾出焦墨邊線，山石加上飛白皴法；地面陣紋（妖獸預警、五行陣、篆字法陣、禁制、空間裂縫）也在這一層畫。
3. **Entity Pass**：修士、妖獸、飛劍與彈道是面向相機的 SDF 圖形；妖丹弱點一律疊上朱紅印泥與墨圈。
4. **Wash, Mist & Paper Pass**：宣紙纖維、FBM 濕墨暈染、石青石綠淡彩、遠山雲海留白、子時冷靛夜色，以及玩家身邊的護體留白光暈。

篆字（定、鎮、誅、浩）是在執行期用 Canvas 2D 寫進一張貼圖，不載入字型檔。介面的卷軸毛邊與筆刷血條，則是內嵌 SVG `feTurbulence` 濾鏡加上純 CSS。

## 世界怎麼生成

- **地形**：種子化的 PRNG 加多層 FBM 高度場，切成區塊即時生成，單一區塊少於 5 ms。
- **五維靈氣場**：靈氣濃度、寒暑、陰陽、煞氣、離山門距離，共同決定地貌。
- **十一種地貌**：驪珠洞天、劍氣長城、血色禁地、青雲竹海、寒潭冰谷、幽冥鬼沼、上古劍塚、雲海峽谷、墨石奇峰、桃源靈谷，以及秘境專用的墜魔谷。邊界以噪點扭曲混色，看起來像墨暈開，而不是一格一格的色塊。
- **驪珠洞天**：位置固定的新手小鎮，有老街、穿鎮小溪、廊橋、古槐與坊市樓閣，鎮內不刷妖獸。
- **劍氣長城**：一道隨正弦起伏、橫貫東西的城牆，每隔一段開一座城門；牆南是平坦的戰場平台，牆北落入雲海。
- **秘境**：網格地城，三層以內稱墜魔谷，更深是虛天殿，裡面有會吸取氣血的空間裂縫。

`src/world/` 完全不碰 DOM 與 WebGL，可以直接在 Node.js 跑測試。

## 專案結構

```
index.html
vite.config.ts            base: './'，相對路徑打包
scripts/
  shaders.check.ts        無頭 Chrome 編譯全部 Shader
  dist.check.ts           子路徑實機試玩與截圖
src/
  main.ts                 組裝 game、ui、audio
  core/                   PRNG、噪點、向量矩陣、Typed Event Bus
  world/                  地形、靈氣場、地貌、區塊、小鎮、劍氣長城、秘境
  gfx/                    WebGL 2 渲染器、四階段 Shader、相機、篆字圖集
  game/
    content/              流派、神通、功法樹、法寶、妖獸、丹藥
    rules/                純規則：境界、資源、戰鬥、掉落、存檔、掌天瓶、煉丹、謹慎流、攻城
    game.ts               遊戲主迴圈與狀態
    view.ts               遊戲狀態 → 渲染資料
  ui/                     Preact 介面、art.ts（Canvas 2D 水墨圖示）、styles.css
  audio/                  五聲音階古琴與法術音效合成
tests/                    Vitest 單元測試
```

依賴只能單向往上：

```
core ← world ← gfx ← game ← ui & audio
```

`ui` 與 `audio` 互不 import，統一在 `src/main.ts` 組裝；兩者都是訂閱 Event Bus 來反應遊戲事件。`game/rules/` 不依賴 DOM。這些規則由 `tests/architecture.test.ts` 與 `tests/v2.test.ts` 把關，違反就會讓測試失敗。

## 新增內容

| 想新增 | 改這裡 |
|---|---|
| 流派 | `src/game/content/classes.ts` 的 `CLASSES`，資源種類在 `src/game/rules/types.ts` |
| 神通 | `src/game/content/abilities.ts`，圖示畫在 `src/ui/art.ts` 的 `drawAbilityIcon` |
| 功法節點 | `src/game/content/skilltree.ts` |
| 法寶詞綴 | `src/game/content/items.ts` |
| 妖獸 | `src/game/content/monsters.ts`，外形在 `src/gfx/shaders/entity.ts` |
| 靈草與丹方 | `src/game/content/alchemy.ts` |
| 地貌 | `src/world/biomes.ts`，淡彩與材質在 `src/gfx/shaders/world.ts` |
| 地面陣紋 | `src/gfx/types.ts` 的 `DecalKind`，畫法在 `src/gfx/shaders/contour.ts` |
| 音效 | `src/audio/synth.ts` 加聲音，`src/audio/director.ts` 訂閱事件 |

## 介面與無障礙

介面以 WCAG 2.2 AA 為目標：

- 深墨字 `#2b2623` 配宣紙 `#f4efe4`，對比 13:1。
- 朱紅 `#c83c23` 只用在大字與非文字元素；小字的紅改用 `#9e2f1c`（對比 6.4:1）。
- 主要按鈕最小 44 px，觸控按鈕 62 px。
- 鍵盤與手把可以操作全部功能，面板會鎖定焦點，`Esc` 關閉。
- 氣血、資源與修為條有 `role="meter"` 與數值；設定 `prefers-reduced-motion` 時會關掉橫幅與色條動畫。
- 卷軸毛邊濾鏡只套在框線、木軸與色條上，文字保持銳利。

尚未用實際的螢幕閱讀器完整測過。

## 零外部資產

`dist/` 不得包含或載入 `.png`、`.jpg`、`.webp`、`.glb`、`.mp3`、`.wav` 等任何美術或音訊檔，`check:dist` 與架構測試都會檢查。`.mockups/` 的設計稿只在開發時當視覺參考，原始碼不得 import。

## 已知限制

- 只有單人模式。
- 妖獸沒有長距離尋路，只會直線追擊，可能被地形卡住。
- 觸控介面只在桌機 Chrome 的 `?touch` 模擬模式下測過，還沒上真機。
- 低階顯示卡會自動降低渲染解析度，畫面會比較糊。

## 致謝

技術架構參考 [kevintngo/procedural-rpg](https://github.com/kevintngo/procedural-rpg)（Brushwild）的零資產、純 Shader 生成做法。世界觀與名詞取自忘語《凡人修仙傳》與烽火戲諸侯《劍來》，屬同人性質的致敬；程式碼、Shader 與介面全部為本專案原創。

## 授權

本專案程式碼以 [MIT License](LICENSE) 釋出，Copyright (c) 2026 Weihao。你可以自由使用、修改、散布與商業利用，但需保留著作權聲明與授權條款全文。

MIT 授權只涵蓋本專案的原創程式碼、Shader 與介面。《凡人修仙傳》《劍來》的書名、角色與設定名詞，著作權仍屬原作者所有。
