# Inkrealm 墨境

[繁體中文](README.md) | **English**

A wuxia/xianxia action RPG painted in ink on old rice paper. The setting draws on two Chinese web novels, *A Record of a Mortal's Journey to Immortality* (凡人修仙傳) and *Sword of Coming* (劍來). You set out from the stone-slab street of Lizhu Grotto-Heaven, head north to the Great Wall of Sword Qi, and push down into Demon-Fall Abyss and the Void-Heaven Hall, gathering herbs, refining pills, laying formations and nurturing your sword along the way.

Mountains, walls, beasts and flying swords are all computed live by WebGL 2 shaders. Treasure icons and class portraits are painted at runtime with Canvas 2D, and the music and sound effects are synthesised with the Web Audio API. The game ships no images, models or audio files: the built `dist/` holds one HTML file, one JS file and one CSS file.

Everything sits on rice-paper cream `#f4efe4`, is outlined in ink `#2b2623` of varying strength, and is touched with mineral blue and green washes. Seal red `#c83c23` is kept for a few things only: seals, the warning sigils beasts paint on the ground before they strike, and the demon core on every beast, which is its weak point and where a hit hurts most.

| | |
|---|---|
| ![Title screen](docs/screenshots/title.png) | ![Choose your path: the four schools](docs/screenshots/classes.png) |
| ![Lizhu Grotto-Heaven](docs/screenshots/lizhu-town.png) | ![Midnight siege on the Great Wall of Sword Qi](docs/screenshots/siege-midnight.png) |

> The screenshots come from `npm run check:dist`, which plays the game in a headless browser. `.screenshots/` is regenerated on every check and kept out of version control; this README uses a hand-picked copy in `docs/screenshots/`.

## What there is to do

- **Four schools of cultivation.** Each has its own resource and its own guard move:
  - **Natal Sword Cultivator** (Sword Intent): basic attacks and parries build Sword Intent, which is stored in the Sword-Nurturing Gourd when you leave combat. The natal flying swords (Caged Sparrow, Moon in the Well, Fifteen, First Day) unlock as your realm rises.
  - **Talisman & Array Cultivator** (Spiritual Power): built on Han Li's cautious style. Lay the Inverted Five-Element Array in advance to trap foes, then kite them with the Azure Bamboo Bee-Cloud Sword Array and Evil-Warding Divine Thunder.
  - **Confucian Sage** (Righteous Qi): words become law. Write 定 (halt), 鎮 (suppress) and 誅 (smite), and each character lands as an ink sigil on the ground. Righteous Qi recovers faster while you stand still.
  - **Fourteenth-Realm Immortal** (Immortal Essence): starts at level 99 with every ability unlocked, for anyone who simply wants a sandbox.
- **Realms 1–99.** Qi Refining, Foundation Establishment, Golden Core, Nascent Soul, Spirit Transformation, Void Refining, Body Integration, and Great Ascension & Tribulation. Each major realm has a bottleneck, and a Foundation Pill is three times as strong when taken at one.
- **Seven skill branches.** Sword, Thunder, Li-Fire, Mystic Ice, Formation, Movement and Body Tempering, five tiers each. The more points you put into a branch, the higher the tiers you can learn.
- **Five treasure grades with random affixes.** Mortal, Spirit, Treasure, Immortal and Primordial. The boss guarding each dungeon always drops a Heaven-Reaching Spirit Treasure.
- **The Heaven-Controlling Vial.** On every full-moon midnight, the small vial in your storage pouch condenses one drop of Creation Dew on its own. Use it to ripen herbs, raise the spirit of your bound treasure, or as the catalyst for a Foundation Pill.
- **Herbs and alchemy.** The Blood-Hued Forbidden Ground grows Jade-Marrow Ganoderma and Purple Monkey Flower for Foundation Pills; there are also Yellow Dragon Pills and Spring Pills.
- **Cautious play.** When your health drops below 20%, the Myriad-Change Divine Travel Talisman fires by itself and gives you a burst of speed to escape. If you can't win, run, refine pills and lay arrays, then come back.
- **The Great Wall of Sword Qi.** Sword Intent recovers twice as fast inside it, and at every midnight the barbarian demon tribes climb the wall in waves.
- **Midnight and death.** Beasts go berserk at midnight (the 子時 hour). When you die, half your spirit stones stay on the spot, marked as your Shed Body (兵解處); go back to pick them up.
- **Weighty combat.** Hit-stop on impact, red warning sigils on the ground, and damage numbers for crits and weak-point hits.

## Run it

Needs Node.js 20.19 or later.

```bash
npm install
npm run dev
```

Open the address the terminal prints (`http://localhost:5173` by default). Saves live in the browser's localStorage under the key `inkrealm_xianxia_save_v2`; older `v1` saves are migrated automatically when loaded.

URL parameters:

