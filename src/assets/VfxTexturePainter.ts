import * as THREE from 'three';
import { OUTLINES, PALETTE } from './Palette';
import { createPixelCanvas, PixelPainter } from './PixelCanvas';

export interface VfxAssets {
  /** Multi-frame (4 cols) 48x48 pixel-art crescent slash sheets */
  warriorSlashSheet: THREE.CanvasTexture;
  mageSlashSheet: THREE.CanvasTexture;
  bossSlashSheet: THREE.CanvasTexture;
  silatSlashSheet: THREE.CanvasTexture;
  supportSlashSheet: THREE.CanvasTexture;
  assassinSlashSheet: THREE.CanvasTexture;

  /** Rotating 64x64 ground-projected pixel-art magic circles & active selection ring */
  arcaneCircle: THREE.CanvasTexture;
  breakSeal: THREE.CanvasTexture;
  finishSeal: THREE.CanvasTexture;
  selectionRing: THREE.CanvasTexture;

  /** Crisp pixel particle & effect sprites */
  sparkSprite: THREE.CanvasTexture;
  dustPuffSprite: THREE.CanvasTexture;
  finishPillarTex: THREE.CanvasTexture;
  iceShellSprite: THREE.CanvasTexture;

  /** 24x24 custom pixel-art floating status effect icons */
  statusIcons: {
    freeze: THREE.CanvasTexture;
    poison: THREE.CanvasTexture;
    stun: THREE.CanvasTexture;
    sleep: THREE.CanvasTexture; // 4-frame animated ZZZ sheet!
  };

  /** 24x24 crisp pixel-art 2.5D world loot drop sprites & ground glow */
  lootSprites: {
    gold: THREE.CanvasTexture;
    hpPotion: THREE.CanvasTexture;
    mpPotion: THREE.CanvasTexture;
    bagCommon: THREE.CanvasTexture;
    bagRare: THREE.CanvasTexture;
    aura: THREE.CanvasTexture;
  };
}

function toCrispVfxTexture(canvas: OffscreenCanvas | HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Multi-frame (4 cols x 48x48) glowing pixel-art crescent slash arc sheet
 */
function createSlashSheet(outerCol: string, midCol: string, coreCol: string): THREE.CanvasTexture {
  const fw = 48;
  const fh = 48;
  const cols = 4;
  const { canvas, ctx } = createPixelCanvas(fw * cols, fh);
  const p = new PixelPainter(ctx, fw * cols, fh);

  const sweepDefs = [
    { start: -Math.PI * 0.55, end: -Math.PI * 0.05, inner: 13, outer: 21 },
    { start: -Math.PI * 0.48, end: Math.PI * 0.36, inner: 10, outer: 22 },
    { start: -Math.PI * 0.18, end: Math.PI * 0.52, inner: 13, outer: 22 },
    { start: Math.PI * 0.15, end: Math.PI * 0.56, inner: 16, outer: 21 },
  ];

  for (let col = 0; col < cols; col++) {
    p.setCell(col, 0, fw, fh);
    const s = sweepDefs[col];
    p.drawSlashSmearArc(24, 24, s.inner, s.outer, s.start, s.end, outerCol, midCol, coreCol);
    // Crisp trailing pixel sparks along crescent tips
    const tipAng = s.end;
    const tx = 24 + Math.round(Math.cos(tipAng) * (s.outer - 1));
    const ty = 24 + Math.round(Math.sin(tipAng) * (s.outer - 1));
    p.rect(tx - 1, ty - 1, 2, 2, coreCol);
    p.px(tx + 2, ty - 2, midCol);
    p.px(tx - 2, ty + 2, outerCol);
  }

  p.flush();
  const tex = toCrispVfxTexture(canvas);
  tex.repeat.set(1 / cols, 1);
  return tex;
}

/**
 * 64x64 ground-projected ornate pixel-art magic circle (ring + geometric runes + star)
 */
function createMagicCircle64(
  primaryHex: string,
  secondaryHex: string,
  coreHex: string,
  pointsCount: number,
): THREE.CanvasTexture {
  const size = 64;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const cx = 32;
  const cy = 32;

  const drawRing = (r: number, col: string, thickness = 1) => {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      const x = Math.round(cx + Math.cos(rad) * r);
      const y = Math.round(cy + Math.sin(rad) * r);
      if (thickness <= 1) p.px(x, y, col);
      else p.rect(x - 1, y - 1, thickness, thickness, col);
    }
  };

  drawRing(29, primaryHex, 2);
  drawRing(24, secondaryHex, 1);
  drawRing(14, primaryHex, 1);

  // Geometric inscribed star polygon
  const verts: Array<[number, number]> = [];
  for (let i = 0; i < pointsCount; i++) {
    const a = (i * Math.PI * 2) / pointsCount - Math.PI / 2;
    verts.push([Math.round(cx + Math.cos(a) * 24), Math.round(cy + Math.sin(a) * 24)]);
  }
  const step = pointsCount >= 6 ? 2 : 1;
  for (let i = 0; i < pointsCount; i++) {
    const [x0, y0] = verts[i];
    const [x1, y1] = verts[(i + step) % pointsCount];
    p.line(x0, y0, x1, y1, secondaryHex, 1);
    p.rect(x0 - 1, y0 - 1, 3, 3, coreHex);
  }

  // Pixel rune glyphs between outer and inner ring
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12 + 0.15;
    const rx = Math.round(cx + Math.cos(a) * 26.5);
    const ry = Math.round(cy + Math.sin(a) * 26.5);
    p.rect(rx, ry, 2, 2, coreHex);
  }

  // Central sigil cross
  p.line(cx - 6, cy, cx + 6, cy, coreHex, 1);
  p.line(cx, cy - 6, cx, cy + 6, coreHex, 1);
  p.rect(cx - 1, cy - 1, 3, 3, '#ffffff');

  p.flush();
  return toCrispVfxTexture(canvas);
}

