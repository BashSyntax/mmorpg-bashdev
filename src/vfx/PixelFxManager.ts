import * as THREE from 'three';
import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  type PixelFxActor,
  type PixelFxModule,
} from 'pixelfx';

// Melee & Class Combat Slashes
import * as fxSwordSlash from 'pixelfx/fx/melee/sword-slash';
import * as fxHeavyCleave from 'pixelfx/fx/melee/heavy-cleave';
import * as fxSpinSlash from 'pixelfx/fx/melee/spin-slash';
import * as fxClawSwipe from 'pixelfx/fx/melee/claw-swipe';
import * as fxUppercut from 'pixelfx/fx/melee/uppercut';
import * as fxSpearSweep from 'pixelfx/fx/melee/spear-sweep';
import * as fxDaggerFlurry from 'pixelfx/fx/melee/dagger-flurry';
import * as fxDoubleSlash from 'pixelfx/fx/melee/double-slash';
import * as fxThrust from 'pixelfx/fx/melee/thrust';
import * as fxScytheReap from 'pixelfx/fx/melee/scythe-reap';

// Choreographed Combat Moves
import * as fxGroundPound from 'pixelfx/fx/moves/ground-pound';
import * as fxEarthStomp from 'pixelfx/fx/moves/earth-stomp';
import * as fxFireballThrow from 'pixelfx/fx/moves/fireball-throw';
import * as fxArrowShot from 'pixelfx/fx/moves/arrow-shot';
import * as fxDashStrike from 'pixelfx/fx/moves/dash-strike';
import * as fxHolySmite from 'pixelfx/fx/moves/holy-smite';

// Impacts & Guards (pure spark/impact effects — zero stock dummy body)
import * as fxHitSpark from 'pixelfx/fx/impacts/hit-spark';
import * as fxCritHit from 'pixelfx/fx/impacts/crit-hit';
import * as fxBluntHit from 'pixelfx/fx/impacts/blunt-hit';
import * as fxShieldBlock from 'pixelfx/fx/impacts/shield-block';
import * as fxGroundSlam from 'pixelfx/fx/impacts/ground-slam';
import * as fxHeavyLanding from 'pixelfx/fx/impacts/heavy-landing';
import * as fxParry from 'pixelfx/fx/impacts/parry';

// Arcane, Beams, Teleports & Portals
import * as fxArcaneOrb from 'pixelfx/fx/arcane/arcane-orb';
import * as fxSpellCharge from 'pixelfx/fx/arcane/spell-charge';
import * as fxArcaneBeam from 'pixelfx/fx/arcane/arcane-beam';
import * as fxMagicCircleCast from 'pixelfx/fx/arcane/magic-circle-cast';
import * as fxStarFall from 'pixelfx/fx/arcane/star-fall';
import * as fxBlinkOut from 'pixelfx/fx/arcane/blink-out';
import * as fxBlinkIn from 'pixelfx/fx/arcane/blink-in';
import * as fxPortal from 'pixelfx/fx/arcane/portal';
import * as fxRuneCircle from 'pixelfx/fx/arcane/rune-circle';

// Fire & Explosions
import * as fxFireball from 'pixelfx/fx/fire/fireball';
import * as fxMeteor from 'pixelfx/fx/fire/meteor';
import * as fxFireRing from 'pixelfx/fx/fire/fire-ring';
import * as fxBrazier from 'pixelfx/fx/fire/brazier';
import * as fxCandle from 'pixelfx/fx/fire/candle';
import * as fxSpiritFlame from 'pixelfx/fx/fire/spirit-flame';
import * as fxBigExplosion from 'pixelfx/fx/explosions/big-explosion';
import * as fxSmallExplosion from 'pixelfx/fx/explosions/small-explosion';

// Ice, Projectiles, Lightning, Sci-Fi
import * as fxFrostNova from 'pixelfx/fx/ice/frost-nova';
import * as fxIceLance from 'pixelfx/fx/ice/ice-lance';
import * as fxIceCrystal from 'pixelfx/fx/ice/ice-crystal';
import * as fxArrow from 'pixelfx/fx/projectiles/arrow';
import * as fxEnergyDisc from 'pixelfx/fx/projectiles/energy-disc';
import * as fxLightningStrike from 'pixelfx/fx/lightning/lightning-strike';
import * as fxChainLightning from 'pixelfx/fx/lightning/chain-lightning';
import * as fxBallLightning from 'pixelfx/fx/lightning/ball-lightning';
import * as fxEmpBlast from 'pixelfx/fx/scifi/emp-blast';

