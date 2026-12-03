# Environment Prompts — Trees — 8-Direction (4×2) Turnaround 2.5D Sprite Sheets

- **Output Folder:** `public/environment/trees/`
- **Asset Type:** 8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background
- **Existing Manual PNGs (0/5):** _None yet_
- **Prompts Included (ALL assets (--all)):** `oak-tree.png`, `pine-tree.png`, `autumn-tree.png`, `scorched-tree.png`, `highland-pine.png`

> **Workflow Tip:** Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/trees/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)

---

## 1. Sunlit Fantasy Oak Tree

- **Zones:** Aetheria Town (0,0) Park · Emerald Meadow (0,-1)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/trees/oak-tree.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Lush classic JRPG fantasy oak tree with a sturdy slightly gnarled warm-brown bark trunk, flared surface roots, and a full rounded layered canopy of vibrant sunlit emerald and forest-green leaf clusters.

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
- Art direction note: Rich clustered pixel foliage with crisp dark pixel outlines, bright sunlit top-left leaf highlights, and cool deep-green underside shading.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 2. Tall Emerald Conifer Pine Tree

- **Zones:** Emerald Meadow (0,-1) · Whispering Woods (1,0)
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/trees/pine-tree.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Tall majestic evergreen conifer pine tree with tiered drooping boughs of deep emerald and teal-green pine needles, textured reddish-brown bark trunk visible at the base, and pointed crown.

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
- Art direction note: Clear layered tier silhouette reminiscent of 32-bit HD-2D forest dioramas with crisp pixel needle clusters.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 3. Golden Autumn Maple Tree

- **Zones:** Whispering Woods (1,0) — Autumn Canopy
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/trees/autumn-tree.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Enchanted autumn woodland maple tree with a dark textured bark trunk and glowing layered foliage in warm amber-gold, burnt orange, and deep crimson leaf clusters.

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
- Art direction note: Warm glowing autumn palette contrasting beautifully against emerald pines and deep mossy forest floors.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 4. Scorched Dead Ruins Tree

- **Zones:** Crimson Ruins (0,1) — Scorched Stronghold
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/trees/scorched-tree.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Twisted ancient dead tree scorched by warfire, featuring gnarled charcoal-black and ash-brown bark, bare jagged skeletal branches reaching upward, and tiny glowing orange ember cracks inside the bark.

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
- Art direction note: Dramatic gothic fantasy silhouette with crisp dark pixel linework and subtle warm rim glow on cracked wood.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```

## 5. Wind-Swept Highland Pine

- **Zones:** Misty Highlands (-1,0) — Crystal Peaks
- **Recommended Size:** 1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)

Save as: `public/environment/trees/highland-pine.png`

```text
Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Rugged wind-swept alpine highland pine tree with weathered gray-brown bark, subtly windswept tiered branches of frosty slate-teal and deep spruce needles dusted with pale mist highlights.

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
- Art direction note: Distinct cool mountain palette harmonizing with slate bedrock and amethyst-cyan crystal formations.
- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.
```