/** 16x16 crisp pixel star spark sprite */
function createSparkSprite16(): THREE.CanvasTexture {
  const size = 16;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.rect(7, 2, 2, 12, '#ffe680');
  p.rect(2, 7, 12, 2, '#ffe680');
  p.rect(5, 5, 6, 6, '#fff8d4');
  p.rect(6, 6, 4, 4, '#ffffff');
  p.flush();
  return toCrispVfxTexture(canvas);
}

/** 16x16 crisp pixel dust puff cloud for dashes & footsteps */
function createDustPuff16(): THREE.CanvasTexture {
  const size = 16;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.shadedEllipse(8, 9, 5, 4, PALETTE.ivory);
  p.shadedEllipse(5, 8, 3, 3, PALETTE.ivory);
  p.shadedEllipse(11, 8, 3, 3, PALETTE.ivory);
  p.outlineCell(OUTLINES.stone);
  p.flush();
  return toCrispVfxTexture(canvas);
}

/** 32x64 striped pixel radiant light beam for FINISH! execution */
function createFinishPillarTex(): THREE.CanvasTexture {
  const w = 32;
  const h = 64;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const p = new PixelPainter(ctx, w, h);
  p.setClipPadding(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const distFromCenter = Math.abs(x - 15.5) / 15.5;
      if (distFromCenter > 0.92) continue;
      const stripe = (x % 4 === 0 && (y >> 2) % 2 === 0);
      if (distFromCenter < 0.34) {
        p.px(x, y, '#ffffff', 235);
      } else if (distFromCenter < 0.65) {
        p.px(x, y, stripe ? '#ffffff' : '#ffe66d', 185);
      } else {
        p.px(x, y, '#7beeff', 110);
      }
    }
  }
  p.flush();
  return toCrispVfxTexture(canvas);
}

