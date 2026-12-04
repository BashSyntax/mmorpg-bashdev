import * as THREE from 'three';
import {
  compilePixelSplatProp,
  getSharedPixelSplatDepthMaterial,
  getSharedPixelSplatMaterial,
  type CompiledPixelSplatTemplate,
  type PixelSplatPropSpec,
} from './PixelSplatEngine';

export type PixelSplatPropId =
  | 'grand-fountain'
  | 'wooden-bench'
  | 'market-stall-crimson'
  | 'market-stall-emerald'
  | 'market-stall-gold'
  | 'wooden-crate'
  | 'oak-barrel'
  | 'streetlamp'
  | 'forge-anvil'
  | 'forge-furnace'
  | 'quenching-trough'
  | 'weapon-rack'
  | 'notice-board'
  | 'flowerbed-rose'
  | 'flowerbed-gold'
  | 'flowerbed-azure'
  | 'flowerbed-coral'
  | 'signpost'
  | 'iron-brazier'
  | 'wooden-fence'
  | 'ruined-pillar'
  | 'stone-monolith'
  | 'highland-shrine';

function createMarketStallSpec(
  name: PixelSplatPropId,
  seed: number,
  canopyA: string,
  canopyB: string,
): PixelSplatPropSpec {
  return {
    name,
    seed,
    h: 0.14,
    bounds: [-2.7, -0.05, -1.5, 2.7, 3.45, 1.5],
    ao: 1.15,
    mats: {
      wood: { c: '#7a4d2b', jit: 0.14, pat: [2.8, 0.2] },
      timber: { c: '#4d2e19', jit: 0.12, pat: [3.2, 0.18] },
      canopyA: { c: canopyA, jit: 0.12, pat: [2.5, 0.14] },
      canopyB: { c: canopyB, jit: 0.1, pat: [2.5, 0.1] },
      iron: { c: '#333848', jit: 0.08, spec: 0.6 },
      lamp: { c: '#ffd46e', jit: 0.04, emis: 1.45, nightLight: true },
      ruby: { c: '#e83a52', jit: 0.08, emis: 0.25, spec: 1.4 },
      sapphire: { c: '#3aa2f5', jit: 0.08, emis: 0.25, spec: 1.4 },
      basket: { c: '#b88542', jit: 0.18, pat: [4.5, 0.2] },
      apple: { c: '#d94832', jit: 0.14, spec: 0.5 },
      cloth: { c: '#5c4694', jit: 0.14 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Sturdy timber counter base + overhanging tabletop lip
      part(xf(sd.box(2.15, 0.48, 0.72, 0.04), [0, 0.48, 0]), 'wood', { noBottom: true });
      part(xf(sd.box(2.3, 0.08, 0.86, 0.03), [0, 1.0, 0]), 'timber');
      // Front vertical trim slats
      for (const sx of [-1.85, -0.95, 0, 0.95, 1.85]) {
        part(xf(sd.box(0.08, 0.46, 0.05), [sx, 0.48, 0.72]), 'timber');
      }
      // Four sturdy corner posts
      for (const px of [-2.05, 2.05]) {
        for (const pz of [-0.68, 0.68]) {
          part(xf(sd.box(0.11, 1.38, 0.11, 0.02), [px, 1.38, pz]), 'timber');
        }
      }
      // Upper cross beams
      part(xf(sd.box(2.2, 0.09, 0.09), [0, 2.68, -0.68]), 'timber');
      part(xf(sd.box(2.2, 0.09, 0.09), [0, 2.48, 0.68]), 'timber');

      // Sloped striped canvas awning with scalloped front valance
      const awning = xf(sd.box(2.45, 0.09, 1.18, 0.04), [0, 2.74, 0.06], [0.22, 0, 0]);
      const valance = xf(sd.box(2.45, 0.2, 0.07, 0.02), [0, 2.38, 1.15]);
      part(op.U(awning, valance), (x) => (Math.floor((x + 2.5) / 0.82) % 2 === 0 ? 'canopyA' : 'canopyB'), {
        lip: 1.45,
      });

      // Counter wares: potion flasks, woven basket of apples, rolled cloth
      part(xf(sd.cyl(0.28, 0.16, 0.04), [-1.25, 1.24, 0.08]), 'basket');
      for (const [ax, az] of [
        [-1.33, 0.04],
        [-1.17, 0.12],
        [-1.25, -0.02],
        [-1.24, 0.16],
      ]) {
        part(xf(sd.sphere(0.11), [ax, 1.42, az]), 'apple');
      }
      part(xf(sd.cyl(0.11, 0.18, 0.04), [-0.25, 1.24, 0.12]), 'ruby', { density: 1.4 });
      part(xf(sd.cyl(0.11, 0.18, 0.04), [0.08, 1.24, 0.02]), 'sapphire', { density: 1.4 });
      part(xf(sd.cyl(0.1, 0.16, 0.04), [0.38, 1.22, 0.16]), 'ruby', { density: 1.4 });
      part(xf(sd.cyl(0.16, 0.42, 0.03), [1.35, 1.22, 0.05], [0, 0, Math.PI / 2]), 'cloth');
      part(xf(sd.cyl(0.15, 0.42, 0.03), [1.35, 1.46, -0.05], [0, 0.15, Math.PI / 2]), 'canopyB');

      // Warm brass lantern hanging from front right eave
      part(xf(sd.cyl(0.03, 0.16), [1.85, 2.34, 0.72]), 'iron', { density: 1.5 });
      part(xf(sd.cyl(0.13, 0.16, 0.03), [1.85, 2.08, 0.72]), 'lamp', { noAO: true, density: 1.4 });
      part(xf(sd.cone(0.1, 0.18, 0.03), [1.85, 2.24, 0.72]), 'iron', { density: 1.4 });
    },
  };
}

function createFlowerbedSpec(
  name: PixelSplatPropId,
  seed: number,
  petalPrimary: string,
  petalAccent: string,
): PixelSplatPropSpec {
  return {
    name,
    seed,
    h: 0.115,
    bounds: [-2.15, -0.05, -2.15, 2.15, 1.35, 2.15],
    ao: 1.0,
    mats: {
      stone: { c: '#96938b', jit: 0.18, pat: [2.4, 0.22], strata: [14, 0.12] },
      moss: { c: '#4b7a40', jit: 0.2, pat: [4, 0.24] },
      soil: { c: '#4a3121', jit: 0.22, pat: [5, 0.2] },
      leafDark: { c: '#296b36', jit: 0.2, pat: [3.6, 0.22] },
      leafBright: { c: '#4ba34c', jit: 0.18, pat: [4.2, 0.2] },
      petalA: { c: petalPrimary, jit: 0.12, emis: 0.06 },
      petalB: { c: petalAccent, jit: 0.12, emis: 0.08 },
    },
    build(A) {
      const { sd, op, xf, part, R, TAU } = A;
      // Carved masonry planter curb (hollowed stone ring)
      const outer = xf(sd.cyl(1.92, 0.24, 0.05), [0, 0.24, 0]);
      const innerCut = xf(sd.cyl(1.52, 0.28, 0.02), [0, 0.36, 0]);
      const curb = op.sub(outer, innerCut);
      part(
        curb,
        (x, y, z, _nx, ny) => (ny > 0.5 && A.fbm(x * 2.5, y * 2.5, z * 2.5, 2) > 0.28 ? 'moss' : 'stone'),
        { noBottom: true, lip: 1.45 },
      );

      // Rich dark soil mound
      part(xf(sd.ellipsoid(1.56, 0.28, 1.56), [0, 0.34, 0]), 'soil', { noBottom: true });

      // Lush sculpted bushes & flowering clusters
      const bushes: Array<[number, number, number, number]> = [
        [0, 0.62, 0, 0.72],
        [-0.78, 0.55, 0.42, 0.54],
        [0.82, 0.56, 0.35, 0.52],
        [-0.58, 0.54, -0.68, 0.52],
        [0.64, 0.56, -0.62, 0.55],
        [0.05, 0.52, 0.85, 0.48],
        [-0.1, 0.54, -0.88, 0.48],
      ];
      const bushSdfs = bushes.map(([bx, by, bz, r], i) =>
        op.disp(xf(sd.ellipsoid(r * 1.15, r * 0.78, r * 1.15), [bx, by, bz]), 0.08, 3.8, 2, i + seed),
      );
      part(
        op.U(...bushSdfs),
        (x, y, z, _nx, ny) => (ny > 0.35 || A.fbm(x * 3.2, y * 3.2, z * 3.2, 2) > 0.05 ? 'leafBright' : 'leafDark'),
        { lip: 1.5 },
      );

      // Colorful pixel flower blossom clusters sitting across the foliage
      for (let k = 0; k < 14; k++) {
        const ang = (k / 14) * TAU + R() * 0.25;
        const rad = k < 3 ? 0.2 + R() * 0.35 : 0.65 + R() * 0.68;
        const fx = Math.cos(ang) * rad;
        const fz = Math.sin(ang) * rad;
        const fy = k < 3 ? 1.04 + R() * 0.14 : 0.76 + R() * 0.2;
        const fr = 0.15 + R() * 0.07;
        part(xf(sd.sphere(fr), [fx, fy, fz]), k % 3 === 0 ? 'petalB' : 'petalA', { density: 1.3 });
      }
    },
  };
}

const PROP_SPECS: Record<PixelSplatPropId, PixelSplatPropSpec> = {
  // 1. GRAND 3-TIER CENTRAL TOWN FOUNTAIN (Alun-Alun Centerpiece)
  'grand-fountain': {
    name: 'grand-fountain',
    seed: 101,
    h: 0.165,
    bounds: [-3.75, -0.05, -3.75, 3.75, 4.35, 3.75],
    ao: 1.25,
    mats: {
      stone: { c: '#a6a49d', jit: 0.16, pat: [1.8, 0.2], strata: [10, 0.12] },
      stoneDark: { c: '#6e6e6b', jit: 0.18, pat: [2.2, 0.22] },
      moss: { c: '#4b7a44', jit: 0.22, pat: [3.2, 0.26] },
      water: { c: '#42ccf5', jit: 0.14, spec: 2.2, nj: 0.22, emis: 0.16 },
      foam: { c: '#d9f8ff', jit: 0.1, emis: 0.24 },
      gold: { c: '#f2c144', jit: 0.08, spec: 2.4, nj: 0.18, emis: 0.22 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Stepped circular plinth + hollowed carved basin with decorative stone torus lip
      part(xf(sd.cyl(3.58, 0.14, 0.04), [0, 0.14, 0]), 'stoneDark', { noBottom: true });
      const basinWall = op.sub(
        xf(sd.cyl(3.32, 0.36, 0.05), [0, 0.5, 0]),
        xf(sd.cyl(2.84, 0.42, 0.02), [0, 0.62, 0]),
      );
      const basinLip = xf(sd.torus(3.08, 0.22), [0, 0.84, 0]);
      part(
        op.U(basinWall, basinLip),
        (x, y, z, _nx, ny) => (y < 0.42 && A.fbm(x * 2, y * 2, z * 2, 2) > 0.2 ? 'moss' : ny > 0.5 ? 'stone' : 'stoneDark'),
        { noBottom: true, lip: 1.45 },
      );

      // Lower sparkling turquoise pool + central foam ring
      part(
        xf(sd.cyl(2.84, 0.08, 0.02), [0, 0.72, 0]),
        (x, _y, z) => (Math.hypot(x, z) < 1.15 || Math.hypot(x, z) > 2.6 ? 'foam' : 'water'),
        { noBottom: true, noAO: true },
      );

      // Sculpted lower column + torus moldings
      const col1 = op.U(
        xf(sd.cone(0.75, 0.92, 0.56), [0, 1.38, 0]),
        xf(sd.torus(0.72, 0.15), [0, 0.95, 0]),
        xf(sd.torus(0.62, 0.12), [0, 1.85, 0]),
      );
      part(col1, 'stone', { lip: 1.4 });

      // Middle flared catchment bowl (hollowed!) + shimmering water pool
      const midBowl = op.sub(
        xf(sd.cone(0.32, 0.88, 1.62), [0, 2.18, 0]),
        xf(sd.cyl(1.32, 0.28, 0.02), [0, 2.38, 0]),
      );
      part(op.U(midBowl, xf(sd.torus(1.5, 0.14), [0, 2.46, 0])), 'stone', { lip: 1.45 });
      part(xf(sd.cyl(1.3, 0.07, 0.02), [0, 2.36, 0]), 'water', { noBottom: true, noAO: true });

      // Upper tier spire + small top bowl
      part(
        op.U(
          xf(sd.cone(0.58, 0.48, 0.26), [0, 2.94, 0]),
          xf(sd.cone(0.18, 0.34, 0.72), [0, 3.34, 0]),
        ),
        'stone',
      );
      part(xf(sd.cyl(0.56, 0.05), [0, 3.48, 0]), 'foam', { noAO: true });

      // Gilded celestial finial orb + tilted golden ring
      part(xf(sd.sphere(0.36), [0, 3.88, 0]), 'gold', { density: 1.4 });
      part(xf(sd.torus(0.54, 0.07), [0, 3.88, 0], [0.55, 0.3, 0.25]), 'gold', { density: 1.6 });
    },
  },

  // 2. CURVED WROUGHT-IRON & OAK PARK BENCH
  'wooden-bench': {
    name: 'wooden-bench',
    seed: 202,
    h: 0.075,
    bounds: [-1.2, -0.05, -0.58, 1.2, 1.15, 0.58],
    ao: 0.9,
    mats: {
      wood: { c: '#8c562c', jit: 0.15, pat: [4.2, 0.2] },
      woodDark: { c: '#5c351a', jit: 0.14, pat: [4.8, 0.18] },
      iron: { c: '#2e3445', jit: 0.08, spec: 0.9 },
      bolt: { c: '#b8a06a', jit: 0.06, spec: 1.2 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Wrought-iron end frames (legs + curved backrest uprights + armrests)
      for (const sx of [-0.94, 0.94]) {
        const legF = sd.capsule([sx, 0.04, 0.26], [sx, 0.48, 0.24], 0.055);
        const legB = sd.capsule([sx, 0.04, -0.24], [sx, 0.98, -0.34], 0.055);
        const crossBar = sd.capsule([sx, 0.44, 0.28], [sx, 0.44, -0.26], 0.05);
        const arm = sd.capsule([sx, 0.66, 0.28], [sx, 0.66, -0.28], 0.048);
        const armPost = sd.capsule([sx, 0.44, 0.26], [sx, 0.66, 0.26], 0.045);
        const footF = xf(sd.box(0.08, 0.04, 0.11, 0.01), [sx, 0.04, 0.26]);
        const footB = xf(sd.box(0.08, 0.04, 0.11, 0.01), [sx, 0.04, -0.24]);
        part(op.U(legF, legB, crossBar, arm, armPost, footF, footB), 'iron', { density: 1.5, lip: 1.4 });
      }
      // Three warm oak seat planks
      for (const [sz, mat] of [
        [0.2, 'wood'],
        [0.01, 'woodDark'],
        [-0.17, 'wood'],
      ] as const) {
        part(xf(sd.box(1.06, 0.048, 0.078, 0.015), [0, 0.49, sz]), mat, { density: 1.25 });
      }
      // Two gently angled backrest slats
      part(xf(sd.box(1.06, 0.095, 0.045, 0.015), [0, 0.72, -0.28], [-0.18, 0, 0]), 'wood', { density: 1.25 });
      part(xf(sd.box(1.06, 0.105, 0.045, 0.015), [0, 0.96, -0.33], [-0.18, 0, 0]), 'woodDark', { density: 1.25 });
    },
  },

  // 3. MARKET STALLS (Crimson, Emerald, Gold)
  'market-stall-crimson': createMarketStallSpec('market-stall-crimson', 301, '#c93838', '#f5ebd6'),
  'market-stall-emerald': createMarketStallSpec('market-stall-emerald', 302, '#258567', '#f5ebd6'),
  'market-stall-gold': createMarketStallSpec('market-stall-gold', 303, '#cf8b25', '#f5ebd6'),

  // 4. REINFORCED CARGO WOODEN CRATE
  'wooden-crate': {
    name: 'wooden-crate',
    seed: 404,
    h: 0.068,
    bounds: [-0.62, -0.04, -0.62, 0.62, 1.05, 0.62],
    ao: 0.85,
    mats: {
      plank: { c: '#9e6b3b', jit: 0.16, pat: [5.5, 0.22] },
      frame: { c: '#6e4321', jit: 0.14, pat: [4.5, 0.18] },
      iron: { c: '#363b4a', jit: 0.08, spec: 0.8 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Recessed plank core
      part(xf(sd.box(0.44, 0.44, 0.44, 0.02), [0, 0.47, 0]), 'plank', { noBottom: true });
      // Raised corner & edge timber battens
      const beams = [];
      for (const s of [-0.45, 0.45]) {
        for (const t of [-0.45, 0.45]) {
          beams.push(xf(sd.box(0.068, 0.47, 0.068, 0.01), [s, 0.47, t]));
        }
        beams.push(xf(sd.box(0.49, 0.065, 0.065, 0.01), [0, 0.065, s]));
        beams.push(xf(sd.box(0.49, 0.065, 0.065, 0.01), [0, 0.88, s]));
        beams.push(xf(sd.box(0.065, 0.065, 0.49, 0.01), [s, 0.065, 0]));
        beams.push(xf(sd.box(0.065, 0.065, 0.49, 0.01), [s, 0.88, 0]));
      }
      // Diagonal bracing battens on front & back
      beams.push(sd.capsule([-0.4, 0.12, 0.46], [0.4, 0.82, 0.46], 0.042));
      beams.push(sd.capsule([-0.4, 0.82, -0.46], [0.4, 0.12, -0.46], 0.042));
      part(op.U(...beams), 'frame', { density: 1.25 });
      // Corner iron brackets
      for (const sx of [-0.47, 0.47]) {
        for (const sz of [-0.47, 0.47]) {
          part(xf(sd.box(0.08, 0.08, 0.08, 0.01), [sx, 0.88, sz]), 'iron', { density: 1.4 });
        }
      }
    },
  },

  // 5. BULGING IRON-HOOPED OAK BARREL
  'oak-barrel': {
    name: 'oak-barrel',
    seed: 505,
    h: 0.068,
    bounds: [-0.58, -0.04, -0.58, 0.58, 1.12, 0.58],
    ao: 0.85,
    mats: {
      staveA: { c: '#7a4925', jit: 0.15, pat: [4.5, 0.2] },
      staveB: { c: '#5c3419', jit: 0.14, pat: [5.0, 0.2] },
      iron: { c: '#303645', jit: 0.1, spec: 1.1 },
      lid: { c: '#8f5b32', jit: 0.16 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Bulging cask body (ellipsoid clipped vertically by cylinder height)
      const cask = op.int(
        xf(sd.ellipsoid(0.49, 0.68, 0.49), [0, 0.5, 0]),
        xf(sd.cyl(0.55, 0.5, 0.02), [0, 0.5, 0]),
      );
      const hollowed = op.sub(cask, xf(sd.cyl(0.35, 0.1, 0.01), [0, 0.99, 0]));
      part(
        hollowed,
        (x, y, z, _nx, ny) => {
          if (ny > 0.78 && y > 0.88) return 'lid';
          const ang = Math.atan2(z, x);
          return Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 14) % 2 === 0 ? 'staveA' : 'staveB';
        },
        { noBottom: true, lip: 1.4 },
      );
      // Double hammered iron hoops
      part(xf(sd.torus(0.445, 0.036), [0, 0.25, 0]), 'iron', { density: 1.5 });
      part(xf(sd.torus(0.445, 0.036), [0, 0.76, 0]), 'iron', { density: 1.5 });
    },
  },

  // 6. ORNATE IRON STREETLAMP WITH GLOWING AMBER LANTERN
  streetlamp: {
    name: 'streetlamp',
    seed: 606,
    h: 0.088,
    bounds: [-0.5, -0.05, -0.5, 0.95, 3.35, 0.5],
    ao: 0.9,
    mats: {
      stone: { c: '#8c8a84', jit: 0.16, pat: [3, 0.2] },
      iron: { c: '#293040', jit: 0.09, spec: 1.0 },
      ironTrim: { c: '#485266', jit: 0.08, spec: 1.3 },
      glass: { c: '#ffd978', jit: 0.04, emis: 1.65, nightLight: true },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Stepped stone pedestal base
      part(xf(sd.cyl(0.28, 0.16, 0.03), [0, 0.16, 0]), 'stone', { noBottom: true });
      part(xf(sd.cone(0.18, 0.24, 0.15), [0, 0.44, 0]), 'iron');
      // Tapered iron post + ornamental mid collar
      part(
        op.U(
          xf(sd.cone(1.18, 0.11, 0.075), [0, 1.72, 0]),
          xf(sd.torus(0.12, 0.04), [0, 1.25, 0]),
          xf(sd.sphere(0.11), [0, 2.94, 0]),
        ),
        'iron',
        { density: 1.5 },
      );
      // Curved scroll bracket extending toward +X (aligned inward when placed)
      const armMain = sd.capsule([0.04, 2.84, 0], [0.56, 2.86, 0], 0.048);
      const scrollBrace = sd.capsule([0.06, 2.48, 0], [0.42, 2.84, 0], 0.038);
      part(op.U(armMain, scrollBrace), 'ironTrim', { density: 1.6 });

      // Lantern cage: top spire hood, glowing amber glass core, bottom finial
      part(xf(sd.cone(0.15, 0.24, 0.04), [0.54, 2.74, 0]), 'iron', { density: 1.5 });
      part(xf(sd.cyl(0.16, 0.19, 0.03), [0.54, 2.44, 0]), 'glass', { noAO: true, density: 1.5 });
      part(xf(sd.cone(0.1, 0.04, 0.16), [0.54, 2.2, 0]), 'iron', { density: 1.4 });
    },
  },

  // 7. BLACKSMITH FORGE ANVIL ON OAK STUMP (WITH SMITHING HAMMER!)
  'forge-anvil': {
    name: 'forge-anvil',
    seed: 707,
    h: 0.068,
    bounds: [-0.95, -0.04, -0.65, 0.95, 1.42, 0.65],
    ao: 0.9,
    mats: {
      bark: { c: '#4d321f', jit: 0.2, pat: [4.5, 0.24], strata: [18, 0.12] },
      woodTop: { c: '#8f6239', jit: 0.16, pat: [6, 0.16] },
      band: { c: '#353a47', jit: 0.1, spec: 1.1 },
      steelDark: { c: '#3c4354', jit: 0.1, spec: 1.6 },
      steelFace: { c: '#8894ab', jit: 0.08, spec: 2.4 },
      handle: { c: '#8c562c', jit: 0.12 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Thick oak tree stump base with iron binding hoop
      const stump = op.disp(xf(sd.cone(0.32, 0.48, 0.42), [0, 0.32, 0]), 0.025, 5.5, 2, 7);
      part(stump, (_x, y, _z, _nx, ny) => (ny > 0.72 && y > 0.56 ? 'woodTop' : 'bark'), {
        noBottom: true,
        lip: 1.45,
      });
      part(xf(sd.torus(0.445, 0.034), [0, 0.44, 0]), 'band', { density: 1.5 });

      // Classic sculpted blacksmith anvil: flared feet, waisted body, flat polished working table,
      // tapered conical horn (+X) and hardy heel (-X)
      const foot = xf(sd.box(0.38, 0.09, 0.24, 0.03), [0, 0.7, 0]);
      const waist = xf(sd.box(0.24, 0.16, 0.16, 0.04), [0, 0.88, 0]);
      const body = xf(sd.box(0.42, 0.13, 0.21, 0.03), [-0.04, 1.07, 0]);
      const horn = sd.rcone([0.28, 1.09, 0], [0.76, 1.12, 0], 0.13, 0.035);
      const heel = xf(sd.box(0.24, 0.09, 0.18, 0.02), [-0.46, 1.1, 0]);
      const anvil = op.SU(0.04, foot, waist, body, horn, heel);
      part(anvil, (_x, y, _z, _nx, ny) => (ny > 0.75 && y > 1.14 ? 'steelFace' : 'steelDark'), {
        density: 1.45,
        lip: 1.5,
      });

      // Smithing hammer resting diagonally across the anvil top
      part(sd.capsule([-0.22, 1.24, 0.16], [0.22, 1.24, -0.06], 0.035), 'handle', { density: 1.6 });
      part(xf(sd.box(0.08, 0.075, 0.14, 0.015), [-0.18, 1.27, 0.14], [0, 0.45, 0]), 'steelFace', {
        density: 1.6,
      });
    },
  },

  // 8. ARCHED STONE BLACKSMITH FORGE FURNACE
  'forge-furnace': {
    name: 'forge-furnace',
    seed: 808,
    h: 0.14,
    bounds: [-1.65, -0.05, -1.4, 1.65, 3.65, 1.4],
    ao: 1.15,
    mats: {
      stone: { c: '#6e6a68', jit: 0.2, pat: [2.5, 0.24], strata: [12, 0.14] },
      soot: { c: '#332f33', jit: 0.16, pat: [3, 0.2] },
      coal: { c: '#ff6e1c', jit: 0.16, emis: 1.75 },
      emberHot: { c: '#ffe066', jit: 0.08, emis: 2.1 },
      iron: { c: '#292d38', jit: 0.08, spec: 1.1 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Heavy stone hearth body with hollowed arched firebox opening facing +Z
      const hearth = xf(sd.box(1.38, 1.12, 1.08, 0.08), [0, 1.12, 0]);
      const archCut = op.U(
        xf(sd.box(0.68, 0.48, 0.72, 0.04), [0, 0.85, 0.64]),
        xf(sd.cyl(0.68, 0.72), [0, 1.28, 0.64], [Math.PI / 2, 0, 0]),
      );
      const chimney = xf(sd.cone(0.75, 1.05, 0.56), [0, 2.86, -0.1]);
      const cap = xf(sd.box(0.74, 0.12, 0.74, 0.03), [0, 3.54, -0.1]);
      part(
        op.U(op.sub(hearth, archCut), chimney, cap),
        (_x, y, z) => (y > 3.15 || (z > 0.72 && y > 1.45 && y < 2.2) ? 'soot' : 'stone'),
        { noBottom: true, lip: 1.5 },
      );

      // Blazing bed of glowing coals inside the firebox mouth
      const coals = op.disp(xf(sd.ellipsoid(0.66, 0.28, 0.52), [0, 0.56, 0.45]), 0.06, 6.0, 2, 8);
      part(coals, (x, y, z) => (A.fbm(x * 7, y * 7, z * 7, 2) > 0.12 ? 'emberHot' : 'coal'), {
        noAO: true,
        lip: 1.5,
      });

      // Iron grate bars across lower mouth
      for (const gx of [-0.42, -0.14, 0.14, 0.42]) {
        part(xf(sd.cyl(0.035, 0.36), [gx, 0.76, 0.95]), 'iron', { density: 1.5 });
      }
      part(xf(sd.box(0.76, 0.05, 0.05), [0, 0.52, 0.96]), 'iron', { density: 1.5 });
    },
  },

  // 9. WATER QUENCHING TROUGH WITH GLOWING FORGED BLADE
  'quenching-trough': {
    name: 'quenching-trough',
    seed: 909,
    h: 0.085,
    bounds: [-1.15, -0.04, -0.68, 1.15, 1.15, 0.68],
    ao: 0.9,
    mats: {
      wood: { c: '#6e4526', jit: 0.16, pat: [3.8, 0.2] },
      iron: { c: '#303645', jit: 0.08, spec: 1.0 },
      water: { c: '#3eb8eb', jit: 0.12, spec: 2.0, nj: 0.2, emis: 0.12 },
      hotSteel: { c: '#ff7a29', jit: 0.1, emis: 1.45 },
      steel: { c: '#96a2b8', jit: 0.08, spec: 2.0 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      const tub = op.sub(
        xf(sd.box(0.98, 0.38, 0.5, 0.05), [0, 0.38, 0]),
        xf(sd.box(0.84, 0.32, 0.36, 0.02), [0, 0.52, 0]),
      );
      part(tub, 'wood', { noBottom: true, lip: 1.45 });
      // Iron binding straps around the trough
      for (const sx of [-0.62, 0.62]) {
        part(xf(sd.box(0.06, 0.39, 0.53, 0.02), [sx, 0.38, 0]), 'iron', { density: 1.3 });
      }
      // Shimmering cooling water
      part(xf(sd.box(0.82, 0.04, 0.35), [0, 0.66, 0]), 'water', { noAO: true });
      // Red-hot forged blade resting across rim
      part(
        xf(sd.box(0.58, 0.025, 0.075, 0.008), [0.35, 0.78, 0.14], [0, -0.35, 0.14]),
        (x) => (x < 0.25 ? 'hotSteel' : 'steel'),
        { density: 1.5, noAO: true },
      );
    },
  },

  // 10. BLACKSMITH WEAPON RACK (SWORDS & SHIELD)
  'weapon-rack': {
    name: 'weapon-rack',
    seed: 1010,
    h: 0.085,
    bounds: [-1.15, -0.04, -0.55, 1.15, 2.05, 0.55],
    ao: 0.9,
    mats: {
      wood: { c: '#6e4222', jit: 0.15, pat: [4, 0.18] },
      steel: { c: '#b8c4d9', jit: 0.08, spec: 2.2 },
      gold: { c: '#ebb944', jit: 0.08, spec: 2.0 },
      shieldRed: { c: '#a82832', jit: 0.12 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Timber A-frame stand
      const frame = op.U(
        sd.capsule([-0.88, 0.04, 0.25], [-0.88, 1.45, 0], 0.06),
        sd.capsule([-0.88, 0.04, -0.25], [-0.88, 1.45, 0], 0.06),
        sd.capsule([0.88, 0.04, 0.25], [0.88, 1.45, 0], 0.06),
        sd.capsule([0.88, 0.04, -0.25], [0.88, 1.45, 0], 0.06),
        xf(sd.box(0.96, 0.07, 0.07, 0.015), [0, 1.38, 0]),
        xf(sd.box(0.96, 0.07, 0.14, 0.015), [0, 0.28, 0]),
      );
      part(frame, 'wood', { density: 1.35 });

      // Two upright steel longswords with golden crossguards
      for (const sx of [-0.46, -0.08]) {
        part(xf(sd.box(0.055, 0.62, 0.024, 0.008), [sx, 0.98, 0.08]), 'steel', { density: 1.6 });
        part(xf(sd.box(0.18, 0.04, 0.04, 0.01), [sx, 1.62, 0.08]), 'gold', { density: 1.6 });
        part(xf(sd.cyl(0.032, 0.14), [sx, 1.78, 0.08]), 'wood', { density: 1.5 });
      }
      // Heraldic round shield leaning on the right side
      part(xf(sd.cyl(0.4, 0.055, 0.02), [0.46, 0.82, 0.16], [Math.PI / 2 - 0.18, 0, 0]), 'shieldRed', {
        density: 1.35,
      });
      part(xf(sd.torus(0.39, 0.042), [0.46, 0.82, 0.16], [Math.PI / 2 - 0.18, 0, 0]), 'gold', {
        density: 1.5,
      });
      part(xf(sd.sphere(0.1), [0.46, 0.82, 0.22]), 'gold', { density: 1.4 });
    },
  },

  // 11. GUILD HALL QUEST NOTICE BOARD
  'notice-board': {
    name: 'notice-board',
    seed: 1111,
    h: 0.095,
    bounds: [-1.45, -0.05, -0.65, 1.45, 2.75, 0.65],
    ao: 0.95,
    mats: {
      timber: { c: '#4a2c18', jit: 0.14, pat: [3.5, 0.18] },
      board: { c: '#875730', jit: 0.16, pat: [4.5, 0.2] },
      roof: { c: '#36437a', jit: 0.14, pat: [3.5, 0.18] },
      paper: { c: '#f2e2bc', jit: 0.08 },
      seal: { c: '#c92e3a', jit: 0.08, emis: 0.1 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Twin carved timber posts + angled base feet
      const posts = op.U(
        xf(sd.box(0.11, 1.15, 0.11, 0.02), [-1.08, 1.15, 0]),
        xf(sd.box(0.11, 1.15, 0.11, 0.02), [1.08, 1.15, 0]),
        xf(sd.box(0.16, 0.08, 0.36, 0.02), [-1.08, 0.08, 0]),
        xf(sd.box(0.16, 0.08, 0.36, 0.02), [1.08, 0.08, 0]),
      );
      part(posts, 'timber', { noBottom: true, density: 1.3 });

      // Main oak notice panel
      part(xf(sd.box(1.06, 0.68, 0.09, 0.02), [0, 1.56, 0]), 'board');
      // Pitched protective mini-roof canopy over the board
      part(xf(sd.roof(1.32, 0.46, 0.44), [0, 2.24, 0]), 'roof');

      // 4 pinned parchment quest scrolls on both front & back faces + red wax seals
      const papers: Array<[number, number, number, number]> = [
        [-0.64, 1.72, 0.22, 0.28],
        [-0.08, 1.66, 0.24, 0.3],
        [0.54, 1.76, 0.23, 0.26],
        [0.24, 1.24, 0.25, 0.22],
      ];
      for (const [px, py, pw, ph] of papers) {
        for (const sz of [-0.1, 0.1]) {
          part(xf(sd.box(pw, ph, 0.02), [px, py, sz]), 'paper', { density: 1.3 });
          part(xf(sd.sphere(0.055), [px, py + ph * 0.72, sz + Math.sign(sz) * 0.02]), 'seal', {
            density: 1.6,
          });
        }
      }
    },
  },

  // 12. CARVED STONE PLAZA FLOWERBEDS (4 Bloom Color Variants)
  'flowerbed-rose': createFlowerbedSpec('flowerbed-rose', 1201, '#ff6b8b', '#ffd859'),
  'flowerbed-gold': createFlowerbedSpec('flowerbed-gold', 1202, '#ffd859', '#fff4c2'),
  'flowerbed-azure': createFlowerbedSpec('flowerbed-azure', 1203, '#7ad8ff', '#d9f6ff'),
  'flowerbed-coral': createFlowerbedSpec('flowerbed-coral', 1204, '#ff9863', '#ffe06b'),

  // 13. WAYFINDING WOODEN SIGNPOST
  signpost: {
    name: 'signpost',
    seed: 1313,
    h: 0.08,
    bounds: [-0.95, -0.04, -0.55, 0.95, 2.45, 0.55],
    ao: 0.9,
    mats: {
      stone: { c: '#8a8882', jit: 0.18, pat: [3.5, 0.2] },
      post: { c: '#5c381e', jit: 0.16, pat: [4.5, 0.2] },
      board: { c: '#a36e3b', jit: 0.14, pat: [4.5, 0.16] },
      iron: { c: '#333847', jit: 0.08, spec: 1.0 },
    },
    build(A) {
      const { sd, xf, part } = A;
      // Stone collar footing
      part(xf(sd.cone(0.16, 0.34, 0.24), [0, 0.16, 0]), 'stone', { noBottom: true });
      // Sturdy timber post with capped top
      part(xf(sd.cyl(0.11, 1.12, 0.02), [0, 1.16, 0]), 'post', { density: 1.35 });
      part(xf(sd.cone(0.08, 0.15, 0.04), [0, 2.34, 0]), 'iron', { density: 1.4 });
      // Two angled directional wooden boards
      part(xf(sd.box(0.68, 0.17, 0.05, 0.015), [0.16, 1.92, 0.08], [0, 0.24, 0.04]), 'board', {
        density: 1.35,
      });
      part(xf(sd.box(0.64, 0.16, 0.05, 0.015), [-0.14, 1.5, -0.08], [0, -0.32, -0.04]), 'board', {
        density: 1.35,
      });
    },
  },

  // 14. TRIPOD IRON BRAZIER WITH GLOWING COALS (CRIMSON RUINS)
  'iron-brazier': {
    name: 'iron-brazier',
    seed: 1414,
    h: 0.075,
    bounds: [-0.82, -0.04, -0.82, 0.82, 1.65, 0.82],
    ao: 0.95,
    mats: {
      iron: { c: '#2e3446', jit: 0.12, spec: 1.2 },
      ironRim: { c: '#545d75', jit: 0.1, spec: 1.6 },
      coal: { c: '#ff641c', jit: 0.18, emis: 1.65, nightLight: true },
      emberHot: { c: '#ffe066', jit: 0.1, emis: 2.0, nightLight: true },
    },
    build(A) {
      const { sd, op, xf, part, TAU } = A;
      // Three splayed curved iron legs + support ring
      const legs = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.3;
        legs.push(
          sd.rcone(
            [Math.cos(a) * 0.56, 0.04, Math.sin(a) * 0.56],
            [Math.cos(a) * 0.34, 1.06, Math.sin(a) * 0.34],
            0.068,
            0.052,
          ),
        );
      }
      legs.push(xf(sd.torus(0.42, 0.042), [0, 0.56, 0]));
      part(op.U(...legs), 'iron', { density: 1.5 });

      // Hammered iron fire bowl with raised rim
      const bowl = op.sub(
        xf(sd.cone(0.24, 0.36, 0.68), [0, 1.2, 0]),
        xf(sd.cyl(0.56, 0.2, 0.02), [0, 1.34, 0]),
      );
      part(op.U(bowl, xf(sd.torus(0.64, 0.065), [0, 1.42, 0])), 'ironRim', { density: 1.35, lip: 1.45 });

      // Heaped glowing coal bed
      const coals = op.disp(xf(sd.ellipsoid(0.54, 0.2, 0.54), [0, 1.38, 0]), 0.045, 7.5, 2, 14);
      part(coals, (x, y, z) => (A.fbm(x * 8, y * 8, z * 8, 2) > 0.15 ? 'emberHot' : 'coal'), {
        noAO: true,
        lip: 1.5,
      });
    },
  },

  // 15. SPLIT-RAIL WOODEN PASTURE FENCE SEGMENT (EMERALD MEADOW)
  'wooden-fence': {
    name: 'wooden-fence',
    seed: 1515,
    h: 0.095,
    bounds: [-1.35, -0.04, -0.35, 1.35, 1.48, 0.35],
    ao: 0.85,
    mats: {
      post: { c: '#6e4322', jit: 0.18, pat: [4, 0.22] },
      rail: { c: '#8f5e34', jit: 0.16, pat: [4.2, 0.2] },
      stone: { c: '#85857f', jit: 0.18 },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Two weathered upright fence posts + stone footings
      part(
        op.U(
          xf(sd.cyl(0.11, 0.64, 0.02), [-1.18, 0.64, 0]),
          xf(sd.cyl(0.11, 0.64, 0.02), [1.18, 0.64, 0]),
        ),
        'post',
        { noBottom: true, density: 1.3 },
      );
      part(
        op.U(
          xf(sd.ellipsoid(0.22, 0.11, 0.22), [-1.18, 0.08, 0]),
          xf(sd.ellipsoid(0.22, 0.11, 0.22), [1.18, 0.08, 0]),
        ),
        'stone',
        { noBottom: true },
      );
      // Twin horizontal cedar rails
      part(
        op.U(
          xf(sd.box(1.22, 0.085, 0.055, 0.015), [0, 0.98, 0]),
          xf(sd.box(1.22, 0.085, 0.055, 0.015), [0, 0.48, 0]),
        ),
        'rail',
        { density: 1.25 },
      );
    },
  },

  // 16. BROKEN FLUTED RUINED PILLAR (CRIMSON RUINS)
  'ruined-pillar': {
    name: 'ruined-pillar',
    seed: 1616,
    h: 0.165,
    bounds: [-1.45, -0.05, -1.45, 1.45, 5.15, 1.45],
    ao: 1.15,
    mats: {
      basalt: { c: '#6e5e5c', jit: 0.18, pat: [2.2, 0.24], strata: [10, 0.14] },
      basaltDark: { c: '#483c3b', jit: 0.16, pat: [2.6, 0.22] },
      crimsonRune: { c: '#ff5238', jit: 0.08, emis: 1.45, nightLight: true },
      rubble: { c: '#5c4d4b', jit: 0.2, pat: [3.2, 0.22] },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Stepped carved stone plinth base
      part(
        op.U(
          xf(sd.box(1.05, 0.24, 1.05, 0.05), [0, 0.24, 0]),
          xf(sd.box(0.84, 0.22, 0.84, 0.04), [0, 0.64, 0]),
          xf(sd.torus(0.68, 0.14), [0, 0.9, 0]),
        ),
        'basaltDark',
        { noBottom: true, lip: 1.4 },
      );
      // Fractured, diagonally sheared fluted shaft
      const shaftRaw = xf(sd.cyl(0.62, 2.05, 0.04), [0, 2.85, 0]);
      const shearCut = xf(sd.box(1.8, 1.4, 1.8), [0.32, 4.95, 0.18], [0.28, 0.15, -0.42]);
      const cracked = op.disp(op.sub(shaftRaw, shearCut), 0.05, 3.2, 2, 16);
      part(
        cracked,
        (x, y, z) => {
          const ang = Math.atan2(z, x);
          if (y > 1.7 && y < 3.2 && Math.abs(Math.sin(ang * 2)) > 0.95 && Math.hypot(x, z) > 0.52) {
            return 'crimsonRune';
          }
          return A.fbm(x * 2.2, y * 1.4, z * 2.2, 2) > 0.12 ? 'basalt' : 'basaltDark';
        },
        { lip: 1.45 },
      );
      // Fallen rubble chunks at pillar foot
      part(
        op.U(
          xf(sd.ellipsoid(0.42, 0.22, 0.34), [0.82, 0.2, 0.62], [0.1, 0.6, -0.2]),
          xf(sd.ellipsoid(0.32, 0.18, 0.28), [-0.88, 0.16, 0.45], [-0.15, 1.1, 0.1]),
          xf(sd.ellipsoid(0.28, 0.16, 0.24), [0.46, 0.14, -0.92], [0.2, -0.4, 0.1]),
        ),
        'rubble',
        { noBottom: true },
      );
    },
  },

  // 17. ANCIENT MOSSY RUNE MONOLITH (WHISPERING WOODS)
  'stone-monolith': {
    name: 'stone-monolith',
    seed: 1717,
    h: 0.165,
    bounds: [-1.4, -0.05, -1.4, 1.4, 5.2, 1.4],
    ao: 1.15,
    mats: {
      granite: { c: '#7c8287', jit: 0.18, pat: [2.2, 0.22], strata: [11, 0.12] },
      moss: { c: '#3f7a44', jit: 0.22, pat: [3.4, 0.25] },
      runeGlow: { c: '#5cffd6', jit: 0.06, emis: 1.6, nightLight: true },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Ring of grounded mossy base stones
      part(
        op.U(
          xf(sd.cyl(1.12, 0.22, 0.06), [0, 0.22, 0]),
          xf(sd.ellipsoid(0.46, 0.26, 0.38), [0.76, 0.22, 0.48]),
          xf(sd.ellipsoid(0.42, 0.24, 0.36), [-0.74, 0.2, -0.44]),
        ),
        (x, y, z, _nx, ny) => (ny > 0.42 || A.fbm(x * 2.4, y * 2.4, z * 2.4, 2) > 0.15 ? 'moss' : 'granite'),
        { noBottom: true, lip: 1.4 },
      );
      // Tapered carved standing obelisk stone with glowing woodland runes
      const obelisk = op.disp(
        op.U(
          xf(sd.cone(1.85, 0.72, 0.44), [0, 2.25, 0]),
          xf(sd.cone(0.48, 0.44, 0.08), [0, 4.52, 0]),
        ),
        0.045,
        2.8,
        2,
        17,
      );
      part(
        obelisk,
        (x, y, z, _nx, ny) => {
          if (y > 1.2 && y < 3.6 && (Math.abs(x) < 0.16 || Math.abs(z) < 0.16)) {
            if (Math.sin(y * 5.2) > 0.45) return 'runeGlow';
          }
          return ny > 0.45 || (y < 1.5 && A.fbm(x * 2.8, y * 2.8, z * 2.8, 2) > 0.14) ? 'moss' : 'granite';
        },
        { lip: 1.45 },
      );
    },
  },

  // 18. CRYSTAL HIGHLAND SHRINE (MISTY HIGHLANDS)
  'highland-shrine': {
    name: 'highland-shrine',
    seed: 1818,
    h: 0.165,
    bounds: [-1.5, -0.05, -1.5, 1.5, 5.45, 1.5],
    ao: 1.15,
    mats: {
      slate: { c: '#707b9c', jit: 0.16, pat: [2.2, 0.2], strata: [10, 0.12] },
      slateDark: { c: '#474f6b', jit: 0.16, pat: [2.6, 0.2] },
      goldTrim: { c: '#e8c468', jit: 0.08, spec: 2.0 },
      amethyst: { c: '#b87dff', jit: 0.08, emis: 1.65, spec: 2.2, nightLight: true },
      cyanCore: { c: '#7aefff', jit: 0.06, emis: 1.85, nightLight: true },
    },
    build(A) {
      const { sd, op, xf, part } = A;
      // Stepped highland altar dais
      part(
        op.U(
          xf(sd.cyl(1.26, 0.22, 0.05), [0, 0.22, 0]),
          xf(sd.cyl(0.96, 0.2, 0.04), [0, 0.6, 0]),
        ),
        'slateDark',
        { noBottom: true, lip: 1.4 },
      );
      // Four carved corner shrine columns framing an open sanctum chamber
      const cols = [];
      for (const sx of [-0.52, 0.52]) {
        for (const sz of [-0.52, 0.52]) {
          cols.push(xf(sd.box(0.16, 1.38, 0.16, 0.03), [sx, 2.05, sz]));
        }
      }
      // Tiered pagoda/shrine stone roof cap
      cols.push(xf(sd.box(0.96, 0.18, 0.96, 0.04), [0, 3.5, 0]));
      cols.push(xf(sd.cone(0.56, 1.15, 0.22), [0, 4.18, 0]));
      part(op.U(...cols), (_x, y) => (y > 3.35 && y < 3.65 ? 'goldTrim' : 'slate'), { lip: 1.45 });

      // Floating glowing amethyst crystal suspended inside the shrine chamber + spire crystal
      part(
        op.U(
          xf(sd.cone(0.55, 0.34, 0.04), [0, 2.55, 0]),
          xf(sd.cone(0.45, 0.04, 0.34), [0, 1.6, 0]),
        ),
        (_x, y) => (Math.abs(y - 2.08) < 0.2 ? 'cyanCore' : 'amethyst'),
        { noAO: true, density: 1.35 },
      );
      part(xf(sd.sphere(0.24), [0, 4.92, 0]), 'cyanCore', { noAO: true, density: 1.4 });
    },
  },
};

export interface PixelSplatSpawnOptions {
  x: number;
  y?: number;
  z: number;
  rotY?: number;
  scale?: number;
  castShadow?: boolean;
}

/**
 * Lazy-compiling cached library of 3D Pixel-Splat Prop templates.
 * Every prop template compiles its SDF splats ONCE and shares the GPU `InstancedBufferGeometry`
 * across all instances and across zone reloads.
 */
export class PixelSplatPropLibrary {
  private readonly templates = new Map<PixelSplatPropId, CompiledPixelSplatTemplate>();
  private readonly sharedGeos = new WeakSet<THREE.BufferGeometry>();

  public getTemplate(id: PixelSplatPropId): CompiledPixelSplatTemplate {
    const cached = this.templates.get(id);
    if (cached) return cached;

    const compiled = compilePixelSplatProp(PROP_SPECS[id]);
    this.templates.set(id, compiled);
    this.sharedGeos.add(compiled.geometry);
    return compiled;
  }

  public isSharedGeometry(geo: THREE.BufferGeometry | null | undefined): boolean {
    return geo ? this.sharedGeos.has(geo) : false;
  }

  /**
   * Spawns a native Three.js `Mesh` backed by the cached `InstancedBufferGeometry` and shared
   * Day–Night-aware Pixel-Splat `ShaderMaterial` + custom splat shadow depth material.
   */
  public spawn(id: PixelSplatPropId, opts: PixelSplatSpawnOptions): THREE.Mesh {
    const tpl = this.getTemplate(id);
    const mesh = new THREE.Mesh(tpl.geometry, getSharedPixelSplatMaterial());
    mesh.position.set(opts.x, opts.y ?? 0, opts.z);
    if (opts.rotY !== undefined) mesh.rotation.y = opts.rotY;
    if (opts.scale !== undefined) mesh.scale.setScalar(opts.scale);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = false;
    mesh.customDepthMaterial = getSharedPixelSplatDepthMaterial();
    mesh.name = `pixel-splat:${id}`;
    return mesh;
  }

  public getStats(): { templatesLoaded: number; totalTemplateSplats: number } {
    let totalTemplateSplats = 0;
    for (const t of this.templates.values()) totalTemplateSplats += t.splatCount;
    return { templatesLoaded: this.templates.size, totalTemplateSplats };
  }
}

export const pixelSplatLibrary = new PixelSplatPropLibrary();
