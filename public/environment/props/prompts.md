# Environment Prompts — Town & World Props — 8-Direction (4×2) Turnaround Sheets

- **Output Folder:** `public/environment/props/`
- **Asset Type:** 8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background
- **Existing Manual PNGs (0/10):** _None yet_
- **Prompts Included (ALL assets (--all)):** `streetlamp.png`, `wooden-bench.png`, `wooden-fence.png`, `iron-brazier.png`, `signpost.png`, `crate-barrel.png`, `fallen-log.png`, `fountain.png`, `market-stall.png`, `guild-banner.png`

> **Workflow Tip:** Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/props/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)

---

## 1. Wrought-Iron Fantasy Streetlamp

- **Zones:** Aetheria Town (0,0) Plaza & Avenues · Whispering Woods (1,0) Gate
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/streetlamp.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Tall elegant medieval wrought-iron lamp post with decorative scrolled bracket arm and a hexagonal glass lantern glowing warmly with golden-amber candlelight inside.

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
- Art direction note: Tall narrow vertical prop; engine attaches dynamic warm PointLight near the hanging lantern glass.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 2. Town Park Wooden Bench

- **Zones:** Aetheria Town (0,0) — Grand Plaza
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/wooden-bench.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Cozy medieval town square park bench built from warm polished oak wooden planks with decorative dark wrought-iron legs and scrolled side armrests.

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
- Art direction note: Classic JRPG town plaza furniture, crisp woodgrain pixel shading and clean silhouette.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 3. Rustic Wooden Pasture Fence

- **Zones:** Emerald Meadow (0,-1) — South Gate & East Glade
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/wooden-fence.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Horizontal rustic split-rail countryside wooden fence segment made of three weathered oak posts joined by two rough-hewn horizontal timber rails and tiny tufts of grass at the post bases.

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
- Art direction note: Modular countryside fence section that looks great placed side-by-side in rows.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 4. Burning Iron Stronghold Brazier

- **Zones:** Crimson Ruins (0,1) — Boss Arena & Approach
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/iron-brazier.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Heavy medieval dark wrought-iron fire brazier pedestal with spiked rim bowl filled with glowing hot red-orange coals and dark forged iron legs.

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
- Art direction note: Keep the top above the coals clear (or minimal low ember glow) because the 3D engine renders animated pixel flames and flickering dynamic orange PointLights right above the bowl.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 5. Wooden Crossroads Signpost

- **Zones:** Aetheria Town (0,0) Plaza · Emerald Meadow (0,-1) Gate
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/signpost.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Classic JRPG adventure wooden crossroads signpost with a weathered timber post, two angled wooden directional arrow boards pointing left and right, iron nails, and a tiny tuft of moss (no readable letters or text).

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
- Art direction note: Strictly ZERO text, letters, or numbers painted on the wooden sign boards — use pure woodgrain and weathered planks only.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 6. Merchant Crates & Oak Barrel Cluster

- **Zones:** Aetheria Town (0,0) — NW Market Square
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/crate-barrel.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Tight medieval merchant supply cluster consisting of a reinforced wooden cargo crate next to an iron-banded oak storage barrel with a folded cloth sack resting beside them.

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
- Art direction note: Warm bustling market square prop matching Merchant Elara’s district palette.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 7. Fallen Mossy Forest Log

- **Zones:** Whispering Woods (1,0) — Ancient Canopy
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/fallen-log.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Thick weathered fallen ancient tree log lying horizontally on the forest floor, featuring dark ridged bark, hollow cut end rings, thick patches of lush emerald moss, and tiny glowing shelf mushrooms.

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
- Art direction note: Wider horizontal silhouette for natural woodland obstacles.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 8. Grand 3-Tier Town Plaza Fountain

- **Zones:** Aetheria Town (0,0) — Center of Grand Alun-Alun Plaza
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/fountain.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Majestic medieval JRPG three-tier carved pale stone town plaza fountain with wide octagonal basin, shimmering azure water cascading cleanly from upper bowls, and a gleaming golden crest finial at the pinnacle.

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
- Art direction note: Hero centerpiece landmark of Aetheria Town; engine layers animated sparkling water splash particles around it.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 9. Medieval Merchant Market Stall

- **Zones:** Aetheria Town (0,0) — NW Market Square
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/market-stall.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Charming open-front medieval JRPG merchant market stall with timber frame posts, festive red-and-cream striped cloth canopy awning, and wooden display counter stocked with colorful potion bottles, apples, and folded fabric bolts.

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
- Art direction note: Warm storybook JRPG bazaar centerpiece behind Merchant Elara.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 10. Adventurer Guild Standing Banner

- **Zones:** Aetheria Town (0,0) — South Guild Hall Courtyard
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/props/guild-banner.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Regal standing medieval guild banner pole crafted from dark wood and golden spear finial, draping a long crimson velvet swallowtail pennant bordered with gold trim and an ornate golden crossed-swords emblem (no text).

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
- Art direction note: Crisp noble guild heraldry matching Elder Kael’s Adventurer Guild Hall.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```