/** 48x48 faceted translucent pixel ice crystal shell encapsulating frozen enemies */
function createIceShell48(): THREE.CanvasTexture {
  const size = 48;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.poly(
    [
      [24, 3],
      [39, 14],
      [42, 34],
      [33, 45],
      [15, 45],
      [6, 34],
      [9, 14],
    ],
    '#4ce2ff',
    115,
  );
  // Bright crystalline facet lines & specular edges
  p.line(24, 3, 39, 14, '#e6feff', 2, 220);
  p.line(39, 14, 42, 34, '#8cf5ff', 2, 200);
  p.line(24, 3, 9, 14, '#b8fbff', 2, 210);
  p.line(24, 3, 21, 25, '#ffffff', 1, 195);
  p.line(21, 25, 39, 14, '#b8fbff', 1, 175);
  p.line(21, 25, 33, 45, '#269be0', 1, 170);
  p.line(21, 25, 9, 34, '#269be0', 1, 170);
  p.rect(28, 12, 3, 5, '#ffffff', 210);
  p.flush();
  return toCrispVfxTexture(canvas);
}

/* ============================================================================
 * 24x24px CUSTOM PIXEL-ART FLOATING STATUS EFFECT ICONS
 * ==========================================================================*/

function createFreezeIcon24(): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);

  // Faceted crystalline ice diamond + snowflake arms
  p.shadedPoly([[12, 2], [20, 12], [12, 22], [4, 12]], PALETTE.iceCrystal);
  p.line(12, 3, 12, 21, '#ffffff', 2);
  p.line(4, 12, 20, 12, '#b8fbff', 2);
  p.line(7, 7, 17, 17, '#8cf5ff', 1);
  p.line(17, 7, 7, 17, '#8cf5ff', 1);
  p.rect(11, 11, 2, 2, '#ffffff');
  p.outlineCell(OUTLINES.indigo);
  p.flush();
  return toCrispVfxTexture(canvas);
}

function createPoisonIcon24(): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);

  const toxicRamp = {
    deep: '#2f144d',
    mid: '#64249c',
    base: '#9f3be0',
    light: '#d87aff',
    spec: '#fae0ff',
  };
  // Main bubbling violet poison droplet
  p.shadedPoly([[12, 3], [18, 13], [17, 19], [12, 21], [7, 19], [6, 13]], toxicRamp);
  // Toxic highlight & skull-like venom eyes
  p.rect(9, 10, 2, 3, '#fae0ff');
  p.rect(9, 15, 2, 2, '#240c38');
  p.rect(13, 15, 2, 2, '#240c38');
  // Floating satellite purple bubbles
  p.shadedEllipse(19, 7, 2, 2, toxicRamp);
  p.px(19, 6, '#fae0ff');
  p.shadedEllipse(5, 9, 2, 2, toxicRamp);
  p.px(5, 8, '#fae0ff');

  p.outlineCell(OUTLINES.plum);
  p.flush();
  return toCrispVfxTexture(canvas);
}

function createStunIcon24(): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.drawDizzyStars(12, 12, 7, 0.35, 2);
  p.outlineCell(OUTLINES.espresso);
  p.flush();
  return toCrispVfxTexture(canvas);
}

/** 24x24 x 4 animated ZZZ sleep bubbles sheet */
function createSleepIconSheet24(): THREE.CanvasTexture {
  const fw = 24;
  const fh = 24;
  const cols = 4;
  const { canvas, ctx } = createPixelCanvas(fw * cols, fh);
  const p = new PixelPainter(ctx, fw * cols, fh);

  const drawZ = (x: number, y: number, sz: number, col: string) => {
    p.rect(x, y, sz, 1, col);
    p.line(x + sz - 1, y, x, y + sz - 1, col, 1);
    p.rect(x, y + sz - 1, sz, 1, col);
  };

  for (let col = 0; col < cols; col++) {
    p.setCell(col, 0, fw, fh);
    const lift = col;
    // Translucent dreamy bubble + ascending Zzz letters
    p.ellipse(12, 13, 8, 7, '#2d295e', 200);
    drawZ(6, 15 - lift, 4, '#a6c8ff');
    drawZ(10, 10 - lift, 5, '#d6ebff');
    if (col >= 1) {
      drawZ(15, 5 - Math.min(2, lift - 1), 6, '#fff8c9');
    }
    p.outlineCell(OUTLINES.indigo);
  }

  p.flush();
  const tex = toCrispVfxTexture(canvas);
  tex.repeat.set(1 / cols, 1);
  return tex;
}