// Holy (Support / Cleric)
import * as fxSunburst from 'pixelfx/fx/holy/sunburst';
import * as fxSmite from 'pixelfx/fx/holy/smite';
import * as fxHeal from 'pixelfx/fx/holy/heal';
import * as fxHealAoe from 'pixelfx/fx/holy/heal-aoe';
import * as fxHolyPillar from 'pixelfx/fx/holy/holy-pillar';
import * as fxDivineShield from 'pixelfx/fx/holy/divine-shield';
import * as fxHalo from 'pixelfx/fx/holy/halo';
import * as fxFeatherBurst from 'pixelfx/fx/holy/feather-burst';

// Nature, Shadow, Pickups, Spawn & Status
import * as fxLeafStorm from 'pixelfx/fx/nature/leaf-storm';
import * as fxAcidSplash from 'pixelfx/fx/nature/acid-splash';
import * as fxPoisonCloud from 'pixelfx/fx/nature/poison-cloud';
import * as fxEclipse from 'pixelfx/fx/shadow/eclipse';
import * as fxDarkExplosion from 'pixelfx/fx/shadow/dark-explosion';
import * as fxCollectBurst from 'pixelfx/fx/pickups/collect-burst';
import * as fxCoinDrop from 'pixelfx/fx/spawn/coin-drop';
import * as fxPoof from 'pixelfx/fx/spawn/poof';
import * as fxSpawnPortal from 'pixelfx/fx/spawn/spawn-portal';
import * as fxStunned from 'pixelfx/fx/status/stunned';
import * as fxSleep from 'pixelfx/fx/status/sleep';

// Ambient Water
import * as fxFountain from 'pixelfx/fx/water/fountain';
import * as fxBubbles from 'pixelfx/fx/water/bubbles';
import * as fxRipples from 'pixelfx/fx/water/ripples';
import * as fxSplash from 'pixelfx/fx/water/splash';

