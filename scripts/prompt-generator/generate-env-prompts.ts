import fs from 'node:fs/promises';
import path from 'node:path';

export type EnvCategory = 'ground' | 'trees' | 'rocks' | 'plants' | 'props' | 'buildings';
export type EnvPromptMode = 'seamless-ground' | 'seamless-building' | 'turnaround-8dir';

export interface EnvAssetPromptSpec {
  readonly id: string;
  readonly category: EnvCategory;
  readonly fileName: string;
  readonly title: string;
  readonly zones: string;
  readonly mode: EnvPromptMode;
  readonly recommendedResolution: string;
  readonly subjectDescription: string;
  readonly detailNotes: string;
}

interface CategoryMeta {
  readonly category: EnvCategory;
  readonly heading: string;
  readonly subtitle: string;
  readonly workflowNote: string;
}

export const ENV_CATEGORY_META: Record<EnvCategory, CategoryMeta> = {
  ground: {
    category: 'ground',
    heading: 'Ground & Terrain Seamless Textures',
    subtitle: 'Tileable 1:1 top-down 32-bit HD-2D pixel-art ground textures (wrapped via THREE.RepeatWrapping)',
    workflowNote:
      'Save generated seamless 1:1 PNG textures directly into `public/environment/ground/`. Do NOT run white-background removal on ground textures — they must remain 100% opaque, borderless, seamlessly repeatable tiles.',
  },
  trees: {
    category: 'trees',
    heading: 'Trees — 8-Direction (4×2) Turnaround 2.5D Sprite Sheets',
    subtitle:
      '8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background',
    workflowNote:
      'Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/trees/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)',
  },
  rocks: {
    category: 'rocks',
    heading: 'Rocks, Crystals & Ancient Monoliths — 8-Direction (4×2) Turnaround Sheets',
    subtitle:
      '8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background',
    workflowNote:
      'Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/rocks/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)',
  },
  plants: {
    category: 'plants',
    heading: 'Plants, Foliage & Flowers — 8-Direction (4×2) Turnaround Sheets',
    subtitle:
      '8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background',
    workflowNote:
      'Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/plants/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)',
  },
  props: {
    category: 'props',
    heading: 'Town & World Props — 8-Direction (4×2) Turnaround Sheets',
    subtitle:
      '8-directional turnaround sprite sheets (4 cols × 2 rows: Row 1 = S, SW, W, NW · Row 2 = N, NE, E, SE) with true transparent PNG background',
    workflowNote:
      'Generate as a 2:1 (4 cols × 2 rows, 8 equal square cells) PNG RGBA turnaround sheet with a true transparent background and save directly into `public/environment/props/`. (If an image generator ever outputs a solid backdrop, `npm run clean:env` is available and safely skips already-transparent PNGs.)',
  },
  buildings: {
    category: 'buildings',
    heading: 'Building Wall & Roof Seamless Textures',
    subtitle: 'Tileable 1:1 flat architectural 32-bit HD-2D pixel-art textures for 3D Town buildings & walls',
    workflowNote:
      'Save generated seamless 1:1 PNG textures directly into `public/environment/buildings/`. Do NOT run white-background removal on building textures — they must remain 100% opaque, flat, seamlessly repeatable architectural materials.',
  },
};

export const ENV_CATEGORIES: readonly EnvCategory[] = [
  'ground',
  'trees',
  'rocks',
  'plants',
  'props',
  'buildings',
];

/**
 * Complete inventory of all environment assets audited across all 5 zones:
 * - (0, 0) Aetheria Town
 * - (0, -1) Emerald Meadow
 * - (1, 0) Whispering Woods
 * - (0, 1) Crimson Ruins
 * - (-1, 0) Misty Highlands
 */