/**
 * Crisp 64x64 glowing double-ring selection indicator for the active controlled party member
 */
function createSelectionRing64(): THREE.CanvasTexture {
  const size = 64;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  const cx = 32;
  const cy = 32;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const dist = Math.hypot(dx, dy);

      // Soft outer halo + crisp bright ring + delicate inner ring
      if (dist >= 23 && dist <= 29) {
        const ringDelta = Math.abs(dist - 26);
        if (ringDelta < 1.35) {
          p.px(x, y, '#ffffff', 240);
        } else if (ringDelta < 2.4) {
          p.px(x, y, '#e6f7ff', 145);
        } else {
          p.px(x, y, '#b8ecff', 65);
        }
      } else if (dist >= 17.5 && dist <= 19.5) {
        p.px(x, y, '#ffffff', 120);
      } else if (dist < 17.5) {
        // Very subtle floor glow inside the ring
        const falloff = Math.max(0, 1 - dist / 17.5);
        p.px(x, y, '#d8f4ff', Math.round(falloff * 38));
      }
    }
  }

  // 4 crisp cardinal diamond pips on the outer ring so slow rotation reads cleanly
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const px = Math.round(cx + Math.cos(a) * 26);
    const py = Math.round(cy + Math.sin(a) * 26);
    p.rect(px - 2, py - 1, 5, 3, '#ffffff', 255);
    p.rect(px - 1, py - 2, 3, 5, '#ffffff', 255);
  }

  p.flush();
  return toCrispVfxTexture(canvas);
}

/* ============================================================================
 * 24x24px CRISP PIXEL-ART WORLD LOOT DROP SPRITES
 * ==========================================================================*/

function createLootGold24(): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  const goldRamp = {
    deep: '#78440a',
    mid: '#c27b14',
    base: '#f2b829',
    light: '#ffe46b',
    spec: '#fffbd4',
  };
  // Clustered gleaming coin stack
  p.shadedEllipse(9, 16, 5, 4, goldRamp);
  p.shadedEllipse(15, 16, 5, 4, goldRamp);
  p.shadedEllipse(12, 12, 5, 4, goldRamp);
  p.rect(10, 9, 2, 2, '#fffbd4');
  p.rect(7, 14, 2, 1, '#fffbd4');
  p.rect(14, 14, 2, 1, '#ffe46b');
  // Sparkle glint
  p.px(18, 6, '#ffffff');
  p.px(18, 5, '#ffe46b');
  p.px(18, 7, '#ffe46b');
  p.px(17, 6, '#ffe46b');
  p.px(19, 6, '#ffe46b');
  p.outlineCell(OUTLINES.espresso);
  p.flush();
  return toCrispVfxTexture(canvas);
}

function createLootPotion24(variant: 'hp' | 'mp'): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  const liquid =
    variant === 'hp'
      ? { deep: '#6e0d1e', mid: '#b81d38', base: '#eb3856', light: '#ff7a92', spec: '#ffd9e2' }
      : { deep: '#0e286e', mid: '#1c54bd', base: '#2e90fa', light: '#7ad4ff', spec: '#dcf7ff' };

  // Cork stopper
  p.rect(10, 4, 4, 3, '#c48f52');
  p.rect(10, 4, 4, 1, '#e6b87a');
  // Glass neck
  p.rect(9, 7, 6, 3, '#b8d8eb');
  p.rect(10, 7, 4, 3, '#e3f4ff');
  // Rounded potion flask belly
  p.shadedEllipse(12, 15, 6, 6, liquid);
  // Glass specular highlight
  p.rect(8, 12, 2, 4, '#ffffff', 220);
  p.px(9, 16, '#ffffff', 180);
  p.outlineCell(OUTLINES.indigo);
  p.flush();
  return toCrispVfxTexture(canvas);
}