export const PIXELFX_MODULES = {
  // Melee
  'melee/sword-slash': fxSwordSlash,
  'melee/heavy-cleave': fxHeavyCleave,
  'melee/spin-slash': fxSpinSlash,
  'melee/claw-swipe': fxClawSwipe,
  'melee/uppercut': fxUppercut,
  'melee/spear-sweep': fxSpearSweep,
  'melee/dagger-flurry': fxDaggerFlurry,
  'melee/double-slash': fxDoubleSlash,
  'melee/thrust': fxThrust,
  'melee/scythe-reap': fxScytheReap,
  // Moves
  'moves/ground-pound': fxGroundPound,
  'moves/earth-stomp': fxEarthStomp,
  'moves/fireball-throw': fxFireballThrow,
  'moves/arrow-shot': fxArrowShot,
  'moves/dash-strike': fxDashStrike,
  'moves/holy-smite': fxHolySmite,
  // Impacts (zero stock dummy silhouettes)
  'impacts/hit-spark': fxHitSpark,
  'impacts/crit-hit': fxCritHit,
  'impacts/blunt-hit': fxBluntHit,
  'impacts/shield-block': fxShieldBlock,
  'impacts/ground-slam': fxGroundSlam,
  'impacts/heavy-landing': fxHeavyLanding,
  'impacts/parry': fxParry,
  // Arcane
  'arcane/arcane-orb': fxArcaneOrb,
  'arcane/spell-charge': fxSpellCharge,
  'arcane/arcane-beam': fxArcaneBeam,
  'arcane/magic-circle-cast': fxMagicCircleCast,
  'arcane/star-fall': fxStarFall,
  'arcane/blink-out': fxBlinkOut,
  'arcane/blink-in': fxBlinkIn,
  'arcane/portal': fxPortal,
  'arcane/rune-circle': fxRuneCircle,
  // Fire & Explosions
  'fire/fireball': fxFireball,
  'fire/meteor': fxMeteor,
  'fire/fire-ring': fxFireRing,
  'fire/brazier': fxBrazier,
  'fire/candle': fxCandle,
  'fire/spirit-flame': fxSpiritFlame,
  'explosions/big-explosion': fxBigExplosion,
  'explosions/small-explosion': fxSmallExplosion,
  // Ice, Projectiles, Lightning, Sci-Fi
  'ice/frost-nova': fxFrostNova,
  'ice/ice-lance': fxIceLance,
  'ice/ice-crystal': fxIceCrystal,
  'projectiles/arrow': fxArrow,
  'projectiles/energy-disc': fxEnergyDisc,
  'lightning/lightning-strike': fxLightningStrike,
  'lightning/chain-lightning': fxChainLightning,
  'lightning/ball-lightning': fxBallLightning,
  'scifi/emp-blast': fxEmpBlast,
  // Holy
  'holy/sunburst': fxSunburst,
  'holy/smite': fxSmite,
  'holy/heal': fxHeal,
  'holy/heal-aoe': fxHealAoe,
  'holy/holy-pillar': fxHolyPillar,
  'holy/divine-shield': fxDivineShield,
  'holy/halo': fxHalo,
  'holy/feather-burst': fxFeatherBurst,
  // Nature, Shadow, Pickups, Spawn, Status
  'nature/leaf-storm': fxLeafStorm,
  'nature/acid-splash': fxAcidSplash,
  'nature/poison-cloud': fxPoisonCloud,
  'shadow/eclipse': fxEclipse,
  'shadow/dark-explosion': fxDarkExplosion,
  'pickups/collect-burst': fxCollectBurst,
  'spawn/coin-drop': fxCoinDrop,
  'spawn/poof': fxPoof,
  'spawn/spawn-portal': fxSpawnPortal,
  'status/stunned': fxStunned,
  'status/sleep': fxSleep,
  // Water
  'water/fountain': fxFountain,
  'water/bubbles': fxBubbles,
  'water/ripples': fxRipples,
  'water/splash': fxSplash,
} as const satisfies Record<string, PixelFxModule>;

export type PixelFxId = keyof typeof PIXELFX_MODULES;

/** Signature dark-to-bright pixel-art palettes for all 6 hero classes, pickups, and ambient props */
export const CLASS_FX_PALETTES = {
  warriorSteel: ['#14204a', '#214596', '#3385de', '#68ccf7', '#b8ebff', '#eef8ff', '#ffffff'],
  warriorGold: ['#4a200a', '#8c4212', '#cc7a1c', '#f2b82e', '#ffe066', '#fff5b8', '#ffffff'],
  warriorSunforge: ['#28150c', '#6e1e1a', '#b43a0a', '#de9424', '#facf48', '#fdeea3', '#ffffff'],
  mageArcane: ['#1e104d', '#3e1e8a', '#6d35d4', '#59a6ff', '#8be8ff', '#dcf9ff', '#ffffff'],
  mageFire: ['#4a1410', '#8a1e16', '#cf2b1d', '#f55d1d', '#ff922e', '#ffc942', '#fff3a6', '#ffffff'],
  mageIce: ['#121b42', '#1f3678', '#2d63ba', '#42a3e8', '#78ddff', '#c2f6ff', '#f0fdff', '#ffffff'],
  archerWind: ['#123822', '#1d6637', '#2fa34b', '#63d963', '#a6ff7a', '#e0ffb8', '#ffffff'],
  archerGaleGold: ['#16283d', '#246670', '#3ca8a6', '#72ded4', '#b8f7ed', '#f2cf78', '#fff8d6'],
  archerGold: ['#4a280a', '#915212', '#d48d1e', '#f7c836', '#ffe778', '#fff8c4', '#ffffff'],
  silatTiger: ['#4a160c', '#8f2e12', '#d45617', '#f78c24', '#ffc23d', '#ffea8a', '#ffffff'],
  silatWindDust: ['#47311a', '#7d592b', '#b88b44', '#e3bd68', '#f7dfa0', '#fff7d6', '#ffffff'],
  silatTenaga: ['#122e54', '#1d5d96', '#2ea8d9', '#70ebff', '#ffe066', '#fff7bd', '#ffffff'],
  supportHoly: ['#4d2c0d', '#945b19', '#d6972b', '#f7ca48', '#ffe880', '#fff8cc', '#ffffff'],
  supportHeal: ['#0f3b26', '#1b7345', '#34ba68', '#76f29a', '#ffe378', '#fff8c7', '#ffffff'],
  assassinShadow: ['#180a30', '#341463', '#6024ad', '#9345f5', '#c880ff', '#efd4ff', '#ffffff'],
  assassinVenom: ['#122b10', '#1f5916', '#3ca322', '#6ee832', '#b0ff59', '#e5ffb3', '#ffffff'],
  assassinCrimson: ['#26081f', '#590d38', '#991848', '#d92b5a', '#ff5988', '#e38cff', '#ffe6f2'],
  crimsonFire: ['#3d0d12', '#7a161c', '#bd2420', '#ed511f', '#ff8d29', '#ffca42', '#fff3a6', '#ffffff'],
  waterSparkle: ['#0f2d4a', '#1b5380', '#2e84b8', '#5cc2e8', '#9be8ff', '#d9f8ff', '#ffffff'],
  dustNeutral: ['#3b322c', '#63554b', '#8f7e70', '#baaa9b', '#ded2c5', '#f5eee6'],
  goldCoin: ['#4d2c08', '#8f5512', '#d48d1e', '#f7c836', '#ffe778', '#fff8cc', '#ffffff'],
} as const;

