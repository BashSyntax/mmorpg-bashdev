# Environment Prompts — Plants, Foliage & Flowers — 8-Direction (4×2) Turnaround Sheets

- **Output Folder:** `public/environment/plants/`
- **Asset Type:** 8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background
- **Existing Manual PNGs (0/6):** _None yet_
- **Prompts Included (ALL assets (--all)):** `wildflowers.png`, `grass-tuft.png`, `glowing-mushroom.png`, `fern-bush.png`, `flowerbed.png`, `reeds.png`

> **Workflow Tip:** Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/plants/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)

---

## 1. Meadow Wildflower Clump

- **Zones:** Emerald Meadow (0,-1) · Whispering Woods (1,0)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/plants/wildflowers.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Cheerful clustered patch of fantasy meadow wildflowers blooming with pink, golden-yellow, and sky-blue pixel blossoms nested inside vibrant green foliage stems.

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
- Art direction note: Low compact ground-cover clump that reads crisply even at small 1-unit world scale.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 2. Tall Meadow Grass Tuft

- **Zones:** Emerald Meadow (0,-1) · Whispering Woods (1,0)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/plants/grass-tuft.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Lush fan-shaped clump of tall curved emerald-green and sunlit lime-tipped wild grass blades with crisp dark pixel outlines.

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
- Art direction note: Designed to sway gently in the wind as 2.5D ground foliage across open fields.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 3. Glowing Forest Mushroom Cluster

- **Zones:** Whispering Woods (1,0) — Enchanted Forest
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/plants/glowing-mushroom.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Trio of magical bioluminescent woodland mushrooms (one tall central cap flanked by two smaller caps) with pale cream stems and glowing teal-mint spotted caps radiating soft cyan highlights.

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
- Art direction note: Enchanted JRPG forest accent with unmistakable silhouette and bright bioluminescent cap contrast.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 4. Woodland Fern Bush

- **Zones:** Emerald Meadow (0,-1) · Whispering Woods (1,0)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/plants/fern-bush.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Lush arching cluster of serrated woodland fern fronds radiating outward in layered deep forest-green and sunlit emerald highlights.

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
- Art direction note: Clean frond silhouettes that stay crisp under NearestFilter pixel rendering.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 5. Aetheria Town Stone Flowerbed

- **Zones:** Aetheria Town (0,0) — Grand Central Plaza
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/plants/flowerbed.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Ornamental low carved limestone town plaza planter bed brimming with trimmed green shrubbery and bright blooming red, golden, and sky-blue garden flowers.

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
- Art direction note: Warm welcoming JRPG hub-town decoration placed symmetrically around the central plaza fountain.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 6. Pond-Edge Reeds & Cattails

- **Zones:** Emerald Meadow (0,-1) — Western Pond Edge
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/plants/reeds.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Cluster of slender tall emerald-green marsh reeds and three classic brown velvet cattail stalks arching slightly at the tips.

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
- Art direction note: Placed around the sparkling Emerald Meadow pond bank to frame the shoreline.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```