export const ENV_ASSET_CATALOG: readonly EnvAssetPromptSpec[] = [
  // ============================================================================
  // 1. GROUND SEAMLESS TEXTURES (7)
  // ============================================================================
  {
    id: 'town-cobble',
    category: 'ground',
    fileName: 'town-cobble.png',
    title: 'Aetheria Town Cobblestone Plaza',
    zones: 'Aetheria Town (0,0) — Grand Plaza, Avenues & Courtyards',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Sunlit warm medieval fantasy town cobblestone pavement made of rounded hand-laid limestone and sandstone cobbles in warm cream, soft ochre, and muted slate-gray tones with darker mortar crevices and occasional tiny clover sprigs tucked between stones',
    detailNotes:
      'Consistent top-down sunlit JRPG village plaza palette matching Octopath Traveler & Star Ocean Second Story R; gentle tactile stone bevel highlights without harsh contrast that would look noisy when tiled.',
  },
  {
    id: 'meadow-grass',
    category: 'ground',
    fileName: 'meadow-grass.png',
    title: 'Emerald Meadow Sunlit Grass',
    zones: 'Aetheria Town (0,0) Gardens · Emerald Meadow (0,-1) Main Terrain',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Lush sunlit emerald-green fantasy meadow grass ground texture featuring layered pixel grass blades, subtle clover tufts, soft sunlit lime-green patches, and tiny scattered white/yellow meadow flower specks',
    detailNotes:
      'Balanced mid-tone saturation so colorful 32-bit anime hero and monster sprites pop cleanly against the ground; zero large dark blotches that create visible tiling grids.',
  },
  {
    id: 'dirt-path',
    category: 'ground',
    fileName: 'dirt-path.png',
    title: 'Countryside Dirt Trail',
    zones: 'Emerald Meadow (0,-1) — Hunting Trails & Pond Bank',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Warm compacted earthen dirt path texture in rich golden-ochre and warm sienna soil tones, dotted with tiny rounded pebbles, subtle wagon-worn texture grain, and sparse dried grass flecks',
    detailNotes:
      'Natural hand-painted 32-bit JRPG trail texture with uniform grain density so long roads tile smoothly with zero obvious repeating landmarks.',
  },
  {
    id: 'stone-path',
    category: 'ground',
    fileName: 'stone-path.png',
    title: 'Ancient Mossy Flagstone Pathway',
    zones: 'Whispering Woods (1,0) Forest Path · Crimson Ruins (0,1) Arena Road · Misty Highlands (-1,0) Ridge Road',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Weathered ancient cut flagstone paving tiles in cool weathered gray-beige stone with subtle cracks, mossy crevices, and worn beveled edges',
    detailNotes:
      'Neutral stone value so zone lighting and slight tinting adapt naturally across woodland shrines, ruins arenas, and highland sanctuaries.',
  },
  {
    id: 'woods-floor',
    category: 'ground',
    fileName: 'woods-floor.png',
    title: 'Whispering Woods Deep Forest Floor',
    zones: 'Whispering Woods (1,0) — Ancient Canopy Floor',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Rich shaded woodland forest floor combining deep emerald moss beds, dark loamy forest soil, scattered fallen golden-amber and russet autumn leaves, and fine pine needles',
    detailNotes:
      'Atmospheric cool-emerald and warm-amber contrast evoking an enchanted ancient JRPG forest while keeping clear readability for ground shadows and monster telegraphs.',
  },
  {
    id: 'ruins-basalt',
    category: 'ground',
    fileName: 'ruins-basalt.png',
    title: 'Crimson Ruins Cracked Scorched Basalt',
    zones: 'Crimson Ruins (0,1) — Warlord Stronghold Ground',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Scorched dark volcanic basalt and cracked crimson-tinted wasteland earth with weathered stone fractures, scattered dark ash gravel, and very subtle smoldering warm-rust mineral veins deep inside thin cracks',
    detailNotes:
      'Dark charcoal-umber base with controlled contrast so bright red boss telegraphs, burning braziers, and hero skills remain vividly legible.',
  },
  {
    id: 'highlands-rock',
    category: 'ground',
    fileName: 'highlands-rock.png',
    title: 'Misty Highlands Alpine Stone Ground',
    zones: 'Misty Highlands (-1,0) — Crystal Peaks Ground',
    mode: 'seamless-ground',
    recommendedResolution: '512x512 px (1:1 seamless tile)',
    subjectDescription:
      'Cool misty alpine highland bedrock texture made of layered slate-blue and lavender-gray mountain stone, weathered stone gravel, and sparse silvery-teal highland lichen',
    detailNotes:
      'Crisp cool-toned high-altitude palette that complements glowing cyan and amethyst highland crystal clusters.',
  },

  // ============================================================================
  // 2. TREES — ISOLATED UPRIGHT 2.5D SPRITES (5)
  // ============================================================================
  {
    id: 'oak-tree',
    category: 'trees',
    fileName: 'oak-tree.png',
    title: 'Sunlit Fantasy Oak Tree',
    zones: 'Aetheria Town (0,0) Park · Emerald Meadow (0,-1)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Lush classic JRPG fantasy oak tree with a sturdy slightly gnarled warm-brown bark trunk, flared surface roots, and a full rounded layered canopy of vibrant sunlit emerald and forest-green leaf clusters',
    detailNotes:
      'Rich clustered pixel foliage with crisp dark pixel outlines, bright sunlit top-left leaf highlights, and cool deep-green underside shading.',
  },
  {
    id: 'pine-tree',
    category: 'trees',
    fileName: 'pine-tree.png',
    title: 'Tall Emerald Conifer Pine Tree',
    zones: 'Emerald Meadow (0,-1) · Whispering Woods (1,0)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Tall majestic evergreen conifer pine tree with tiered drooping boughs of deep emerald and teal-green pine needles, textured reddish-brown bark trunk visible at the base, and pointed crown',
    detailNotes:
      'Clear layered tier silhouette reminiscent of 32-bit HD-2D forest dioramas with crisp pixel needle clusters.',
  },
  {
    id: 'autumn-tree',
    category: 'trees',
    fileName: 'autumn-tree.png',
    title: 'Golden Autumn Maple Tree',
    zones: 'Whispering Woods (1,0) — Autumn Canopy',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Enchanted autumn woodland maple tree with a dark textured bark trunk and glowing layered foliage in warm amber-gold, burnt orange, and deep crimson leaf clusters',
    detailNotes:
      'Warm glowing autumn palette contrasting beautifully against emerald pines and deep mossy forest floors.',
  },
  {
    id: 'scorched-tree',
    category: 'trees',
    fileName: 'scorched-tree.png',
    title: 'Scorched Dead Ruins Tree',
    zones: 'Crimson Ruins (0,1) — Scorched Stronghold',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Twisted ancient dead tree scorched by warfire, featuring gnarled charcoal-black and ash-brown bark, bare jagged skeletal branches reaching upward, and tiny glowing orange ember cracks inside the bark',
    detailNotes:
      'Dramatic gothic fantasy silhouette with crisp dark pixel linework and subtle warm rim glow on cracked wood.',
  },
  {
    id: 'highland-pine',
    category: 'trees',
    fileName: 'highland-pine.png',
    title: 'Wind-Swept Highland Pine',
    zones: 'Misty Highlands (-1,0) — Crystal Peaks',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Rugged wind-swept alpine highland pine tree with weathered gray-brown bark, subtly windswept tiered branches of frosty slate-teal and deep spruce needles dusted with pale mist highlights',
    detailNotes:
      'Distinct cool mountain palette harmonizing with slate bedrock and amethyst-cyan crystal formations.',
  },

  // ============================================================================
  // 3. ROCKS, CRYSTALS & ANCIENT MONOLITHS — ISOLATED 2.5D SPRITES (6)
  // ============================================================================
  {
    id: 'mossy-boulder',
    category: 'rocks',
    fileName: 'mossy-boulder.png',
    title: 'Mossy Forest Boulder',
    zones: 'Emerald Meadow (0,-1) · Whispering Woods (1,0)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Chunky weathered medieval fantasy limestone boulder with faceted chiseled stone planes, tiny cracks, and thick draping blankets of plush emerald-green moss and a couple of small pebbles at its base',
    detailNotes:
      'Grounded wide base resting flat on the invisible floor line so it seats naturally onto 3D ground.',
  },
  {
    id: 'highland-crag',
    category: 'rocks',
    fileName: 'highland-crag.png',
    title: 'Jagged Highland Crag / Basalt Outcrop',
    zones: 'Misty Highlands (-1,0) · Crimson Ruins (0,1)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Sharp angular cluster of layered dark slate-blue and charcoal mountain rock crags with chiseled mineral ledges and crisp bright stone rim highlights',
    detailNotes:
      'Versatile dark rocky crag silhouette that works cleanly in both alpine highland slopes and volcanic ruin wastelands.',
  },
  {
    id: 'crystal-cluster',
    category: 'rocks',
    fileName: 'crystal-cluster.png',
    title: 'Glowing Cyan & Amethyst Crystal Cluster',
    zones: 'Misty Highlands (-1,0) — Crystal Peaks',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Radiant fantasy crystal formation erupting upward from a dark slate rock base, composed of tall sharp hexagonal crystal spires in luminous cyan-aqua and royal amethyst-violet with crisp white specular facet gleams',
    detailNotes:
      'Self-luminous crystalline pixel shading with sharp geometric facets and crisp dark outer outlines.',
  },
  {
    id: 'stone-monolith',
    category: 'rocks',
    fileName: 'stone-monolith.png',
    title: 'Carved Woodland Rune Monolith',
    zones: 'Whispering Woods (1,0) — Ancient Woodland Shrine',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Tall ancient carved standing stone monolith on a weathered pedestal, draped with trailing forest moss and etched down the center with luminous cyan-teal ancient JRPG arcane runes',
    detailNotes:
      'Vertical mystical obelisk proportions matching a 4.8-unit tall shrine pillar in-game.',
  },
  {
    id: 'ruined-pillar',
    category: 'rocks',
    fileName: 'ruined-pillar.png',
    title: 'Fractured Ruined Stone Pillar',
    zones: 'Crimson Ruins (0,1) — Warlord Stronghold & Boss Arena',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Tall ancient gothic stone temple column with a cracked stepped base, fluted weathered dark-gray stone shaft broken jaggedly at the top, and faint glowing crimson rune carvings',
    detailNotes:
      'Battle-scarred stronghold architecture with crisp chiseled pixel edges and scorched shading.',
  },
  {
    id: 'highland-shrine',
    category: 'rocks',
    fileName: 'highland-shrine.png',
    title: 'Ancient Highland Sanctum Obelisk',
    zones: 'Misty Highlands (-1,0) — Guardian Boss Sanctum',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Regal ancient alpine shrine obelisk carved from pale silver-slate stone with weathered gold trim bands, floating small crystal shards inlaid near the crown, and glowing violet-cyan sanctum runes',
    detailNotes:
      'Grand mythical temple landmark framing the Lv. 40 World Boss Sanctum.',
  },

  // ============================================================================
  // 4. PLANTS, FLOWERS & FOLIAGE — ISOLATED 2.5D SPRITES (6)
  // ============================================================================
  {
    id: 'wildflowers',
    category: 'plants',
    fileName: 'wildflowers.png',
    title: 'Meadow Wildflower Clump',
    zones: 'Emerald Meadow (0,-1) · Whispering Woods (1,0)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Cheerful clustered patch of fantasy meadow wildflowers blooming with pink, golden-yellow, and sky-blue pixel blossoms nested inside vibrant green foliage stems',
    detailNotes:
      'Low compact ground-cover clump that reads crisply even at small 1-unit world scale.',
  },
  {
    id: 'grass-tuft',
    category: 'plants',
    fileName: 'grass-tuft.png',
    title: 'Tall Meadow Grass Tuft',
    zones: 'Emerald Meadow (0,-1) · Whispering Woods (1,0)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Lush fan-shaped clump of tall curved emerald-green and sunlit lime-tipped wild grass blades with crisp dark pixel outlines',
    detailNotes:
      'Designed to sway gently in the wind as 2.5D ground foliage across open fields.',
  },
  {
    id: 'glowing-mushroom',
    category: 'plants',
    fileName: 'glowing-mushroom.png',
    title: 'Glowing Forest Mushroom Cluster',
    zones: 'Whispering Woods (1,0) — Enchanted Forest',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Trio of magical bioluminescent woodland mushrooms (one tall central cap flanked by two smaller caps) with pale cream stems and glowing teal-mint spotted caps radiating soft cyan highlights',
    detailNotes:
      'Enchanted JRPG forest accent with unmistakable silhouette and bright bioluminescent cap contrast.',
  },
  {
    id: 'fern-bush',
    category: 'plants',
    fileName: 'fern-bush.png',
    title: 'Woodland Fern Bush',
    zones: 'Emerald Meadow (0,-1) · Whispering Woods (1,0)',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Lush arching cluster of serrated woodland fern fronds radiating outward in layered deep forest-green and sunlit emerald highlights',
    detailNotes:
      'Clean frond silhouettes that stay crisp under NearestFilter pixel rendering.',
  },
  {
    id: 'flowerbed',
    category: 'plants',
    fileName: 'flowerbed.png',
    title: 'Aetheria Town Stone Flowerbed',
    zones: 'Aetheria Town (0,0) — Grand Central Plaza',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Ornamental low carved limestone town plaza planter bed brimming with trimmed green shrubbery and bright blooming red, golden, and sky-blue garden flowers',
    detailNotes:
      'Warm welcoming JRPG hub-town decoration placed symmetrically around the central plaza fountain.',
  },
  {
    id: 'reeds',
    category: 'plants',
    fileName: 'reeds.png',
    title: 'Pond-Edge Reeds & Cattails',
    zones: 'Emerald Meadow (0,-1) — Western Pond Edge',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Cluster of slender tall emerald-green marsh reeds and three classic brown velvet cattail stalks arching slightly at the tips',
    detailNotes:
      'Placed around the sparkling Emerald Meadow pond bank to frame the shoreline.',
  },

  // ============================================================================
  // 5. TOWN & WORLD PROPS — ISOLATED 2.5D SPRITES (10)
  // ============================================================================
  {
    id: 'streetlamp',
    category: 'props',
    fileName: 'streetlamp.png',
    title: 'Wrought-Iron Fantasy Streetlamp',
    zones: 'Aetheria Town (0,0) Plaza & Avenues · Whispering Woods (1,0) Gate',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Tall elegant medieval wrought-iron lamp post with decorative scrolled bracket arm and a hexagonal glass lantern glowing warmly with golden-amber candlelight inside',
    detailNotes:
      'Tall narrow vertical prop; engine attaches dynamic warm PointLight near the hanging lantern glass.',
  },
  {
    id: 'wooden-bench',
    category: 'props',
    fileName: 'wooden-bench.png',
    title: 'Town Park Wooden Bench',
    zones: 'Aetheria Town (0,0) — Grand Plaza',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Cozy medieval town square park bench built from warm polished oak wooden planks with decorative dark wrought-iron legs and scrolled side armrests',
    detailNotes:
      'Classic JRPG town plaza furniture, crisp woodgrain pixel shading and clean silhouette.',
  },
  {
    id: 'wooden-fence',
    category: 'props',
    fileName: 'wooden-fence.png',
    title: 'Rustic Wooden Pasture Fence',
    zones: 'Emerald Meadow (0,-1) — South Gate & East Glade',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Horizontal rustic split-rail countryside wooden fence segment made of three weathered oak posts joined by two rough-hewn horizontal timber rails and tiny tufts of grass at the post bases',
    detailNotes:
      'Modular countryside fence section that looks great placed side-by-side in rows.',
  },
  {
    id: 'iron-brazier',
    category: 'props',
    fileName: 'iron-brazier.png',
    title: 'Burning Iron Stronghold Brazier',
    zones: 'Crimson Ruins (0,1) — Boss Arena & Approach',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Heavy medieval dark wrought-iron fire brazier pedestal with spiked rim bowl filled with glowing hot red-orange coals and dark forged iron legs',
    detailNotes:
      'Keep the top above the coals clear (or minimal low ember glow) because the 3D engine renders animated pixel flames and flickering dynamic orange PointLights right above the bowl.',
  },
  {
    id: 'signpost',
    category: 'props',
    fileName: 'signpost.png',
    title: 'Wooden Crossroads Signpost',
    zones: 'Aetheria Town (0,0) Plaza · Emerald Meadow (0,-1) Gate',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Classic JRPG adventure wooden crossroads signpost with a weathered timber post, two angled wooden directional arrow boards pointing left and right, iron nails, and a tiny tuft of moss (no readable letters or text)',
    detailNotes:
      'Strictly ZERO text, letters, or numbers painted on the wooden sign boards — use pure woodgrain and weathered planks only.',
  },
  {
    id: 'crate-barrel',
    category: 'props',
    fileName: 'crate-barrel.png',
    title: 'Merchant Crates & Oak Barrel Cluster',
    zones: 'Aetheria Town (0,0) — NW Market Square',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Tight medieval merchant supply cluster consisting of a reinforced wooden cargo crate next to an iron-banded oak storage barrel with a folded cloth sack resting beside them',
    detailNotes:
      'Warm bustling market square prop matching Merchant Elara’s district palette.',
  },
  {
    id: 'fallen-log',
    category: 'props',
    fileName: 'fallen-log.png',
    title: 'Fallen Mossy Forest Log',
    zones: 'Whispering Woods (1,0) — Ancient Canopy',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Thick weathered fallen ancient tree log lying horizontally on the forest floor, featuring dark ridged bark, hollow cut end rings, thick patches of lush emerald moss, and tiny glowing shelf mushrooms',
    detailNotes:
      'Wider horizontal silhouette for natural woodland obstacles.',
  },
  {
    id: 'fountain',
    category: 'props',
    fileName: 'fountain.png',
    title: 'Grand 3-Tier Town Plaza Fountain',
    zones: 'Aetheria Town (0,0) — Center of Grand Alun-Alun Plaza',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Majestic medieval JRPG three-tier carved pale stone town plaza fountain with wide octagonal basin, shimmering azure water cascading cleanly from upper bowls, and a gleaming golden crest finial at the pinnacle',
    detailNotes:
      'Hero centerpiece landmark of Aetheria Town; engine layers animated sparkling water splash particles around it.',
  },
  {
    id: 'market-stall',
    category: 'props',
    fileName: 'market-stall.png',
    title: 'Medieval Merchant Market Stall',
    zones: 'Aetheria Town (0,0) — NW Market Square',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Charming open-front medieval JRPG merchant market stall with timber frame posts, festive red-and-cream striped cloth canopy awning, and wooden display counter stocked with colorful potion bottles, apples, and folded fabric bolts',
    detailNotes:
      'Warm storybook JRPG bazaar centerpiece behind Merchant Elara.',
  },
  {
    id: 'guild-banner',
    category: 'props',
    fileName: 'guild-banner.png',
    title: 'Adventurer Guild Standing Banner',
    zones: 'Aetheria Town (0,0) — South Guild Hall Courtyard',
    mode: 'turnaround-8dir',
    recommendedResolution: '1024x512 px (4×2 grid · 256x256 px per cell · 2:1 aspect ratio)',
    subjectDescription:
      'Regal standing medieval guild banner pole crafted from dark wood and golden spear finial, draping a long crimson velvet swallowtail pennant bordered with gold trim and an ornate golden crossed-swords emblem (no text)',
    detailNotes:
      'Crisp noble guild heraldry matching Elder Kael’s Adventurer Guild Hall.',
  },

  // ============================================================================
  // 6. BUILDING WALL & ROOF SEAMLESS TEXTURES (4)
  // ============================================================================
  {
    id: 'town-wall-timber',
    category: 'buildings',
    fileName: 'town-wall-timber.png',
    title: 'Half-Timbered Town House Wall',
    zones: 'Aetheria Town (0,0) — Guild Hall, Tavern, Inn, Smithy & Cottages',
    mode: 'seamless-building',
    recommendedResolution: '512x512 px (1:1 seamless flat wall tile)',
    subjectDescription:
      'Flat seamless medieval European half-timbered plaster house wall texture featuring warm ivory-cream stucco panels framed by crisp dark oak timber cross-beams, subtle plaster weathering, and delicate pixel shading',
    detailNotes:
      'Keep plaster tone light and neutral-warm so per-building color tints (Guild Hall, Tavern, Forge, Cottages) blend naturally on 3D building meshes.',
  },
  {
    id: 'town-roof-tile',
    category: 'buildings',
    fileName: 'town-roof-tile.png',
    title: 'Medieval Town Shingle Roof Tiles',
    zones: 'Aetheria Town (0,0) — All Town Building Roofs',
    mode: 'seamless-building',
    recommendedResolution: '512x512 px (1:1 seamless flat roof tile)',
    subjectDescription:
      'Flat seamless overlapping medieval scalloped clay/slate roof shingle texture in neutral pale-gray and warm off-white stone values with crisp dark pixel overlap lines and individual tile bevel highlights',
    detailNotes:
      'Intentionally neutral light grayscale/desaturated value so Three.js material color tinting cleanly renders royal blue (Guild Hall), terracotta red (Tavern), forest green, and slate roofs with crisp pixel shingle detail.',
  },
  {
    id: 'stone-wall',
    category: 'buildings',
    fileName: 'stone-wall.png',
    title: 'Medieval Fortress Cut Stone Wall',
    zones: 'Aetheria Town (0,0) Perimeter Walls, Watchtowers & Portal Arches · World Cliffs',
    mode: 'seamless-building',
    recommendedResolution: '512x512 px (1:1 seamless flat stone tile)',
    subjectDescription:
      'Flat seamless medieval castle ashlar masonry wall made of staggered rectangular cut limestone and granite blocks in warm weathered grays with crisp dark mortar joints, chiseled bevels, and subtle moss hints',
    detailNotes:
      'Classic JRPG fortress masonry that tiles cleanly horizontally and vertically on perimeter walls, watchtowers, and portal gateways.',
  },
  {
    id: 'ruined-wall',
    category: 'buildings',
    fileName: 'ruined-wall.png',
    title: 'Scorched Ruined Fortress Stonework',
    zones: 'Crimson Ruins (0,1) — Broken Fortress Walls & Perimeter Cliffs',
    mode: 'seamless-building',
    recommendedResolution: '512x512 px (1:1 seamless flat stone tile)',
    subjectDescription:
      'Flat seamless ancient cracked dark volcanic basalt fortress wall made of heavy chipped dark slate-brown stone blocks, deep weathered mortar fractures, and subtle soot weathering',
    detailNotes:
      'Heavy weathered dungeon stonework matching Crimson Ruins warlord fortifications.',
  },
];