/**
 * Strictly empty (all-zero) 24×38 actor mask & pixel buffer matching pixelfx's 2x actor bounds.
 * Because `mask.data` is 100% zeros, NO `pixelfx` module (`blink-out`, `blink-in`, `holy/heal`,
 * `holy/halo`, `divine-shield`, `status/stunned`, `status/sleep`) can ever paint a black/grey
 * stock dummy silhouette onto our HD-2D heroes or monsters.
 */
const EMPTY_ACTOR_2: PixelFxActor = {
  mask: { w: 24, h: 38, data: new Uint8Array(24 * 38) },
  pixels: new Uint32Array(24 * 38),
  x: -12,
  y: -38,
  w: 24,
  h: 38,
  k: 2,
  head: [0, -38],
  chest: [0, -26],
  eyes: [],
};

export interface PixelFxBakeOptions {
  /** Custom dark-to-bright color ramp */
  palette?: readonly string[];
  /** Baking sample FPS (default 14..18 for crisp authentic pixel-art cadence & compact atlases) */
  fps?: number;
  /** Maximum frame count cap (default 22) */
  maxFrames?: number;
  /** Horizontal flip */
  flip?: boolean;
  /** Glow intensity multiplier (default 1.15) */
  light?: number;
  /** Deterministic seed override */
  seed?: number;
  /** Skip initial wind-up seconds before capturing frame 0 (ideal for `moves/*` chains) */
  startTime?: number;
  /** Active clip window duration in seconds (trims idle recovery tail on `moves/*`) */
  clipDuration?: number;
  /** Crop `N` rows from the bottom of each baked frame (e.g. trims 2D stand/basin under 3D Pixel-Splat props) */
  cropBottomPx?: number;
  /** Optional custom `[x, y]` pixel pivot inside the baked frame (overrides `meta.origin` for quad placement without shifting `pixelfx` draw coords) */
  pivotPixelOverride?: readonly [number, number];
  /** Optional soft circular alpha mask radius (in px) centered on the pivot to prevent rectangular edge clipping or floor glow bleed */
  radialMaskRadiusPx?: number;
  /** Additional effect-specific options */
  extra?: Record<string, unknown>;
}

export interface BakedPixelFxSheet {
  readonly key: string;
  readonly id: PixelFxId;
  readonly texture: THREE.CanvasTexture;
  readonly frameW: number;
  readonly frameH: number;
  readonly originX: number;
  readonly originY: number;
  readonly cols: number;
  readonly rows: number;
  readonly frameCount: number;
  readonly duration: number;
  readonly loop: boolean;
  readonly aspect: number;
  /** Normalized pivot offset from center in UV/plane space: (-0.5..+0.5) */
  readonly pivotNormX: number;
  readonly pivotNormY: number;
}

