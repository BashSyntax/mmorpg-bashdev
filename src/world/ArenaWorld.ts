import * as THREE from 'three';
import type { GameAssets, PBRPixelTileset } from '../assets/PixelArtGenerator';
import type { DayNightState } from '../systems/DayNightCycle';

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
}

interface BrazierAnim {
  fireMesh: THREE.Mesh;
  fireMat: THREE.MeshBasicMaterial;
  fireTex: THREE.CanvasTexture;
  coalMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  phase: number;
}

interface LanternAnim {
  glassMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  phase: number;
}

interface FootprintItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const COAL_OFF_COLOR = new THREE.Color('#2b2326');
const COAL_LIT_COLOR = new THREE.Color('#ff8a2b');
const LANTERN_GLASS_OFF = new THREE.Color('#4a5568');
const LANTERN_GLASS_LIT = new THREE.Color('#ffd478');

function makeTilesetMaterial(
  tileset: PBRPixelTileset,
  bumpScale = 0.08,
  roughness = 0.92,
  metalness = 0.03,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tileset.map,
    bumpMap: tileset.bumpMap,
    bumpScale,
    roughnessMap: tileset.roughnessMap,
    roughness,
    metalness,
  });
}

export class ArenaWorld {
  public readonly group = new THREE.Group();
  public readonly arenaHalfSize = 13.5;
  public readonly obstacles: CircleObstacle[] = [];

  private readonly footprintTex: THREE.CanvasTexture;
  private readonly footprintGeo = new THREE.PlaneGeometry(0.42, 0.42);
  private readonly footprints: FootprintItem[] = [];

  private readonly billboardProps: THREE.Mesh[] = [];
  private readonly swayingFoliage: Array<{ mesh: THREE.Mesh; phase: number; amp: number }> = [];
  private readonly braziers: BrazierAnim[] = [];
  private readonly lanterns: LanternAnim[] = [];
  private readonly pillarRuneMats: THREE.MeshBasicMaterial[] = [];
  private arcaneRingMat!: THREE.MeshBasicMaterial;
  private readonly dustParticles: THREE.Points;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustBasePositions: Float32Array;
  private elapsed = 0;

  constructor(assets: GameAssets) {
    this.footprintTex = assets.env.footprintDecal;
    this.buildTerrainAndStairs(assets);
    this.buildCliffs(assets);
    this.buildRuinsBraziersAndProps(assets);
    this.buildFoliage(assets);
    const dust = this.buildSunlightDust();
    this.dustParticles = dust.points;
    this.dustMat = dust.material;
    this.dustBasePositions = dust.basePositions;
    this.group.add(this.dustParticles);
  }

  private buildTerrainAndStairs(assets: GameAssets): void {
    // 1. Lush 64x64 Grasslands outer meadow (y = 0)
    const groundGeo = new THREE.PlaneGeometry(52, 52);
    const groundMat = makeTilesetMaterial(assets.env.grassTileset, 0.07, 0.94, 0.02);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.group.add(ground);

    // 2. Sandy / Dirt Battle Arena ring (organic bevelled disc at y = 0.03 -> zero z-fighting!)
    const dirtGeo = new THREE.CylinderGeometry(11.4, 12.1, 0.06, 28);
    const dirtMat = makeTilesetMaterial(assets.env.dirtArenaTileset, 0.09, 0.96, 0.02);
    const dirtDisc = new THREE.Mesh(dirtGeo, dirtMat);
    dirtDisc.position.y = 0.02;
    dirtDisc.receiveShadow = true;
    this.group.add(dirtDisc);

    // 3. Central Weathered Cobblestone Sanctuary Slab (y = 0.065)
    const plazaGeo = new THREE.CylinderGeometry(7.2, 7.6, 0.09, 20);
    const plazaMat = makeTilesetMaterial(assets.env.cobbleTileset, 0.11, 0.88, 0.05);
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = 0.055;
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // 4. Weathered Cobblestone Steps leading toward the North Cliff Shrine
    const stairMat = makeTilesetMaterial(assets.env.cobbleTileset, 0.12, 0.88, 0.05);
    for (let step = 0; step < 4; step++) {
      const w = 4.6 - step * 0.2;
      const h = 0.34;
      const d = 1.05;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stairMat);
      stepMesh.position.set(0, 0.17 + step * 0.32, -10.8 - step * 0.95);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      this.group.add(stepMesh);
    }

