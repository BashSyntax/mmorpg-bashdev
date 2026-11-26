# Art Direction Brief — Aetheria HD-2D Action RPG

Adopted from `.agent/skills/create-game-assets/` workflow.

## Game Frame

- **Player fantasy:** Lead a 3-hero JRPG party (Knight, Frost Mage, Venom Archer) in fast-paced HD-2D diorama boss combat with BREAK! & FINISH! executions.
- **Core verbs:** Move in 8 directions, 3-hit directional sword combo, dash with i-frames, shatter enemy Break Gauge, unleash cinematic FINISH!.
- **Engine and renderer:** Vite + TypeScript + Three.js (`PCFSoftShadowMap`, `pmndrs/postprocessing` Tilt-Shift DepthOfField + Bloom + ACES Filmic Tone Mapping).
- **Camera / view / facing:** `PerspectiveCamera` (FOV `30°`, elevated `~35°` isometric tilt). Characters billboard on Y toward camera with **8 distinct hand-authored POVs** (`S, SW, W, NW, N, NE, E, SE`) — never mirrored horizontally so weapon/shield handedness stays consistent.
- **Asset resolution:** `64×64px` per frame for heroes & goblins (`256×512px` per 4×8 motion atlas); `128×128px` per frame for the Minotaur Boss (`512×1024px` per 4×8 motion atlas); `64×64px` seamless PBR pixel tilesets (color + linear bump/roughness maps).

## Visual System

- **Shape language:** Heroic-chibi 32-bit JRPG proportions (expressive head/hair ~32% height, layered armored/robed torso, distinct striding boots, oversized signature weapons).
- **Silhouette priorities:** Flowing capes/scarves, spiky hair/witch hat/ranger hood, gleaming broadsword & kite shield, glowing cyan mage crystal, notched goblin cleaver & buckler, horned bronze Minotaur armor & colossal double-bladed axe.
- **Value structure:** Strict **hue-shifted 4-tone shading ramps** (`deep` cool indigo/violet shadow, `mid` secondary shadow, `base` midtone, `light` warm sunlit highlight, plus 1px `spec` glint). Never shade with flat black/white.
- **Palette roles & outline discipline:**
  - Outlines are **1px dark-tinted colored lines** (never pure `#000000`): Indigo `#15152e` (Knight), Plum `#1c122e` (Mage), Forest Slate `#13211d` (Archer), Espresso `#241419` (Goblin & Minotaur).
  - Playfield terrain uses desaturated warm greens/sandstones so saturated hero capes (royal blue, indigo/teal, emerald) and danger VFX (crimson telegraphs, gold BREAK!, cyan slashes) read instantaneously.
- **Lighting direction:** Consistent upper-right golden sunlight across all 8 angles; real-time 3D directional sunlight casts crisp alpha-tested pixel silhouette shadows onto the ground.
- **Explicit exclusions:** No anti-aliasing, no soft gradients, no pure black `#000000` outlines, no lazy horizontal mirroring that swaps sword/shield hands.

## Technical Contract

- **Layout:** 1 atlas per motion (`idle`, `walk`, `attack`, `hurt`), each `4 columns × 8 rows`:
  - Row 0: `S` (Front / Down)
  - Row 1: `SW` (Front-Left)
  - Row 2: `W` (Left)
  - Row 3: `NW` (Back-Left)
  - Row 4: `N` (Back / Up)
  - Row 5: `NE` (Back-Right)
  - Row 6: `E` (Right)
  - Row 7: `SE` (Front-Right)
- **Anchor / pivot:** Shared bottom-center baseline (`y = frameHeight - 3`) across all 8 rows and all 4 motions to eliminate foot sliding.
- **Filtering / color space:** `THREE.NearestFilter` (mag & min), `generateMipmaps = false`, `THREE.SRGBColorSpace`, `alphaTest: 0.5`.
- **Drop-in override paths:** `public/sprites/{character}/{motion}.png` (`hero`, `mage`, `archer`, `goblin`, `boss` × `idle`, `walk`, `attack`, `hurt`). Solid `#FF00FF` or top-left background color is automatically chroma-keyed to `alpha = 0`.