/**
 * Pooled Three.js billboard instance returned by `pixelFxManager.acquireBillboard(...)`.
 * Reuses a shared unit `PlaneGeometry` (pivot-offset via `planeMesh` inside `root` `Group`),
 * a pooled `MeshBasicMaterial` (`transparent: true`, `depthWrite: false`, `fog: false`),
 * and a pooled `CanvasTexture` clone per sheet key for zero per-cast GPU allocations or GC spikes.
 */
export interface PooledPixelFxBillboard {
  /** Root container placed at world position & rotated to face camera */
  readonly root: THREE.Group;
  /** Child quad scaled to exact aspect ratio and aligned to the effect's native pivot */
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly texture: THREE.CanvasTexture;
  readonly sheet: BakedPixelFxSheet;
  setFrame(frameIndex: number): void;
  setOpacity(opacity: number): void;
  setFlipX(flipSign: 1 | -1): void;
  setRollZ(radians: number): void;
  release(): void;
}

const MAX_ATLAS_DIM = 2048;
const MAX_POOLED_BILLBOARDS = 72;
const MAX_POOLED_TEXTURES_PER_SHEET = 14;

/**
 * High-performance reusable `patch-gg/pixelfx` → Three.js bridge (`src/vfx/PixelFxManager.ts`).
 *
 * - Evaluates authentic `pixelfx` modules (`createFrame`, `clearFrame`, `createFx`, `composite`)
 *   with palette recoloring, `moves/*` wind-up trimming, and prop-overlay bottom cropping.
 * - Pre-bakes lazy on-demand sprite-sheet atlases onto crisp `THREE.CanvasTexture`s
 *   (`NearestFilter`, `SRGBColorSpace`, `generateMipmaps = false`) so intense 60 FPS Android combat
 *   never runs per-frame CPU pixel simulation.
 * - Pools billboard `THREE.Group`/`THREE.Mesh`/`THREE.MeshBasicMaterial` (`transparent: true`,
 *   `depthWrite: false`, `fog: false`) and per-sheet `THREE.CanvasTexture` clones for zero GC churn.
 */
export class PixelFxManager {
  private readonly cache = new Map<string, BakedPixelFxSheet>();
  private readonly unitQuadGeo = new THREE.PlaneGeometry(1, 1);
  private readonly freeBillboards: Array<{
    root: THREE.Group;
    mesh: THREE.Mesh;
    material: THREE.MeshBasicMaterial;
  }> = [];
  private readonly freeTextures = new Map<string, THREE.CanvasTexture[]>();

  public get cachedCount(): number {
    return this.cache.size;
  }

  public get pooledBillboardCount(): number {
    return this.freeBillboards.length;
  }

  /**
   * Returns a cached baked sprite-sheet atlas for `id` + `variant` (baking once on first access).
   */
  public getSheet(
    id: PixelFxId,
    variant = 'default',
    opts: PixelFxBakeOptions = {},
  ): BakedPixelFxSheet {
    const cacheKey = `${id}|${variant}`;
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const sheet = this.bakeEffect(id, cacheKey, opts);
    this.cache.set(cacheKey, sheet);
    return sheet;
  }

  /**
   * Pre-warms high-frequency combat hit, death, pickup, and town ambient sheets so the first
   * hit, loot drop, and town vista render with zero frame hitch on mobile browsers.
   */
  public prewarmCore(): void {
    this.getSheet('impacts/blunt-hit', 'default', { fps: 16, maxFrames: 12 });
    this.getSheet('impacts/hit-spark', 'default', { fps: 16, maxFrames: 10 });
    this.getSheet('impacts/crit-hit', 'default', { fps: 16, maxFrames: 14 });
    this.getSheet('spawn/poof', 'dust', {
      palette: CLASS_FX_PALETTES.dustNeutral,
      fps: 14,
      maxFrames: 12,
    });
    this.getSheet('pickups/collect-burst', 'loot-pickup', {
      palette: CLASS_FX_PALETTES.goldCoin,
      fps: 16,
      maxFrames: 12,
    });
    this.getSheet('spawn/coin-drop', 'loot-coin', {
      palette: CLASS_FX_PALETTES.goldCoin,
      fps: 16,
      maxFrames: 14,
    });
    this.getSheet('fire/brazier', 'brazier-fire', {
      palette: CLASS_FX_PALETTES.crimsonFire,
      fps: 14,
      maxFrames: 18,
      cropBottomPx: 25,
    });
    this.getSheet('water/ripples', 'fountain', {
      palette: CLASS_FX_PALETTES.waterSparkle,
      fps: 12,
      maxFrames: 16,
    });
    this.getSheet('water/fountain', 'town-fountain-jet', {
      palette: CLASS_FX_PALETTES.waterSparkle,
      fps: 12,
      maxFrames: 18,
      cropBottomPx: 26,
    });
  }