| Parameter | Effect |
|---|---|
| `?new` | Go straight to the school selection screen (ignores the save) |
| `?new&class=sword` | Start a new game as a given school: `sword`, `talisman`, `scholar`, `ascendant` |
| `?seed=12345` | Set the world seed |
| `?touch` | Show the phone touch interface on desktop |
| `?debug` | Show performance info |

| Script | Does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript type check |
| `npm run build` | Type check, then build into `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run check:shaders` | Compile every shader in headless Chrome; must produce zero warnings |
| `npm run check:dist` | Serve `dist/` under the `/rpg/` sub-path, play it in headless Chrome and save screenshots to `.screenshots/` |
| `npm run check:all` | Build, unit tests, shader and dist checks in one go |

`check:shaders` and `check:dist` need Chrome or Edge installed locally. If the browser isn't in a default location, set the `CHROME_PATH` environment variable.

### Deploying under a sub-path

`vite.config.ts` sets `base: './'`, so the build uses relative paths only and can be dropped into a sub-folder of a portfolio site (for example `https://domain.com/rpg/`). The menu and the in-game screen both have a "← 返回作品集" (Back to Portfolio) link in the top-right corner, pointing to `../` by default.

## Controls

The in-game interface is in Traditional Chinese.

**Keyboard and mouse**

| Key | Action |
|---|---|
| `W` `A` `S` `D` or arrow keys | Move |
| Left mouse button or `J` | Basic attack, towards the cursor |
| `1` – `4` | Abilities |
| Right mouse button or `C` | Guard (a parry for the sword cultivator, a ward for the other schools) |
| `Space` or `Shift` | Dodge, with brief invulnerability |
| `F` or `Enter` | Interact: market shopkeeper, gather herbs, seek a fortune at the old locust tree, dungeon moon gate |
| `R` | Take a Spring Pill |
| `Q` / `E`, mouse wheel | Rotate the camera, zoom |
| `I` or `B` | Storage pouch |
| `K` | Skills |
| `Esc` | Pause |
| `H` or `F1` | Controls help |

**Gamepad**

| Button | Action |
|---|---|
| Left stick / right stick | Move / aim |
| `RT` or `X` | Basic attack |
| `RB` `LB` `Y` `B` | Abilities 1–4 |
| `A` | Dodge |
| `LT` | Spring Pill |
| D-pad up | Interact |
| D-pad left / right | Rotate the camera |
| `Start` / `Back` | Pause / storage pouch |

**Touch**: a virtual joystick at the bottom left moves you. The buttons at the bottom right are basic attack, abilities, dodge, guard, pills and interact, and attacks and abilities aim at the nearest beast automatically. Touch mode hides the desktop skill bar and the keyboard hints. After `npm run check:dist`, a screenshot of the touch interface is saved as `.screenshots/12-touch.png`.

## How it is drawn

Each frame runs four passes:

1. **World pass**: one full-screen raymarch covering the heightfield terrain, signed-distance scenery (bamboo, sword tombs, pavilions, the covered bridge, the old locust tree, the Great Wall of Sword Qi), water and dungeon walls, written to a G-buffer. Resolution scales automatically with frame time.
2. **Ink contour and dry-brush pass**: dark ink outlines where depth and normals change, plus flying-white (飛白) dry-brush texture strokes on rock. Ground sigils (beast warnings, the five-element array, written-character arrays, hidden traps, space rifts) are drawn here too.
3. **Entity pass**: cultivators, beasts, flying swords and projectiles are camera-facing signed-distance figures. Every demon-core weak point gets a seal-red overlay and an ink ring.
4. **Wash, mist and paper pass**: rice-paper fibre, FBM wet-ink bleed, mineral blue and green washes, distant mountains fading into a sea of cloud, cold indigo at midnight, and a pale protective glow left around the player.

The characters 定, 鎮, 誅 and 浩 are written into a texture at runtime with Canvas 2D; no font file is loaded. The scrolls' ragged paper edges and brush-stroke health bars use an inline SVG `feTurbulence` filter plus plain CSS.

## What is generated

- **Terrain**: a seeded PRNG and layered FBM heightfield, generated chunk by chunk as you go, under 5 ms per chunk.
- **A five-dimensional spirit field**: qi density, temperature, yin and yang, malign energy (煞氣) and distance from the sect gate together decide the region.
- **Eleven regions**: Lizhu Grotto-Heaven, Great Wall of Sword Qi, Blood-Hued Forbidden Ground, Azure Bamboo Sea, Frost Pool Valley, Netherghost Marsh, Ancient Sword Tomb, Cloudsea Gorge, Inkstone Peaks, Peach Spirit Vale, and Demon-Fall Abyss, which only appears in dungeons. Borders are blended through noise so they bleed like ink instead of forming a grid of colour blocks.
- **Lizhu Grotto-Heaven**: a starting town at a fixed position, with an old street, a stream through town, a covered bridge, the old locust tree and market buildings. No beasts spawn inside.
- **The Great Wall of Sword Qi**: a wall that runs east to west along a sine curve, with a gate every so often. South of it is a flat battlefield plateau; north of it the ground drops into a sea of cloud.
- **Dungeons**: grid dungeons. The first three levels are Demon-Fall Abyss and deeper ones are the Void-Heaven Hall, with space rifts that drain your health.