const SHARED_STYLE_TAG =
  '32-bit Japanese anime HD-2D JRPG pixel art style (inspired by Octopath Traveler and Star Ocean: The Second Story R), crisp dark pixel outlines, rich hand-shaded pixel clusters, vibrant harmonious RPG color palette';

function buildPromptText(spec: EnvAssetPromptSpec): string {
  if (spec.mode === 'seamless-ground') {
    return [
      `Create a seamless, tileable top-down ground texture in ${SHARED_STYLE_TAG}.`,
      '',
      `Subject: ${spec.subjectDescription}.`,
      '',
      'Strict Technical & Composition Requirements:',
      '- Square 1:1 aspect ratio, flat orthographic straight-down (90-degree top-down) view with ZERO perspective distortion, ZERO tilt, and ZERO vanishing points.',
      '- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with uniform brightness and texture density from edge to edge.',
      '- Edge-to-edge full-bleed surface texture with ZERO borders, ZERO frames, ZERO margins, ZERO vignettes, and ZERO baked-in drop shadows.',
      '- Crisp pixel art with sharp pixel clusters and clean readability; no blurry brushstrokes, no photorealistic noise, and no modern 3D render look.',
      `- Art direction note: ${spec.detailNotes}`,
      '- Strictly NO text, NO labels, NO grid lines, NO watermarks, and NO characters or objects standing on top.',
    ].join('\n');
  }

  if (spec.mode === 'seamless-building') {
    return [
      `Create a seamless, tileable flat architectural texture in ${SHARED_STYLE_TAG}.`,
      '',
      `Subject: ${spec.subjectDescription}.`,
      '',
      'Strict Technical & Composition Requirements:',
      '- Square 1:1 aspect ratio, strictly flat front-on orthographic surface view with ZERO perspective distortion, ZERO 3D angle, and ZERO camera tilt.',
      '- 100% seamlessly tileable / repeatable across all 4 edges (top wraps seamlessly into bottom; left wraps seamlessly into right) with even illumination and no dark edge vignetting.',
      '- Edge-to-edge full-bleed architectural material texture with ZERO borders, ZERO frames, ZERO sky, ZERO ground, and ZERO windows/doors baked in.',
      '- Crisp 32-bit pixel art detailing with clean pixel outlines and tactile hand-shaded relief; no blurry photo textures.',
      `- Art direction note: ${spec.detailNotes}`,
      '- Strictly NO text, NO numbers, NO logos, NO grid overlays, and NO watermarks.',
    ].join('\n');
  }

  // turnaround-8dir (trees, rocks, plants, props — 4 columns x 2 rows = 8 directions)
  return [
    `Create an 8-directional 360-degree turnaround sprite sheet (4 columns × 2 rows, 8 equal square cells) of a single HD-2D game environment object in ${SHARED_STYLE_TAG}.`,
    '',
    `Subject: ${spec.subjectDescription}.`,
    '',
    'Strict 4×2 Turnaround Grid & Direction Order (2:1 wide canvas, 8 equal square cells):',
    '- Row 1 (Top row, Left → Right):',
    '  1. Col 1: S  (Front view — facing directly toward camera)',
    '  2. Col 2: SW (Front-Left 3/4 view — rotated 45° clockwise from Front)',
    '  3. Col 3: W  (Left side profile — rotated 90°)',
    '  4. Col 4: NW (Back-Left 3/4 view — rotated 135°, back side clearly visible)',
    '- Row 2 (Bottom row, Left → Right):',
    '  5. Col 1: N  (Back view — facing directly away from camera, full rear geometry)',
    '  6. Col 2: NE (Back-Right 3/4 view — rotated 225°, back side clearly visible)',
    '  7. Col 3: E  (Right side profile — rotated 270°)',
    '  8. Col 4: SE (Front-Right 3/4 view — rotated 315°)',
    '',
    'Strict Technical, Scale & Export Requirements:',
    '- Exact 4 columns × 2 rows layout with 8 uniform square cells (2:1 aspect ratio, e.g. 1024×512 px).',
    '- Consistent classic HD-2D JRPG 3/4 eye-level camera pitch (~28° elevated angle matching a 360° horizontal orbit camera) across all 8 cells.',
    '- IDENTICAL object scale, proportions, silhouette height, consistent top-left studio lighting direction, and strictly aligned horizontal bottom baseline across all 8 cells so orbiting 360° rotates smoothly with zero jumping, shrinking, or shifting.',
    '- Every cell has comfortable padding around the object; no branches, crystals, awnings, or edges may cross into an adjacent cell or clip at the canvas border.',
    '- True transparent background (alpha channel PNG, completely empty transparent backdrop).',
    '- NO solid opaque backdrop (no white or colored fill), NO fake gray-and-white checkerboard pattern, NO grid lines, NO borders, NO frames, NO boxes, NO gradients, NO floor tiles, NO text/labels, and NO baked-in ground shadow (the 3D HD-2D engine renders dynamic ground shadows in real time).',
    '- Crisp dark pixel art outline cleanly separating the entire silhouette against the transparent background; sharp pixel clusters matching our 32-bit anime JRPG character sprites, with no blurry anti-aliasing halo.',
    `- Art direction note: ${spec.detailNotes}`,
    '- Strictly NO direction letters (do NOT write S/SW/W/NW/N/NE/E/SE on the image), NO arrows, NO numbers, NO watermarks, and NO extra background scenery.',
  ].join('\n');
}

