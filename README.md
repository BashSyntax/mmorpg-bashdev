# AETHERIA — HD-2D Action RPG

A playable browser-based **HD-2D Action RPG** prototype inspired by *Octopath Traveler* and *Star Ocean: The Second Story R*, built with **Vite + TypeScript + Three.js + pmndrs/postprocessing** and featuring full **8-Directional (8-POV)** pixel-art animations, party AI, status effects, and a **BREAK! / FINISH!** combat system.

---

## 1. Quick Start & Environment Setup

### Install & Run
```bash
# Install dependencies
npm install

# Start local dev server (http://localhost:5173/)
npm run dev

# Start dev server exposed on LAN Wi-Fi for testing directly from your phone
npm run dev:mobile

# Type-check and build for production
npm run build

# Preview production build locally
npm run preview
```

### Environment Variables (`.env`)
Create a `.env` file in the project root to configure API keys for the sprite pipelines:

```env
# Required for `npm run gen:char` (Gemini 32-bit Anime JRPG character generator)
GEMINI_API_KEY=your_gemini_api_key_here
# Optional: override the Gemini image model (default: gemini-2.5-flash-image)
GEMINI_IMAGE_MODEL=gemini-2.5-flash-image

# Optional: for `npm run generate:warrior` (PixelLab.ai v1 API; auto-falls back locally if omitted)
PIXELLAB_API_KEY=your_pixellab_api_key_here
```

> **Note:** `.env` and `.cache/` are listed in `.gitignore` and are never committed. If `PIXELLAB_API_KEY` is omitted, `generate:warrior --provider=auto` automatically falls back to the free local 8-POV generator.

---

## 2. Asset Generation Commands (Cheat Sheet)

### NPM Scripts (`package.json`)

| Command | Underlying Script | Description |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | Start the Vite dev server (`http://localhost:5173/`). |
| `npm run dev:mobile` | `vite --host` | Expose Vite on your local Wi-Fi network so you can open and test directly on your phone browser. |
| `npm run build` | `tsc --noEmit && vite build` | Run TypeScript type-checking and production bundle build. |
| `npm run preview` | `vite preview` | Serve the production build from `dist/`. |
| `npm run generate:warrior` | `tsx scripts/generate-hero.ts` | Run the full 8-POV Warrior pipeline (`--provider=auto`, preserves cached frames). |
| `npm run gen:idle` | `tsx scripts/generate-hero.ts --only=idle --force` | Clear and regenerate **only** `idle` frames from `base/`, then re-stitch `idle.png`. |
| `npm run gen:walk` | `tsx scripts/generate-hero.ts --only=walk --force` | Clear and regenerate **only** `walk` frames from `base/`, then re-stitch `walk.png`. |
| `npm run gen:attack` | `tsx scripts/generate-hero.ts --only=attack --force` | Clear and regenerate **only** `attack` frames from `base/`, then re-stitch `attack.png`. |
| `npm run stitch:warrior` | `tsx scripts/generate-hero.ts --stitch-only` | Skip all generation and re-stitch `public/sprites/warrior/{idle,walk,attack}.png` from cached frames. |
| `npm run gen:char` | `tsx scripts/generate-character.ts` | Generate a brand-new 8-POV 32-bit anime JRPG character via **Google Gemini Image API** (`@google/genai`) + `sharp` pixel-art cleanup. |

### Supported CLI Flags (`scripts/generate-hero.ts`)

Pass flags to any npm script after `--`:

| Flag | Values / Default | Description |
| :--- | :--- | :--- |
| `--dry-run` | boolean *(off)* | Print planned API/local steps and payloads without making network requests, modifying files, or spending credits. |
| `--provider=<mode>` | `auto` *(default)* \| `local` \| `pixellab` | **`auto`**: use PixelLab cache & API first, auto-switching to `scripts/local-skill-generator.ts` on quota/credit/rate limits (`402`/`403`/`429`) or missing key.<br>**`local`**: skip PixelLab completely and generate all frames locally (unlimited, free).<br>**`pixellab`**: strict PixelLab API only (exits on quota/limit error). |
| `--only=<targets>` | `all` *(default)* or comma-separated `base`, `idle`, `walk`, `attack` | Process **only** the listed target(s). Untargeted folders (e.g., `base/` or `attack/`) are never modified or deleted; `base/` is read strictly read-only when omitted. |
| `--force` | boolean *(off)* | Clear and regenerate cached PNGs **only** inside the folder(s) selected by `--only`. |
| `--stitch-only` | boolean *(off)* | Skip all API/local generation and immediately re-stitch `public/sprites/warrior/<motion>.png` from existing cached PNGs (can be combined with `--only=idle`). |
| `--out-dir=<path>` | `public/sprites/warrior` *(default)* | Write stitched PNG atlases to a custom output folder (handy for testing without overwriting live sprites). |