`src/world/` never touches the DOM or WebGL, so it can be tested directly in Node.js.

## Layout

```
index.html
vite.config.ts            base: './', relative-path build
scripts/
  shaders.check.ts        compile every shader in headless Chrome
  dist.check.ts           sub-path playthrough and screenshots
src/
  main.ts                 wires game, ui and audio together
  core/                   PRNG, noise, vector and matrix maths, typed event bus
  world/                  terrain, spirit field, regions, chunks, town, sword wall, dungeons
  gfx/                    WebGL 2 renderer, four-pass shaders, camera, glyph atlas
  game/
    content/              schools, abilities, skill tree, treasures, beasts, pills
    rules/                pure rules: realms, resources, combat, loot, saves, vial, alchemy, cautious play, siege
    game.ts               main game loop and state
    view.ts               game state → render data
  ui/                     Preact interface, art.ts (Canvas 2D ink icons), styles.css
  audio/                  pentatonic guqin and spell sound synthesis
tests/                    Vitest unit tests
```

Dependencies point one way only:

```
core ← world ← gfx ← game ← ui & audio
```

`ui` and `audio` never import each other; both are wired together in `src/main.ts` and react to the game by subscribing to the event bus. `game/rules/` has no DOM dependency. `tests/architecture.test.ts` and `tests/v2.test.ts` enforce these rules, and breaking one fails the tests.

## Adding things

| To add | Change |
|---|---|
| A school | `CLASSES` in `src/game/content/classes.ts`; resource kinds in `src/game/rules/types.ts` |
| An ability | `src/game/content/abilities.ts`; its icon in `drawAbilityIcon` in `src/ui/art.ts` |
| A skill node | `src/game/content/skilltree.ts` |
| A treasure affix | `src/game/content/items.ts` |
| A beast | `src/game/content/monsters.ts`; its shape in `src/gfx/shaders/entity.ts` |
| A herb or pill recipe | `src/game/content/alchemy.ts` |
| A region | `src/world/biomes.ts`; its wash and materials in `src/gfx/shaders/world.ts` |
| A ground sigil | `DecalKind` in `src/gfx/types.ts`; how it is drawn in `src/gfx/shaders/contour.ts` |
| A sound | add the sound in `src/audio/synth.ts`, subscribe to the event in `src/audio/director.ts` |

## Interface and accessibility

The interface aims for WCAG 2.2 AA:

- Ink text `#2b2623` on rice paper `#f4efe4` has a 13:1 contrast ratio.
- Seal red `#c83c23` is used only for large text and non-text elements; small red text uses `#9e2f1c` instead (6.4:1).
- Main buttons are at least 44 px; touch buttons are 62 px.
- Everything can be reached by keyboard and gamepad. Panels trap focus and close with `Esc`.
- Health, resource and progress bars carry `role="meter"` and their values. With `prefers-reduced-motion` set, banner and bar animations are turned off.
- The ragged-edge filter is applied only to frames, scroll rods and bars, so text stays sharp.

It has not been fully tested with a real screen reader.

## Zero external assets

`dist/` must not contain or load any art or audio file such as `.png`, `.jpg`, `.webp`, `.glb`, `.mp3` or `.wav`; `check:dist` and the architecture tests check this. The design mockups in `.mockups/` are a visual reference during development only and must never be imported by source code.

## Known limits

- Single player only.
- Beasts have no long-range pathfinding; they chase in a straight line and can get stuck on terrain.
- The touch interface has only been tested in desktop Chrome's `?touch` mode, not on real phones.
- On low-end graphics cards the render resolution drops automatically, so the picture gets softer.

## Credits

The technical approach (zero assets, everything generated in shaders) follows [kevintngo/procedural-rpg](https://github.com/kevintngo/procedural-rpg) (Brushwild). The setting and names come from Wang Yu's *A Record of a Mortal's Journey to Immortality* and Fenghuo Xi Zhuhou's *Sword of Coming*, as a fan tribute. All code, shaders and interface are original to this project.

## License

The code is released under the [MIT License](LICENSE), Copyright (c) 2026 Weihao. You may use, modify, distribute and sell it freely, as long as the copyright notice and the full licence text are kept.

The MIT License covers only this project's original code, shaders and interface. The titles, characters and setting names of *A Record of a Mortal's Journey to Immortality* and *Sword of Coming* remain the copyright of their original authors.
