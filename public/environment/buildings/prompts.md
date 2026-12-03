# Environment Prompts — Building Wall & Roof Seamless Textures

- **Output Folder:** `public/environment/buildings/`
- **Asset Type:** Tileable 1:1 flat architectural 32-bit HD-2D pixel-art textures for 3D Town buildings & walls
- **Existing Manual PNGs (0/4):** _None yet_
- **Prompts Included (ALL assets (--all)):** `town-wall-timber.png`, `town-roof-tile.png`, `stone-wall.png`, `ruined-wall.png`

> **Workflow Tip:** Save generated seamless 1:1 PNG textures directly into `public/environment/buildings/`. Do NOT run white-background removal on building textures — they must remain 100% opaque, flat, seamlessly repeatable architectural materials.

---

## 1. Half-Timbered Town House Wall

- **Zones:** Aetheria Town (0,0) — Guild Hall, Tavern, Inn, Smithy & Cottages
- **Recommended Size:** 512x512 px (1:1 seamless flat wall tile)

Save as: `public/environment/buildings/town-wall-timber.png`

```text
Create a seamless, tileable flat architectural texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Flat seamless medieval European half-timbered plaster house wall texture featuring warm ivory-cream stucco panels framed by crisp dark oak timber cross-beams, subtle plaster weathering, and delicate pixel shading.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, strictly flat front-on orthographic surface view with ZERO perspective distortion, ZERO 3D angle, and ZERO camera tilt.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with even illumination and no dark edge vignetting.
- Edge-to-edge full-bleed architectural material texture with ZERO borders, ZERO frames, ZERO sky, ZERO ground, and ZERO windows/doors baked in.
- Crisp 32-bit pixel art detailing with clean pixel outlines and tactile hand-shaded relief; no blurry photo textures.
- Art direction note: Keep plaster tone light and neutral-warm so per-building color tints (Guild Hall, Tavern, Forge, Cottages) blend naturally on 3D building meshes.
- Strictly NO text, NO numbers, NO logos, NO grid overlays, and NO watermarks.
```

## 2. Medieval Town Shingle Roof Tiles

- **Zones:** Aetheria Town (0,0) — All Town Building Roofs
- **Recommended Size:** 512x512 px (1:1 seamless flat roof tile)

Save as: `public/environment/buildings/town-roof-tile.png`

```text
Create a seamless, tileable flat architectural texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Flat seamless overlapping medieval scalloped clay/slate roof shingle texture in neutral pale-gray and warm off-white stone values with crisp dark pixel overlap lines and individual tile bevel highlights.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, strictly flat front-on orthographic surface view with ZERO perspective distortion, ZERO 3D angle, and ZERO camera tilt.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with even illumination and no dark edge vignetting.
- Edge-to-edge full-bleed architectural material texture with ZERO borders, ZERO frames, ZERO sky, ZERO ground, and ZERO windows/doors baked in.
- Crisp 32-bit pixel art detailing with clean pixel outlines and tactile hand-shaded relief; no blurry photo textures.
- Art direction note: Intentionally neutral light grayscale/desaturated value so Three.js material color tinting cleanly renders royal blue (Guild Hall), terracotta red (Tavern), forest green, and slate roofs with crisp pixel shingle detail.
- Strictly NO text, NO numbers, NO logos, NO grid overlays, and NO watermarks.
```

## 3. Medieval Fortress Cut Stone Wall

- **Zones:** Aetheria Town (0,0) Perimeter Walls, Watchtowers & Portal Arches · World Cliffs
- **Recommended Size:** 512x512 px (1:1 seamless flat stone tile)

Save as: `public/environment/buildings/stone-wall.png`

```text
Create a seamless, tileable flat architectural texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Flat seamless medieval castle ashlar masonry wall made of staggered rectangular cut limestone and granite blocks in warm weathered grays with crisp dark mortar joints, chiseled bevels, and subtle moss hints.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, strictly flat front-on orthographic surface view with ZERO perspective distortion, ZERO 3D angle, and ZERO camera tilt.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with even illumination and no dark edge vignetting.
- Edge-to-edge full-bleed architectural material texture with ZERO borders, ZERO frames, ZERO sky, ZERO ground, and ZERO windows/doors baked in.
- Crisp 32-bit pixel art detailing with clean pixel outlines and tactile hand-shaded relief; no blurry photo textures.
- Art direction note: Classic JRPG fortress masonry that tiles cleanly horizontally and vertically on perimeter walls, watchtowers, and portal gateways.
- Strictly NO text, NO numbers, NO logos, NO grid overlays, and NO watermarks.
```

## 4. Scorched Ruined Fortress Stonework

- **Zones:** Crimson Ruins (0,1) — Broken Fortress Walls & Perimeter Cliffs
- **Recommended Size:** 512x512 px (1:1 seamless flat stone tile)

Save as: `public/environment/buildings/ruined-wall.png`

```text
Create a seamless, tileable flat architectural texture in 32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette.

Subject: Flat seamless ancient cracked dark volcanic basalt fortress wall made of heavy chipped dark slate-brown stone blocks, deep weathered mortar fractures, and subtle soot weathering.

Strict Technical & Composition Requirements:
- Square 1:1 aspect ratio, strictly flat front-on orthographic surface view with ZERO perspective distortion, ZERO 3D angle, and ZERO camera tilt.
- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with even illumination and no dark edge vignetting.
- Edge-to-edge full-bleed architectural material texture with ZERO borders, ZERO frames, ZERO sky, ZERO ground, and ZERO windows/doors baked in.
- Crisp 32-bit pixel art detailing with clean pixel outlines and tactile hand-shaded relief; no blurry photo textures.
- Art direction note: Heavy weathered dungeon stonework matching Crimson Ruins warlord fortifications.
- Strictly NO text, NO numbers, NO logos, NO grid overlays, and NO watermarks.
```