  /**
   * Acquires a pooled `THREE.CanvasTexture` clone (sharing the underlying baked canvas bitmap)
   * with independent UV `repeat`/`offset`. Release via `releaseSheetTexture` or `billboard.release()`.
   */
  public acquireSheetTexture(sheet: BakedPixelFxSheet): THREE.CanvasTexture {
    const bucket = this.freeTextures.get(sheet.key);
    const reused = bucket?.pop();
    if (reused) {
      reused.repeat.set(1 / sheet.cols, 1 / sheet.rows);
      this.setTextureFrame(reused, sheet, 0);
      return reused;
    }
    return this.cloneSheetTexture(sheet);
  }

  public releaseSheetTexture(sheet: BakedPixelFxSheet, tex: THREE.CanvasTexture): void {
    let bucket = this.freeTextures.get(sheet.key);
    if (!bucket) {
      bucket = [];
      this.freeTextures.set(sheet.key, bucket);
    }
    if (bucket.length < MAX_POOLED_TEXTURES_PER_SHEET) {
      bucket.push(tex);
    } else {
      tex.dispose();
    }
  }

  /**
   * Acquires a pooled billboard ready to be added to any Three.js `Group` / `Scene`.
   * Material is strictly configured with `transparent: true`, `depthWrite: false`, `fog: false`,
   * `NearestFilter`, `SRGBColorSpace` for crisp HD-2D combat visibility at 60 FPS.
   */
  public acquireBillboard(
    id: PixelFxId,
    opts: {
      variant?: string;
      worldHeight: number;
      worldWidthOverride?: number;
      usePivot?: boolean;
      additive?: boolean;
      renderOrder?: number;
      bakeOpts?: PixelFxBakeOptions;
    },
  ): PooledPixelFxBillboard {
    const sheet = this.getSheet(id, opts.variant ?? 'default', opts.bakeOpts ?? {});
    const texture = this.acquireSheetTexture(sheet);

    const pooled = this.freeBillboards.pop();
    let root: THREE.Group;
    let mesh: THREE.Mesh;
    let material: THREE.MeshBasicMaterial;

    if (pooled) {
      root = pooled.root;
      mesh = pooled.mesh;
      material = pooled.material;
      material.map = texture;
      material.opacity = 1.0;
      material.blending = opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      material.needsUpdate = true;
      root.visible = true;
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.set(1, 1, 1);
      mesh.rotation.set(0, 0, 0);
    } else {
      material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 1.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
        blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      mesh = new THREE.Mesh(this.unitQuadGeo, material);
      root = new THREE.Group();
      root.add(mesh);
    }

    const width = opts.worldWidthOverride ?? opts.worldHeight * sheet.aspect;
    const height = opts.worldHeight;
    mesh.scale.set(width, height, 1);
    if (opts.usePivot === false) {
      mesh.position.set(0, 0, 0);
    } else {
      const shiftX = (0.5 - sheet.pivotNormX) * width;
      const shiftY = (sheet.pivotNormY - 0.5) * height;
      mesh.position.set(shiftX, shiftY, 0);
    }
    mesh.renderOrder = opts.renderOrder ?? 14;

    let released = false;
    const handle: PooledPixelFxBillboard = {
      root,
      mesh,
      material,
      texture,
      sheet,
      setFrame: (frameIndex: number) => {
        if (!released) this.setTextureFrame(texture, sheet, frameIndex);
      },
      setOpacity: (opacity: number) => {
        if (!released) material.opacity = opacity;
      },
      setFlipX: (flipSign: 1 | -1) => {
        if (!released) root.scale.x = flipSign;
      },
      setRollZ: (radians: number) => {
        if (!released) mesh.rotation.z = radians;
      },
      release: () => {
        if (released) return;
        released = true;
        root.parent?.remove(root);
        root.visible = false;
        mesh.rotation.set(0, 0, 0);
        material.map = null;
        this.releaseSheetTexture(sheet, texture);
        if (this.freeBillboards.length < MAX_POOLED_BILLBOARDS) {
          this.freeBillboards.push({ root, mesh, material });
        } else {
          material.dispose();
        }
      },
    };
    return handle;
  }

