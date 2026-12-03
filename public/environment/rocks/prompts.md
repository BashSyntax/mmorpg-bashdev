# Environment Prompts — Rocks, Crystals & Ancient Monoliths — 8-Direction (4×2) Turnaround Sheets

- **Output Folder:** `public/environment/rocks/`
- **Asset Type:** 8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background
- **Existing Manual PNGs (0/6):** _None yet_
- **Prompts Included (ALL assets (--all)):** `mossy-boulder.png`, `highland-crag.png`, `crystal-cluster.png`, `stone-monolith.png`, `ruined-pillar.png`, `highland-shrine.png`

> **Workflow Tip:** Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/rocks/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)

---

## 1. Mossy Forest Boulder

- **Zones:** Emerald Meadow (0,-1) · Whispering Woods (1,0)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/rocks/mossy-boulder.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Chunky weathered medieval fantasy limestone boulder with faceted chiseled stone planes, tiny cracks, and thick draping blankets of plush emerald-green moss and a couple of small pebbles at its base.

Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):
- Row 1 (Top row, Left → Right):
  1. Col 1: S  (Front view — facing directly toward camera)
  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)
  3. Col 3: W  (Left side profile — rotated 90°)
  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)
- Row 2 (Bottom row, Left → Right):
  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)
  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)
  7. Col 3: E  (Right side profile — rotated 270°)
  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)

Strict Technical, Scale & Export Requirements:
- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).
- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.
- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.
- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.
- True transparent background (alpha channel PNG, completely empty transparent backdrop).
- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).
- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.
- Art direction note: Grounded wide base resting flat on the invisible floor line so it seats naturally onto 3D ground.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 2. Jagged Highland Crag / Basalt Outcrop

- **Zones:** Misty Highlands (-1,0) · Crimson Ruins (0,1)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/rocks/highland-crag.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Sharp angular cluster of layered dark slate-blue and charcoal mountain rock crags with chiseled mineral ledges and crisp bright stone rim highlights.

Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):
- Row 1 (Top row, Left → Right):
  1. Col 1: S  (Front view — facing directly toward camera)
  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)
  3. Col 3: W  (Left side profile — rotated 90°)
  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)
- Row 2 (Bottom row, Left → Right):
  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)
  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)
  7. Col 3: E  (Right side profile — rotated 270°)
  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)

Strict Technical, Scale & Export Requirements:
- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).
- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.
- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.
- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.
- True transparent background (alpha channel PNG, completely empty transparent backdrop).
- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).
- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.
- Art direction note: Versatile dark rocky crag silhouette that works cleanly in both alpine highland slopes and volcanic ruin wastelands.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 3. Glowing Cyan & Amethyst Crystal Cluster

- **Zones:** Misty Highlands (-1,0) — Crystal Peaks
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/rocks/crystal-cluster.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Radiant fantasy crystal formation erupting upward from a dark slate rock base, composed of tall sharp hexagonal crystal spires in luminous cyan-aqua and royal amethyst-violet with crisp white specular facet gleams.

Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):
- Row 1 (Top row, Left → Right):
  1. Col 1: S  (Front view — facing directly toward camera)
  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)
  3. Col 3: W  (Left side profile — rotated 90°)
  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)
- Row 2 (Bottom row, Left → Right):
  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)
  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)
  7. Col 3: E  (Right side profile — rotated 270°)
  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)

Strict Technical, Scale & Export Requirements:
- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).
- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.
- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.
- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.
- True transparent background (alpha channel PNG, completely empty transparent backdrop).
- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).
- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.
- Art direction note: Self-luminous crystalline pixel shading with sharp geometric facets and crisp dark outer outlines.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 4. Carved Woodland Rune Monolith

- **Zones:** Whispering Woods (1,0) — Ancient Woodland Shrine
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/rocks/stone-monolith.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Tall ancient carved standing stone monolith on a weathered pedestal, draped with trailing forest moss and etched down the center with luminous cyan-teal ancient JRPG arcane runes.

Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):
- Row 1 (Top row, Left → Right):
  1. Col 1: S  (Front view — facing directly toward camera)
  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)
  3. Col 3: W  (Left side profile — rotated 90°)
  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)
- Row 2 (Bottom row, Left → Right):
  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)
  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)
  7. Col 3: E  (Right side profile — rotated 270°)
  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)

Strict Technical, Scale & Export Requirements:
- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).
- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.
- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.
- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.
- True transparent background (alpha channel PNG, completely empty transparent backdrop).
- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).
- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.
- Art direction note: Vertical mystical obelisk proportions matching a 4.8-unit tall shrine pillar in-game.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 5. Fractured Ruined Stone Pillar

- **Zones:** Crimson Ruins (0,1) — Warlord Stronghold & Boss Arena
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/rocks/ruined-pillar.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Tall ancient gothic stone temple column with a cracked stepped base, fluted weathered dark-gray stone shaft broken jaggedly at the top, and faint glowing crimson rune carvings.

Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):
- Row 1 (Top row, Left → Right):
  1. Col 1: S  (Front view — facing directly toward camera)
  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)
  3. Col 3: W  (Left side profile — rotated 90°)
  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)
- Row 2 (Bottom row, Left → Right):
  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)
  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)
  7. Col 3: E  (Right side profile — rotated 270°)
  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)

Strict Technical, Scale & Export Requirements:
- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).
- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.
- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.
- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.
- True transparent background (alpha channel PNG, completely empty transparent backdrop).
- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).
- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.
- Art direction note: Battle-scarred stronghold architecture with crisp chiseled pixel edges and scorched shading.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 6. Ancient Highland Sanctum Obelisk

- **Zones:** Misty Highlands (-1,0) — Guardian Boss Sanctum
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/rocks/highland-shrine.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Regal ancient alpine shrine obelisk carved from pale silver-slate stone with weathered gold trim bands, floating small crystal shards inlaid near the crown, and glowing violet-cyan sanctum runes.

Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):
- Row 1 (Top row, Left → Right):
  1. Col 1: S  (Front view — facing directly toward camera)
  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)
  3. Col 3: W  (Left side profile — rotated 90°)
  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)
- Row 2 (Bottom row, Left → Right):
  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)
  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)
  7. Col 3: E  (Right side profile — rotated 270°)
  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)

Strict Technical, Scale & Export Requirements:
- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).
- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.
- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.
- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.
- True transparent background (alpha channel PNG, completely empty transparent backdrop).
- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).
- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.
- Art direction note: Grand mythical temple landmark framing the Lv. 40 World Boss Sanctum.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```
