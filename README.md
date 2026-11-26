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

# Type-check and build for production
npm run build

# Preview production build locally
npm run preview
```

### Environment Variables (`.env`)
Create a `.env` file in the project root if you want to generate sprites via the **PixelLab.ai v1 API**:

```env
PIXELLAB_API_KEY=your_pixellab_api_key_here
```

> **Note:** `.env` and `.cache/` are listed in `.gitignore` and are never committed. If `PIXELLAB_API_KEY` is omitted, `--provider=auto` automatically falls back to the free local 8-POV pixel-art generator.

---

## 2. Asset Generation Commands (Cheat Sheet)

### NPM Scripts (`package.json`)

| Command | Underlying Script | Description |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | Start the Vite dev server (`http://localhost:5173/`). |
| `npm run build` | `tsc --noEmit && vite build` | Run TypeScript type-checking and production bundle build. |
| `npm run preview` | `vite preview` | Serve the production build from `dist/`. |
| `npm run generate:hero` | `tsx scripts/generate-hero.ts` | Run the full 8-POV Hero pipeline (`--provider=auto`, preserves cached frames). |
| `npm run gen:idle` | `tsx scripts/generate-hero.ts --only=idle --force` | Clear and regenerate **only** `idle` frames from `base/`, then re-stitch `idle.png`. |
| `npm run gen:walk` | `tsx scripts/generate-hero.ts --only=walk --force` | Clear and regenerate **only** `walk` frames from `base/`, then re-stitch `walk.png`. |
| `npm run gen:attack` | `tsx scripts/generate-hero.ts --only=attack --force` | Clear and regenerate **only** `attack` frames from `base/`, then re-stitch `attack.png`. |
| `npm run stitch:hero` | `tsx scripts/generate-hero.ts --stitch-only` | Skip all generation and re-stitch `public/sprites/hero/{idle,walk,attack}.png` from cached frames. |
| `npm run gen:char` | `tsx scripts/generate-character.ts` | Generate a brand-new 8-POV HD-2D character from scratch using a text description (100% local & offline). |

### Supported CLI Flags (`scripts/generate-hero.ts`)

Pass flags to any npm script after `--`:

| Flag | Values / Default | Description |
| :--- | :--- | :--- |
| `--dry-run` | boolean *(off)* | Print planned API/local steps and payloads without making network requests, modifying files, or spending credits. |
| `--provider=<mode>` | `auto` *(default)* \| `local` \| `pixellab` | **`auto`**: use PixelLab cache & API first, auto-switching to `scripts/local-skill-generator.ts` on quota/credit/rate limits (`402`/`403`/`429`) or missing key.<br>**`local`**: skip PixelLab completely and generate all frames locally (unlimited, free).<br>**`pixellab`**: strict PixelLab API only (exits on quota/limit error). |
| `--only=<targets>` | `all` *(default)* or comma-separated `base`, `idle`, `walk`, `attack` | Process **only** the listed target(s). Untargeted folders (e.g., `base/` or `attack/`) are never modified or deleted; `base/` is read strictly read-only when omitted. |
| `--force` | boolean *(off)* | Clear and regenerate cached PNGs **only** inside the folder(s) selected by `--only`. |
| `--stitch-only` | boolean *(off)* | Skip all API/local generation and immediately re-stitch `public/sprites/hero/<motion>.png` from existing cached PNGs (can be combined with `--only=idle`). |
| `--out-dir=<path>` | `public/sprites/hero` *(default)* | Write stitched PNG atlases to a custom output folder (handy for testing without overwriting live sprites). |

### Custom Local Character Generator (`scripts/generate-character.ts`)

Create brand-new 8-POV HD-2D characters from scratch from a natural-language description (supports **English & Indonesian** keywords, 0 API calls, never touches `hero/` or `.cache/pixellab/`):

| Flag | Values / Default | Description |
| :--- | :--- | :--- |
| `--name=<id>` | **required** | Character ID / output folder name (e.g., `paladin`, `fire_mage`, `orc_boss`). |
| `--desc="<text>"` | **required** | Natural-language appearance, colors, outfit, headgear, and gear (EN & ID supported). |
| `--size=<px>` | `64` *(default)* \| `96` \| `128` | Frame size in pixels (`64` for standard heroes/enemies, `96`/`128` for bosses). Atlases stitch to `(size*4) × (size*8)`. |
| `--only=<targets>` | `base,idle,walk,attack` *(default)* | Comma-separated subset of motions to generate/re-stitch (`base`, `idle`, `walk`, `attack`, or `all`). |
| `--force` | boolean *(off)* | Clear and regenerate existing cached frames for this character's targeted motions. |