### Gemini AI 8-POV Character Generator (`scripts/generate-character.ts`)

Create authentic **32-bit Japanese Anime JRPG** characters (*Octopath Traveler*, *Star Ocean: The Second Story R*, *Ragnarok Online* style) from an **English or Indonesian** prompt using `@google/genai` (`GEMINI_API_KEY`) and automated `sharp` chroma-keying, centering, and nearest-neighbor downscaling:

| Flag | Values / Default | Description |
| :--- | :--- | :--- |
| `--name=<id>` | **required** | Character ID / output folder name (e.g., `ksatria`, `paladin`, `fire_mage`, `orc_boss`). |
| `--desc="<text>"` | **required** | Natural-language description of appearance, colors, armor, weapons, and style (EN & ID supported). |
| `--size=<px>` | `64` *(default)* \| `96` \| `128` | Frame size in pixels (`64` for standard heroes/enemies, `96`/`128` for bosses). Atlases stitch to `(size*4) × (size*8)`. |
| `--only=<targets>` | `base,idle,walk,attack` *(default)* | Comma-separated subset of targets to generate/re-stitch (`base`, `idle`, `walk`, `attack`, or `all`). |
| `--dir=<dirs>` | `S,SW,W,NW,N,NE,E,SE` *(default: all)* | Optional single or comma-separated direction filter (e.g., `--dir=NE,N,NW`). Works for both `base` (interpolates a single `base/<dir>.png` from its two neighboring cardinal views, e.g., `N` + `E` for `NE`) and motions (`idle`, `walk`, `attack`), then re-stitches the full 8-row atlas. |
| `--no-mirror` | boolean *(**default**)* | Native 8-direction generation: generates all 8 directions (`S, SW, W, NW, N, NE, E, SE`) independently as `4×1` strips so sword/shield handedness and lighting stay 100% consistent across all 8 angles. |
| `--mirror-right` | boolean *(optional)* | Opt-in 5-to-8 horizontal mirror mode: generates only `S, SW, W, NW, N` and mirrors `NW→NE`, `W→E`, `SW→SE` via `sharp().flop()`. |
| `--force` | boolean *(off)* | Regenerate raw Gemini sheets and sliced frames for the targeted motions/directions (overwriting cache). |
| `--stitch-only` | boolean *(off)* | Skip Gemini API calls and re-run chroma-keying, centering, and atlas stitching from cached `.cache/characters/<name>/raw/` files. |
| `--dry-run` | boolean *(off)* | Print planned Gemini API calls and target paths without calling the API. |

**Native 8-POV Single-Strip Pipeline:**
1. **Step 1 (`base`):** Generates a 4×2 8-POV turnaround sheet (`S, SW, W, NW` / `N, NE, E, SE`) on flat `#FF00FF` magenta -> `.cache/characters/<name>/raw/base.png`, then slices it into 8 individual single-POV reference PNGs in `.cache/characters/<name>/base/{S..SE}.png`. Individual base angles can also be refined with `--only=base --dir=NE --force` (interpolating from `base/N.png` + `base/E.png`).
2. **Step 2 (`idle`, `walk`, `attack`):** Generates **8 native `4×1` horizontal strips** (`S, SW, W, NW, N, NE, E, SE`, `21:9`) locked to explicit anatomical camera anchor rules (strict back-view lock on `N`, `NW`, `NE` + strict 4-slot separation) -> `.cache/characters/<name>/raw/<motion>_<dir>.png`.
3. **Step 3 (Clean & Stitch):** Auto chroma-keys & de-fringes, slices 4 frames per strip, normalizes body scale relative to `base/<dir>.png` so wide attack slashes never shrink the character, and stitches rows `0:S..7:SE` to `public/sprites/<name>/{idle,walk,attack}.png`.

---

## 3. Sprite & Cache Directory Structure