function buildCategoryMarkdown(
  category: EnvCategory,
  allSpecs: readonly EnvAssetPromptSpec[],
  existingFiles: ReadonlySet<string>,
  specsToGenerate: readonly EnvAssetPromptSpec[],
  regenerateAll: boolean,
): string {
  const meta = ENV_CATEGORY_META[category];
  const existingList = allSpecs
    .filter((s) => existingFiles.has(s.fileName))
    .map((s) => `\`${s.fileName}\``);
  const includedList = specsToGenerate.map((s) => `\`${s.fileName}\``);

  const lines: string[] = [
    `# Environment Prompts — ${meta.heading}`,
    '',
    `- **Output Folder:** \`public/environment/${category}/\``,
    `- **Asset Type:** ${meta.subtitle}`,
    `- **Existing Manual PNGs (${existingList.length}/${allSpecs.length}):** ${
      existingList.length > 0 ? existingList.join(', ') : '_None yet_'
    }`,
    `- **Prompts Included (${regenerateAll ? 'ALL assets (--all)' : 'Missing assets only'}):** ${includedList.join(', ')}`,
    '',
    `> **Workflow Tip:** ${meta.workflowNote}`,
    '',
    '---',
    '',
  ];

  specsToGenerate.forEach((spec, idx) => {
    const savePath = `public/environment/${spec.category}/${spec.fileName}`;
    lines.push(
      `## ${idx + 1}. ${spec.title}`,
      '',
      `- **Zones:** ${spec.zones}`,
      `- **Recommended Size:** ${spec.recommendedResolution}`,
      '',
      `Save as: \`${savePath}\``,
      '',
      '```text',
      buildPromptText(spec),
      '```',
      '',
    );
  });

  return `${lines.join('\n').trimEnd()}\n`;
}