**Supported Trait Keywords (English & Indonesian):**
- **Weapons:** `sword`/`pedang`, `shield`/`perisai`, `staff`/`tongkat`, `axe`/`kapak`, `bow`/`panah`, `dagger`/`belati`, `spear`/`tombak`
- **Outfit & Headgear:** `armor`/`zirah`, `robe`/`jubah penyihir`, `tunic`/`tunik`, `cape`/`jubah`, `helmet`/`helm`, `hood`/`tudung`, `wizard hat`/`topi penyihir`, `crown`/`mahkota`, `spiky hair`, `horns`/`tanduk`, `orc`/`skeleton`/`demon`/`elf`
- **Colors (applied contextually to adjacent gear):** `gold`/`emas`, `silver`/`perak`, `red`/`crimson`/`merah`, `blue`/`navy`/`biru`, `green`/`emerald`/`hijau`, `purple`/`violet`/`ungu`, `black`/`obsidian`/`hitam`, `white`/`ivory`/`putih`, `brown`/`leather`/`coklat`, `orange`/`oranye`, `teal`/`cyan`/`toska`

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
│   └── characters/<name>/                 # Isolated cache per custom character (`gen:char`)
│       ├── base/{dir}_0.png               # 8 clean static directional base sprites
│       ├── idle/{dir}_{0..3}.png          # 32 isolated idle frames
│       ├── walk/{dir}_{0..3}.png          # 32 isolated walk frames
│       └── attack/{dir}_{0..3}.png        # 32 isolated attack frames
├── public/sprites/
│   ├── hero/                              # Hero stitched atlases auto-loaded by Three.js
│   │   ├── idle.png                       # 256x512px RGBA (4 cols x 8 rows @ 64x64px)
│   │   ├── walk.png                       # 256x512px RGBA (4 cols x 8 rows @ 64x64px)
│   │   └── attack.png                     # 256x512px RGBA (4 cols x 8 rows @ 64x64px)
│   └── <name>/                            # Custom character stitched atlases (`gen:char`)
│       ├── idle.png                       # (size*4)x(size*8) RGBA (default 256x512px)
│       ├── walk.png
│       └── attack.png
├── scripts/
│   ├── generate-hero.ts                   # PixelLab + auto-fallback CLI orchestrator & sharp stitcher
│   ├── local-skill-generator.ts           # Offline 64x64px 8-POV hero fallback generator
│   └── generate-character.ts              # Bilingual description-driven modular 8-POV character generator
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

All loaded textures use `THREE.NearestFilter`, `generateMipmaps = false`, `alphaTest: 0.5`, and synchronized `MeshDepthMaterial` shadows (`castShadow = true`). If any PNG is missing from `public/sprites/hero/`, the game automatically falls back to built-in 64×64px procedural 8-POV atlases.

---

## 4. Common Workflows (Copy-Paste Recipes)

### Preview the pipeline without spending API credits
```bash
npm run generate:hero -- --dry-run
```

### Regenerate ONLY `idle` or `walk` (leaving `base/` & `attack/` untouched)
```bash
# Regenerate & re-stitch only idle.png
npm run gen:idle

# Regenerate & re-stitch only walk.png
npm run gen:walk

# Regenerate & re-stitch both idle.png and walk.png together
npm run generate:hero -- --only=idle,walk --force
```

### Manually edit a cached frame and re-stitch into the game (0 API calls)
```bash
# 1. Edit any 64x64 frame inside .cache/pixellab/idle/ (or walk/ / attack/)
# 2. Re-stitch all 3 atlases (or only the motion you edited):
npm run stitch:hero
npm run stitch:hero -- --only=idle
```

### Generate completely offline / free using the local 8-POV skill
```bash
# Generate all 3 hero sheets locally (samples palette from .cache/pixellab/base/south.png if present)
npm run generate:hero -- --provider=local

# Regenerate only idle locally without touching attack.png
npm run gen:idle -- --provider=local
```

### Generate brand-new 8-POV custom characters from a description (100% local)
```bash
# Paladin Knight (English) -> public/sprites/paladin/{idle,walk,attack}.png (256x512)
npm run gen:char -- --name=paladin --desc="paladin knight wearing gold armor, blue cape, visored helmet, holding shield and sword"

# Ksatria Perak (Indonesian) -> public/sprites/ksatria/{idle,walk,attack}.png (256x512)
npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang"

# Fire Mage with wizard hat & staff
npm run gen:char -- --name=fire_mage --desc="fire mage wearing crimson robe, gold trim, pointed wizard hat, holding glowing staff"

# Large 128x128 Boss (Orc Warlord -> 512x1024 atlases)
npm run gen:char -- --name=orc_boss --desc="horned orc warlord wearing black armor, purple cape, holding massive battle axe" --size=128
```

---

## 5. In-Game Controls

*(Matches live bindings in `src/core/Input.ts`)*

| Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / `Arrow Keys` | Move in 8 camera-relative directions |
| `Space` / `J` | 3-Hit directional sword combo (soft-locks onto nearby targets) |
| `K` | Special Skill (**Aether Whirlwind**) — triggers **`FINISH!`** execution on `BREAK!` enemies |
| `Shift` | Dash with brief invulnerability frames |
| `R` | Restart battle |