```text
.
├── .cache/                                # Gitignored intermediate frame caches
│   ├── pixellab/                          # PixelLab API frame cache (preserved in auto mode)
│   │   ├── base/{dir}.png                 # 8 clean static directional base sprites (64x64px)
│   │   ├── idle/{dir}_{0..3}.png          # 32 isolated idle frames (64x64px)
│   │   ├── walk/{dir}_{0..3}.png          # 32 isolated walk frames (64x64px)
│   │   └── attack/{dir}_{0..3}.png        # 32 isolated attack frames (64x64px)
│   ├── local-fallback/                    # Local skill fallback cache (never overwrites pixellab/)
│   │   ├── base/{dir}.png
│   │   ├── idle/{dir}_{0..3}.png
│   │   ├── walk/{dir}_{0..3}.png
│   │   └── attack/{dir}_{0..3}.png
│   └── characters/<name>/                 # Isolated cache per Gemini AI character (`gen:char`)
│       ├── raw/                           # Raw Gemini 4x2 base.png & per-dir 4x1 strips (<motion>_<dir>.png)
│       ├── base/{S,SW,W,NW,N,NE,E,SE}.png # 8 cleaned high-res single-POV reference sprites
│       ├── idle/{S..SE}_{0..3}.png        # 32 cleaned isolated idle frames
│       ├── walk/{S..SE}_{0..3}.png        # 32 cleaned isolated walk frames
│       └── attack/{S..SE}_{0..3}.png      # 32 cleaned isolated attack frames
├── public/sprites/
│   ├── warrior/                           # Warrior stitched atlases auto-loaded by Three.js
│   │   ├── idle.png                       # 256x512px RGBA (4 cols x 8 rows @ 64x64px)
│   │   ├── walk.png                       # 256x512px RGBA (4 cols x 8 rows @ 64x64px)
│   │   └── attack.png                     # 256x512px RGBA (4 cols x 8 rows @ 64x64px)
│   └── <name>/                            # Custom character stitched atlases (`gen:char`)
│       ├── idle.png                       # (size*4)x(size*8) RGBA (default 256x512px)
│       ├── walk.png
│       └── attack.png
├── scripts/
│   ├── generate-hero.ts                   # PixelLab + auto-fallback CLI orchestrator & sharp stitcher
│   ├── local-skill-generator.ts           # Offline 64x64px 8-POV warrior fallback generator
│   └── generate-character.ts              # Gemini AI (@google/genai) 2-step 8-POV character generator & sharp cleaner
└── src/                                   # Game runtime (core, assets, world, entities, combat, ui)
```

### 8-POV Atlas Row Layout (`256×512px`, `4 cols × 8 rows`)

| Row | Direction | Facing |
| :---: | :--- | :--- |
| `0` | `south` (`S`) | Front / Facing Down toward camera |
| `1` | `south-west` (`SW`) | Front-Left diagonal |
| `2` | `west` (`W`) | Side-Left |
| `3` | `north-west` (`NW`) | Back-Left diagonal |
| `4` | `north` (`N`) | Back / Facing Up away from camera |
| `5` | `north-east` (`NE`) | Back-Right diagonal |
| `6` | `east` (`E`) | Side-Right |
| `7` | `south-east` (`SE`) | Front-Right diagonal |

All loaded textures use `THREE.NearestFilter`, `generateMipmaps = false`, `alphaTest: 0.5`, and synchronized `MeshDepthMaterial` shadows (`castShadow = true`). If any PNG is missing from `public/sprites/warrior/`, the game automatically falls back to built-in 64×64px procedural 8-POV atlases.

---

## 4. Common Workflows (Copy-Paste Recipes)

### Preview the pipeline without spending API credits
```bash
npm run generate:warrior -- --dry-run
```

### Regenerate ONLY `idle` or `walk` (leaving `base/` & `attack/` untouched)
```bash
# Regenerate & re-stitch only idle.png
npm run gen:idle

# Regenerate & re-stitch only walk.png
npm run gen:walk

# Regenerate & re-stitch both idle.png and walk.png together
npm run generate:warrior -- --only=idle,walk --force
```

### Manually edit a cached frame and re-stitch into the game (0 API calls)
```bash
# 1. Edit any 64x64 frame inside .cache/pixellab/idle/ (or walk/ / attack/)
# 2. Re-stitch all 3 atlases (or only the motion you edited):
npm run stitch:warrior
npm run stitch:warrior -- --only=idle
```

### Generate completely offline / free using the local 8-POV skill
```bash
# Generate all 3 warrior sheets locally (samples palette from .cache/pixellab/base/south.png if present)
npm run generate:warrior -- --provider=local

# Regenerate only idle locally without touching attack.png
npm run gen:idle -- --provider=local
```

