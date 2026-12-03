# Environment Prompts — Ground & Terrain Seamless Textures

- **Output Folder:** `public/environment/ground/`
- **Asset Type:** Tileable 1:1 top-down 32-bit HD-2D pixel-art ground textures (wrapped via THREE.RepeatWrapping)
- **Existing Manual PNGs (0/7):** _None yet_
- **Prompts Included (ALL assets (--all)):** `town-cobble.png`, `meadow-grass.png`, `dirt-path.png`, `stone-path.png`, `woods-floor.png`, `ruins-basalt.png`, `highlands-rock.png`

> **Workflow Tip:** Save generated seamless 1:1 PNG textures directly into `public/environment/ground/`. Do NOT run white-background removal on ground textures — they must remain 100% opaque, borderless, seamlessly repeatable tiles.

---

## 1. Aetheria Town Cobblestone Plaza

- **Zones:** Aetheria Town (0,0) — Grand Plaza, Avenues & Courtyards
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/town-cobble.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Sunlit warm medieval fantasy town cobblestone pavement made of rounded hand-laid limestone and sandstone cobbles in warm cream, soft ochre, and muted slate-gray tones with darker mortar crevices and occasional tiny clover sprigs tucked between stones.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Consistent top-down sunlit JRPG village plaza palette matching Octopath Traveler & Star Ocean Second Story R; gentle tactile stone bevel highlights without harsh contrast that would look noisy when tiled.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```

## 2. Emerald Meadow Sunlit Grass

- **Zones:** Aetheria Town (0,0) Gardens · Emerald Meadow (0,-1) Main Terrain
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/meadow-grass.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Lush sunlit emerald-green fantasy meadow grass ground texture featuring layered pixel grass blades, subtle clover tufts, soft sunlit lime-green patches, and tiny scattered white/yellow meadow flower specks.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Balanced mid-tone saturation so colorful 32-bit anime hero and monster sprites pop cleanly against the ground; zero large dark blotches that create visible tiling grids.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```

## 3. Countryside Dirt Trail

- **Zones:** Emerald Meadow (0,-1) — Hunting Trails & Pond Bank
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/dirt-path.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Warm compacted earthen dirt path texture in rich golden-ochre and warm sienna soil tones, dotted with tiny rounded pebbles, subtle wagon-worn texture grain, and sparse dried grass flecks.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Natural hand-painted 32-bit JRPG trail texture with uniform grain density so long roads tile smoothly with zero obvious repeating landmarks.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```

## 4. Ancient Mossy Flagstone Pathway

- **Zones:** Whispering Woods (1,0) Forest Path · Crimson Ruins (0,1) Arena Road · Misty Highlands (-1,0) Ridge Road
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/stone-path.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Weathered ancient cut flagstone paving tiles in cool weathered gray-beige stone with subtle cracks, mossy crevices, and worn beveled edges.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Neutral stone value so zone lighting and slight tinting adapt naturally across woodland shrines, ruins arenas, and highland sanctuaries.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```

## 5. Whispering Woods Deep Forest Floor

- **Zones:** Whispering Woods (1,0) — Ancient Canopy Floor
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/woods-floor.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Rich shaded woodland forest floor combining deep emerald moss beds, dark loamy forest soil, scattered fallen golden-amber and russet autumn leaves, and fine pine needles.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Atmospheric cool-emerald and warm-amber contrast evoking an enchanted ancient JRPG forest while keeping clear readability for ground shadows and monster telegraphs.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```

## 6. Crimson Ruins Cracked Scorched Basalt

- **Zones:** Crimson Ruins (0,1) — Warlord Stronghold Ground
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/ruins-basalt.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Scorched dark volcanic basalt and cracked crimson-tinted wasteland earth with weathered stone fractures, scattered dark ash gravel, and very subtle smoldering warm-rust mineral veins deep inside thin cracks.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Dark charcoal-umber base with controlled contrast so bright red boss telegraphs, burning braziers, and hero skills remain vividly legible.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```

## 7. Misty Highlands Alpine Stone Ground

- **Zones:** Misty Highlands (-1,0) — Crystal Peaks Ground
- **Recommended Size:** 512x512 px (1:1 seamless tile)

Save as: `public/environment/ground/highlands-rock.png`

```text
Create a seamless, tileable top-down ground texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Cool misty alpine highland bedrock texture made of layered slate-blue and lavender-gray mountain stone, weathered stone gravel, and sparse silvery-teal highland lichen.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.
- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.
- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.
- Art direction note: Crisp cool-toned high-altitude palette that complements glowing cyan and amethyst highland crystal clusters.
- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.
```