    // 5. Reactive glowing pixel arcane inlay ring at center courtyard (y = 0.11)
    const ringGeo = new THREE.PlaneGeometry(7.8, 7.8);
    this.arcaneRingMat = new THREE.MeshBasicMaterial({
      map: assets.vfx.arcaneCircle,
      color: '#73dcff',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, this.arcaneRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.11;
    this.group.add(ring);
  }

  private buildCliffs(assets: GameAssets): void {
    const sideMat = makeTilesetMaterial(assets.env.cliffWallTileset, 0.14, 0.94, 0.02);
    const topMat = makeTilesetMaterial(assets.env.cliffTopTileset, 0.08, 0.94, 0.02);
    const cliffMaterials = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];

    const blocks: Array<[number, number, number, number, number, number]> = [
      // Back north terraced cliff wall
      [0, 2.2, -16.6, 36, 4.4, 5],
      [-11.2, 4.1, -18.7, 13, 3.8, 5],
      [9.4, 4.4, -19.0, 15, 4.4, 5],
      [0, 5.4, -20.8, 14, 4.6, 5],
      // Left west terraced cliffs
      [-16.9, 1.8, -4, 5, 3.6, 22],
      [-19.3, 3.6, -7, 5, 4.2, 16],
      [-16.3, 1.2, 9.5, 5, 2.4, 10],
      // Right east terraced cliffs
      [16.9, 1.8, -3, 5, 3.6, 22],
      [19.3, 3.4, -6, 5, 4.0, 16],
      [16.3, 1.2, 10, 5, 2.4, 10],
      // Low foreground rock outcrops (softly blurred by tilt-shift DepthOfField!)
      [-12.6, 0.75, 16.6, 9, 1.5, 3.2],
      [12.6, 0.75, 16.6, 9, 1.5, 3.2],
      [0, 0.45, 17.8, 14, 0.9, 2.2],
    ];

    for (const [x, y, z, w, h, d] of blocks) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cliffMaterials);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private buildRuinsBraziersAndProps(assets: GameAssets): void {
    const pillarMat = makeTilesetMaterial(assets.env.pillarTileset, 0.13, 0.85, 0.06);
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#343c54',
      roughness: 0.62,
      metalness: 0.55,
    });
    const boulderMat = makeTilesetMaterial(assets.env.boulderTileset, 0.15, 0.92, 0.03);

    // 1. Moss-covered ancient carved stone pillars & broken ruin columns
    const pillarSpots: Array<{ x: number; z: number; h: number }> = [
      { x: -9.8, z: -8.6, h: 3.6 },
      { x: 9.8, z: -8.6, h: 3.6 },
      { x: -10.8, z: 6.0, h: 2.2 },
      { x: 10.8, z: 6.0, h: 2.5 },
      { x: -4.8, z: -12.0, h: 4.3 },
      { x: 4.8, z: -12.0, h: 4.0 },
    ];

    for (const p of pillarSpots) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 1.5), pillarMat);
      base.position.set(p.x, 0.21, p.z);
      base.castShadow = true;
      base.receiveShadow = true;
      this.group.add(base);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.06, p.h, 1.06), pillarMat);
      shaft.position.set(p.x, 0.42 + p.h * 0.5, p.z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      this.group.add(shaft);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 1.36), pillarMat);
      cap.position.set(p.x, 0.42 + p.h + 0.14, p.z);
      cap.castShadow = true;
      cap.receiveShadow = true;
      this.group.add(cap);

      // Carved glowing arcane rune strip on front face of each ancient pillar
      const runeMat = new THREE.MeshBasicMaterial({
        color: '#78e8ff',
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const runeStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.24, Math.min(1.6, p.h * 0.55)), runeMat);
      runeStrip.position.set(p.x, 0.42 + p.h * 0.54, p.z + 0.545);
      this.group.add(runeStrip);
      this.pillarRuneMats.push(runeMat);

      this.obstacles.push({ x: p.x, z: p.z, radius: 0.95 });
    }

    // 2. Reactive Medieval Iron Braziers with Animated Pixel Fire + Flickering PointLight
    const brazierCoords: Array<[number, number]> = [
      [-6.8, -6.4],
      [6.8, -6.4],
      [-7.4, 5.2],
      [7.4, 5.2],
    ];
    const fireGeo = new THREE.PlaneGeometry(1.05, 1.15);
    fireGeo.translate(0, 0.52, 0);

    brazierCoords.forEach(([bx, bz], idx) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.95, 8), ironMat);
      ped.position.set(bx, 0.52, bz);
      ped.castShadow = true;
      ped.receiveShadow = true;
      this.group.add(ped);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.34, 0.32, 8), ironMat);
      bowl.position.set(bx, 1.12, bz);
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      this.group.add(bowl);

      // Ember coals inside bowl (dark charcoal by day, glowing hot embers at sunset/night)
      const coalMat = new THREE.MeshBasicMaterial({ color: COAL_OFF_COLOR.clone() });
      const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 8), coalMat);
      coal.position.set(bx, 1.26, bz);
      this.group.add(coal);

      // Animated 4-frame crisp pixel fire billboard (hidden in bright daytime)
      const fireTex = assets.env.brazierFireSheet.clone();
      fireTex.needsUpdate = true;
      fireTex.magFilter = THREE.NearestFilter;
      fireTex.minFilter = THREE.NearestFilter;
      fireTex.generateMipmaps = false;
      fireTex.colorSpace = THREE.SRGBColorSpace;
      fireTex.repeat.set(0.25, 1);

      const fireMat = new THREE.MeshBasicMaterial({
        map: fireTex,
        alphaTest: 0.35,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const fireMesh = new THREE.Mesh(fireGeo, fireMat);
      fireMesh.position.set(bx, 1.24, bz);
      fireMesh.visible = false;
      this.group.add(fireMesh);

      const light = new THREE.PointLight('#ff9a3b', 0, 14.5, 1.5);
      light.position.set(bx, 2.05, bz);
      this.group.add(light);

      this.braziers.push({ fireMesh, fireMat, fireTex, coalMat, light, phase: idx * 1.7 });
      this.obstacles.push({ x: bx, z: bz, radius: 0.62 });
    });

    // 2b. Medieval Iron Shrine Lantern Posts flanking the North Stone Steps
    const lanternCoords: Array<[number, number]> = [
      [-3.1, -10.2],
      [3.1, -10.2],
    ];
    lanternCoords.forEach(([lx, lz], idx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.55, 6), ironMat);
      post.position.set(lx, 1.28, lz);
      post.castShadow = true;
      post.receiveShadow = true;
      this.group.add(post);

      const inwardSign = lx < 0 ? 1 : -1;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.09), ironMat);
      arm.position.set(lx + inwardSign * 0.28, 2.48, lz);
      arm.castShadow = true;
      this.group.add(arm);

      const lanternX = lx + inwardSign * 0.52;
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 6), ironMat);
      hood.position.set(lanternX, 2.34, lz);
      hood.castShadow = true;
      this.group.add(hood);

      const glassMat = new THREE.MeshStandardMaterial({
        color: LANTERN_GLASS_OFF.clone(),
        emissive: new THREE.Color('#ffaa38'),
        emissiveIntensity: 0,
        roughness: 0.35,
        metalness: 0.1,
      });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.36, 6), glassMat);
      glass.position.set(lanternX, 2.08, lz);
      this.group.add(glass);

      const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.08, 6), ironMat);
      bottomCap.position.set(lanternX, 1.87, lz);
      this.group.add(bottomCap);

      const light = new THREE.PointLight('#ffb14a', 0, 13, 1.5);
      light.position.set(lanternX, 2.08, lz);
      this.group.add(light);

      this.lanterns.push({ glassMat, light, phase: idx * 2.3 + 0.9 });
      this.obstacles.push({ x: lx, z: lz, radius: 0.36 });
    });

    // 3. Weathered Wooden Signpost near arena entrance
    const signGeo = new THREE.PlaneGeometry(1.75, 2.15);
    signGeo.translate(0, 1.05, 0);
    const signMat = new THREE.MeshStandardMaterial({
      map: assets.env.woodenSignpost,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.9,
    });
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(-4.2, 0.04, 10.6);
    sign.castShadow = true;
    sign.receiveShadow = true;
    sign.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: assets.env.woodenSignpost,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    this.group.add(sign);
    this.billboardProps.push(sign);
    this.obstacles.push({ x: -4.2, z: 10.6, radius: 0.45 });

    // 4. Scattered Moss-Capped Low-Poly Boulders around perimeter
    const boulderDefs: Array<[number, number, number, number]> = [
      [-12.2, -2.5, 0.95, 0.6],
      [12.4, -1.8, 1.1, 1.4],
      [-11.6, 9.8, 0.85, 2.1],
      [11.5, 9.6, 0.9, 0.9],
      [-7.8, -12.4, 1.05, 0.3],
      [8.2, -12.2, 1.0, 2.7],
    ];
    const boulderGeo = new THREE.DodecahedronGeometry(0.8, 0);
    for (const [x, z, scale, rot] of boulderDefs) {
      const rock = new THREE.Mesh(boulderGeo, boulderMat);
      rock.position.set(x, scale * 0.42, z);
      rock.scale.set(scale * 1.15, scale * 0.78, scale);
      rock.rotation.set(0.2, rot, 0.15);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);
      this.obstacles.push({ x, z, radius: scale * 0.85 });
    }
  }

  private buildFoliage(assets: GameAssets): void {
    let seed = 77719;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const makeFoliageMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.88,
      });

    const makeDepthMat = (tex: THREE.CanvasTexture) =>
      new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });

    const tuftMats = [
      { mat: makeFoliageMat(assets.env.grassTuftA), depth: makeDepthMat(assets.env.grassTuftA) },
      { mat: makeFoliageMat(assets.env.grassTuftB), depth: makeDepthMat(assets.env.grassTuftB) },
      { mat: makeFoliageMat(assets.env.wildflowerPatch), depth: makeDepthMat(assets.env.wildflowerPatch) },
      { mat: makeFoliageMat(assets.env.fernCluster), depth: makeDepthMat(assets.env.fernCluster) },
    ];

    const tuftGeo = new THREE.PlaneGeometry(1.05, 0.98);
    tuftGeo.translate(0, 0.48, 0);

    // Scatter 105 layered swaying grass tufts, fern clusters & wildflower patches
    for (let i = 0; i < 105; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 8.4 + rand() * 6.5;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (Math.abs(x) > 13.8 || Math.abs(z) > 13.8) continue;

      const roll = rand();
      const idx = roll > 0.78 ? 3 : roll > 0.56 ? 2 : roll > 0.28 ? 1 : 0;
      const mesh = new THREE.Mesh(tuftGeo, tuftMats[idx].mat);
      const scale = 0.8 + rand() * 0.6;
      mesh.scale.setScalar(scale);
      mesh.position.set(x, 0.03, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = tuftMats[idx].depth;
      this.group.add(mesh);
      this.billboardProps.push(mesh);
      this.swayingFoliage.push({ mesh, phase: rand() * Math.PI * 2, amp: 0.055 + rand() * 0.04 });
    }

    // 4-tone woodland berry bushes
    const bushMat = makeFoliageMat(assets.env.bush);
    const bushDepth = makeDepthMat(assets.env.bush);
    const bushGeo = new THREE.PlaneGeometry(2.05, 1.85);
    bushGeo.translate(0, 0.9, 0);

    const bushCoords: Array<[number, number, number]> = [
      [-12.6, 0.02, -12.4],
      [12.6, 0.02, -12.4],
      [-13.4, 0.02, 1.8],
      [13.4, 0.02, 2.4],
      [-8.6, 0.02, -13.0],
      [8.6, 0.02, -13.0],
      [-11.9, 0.02, 11.4],
      [11.9, 0.02, 11.4],
      [-12.5, 4.4, -15.5],
      [10.2, 4.4, -15.2],
      [-15.8, 3.6, -5.5],
      [15.8, 3.6, -4.5],
    ];
    for (const [x, y, z] of bushCoords) {
      const m = new THREE.Mesh(bushGeo, bushMat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      m.customDepthMaterial = bushDepth;
      this.group.add(m);
      this.billboardProps.push(m);
    }

    // Towering 56x72 multi-tiered pixel pine trees casting dappled shadows
    const treeMat = makeFoliageMat(assets.env.pineTree);
    const treeDepth = makeDepthMat(assets.env.pineTree);
    const treeGeo = new THREE.PlaneGeometry(4.0, 5.2);
    treeGeo.translate(0, 2.55, 0);

    const treeCoords: Array<[number, number, number, number]> = [
      [-14.5, 4.4, -16.2, 1.08],
      [-7.8, 4.4, -16.8, 1.24],
      [-1.8, 4.4, -16.5, 0.98],
      [5.5, 4.4, -16.6, 1.18],
      [13.8, 4.4, -16.0, 1.12],
      [-16.4, 3.6, -10.5, 1.02],
      [-16.8, 3.6, 1.5, 0.96],
      [16.4, 3.6, -9.8, 1.1],
      [16.8, 3.6, 2.2, 0.92],
      [-11.5, 1.5, 16.0, 0.88],
      [12.2, 1.5, 16.2, 0.88],
    ];
    for (const [x, y, z, s] of treeCoords) {
      const m = new THREE.Mesh(treeGeo, treeMat);
      m.position.set(x, y, z);
      m.scale.setScalar(s);
      m.castShadow = true;
      m.receiveShadow = true;
      m.customDepthMaterial = treeDepth;
      this.group.add(m);
      this.billboardProps.push(m);
      this.swayingFoliage.push({ mesh: m, phase: x * 0.5, amp: 0.018 });
    }
  }

  private buildSunlightDust(): {
    points: THREE.Points;
    material: THREE.PointsMaterial;
    basePositions: Float32Array;
  } {
    const count = 95;
    const positions = new Float32Array(count * 3);
    const basePositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 28;
      const y = 0.6 + Math.random() * 5.8;
      const z = (Math.random() - 0.5) * 26;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 0.16,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { points: new THREE.Points(geo, mat), material: mat, basePositions };
  }

  /** Spawns a crisp fading pixel footprint decal on the sandy/grassy arena floor */
  spawnFootprint(worldPos: THREE.Vector3, facingX: number, facingZ: number): void {
    if (this.footprints.length > 48) {
      const oldest = this.footprints.shift()!;
      this.group.remove(oldest.mesh);
      oldest.mat.dispose();
    }

    const mat = new THREE.MeshBasicMaterial({
      map: this.footprintTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.footprintGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(-facingX, -facingZ);
    mesh.position.set(worldPos.x, 0.115, worldPos.z);
    this.group.add(mesh);

    this.footprints.push({ mesh, mat, life: 2.2, maxLife: 2.2 });
  }

  resolveCollision(pos: THREE.Vector3, entityRadius: number): void {
    const limit = this.arenaHalfSize - entityRadius;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);

    for (const obs of this.obstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const minDist = obs.radius + entityRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  /** Immediately sync reactive braziers, shrine lanterns, magic runes, and motes to time of day. */
  applyDayNight(dayNight: DayNightState): void {
    const glow = dayNight.propLightFactor;
    const runeGlow = dayNight.runeGlowFactor;
    const runePulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.4);

    // 1. Medieval Braziers: dimmed/off in Day & Morning, roaring warm flicker at Sunset & Night
    for (const b of this.braziers) {
      const lit = glow > 0.03;
      b.fireMesh.visible = lit;
      b.coalMat.color.copy(COAL_OFF_COLOR).lerp(COAL_LIT_COLOR, glow);

      if (lit) {
        const frame = Math.floor(this.elapsed * 9 + b.phase * 3) % 4;
        b.fireTex.offset.x = frame * 0.25;
        const scale = 0.45 + glow * 0.6;
        b.fireMesh.scale.setScalar(scale);
        b.fireMat.opacity = Math.min(1, glow * 1.45);

        const flicker =
          Math.sin(this.elapsed * 14 + b.phase) * 0.65 +
          Math.cos(this.elapsed * 23 + b.phase * 1.7) * 0.4;
        b.light.intensity = Math.max(0, glow * (6.4 + flicker));
        b.light.distance = 10.5 + glow * 5.0;
      } else {
        b.fireMat.opacity = 0;
        b.light.intensity = 0;
      }
    }

    // 2. Medieval Iron Shrine Lanterns
    for (const l of this.lanterns) {
      l.glassMat.color.copy(LANTERN_GLASS_OFF).lerp(LANTERN_GLASS_LIT, glow);
      if (glow > 0.03) {
        const flicker =
          Math.sin(this.elapsed * 11 + l.phase) * 0.35 +
          Math.cos(this.elapsed * 19 + l.phase * 1.3) * 0.22;
        l.glassMat.emissiveIntensity = glow * (2.1 + flicker * 0.35);
        l.light.intensity = Math.max(0, glow * (5.0 + flicker));
        l.light.distance = 9.5 + glow * 4.5;
      } else {
        l.glassMat.emissiveIntensity = 0;
        l.light.intensity = 0;
      }
    }

    // 3. Glowing Magic Runes (courtyard arcane circle + carved pillar sigils)
    this.arcaneRingMat.opacity = 0.14 + runeGlow * (0.64 + runePulse * 0.14);
    const pillarOpacity = 0.08 + runeGlow * (0.76 + runePulse * 0.14);
    for (const runeMat of this.pillarRuneMats) {
      runeMat.opacity = pillarOpacity;
    }

    // 4. Atmospheric dust / firefly motes
    this.dustMat.color.copy(dayNight.dustColor);
    this.dustMat.opacity = dayNight.dustOpacity;
  }

  update(dt: number, camera: THREE.Camera, dayNight: DayNightState): void {
    this.elapsed += dt;

    // Billboard foliage & wooden props toward camera
    for (const prop of this.billboardProps) {
      const dx = camera.position.x - prop.position.x;
      const dz = camera.position.z - prop.position.z;
      prop.rotation.y = Math.atan2(dx, dz);
    }

    // Gentle breeze sway
    for (const f of this.swayingFoliage) {
      f.mesh.rotation.z = Math.sin(this.elapsed * 2.3 + f.phase) * f.amp;
    }

    // Billboard brazier flame quads toward camera
    for (const b of this.braziers) {
      const dx = camera.position.x - b.fireMesh.position.x;
      const dz = camera.position.z - b.fireMesh.position.z;
      b.fireMesh.rotation.y = Math.atan2(dx, dz);
    }

    this.applyDayNight(dayNight);

    // Fade & clean up pixel footprints
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      const fp = this.footprints[i];
      fp.life -= dt;
      if (fp.life <= 0) {
        this.group.remove(fp.mesh);
        fp.mat.dispose();
        this.footprints.splice(i, 1);
      } else {
        fp.mat.opacity = 0.52 * (fp.life / fp.maxLife);
      }
    }

    // Drifting atmospheric sunlit dust / night firefly motes
    const posAttr = this.dustParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const bx = this.dustBasePositions[i * 3];
      const by = this.dustBasePositions[i * 3 + 1];
      const bz = this.dustBasePositions[i * 3 + 2];
      posAttr.setXYZ(
        i,
        bx + Math.sin(this.elapsed * 0.6 + i) * 0.6,
        by + Math.cos(this.elapsed * 0.8 + i * 1.3) * 0.4,
        bz + Math.sin(this.elapsed * 0.5 + i * 0.7) * 0.5,
      );
    }
    posAttr.needsUpdate = true;
  }
}