function createLootBag24(rare: boolean): THREE.CanvasTexture {
  const size = 24;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  const bodyRamp = rare
    ? { deep: '#35145e', mid: '#6326a8', base: '#8e44e3', light: '#c38bff', spec: '#f0dbff' }
    : { deep: '#4a2b16', mid: '#7d4b24', base: '#a86a38', light: '#cfa06b', spec: '#ebd0a4' };
  const trim = rare ? '#ffe16b' : '#d9a134';
  const clasp = rare ? '#fffbd4' : '#ffe46b';

  // Top gathered pouch ruffle
  p.shadedPoly([[9, 4], [15, 4], [14, 9], [10, 9]], bodyRamp);
  // Tie cord
  p.rect(9, 9, 6, 2, trim);
  p.rect(11, 9, 2, 2, clasp);
  // Rounded loot sack body
  p.shadedEllipse(12, 15, 6, 5, bodyRamp);
  // Decorative trim & buckle
  p.rect(7, 14, 10, 2, trim);
  p.rect(11, 13, 2, 4, clasp);
  if (rare) {
    // Sparkling stars on rare boss loot bag
    p.px(5, 6, '#fffbd4');
    p.px(19, 7, '#ffe16b');
    p.px(18, 6, '#ffffff');
  }
  p.outlineCell(OUTLINES.espresso);
  p.flush();
  return toCrispVfxTexture(canvas);
}

function createLootAura32(): THREE.CanvasTexture {
  const size = 32;
  const { canvas, ctx } = createPixelCanvas(size, size);
  const p = new PixelPainter(ctx, size, size);
  p.setClipPadding(0);
  const cx = 16;
  const cy = 16;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - cx + 0.5, y - cy + 0.5);
      if (dist > 15) continue;
      const frac = 1 - dist / 15;
      const ring = Math.abs(dist - 11.5) < 1.3 ? 190 : 0;
      const alpha = Math.min(255, Math.round(frac * frac * 175 + ring));
      p.px(x, y, dist < 5 ? '#ffffff' : '#ffe89e', alpha);
    }
  }
  p.flush();
  return toCrispVfxTexture(canvas);
}

export function generateVfxAssets(): VfxAssets {
  return {
    warriorSlashSheet: createSlashSheet('#1e88e5', '#78f0ff', '#fffef2'),
    mageSlashSheet: createSlashSheet('#5c2be0', '#ff9447', '#fff9d6'),
    bossSlashSheet: createSlashSheet('#9e1b32', '#ff643d', '#fff0a8'),
    silatSlashSheet: createSlashSheet('#e86a17', '#ffbe3d', '#fff8d1'),
    supportSlashSheet: createSlashSheet('#e0a826', '#ffe985', '#ffffff'),
    assassinSlashSheet: createSlashSheet('#4e239e', '#b46bff', '#f4dcff'),
    arcaneCircle: createMagicCircle64('#38b6ff', '#7ef5ff', '#ffffff', 6),
    breakSeal: createMagicCircle64('#e0941e', '#ffe066', '#fffef2', 8),
    finishSeal: createMagicCircle64('#ffe066', '#78f0ff', '#ffffff', 8),
    selectionRing: createSelectionRing64(),
    sparkSprite: createSparkSprite16(),
    dustPuffSprite: createDustPuff16(),
    finishPillarTex: createFinishPillarTex(),
    iceShellSprite: createIceShell48(),
    statusIcons: {
      freeze: createFreezeIcon24(),
      poison: createPoisonIcon24(),
      stun: createStunIcon24(),
      sleep: createSleepIconSheet24(),
    },
    lootSprites: {
      gold: createLootGold24(),
      hpPotion: createLootPotion24('hp'),
      mpPotion: createLootPotion24('mp'),
      bagCommon: createLootBag24(false),
      bagRare: createLootBag24(true),
      aura: createLootAura32(),
    },
  };
}