  /**
   * Clones a cached sheet's texture (sharing the same underlying HTMLCanvasElement / GPU bitmap)
   * with independent UV offset/repeat so multiple instances can play at different timestamps.
   */
  public cloneSheetTexture(sheet: BakedPixelFxSheet): THREE.CanvasTexture {
    const tex = sheet.texture.clone();
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / sheet.cols, 1 / sheet.rows);
    this.setTextureFrame(tex, sheet, 0);
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Sets UV offset on a cloned sheet texture for zero-based `frameIndex`.
   */
  public setTextureFrame(
    tex: THREE.Texture,
    sheet: BakedPixelFxSheet,
    frameIndex: number,
  ): void {
    const clamped =
      sheet.loop
        ? ((frameIndex % sheet.frameCount) + sheet.frameCount) % sheet.frameCount
        : Math.max(0, Math.min(sheet.frameCount - 1, frameIndex));
    const col = clamped % sheet.cols;
    const row = Math.floor(clamped / sheet.cols);
    // WebGL flipY = true: row 0 (top of canvas) sits at v = 1 - 1/rows
    tex.offset.set(col / sheet.cols, 1 - (row + 1) / sheet.rows);
  }

  /**
   * Builds a `THREE.PlaneGeometry` sized to `worldHeight` (preserving exact pixel aspect ratio)
   * with its local origin aligned to the effect's native `pixelfx` `(originX, originY)` pivot.
   */
  public createPivotedPlaneGeometry(
    sheet: BakedPixelFxSheet,
    worldHeight: number,
    worldWidthOverride?: number,
  ): THREE.PlaneGeometry {
    const width = worldWidthOverride ?? worldHeight * sheet.aspect;
    const geo = new THREE.PlaneGeometry(width, worldHeight);
    const shiftX = (0.5 - sheet.pivotNormX) * width;
    const shiftY = (sheet.pivotNormY - 0.5) * worldHeight;
    geo.translate(shiftX, shiftY, 0);
    return geo;
  }