### Generate brand-new 8-POV 32-bit Anime JRPG characters with Gemini AI
```bash
# Ksatria Perak (Indonesian) -> public/sprites/ksatria/{idle,walk,attack}.png (256x512)
npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang" --force

# Paladin Knight (English) -> public/sprites/paladin/{idle,walk,attack}.png (256x512)
npm run gen:char -- --name=paladin --desc="paladin knight wearing gold armor, blue cape, visored helmet, holding shield and sword"

# Fire Mage with wizard hat & staff
npm run gen:char -- --name=fire_mage --desc="fire mage wearing crimson robe, gold trim, pointed wizard hat, holding glowing staff"

# Large 128x128 Boss (Orc Warlord -> 512x1024 atlases)
npm run gen:char -- --name=orc_boss --desc="horned orc warlord wearing black armor, purple cape, holding massive battle axe" --size=128

# Refine ONLY a specific base angle (e.g., NE from N+E, or NW from N+W)
npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang" --only=base --dir=NE,NW --force

# Regenerate ONLY specific directions for a motion (e.g., NE, N, NW for attack) and re-stitch
npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang" --only=attack --dir=NE,N,NW --force

# Re-process & re-stitch all 8 native rows from cached raw strips (0 API calls)
npm run gen:char -- --name=ksatria --desc="ksatria" --only=idle,walk,attack --stitch-only

# Tip: To regenerate just one motion later (keeping the same base.png character reference), run:
npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang" --only=walk --force
```

---

## 5. In-Game Controls

*(Matches live bindings in `src/core/Input.ts`)*

| Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / `Arrow Keys` | Move active party member in 8 camera-relative directions |
| `Space` (or `Shift`) | Dash with brief invulnerability frames |
| `J` / `Left Click` | **Basic Attack** — **Warrior:** 3-hit sword combo · **Mage:** directional magic bolt · **Archer:** fast directional arrow shot |
| `K` / `Right Click` | **Class Skill** (costs MP; **Warrior:** Aether Slash AoE · **Mage:** Arcane Nova AoE burst · **Archer:** Triple-Spread Piercing Shot) — triggers free **`FINISH!`** execution on `BREAK!` enemies |
| `Q` | **Use Health Potion** on the active character (uses Health Potion or Greater Health Potion) |
| `E` | **Use Mana Potion** on the active character (uses Mana Potion or Greater Mana Potion) |
| `I` | **Toggle Inventory & Equipment Modal** (view Gold, party stats `LVL/HP/MP/ATK/DEF`, equip/unequip Weapons & Armor, consume Potions, or Reset Save) |
| `F` | **Contextual Interact** (magnet-collects nearby loot; ready for NPCs/objects) |
| `1` | Switch control to **Warrior** (inactive members seamlessly switch to class AI) |
| `2` | Switch control to **Mage** (inactive members seamlessly switch to class AI) |
| `3` | Switch control to **Archer** (inactive members seamlessly switch to class AI) |
| `Tab` | Cycle control to the next alive party member (`Warrior → Mage → Archer → Warrior`) |
| `T` | Advance Time-of-Day phase (`Day → Sunset → Night → Morning`) |
| `R` | Revive party & respawn arena (preserves saved MMORPG levels, Gold, Inventory & Gear) |

### Mobile Touch Controls & PC/Mobile Switcher
- **Control Mode Switcher (`Auto` | `PC` | `Mobile`):** Located in the top-right HUD bar (persisted in `localStorage`). Defaults to **`Auto`**, which detects touchscreens automatically, and lets you toggle between **PC** and **Mobile** layouts instantly without reloading.
- **Mobile Touch Layout:**
  - **Left Thumb:** Floating/fixed 360° **Virtual Analog Joystick** mapped directly into the 8-POV controller with full multi-touch support.
  - **Right Thumb Arc:** **Attack** (tap or hold-to-combo), **Skill / `FINISH!`** (live cooldown & MP cost), **Dash**, and **Interact (`USE`)**.
  - **Direct HUD Taps:** Tap Party Member cards to switch heroes, or tap Health Potion, Mana Potion, Bag, and Time-of-Day buttons directly.
- **Test on Your Phone (Same Wi-Fi):**
  ```bash
  npm run dev:mobile
  ```
  Then open the printed `Network: http://<your-local-ip>:5173/` URL in your phone's browser (rotate to **Landscape** for the best experience).