interface ParsedArgs {
  readonly regenerateAll: boolean;
  readonly help: boolean;
  readonly onlyCategories: Set<EnvCategory> | null;
}

function parseArgs(argv: readonly string[]): ParsedArgs {
  let regenerateAll = false;
  let help = false;
  let onlyCategories: Set<EnvCategory> | null = null;

  const parseList = (raw: string): Set<EnvCategory> => {
    const valid = new Set<EnvCategory>();
    for (const token of raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
      if ((ENV_CATEGORIES as readonly string[]).includes(token)) {
        valid.add(token as EnvCategory);
      }
    }
    return valid;
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all' || arg === '-a') {
      regenerateAll = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('--only=')) {
      onlyCategories = parseList(arg.slice('--only='.length));
    } else if (arg === '--only') {
      onlyCategories = parseList(argv[i + 1] ?? '');
      i++;
    }
  }

  return { regenerateAll, help, onlyCategories };
}

function printHelp(): void {
  console.log(`HD-2D ENVIRONMENT PROMPT GENERATOR

Usage:
  npm run generate:prompt:env
  npm run generate:prompt:env -- --all
  npm run generate:prompt:env -- --only=ground,trees

Options:
  -a, --all                  Regenerate prompts.md for ALL assets (including those whose .png already exists)
      --only=<categories>    Filter categories (comma-separated: ${ENV_CATEGORIES.join(', ')})
  -h, --help                 Show this help message
`);
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

interface CategoryReport {
  readonly category: EnvCategory;
  readonly total: number;
  readonly existing: string[];
  readonly missing: string[];
  readonly generated: string[];
  readonly promptsFileRelPath: string | null;
}

async function run(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const targetCategories =
    args.onlyCategories && args.onlyCategories.size > 0
      ? ENV_CATEGORIES.filter((c) => args.onlyCategories!.has(c))
      : ENV_CATEGORIES;

  const envRoot = path.resolve(process.cwd(), 'public', 'environment');
  await fs.mkdir(envRoot, { recursive: true });

  const reports: CategoryReport[] = [];

  for (const category of targetCategories) {
    const categoryDir = path.join(envRoot, category);
    await fs.mkdir(categoryDir, { recursive: true });

    const specs = ENV_ASSET_CATALOG.filter((s) => s.category === category);
    const existing: string[] = [];
    const missing: string[] = [];
    const existingSet = new Set<string>();

    for (const spec of specs) {
      const pngPath = path.join(categoryDir, spec.fileName);
      if (await fileExists(pngPath)) {
        existing.push(spec.fileName);
        existingSet.add(spec.fileName);
      } else {
        missing.push(spec.fileName);
      }
    }

    const toGenerate = args.regenerateAll
      ? specs
      : specs.filter((s) => !existingSet.has(s.fileName));

    let promptsFileRelPath: string | null = null;
    if (toGenerate.length > 0) {
      const md = buildCategoryMarkdown(category, specs, existingSet, toGenerate, args.regenerateAll);
      const mdPath = path.join(categoryDir, 'prompts.md');
      await fs.writeFile(mdPath, md, 'utf8');
      promptsFileRelPath = path.relative(process.cwd(), mdPath);
    }

    reports.push({
      category,
      total: specs.length,
      existing,
      missing,
      generated: toGenerate.map((s) => s.fileName),
      promptsFileRelPath,
    });
  }

  const totalAssets = reports.reduce((s, r) => s + r.total, 0);
  const totalExisting = reports.reduce((s, r) => s + r.existing.length, 0);
  const totalMissing = reports.reduce((s, r) => s + r.missing.length, 0);
  const totalPrompts = reports.reduce((s, r) => s + r.generated.length, 0);
  const totalFilesWritten = reports.filter((r) => r.promptsFileRelPath !== null).length;

  const divider = '='.repeat(82);
  console.log('');
  console.log(divider);
  console.log(
    `HD-2D ENVIRONMENT ASSET & PROMPT CHECKLIST (${args.regenerateAll ? 'MODE: --all' : 'MODE: missing only'})`,
  );
  console.log(divider);

  for (const r of reports) {
    const icon = r.missing.length === 0 ? '✅' : r.existing.length > 0 ? '⚠️' : '📝';
    const meta = ENV_CATEGORY_META[r.category];
    console.log(
      `\n${icon} [${r.category.toUpperCase()}] ${meta.heading} — ${r.existing.length}/${r.total} PNGs ready`,
    );
    if (r.promptsFileRelPath) {
      console.log(`   Prompts File : ${r.promptsFileRelPath} (${r.generated.length} prompts)`);
    } else {
      console.log(`   Prompts File : (skipped — all ${r.total} PNGs already present)`);
    }
    if (r.existing.length > 0) {
      console.log(`   Present PNGs : ${r.existing.join(', ')}`);
    }
    if (r.missing.length > 0) {
      console.log(`   Pending PNGs : ${r.missing.join(', ')}`);
    }
  }

  console.log('');
  console.log(divider);
  console.log(
    `SUMMARY: ${totalAssets} environment assets across ${reports.length} categories | ✅ ${totalExisting} present | 📝 ${totalMissing} pending`,
  );
  console.log(
    `OUTPUT : ${totalFilesWritten} prompts.md files written | ${totalPrompts} ready-to-copy prompts generated`,
  );
  console.log(
    `NEXT   : Drop generated transparent PNGs into public/environment/<category>/ and reload to preview live!`,
  );
  console.log(divider);
  console.log('');
}

run().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`\n[Error] Failed to generate environment prompts: ${message}\n`);
  process.exit(1);
});