  private bakeEffect(
    id: PixelFxId,
    cacheKey: string,
    opts: PixelFxBakeOptions,
  ): BakedPixelFxSheet {
    const mod = PIXELFX_MODULES[id];
    const meta = mod.meta ?? {};
    const [rawW, rawH] = meta.size ?? [128, 128];
    const [frameOrigX, rawFrameOrigY] = meta.origin ?? [Math.round(rawW / 2), Math.round(rawH / 2)];
    const cropBottom = Math.max(0, Math.min(rawH - 16, Math.round(opts.cropBottomPx ?? 0)));
    const outH = rawH - cropBottom;
    const origX = opts.pivotPixelOverride ? opts.pivotPixelOverride[0] : frameOrigX;
    const origY = Math.min(outH, opts.pivotPixelOverride ? opts.pivotPixelOverride[1] : rawFrameOrigY);

    const nativeDuration = Math.max(0.25, meta.duration ?? 1.0);
    const startTime = Math.max(0, opts.startTime ?? 0);
    const duration = Math.max(0.25, opts.clipDuration ?? Math.max(0.25, nativeDuration - startTime));
    const loop = Boolean(meta.loop) && opts.clipDuration === undefined && startTime === 0;

    const targetFps = opts.fps ?? (duration > 2.4 ? 12 : 16);
    const maxFramesCap = opts.maxFrames ?? 22;
    let frameCount = Math.max(4, Math.min(maxFramesCap, Math.round(duration * targetFps)));

    // Ensure the packed atlas fits comfortably inside 2048x2048 for universal WebGL mobile compatibility
    const maxCols = Math.max(1, Math.floor(MAX_ATLAS_DIM / rawW));
    const maxRows = Math.max(1, Math.floor(MAX_ATLAS_DIM / outH));
    frameCount = Math.min(frameCount, Math.max(1, maxCols * maxRows));

    const cols = Math.min(frameCount, maxCols);
    const rows = Math.ceil(frameCount / cols);

    const canvas = document.createElement('canvas');
    canvas.width = cols * rawW;
    canvas.height = rows * outH;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      const frame = createFrame(rawW, rawH, -frameOrigX, -rawFrameOrigY);
      const imgData = ctx.createImageData(rawW, rawH);

      const fxOpts: Record<string, unknown> = {
        x: 0,
        y: 0,
        flip: opts.flip ?? false,
        light: opts.light ?? 1.15,
        ...(opts.palette ? { palette: [...opts.palette] } : {}),
        ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
        ...(meta.actor ? { actor: EMPTY_ACTOR_2 } : {}),
        ...(opts.extra ?? {}),
      };

      const fx = createFx(mod, fxOpts);
      const dtStep = loop ? duration / frameCount : duration / Math.max(1, frameCount - 1);

      // Advance past wind-up delay if requested (ideal for `moves/*` chains so VFX starts on frame 0)
      if (startTime > 0) {
        const preSteps = Math.max(1, Math.ceil(startTime / 0.04));
        const preDt = startTime / preSteps;
        for (let s = 0; s < preSteps; s++) {
          fx.update(preDt);
        }
      } else if (loop && mod.create) {
        // Warm up loops by 1 full cycle if simulated so particle emitters start already populated
        const warmupSteps = 8;
        for (let w = 0; w < warmupSteps; w++) {
          fx.update(duration / warmupSteps);
        }
      }

      for (let i = 0; i < frameCount; i++) {
        if (i > 0) {
          fx.update(dtStep);
        } else if (!loop && startTime === 0 && mod.create) {
          fx.update(0.016);
        }
        clearFrame(frame);
        fx.draw(frame);
        composite(frame, imgData.data, null, opts.light ?? 1.15);

        if (opts.radialMaskRadiusPx && opts.radialMaskRadiusPx > 2) {
          const rOuter = opts.radialMaskRadiusPx;
          const rInner = rOuter * 0.62;
          const invSpan = 1 / Math.max(1, rOuter - rInner);
          const buf = imgData.data;
          for (let py = 0; py < outH; py++) {
            const dy = py - origY;
            for (let px = 0; px < rawW; px++) {
              const dx = px - origX;
              const dist = Math.hypot(dx, dy);
              if (dist >= rOuter) {
                buf[(py * rawW + px) * 4 + 3] = 0;
              } else if (dist > rInner) {
                const u = 1 - (dist - rInner) * invSpan;
                const smoothFade = u * u * (3 - 2 * u);
                const aIdx = (py * rawW + px) * 4 + 3;
                buf[aIdx] = Math.round(buf[aIdx] * smoothFade);
              }
            }
          }
        }

        const col = i % cols;
        const row = Math.floor(i / cols);
        // Dirty rect copies only the top `outH` rows when `cropBottomPx > 0`
        ctx.putImageData(imgData, col * rawW, row * outH, 0, 0, rawW, outH);
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1 / cols, 1 / rows);
    texture.offset.set(0, 1 - 1 / rows);
    texture.needsUpdate = true;

    return {
      key: cacheKey,
      id,
      texture,
      frameW: rawW,
      frameH: outH,
      originX: origX,
      originY: origY,
      cols,
      rows,
      frameCount,
      duration,
      loop,
      aspect: rawW / outH,
      pivotNormX: origX / rawW,
      pivotNormY: origY / outH,
    };
  }

  public dispose(): void {
    for (const item of this.freeBillboards) {
      item.material.dispose();
    }
    this.freeBillboards.length = 0;

    for (const bucket of this.freeTextures.values()) {
      for (const tex of bucket) tex.dispose();
    }
    this.freeTextures.clear();

    for (const sheet of this.cache.values()) {
      sheet.texture.dispose();
    }
    this.cache.clear();
    this.unitQuadGeo.dispose();
  }
}

/** Shared singleton PixelFX cache & billboard pool accessible by CombatSystem, StatusController, LootSystem, and WorldManager */
export const pixelFxManager = new PixelFxManager();
