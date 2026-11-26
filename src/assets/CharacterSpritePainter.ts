import {
  ALL_MOTIONS,
  buildGridTexture,
  type CharacterAtlasSet,
  type MotionName,
  type SpriteSheetAsset,
} from './SpriteSheetLoader';
import { OUTLINES, PALETTE, type Ramp4 } from './Palette';
import { createPixelCanvas, PixelPainter } from './PixelCanvas';

/**
 * 8-POV anatomical basis for Row `dir` (0=S, 1=SW, 2=W, 3=NW, 4=N, 5=NE, 6=E, 7=SE).
 * Preserves TRUE anatomical handedness across all 8 views (never swaps sword & shield!).
 */
interface POVBasis {
  dir: number;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  lx: number;
  lz: number;
  isBack: boolean;
  isFront: boolean;
  aimAngle: number;
}

function getPOVBasis(dir: number): POVBasis {
  const ang = dir * (Math.PI / 4);
  const fx = -Math.sin(ang);
  const fz = Math.cos(ang);
  return {
    dir,
    fx,
    fz,
    rx: -fz,
    rz: fx,
    lx: fz,
    lz: -fx,
    isBack: fz < -0.25,
    isFront: fz > 0.25,
    aimAngle: Math.atan2(fz * 0.6, fx),
  };
}

interface DrawLayer {
  z: number;
  draw: () => void;
}

function flushLayers(layers: DrawLayer[]): void {
  layers.sort((a, b) => a.z - b.z);
  for (let i = 0; i < layers.length; i++) layers[i].draw();
}

function buildMotionAtlasSet(
  fw: number,
  fh: number,
  outlineHex: string,
  paintCell: (p: PixelPainter, motion: MotionName, pov: POVBasis, col: number) => void,
): CharacterAtlasSet {
  const cols = 4;
  const rows = 8;
  const result = {} as CharacterAtlasSet;

  for (const motion of ALL_MOTIONS) {
    const sw = fw * cols;
    const sh = fh * rows;
    const { canvas, ctx } = createPixelCanvas(sw, sh);
    const p = new PixelPainter(ctx, sw, sh);

    for (let dir = 0; dir < rows; dir++) {
      const pov = getPOVBasis(dir);
      for (let col = 0; col < cols; col++) {
        p.setCell(col, dir, fw, fh);
        paintCell(p, motion, pov, col);
        p.outlineCell(outlineHex);
      }
    }

    p.flush();
    const asset: SpriteSheetAsset = {
      texture: buildGridTexture(canvas, cols, rows),
      cols,
      rows,
      frameWidth: fw,
      frameHeight: fh,
      source: 'procedural',
    };
    result[motion] = asset;
  }

  return result;
}

/* ============================================================================
 * SHARED 64px / 128px WEAPON & ARMOR CRAFT HELPERS
 * ==========================================================================*/

function drawBroadsword64(
  p: PixelPainter,
  gx: number,
  gy: number,
  tx: number,
  ty: number,
  bladeW = 4.2,
  bladeRamp: Ramp4 = PALETTE.steel,
): void {
  const dx = tx - gx;
  const dy = ty - gy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  // Leather-wrapped grip & gold sapphire pommel
  p.line(gx - ux * 4.5, gy - uy * 4.5, gx, gy, PALETTE.leather.mid, 2);
  p.ellipse(gx - ux * 5.2, gy - uy * 5.2, 1.6, 1.6, PALETTE.gold.light);

  // 4-tone metallic fuller blade
  const steps = Math.ceil(len);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const taper = t > 0.78 ? (1 - t) / 0.22 : 1;
    const halfW = Math.max(0.6, bladeW * 0.5 * taper);
    const bx = gx + ux * i;
    const by = gy + uy * i;
    for (let s = -Math.ceil(halfW); s <= Math.ceil(halfW); s++) {
      if (Math.abs(s) > halfW + 0.15) continue;
      let col = bladeRamp.base;
      if (s < -0.6) col = bladeRamp.deep;
      else if (s < 0) col = bladeRamp.mid;
      else if (s > halfW * 0.45 && t > 0.15) col = bladeRamp.spec ?? bladeRamp.light;
      else if (s > 0) col = bladeRamp.light;
      p.px(bx + px * s, by + py * s, col);
    }
  }

  // Sculpted golden crossguard + glowing sapphire center gem
  p.line(gx - px * 4.5, gy - py * 4.5, gx + px * 4.5, gy + py * 4.5, PALETTE.gold.deep, 3);
  p.line(gx - px * 4.5, gy - py * 4.5, gx + px * 4.5, gy + py * 4.5, PALETTE.gold.light, 1);
  p.rect(gx - 1, gy - 1, 2, 2, '#6beeff');
}

function drawHeraldicShield64(p: PixelPainter, sx: number, sy: number, widthFactor: number): void {
  const hw = Math.max(3, Math.round(5.2 * widthFactor));
  // Outer steel rim
  p.shadedPoly(
    [
      [sx - hw - 1, sy - 6],
      [sx + hw + 1, sy - 6],
      [sx + hw + 1, sy + 2],
      [sx, sy + 9],
      [sx - hw - 1, sy + 2],
    ],
    PALETTE.steel,
  );
  // Inner royal blue heraldry
  p.shadedPoly(
    [
      [sx - hw + 1, sy - 4],
      [sx + hw - 1, sy - 4],
      [sx + hw - 1, sy + 1],
      [sx, sy + 7],
      [sx - hw + 1, sy + 1],
    ],
    PALETTE.royalBlue,
  );
  // Golden cross emblem
  p.rect(sx - 1, sy - 3, 2, 8, PALETTE.gold.light);
  p.rect(sx - Math.max(1, hw - 2), sy - 1, Math.max(3, (hw - 2) * 2 + 1), 2, PALETTE.gold.light);
  p.px(sx, sy - 1, PALETTE.gold.spec!);
}

/* ============================================================================
 * 1. HERO KNIGHT — VAELEN (64x64px per frame -> 256x512 per 4x8 Motion Atlas)
 *    4-tone hue-shifted steel pauldrons, royal-blue cape with gold clasp,
 *    diagonal back sword sheath (visible N/NW/NE!), layered boots, kite shield
 *    on left arm, oversized gleaming broadsword in right hand.
 * ==========================================================================*/
export function createKnightAtlasSet64(): CharacterAtlasSet {
  return buildMotionAtlasSet(64, 64, OUTLINES.indigo, (p, motion, pov, col) => {
    const isIdle = motion === 'idle';
    const isWalk = motion === 'walk';
    const isAtk = motion === 'attack';
    const isHurt = motion === 'hurt';

    const bob = isIdle
      ? [0, 1, 2, 1][col]
      : isWalk
        ? [0, -3, 0, -3][col]
        : isHurt
          ? [1, 3, 5, 5][col]
          : [0, -1, 0, 1][col];

    const leanAmt = isWalk ? 3 : isAtk ? [-3, 4, 5, 2][col] : isHurt ? [-4, -3, 0, 0][col] : 0;
    const cx = 32 + Math.round(pov.fx * leanAmt);
    const cy = 32 + bob + Math.round(pov.fz * leanAmt * 0.35);

    const layers: DrawLayer[] = [];

    // 1. FLOWING ROYAL-BLUE CAPE + DIAGONAL SCABBARD ON BACK (N/NW/NE)
    const capeSway = isWalk ? [4, 7, 6, 8][col] : isAtk ? [2, 9, 10, 5][col] : [0, 1, 3, 1][col];
    const capeBaseX = cx - Math.round(pov.fx * 5);
    const capeTailX = cx - Math.round(pov.fx * (13 + capeSway * 0.85));
    const capeTailY = cy + 19 - Math.round(pov.fz * 2.5) - (isWalk ? 3 : 0);
    const capeHalfW = Math.round(7 + Math.abs(pov.fz) * 4);

    layers.push({
      z: -pov.fz * 1.3,
      draw: () => {
        p.shadedPoly(
          [
            [capeBaseX - capeHalfW + 1, cy - 6],
            [capeBaseX + capeHalfW - 1, cy - 6],
            [capeTailX + capeHalfW + 1, capeTailY],
            [capeTailX + 2, capeTailY + 3 - (col % 2)],
            [capeTailX - capeHalfW - 1, capeTailY - 1],
          ],
          PALETTE.royalBlue,
          true,
        );
        // Gold hem trim & sunlit fold ridges
        p.line(capeTailX - capeHalfW, capeTailY - 1, capeTailX + capeHalfW, capeTailY, PALETTE.gold.base, 1);
        p.line(capeBaseX - 2, cy - 3, capeTailX - 2, capeTailY - 2, PALETTE.royalBlue.light, 1);
        p.line(capeBaseX + 2, cy - 3, capeTailX + 3, capeTailY - 2, PALETTE.royalBlue.deep, 1);
        if (pov.isBack) {
          // Ornate gold mantle clasp + leather diagonal sword scabbard across cape back!
          p.shadedRect(capeBaseX - 6, cy - 6, 12, 3, PALETTE.gold);
          p.line(capeBaseX + 5, cy - 4, capeBaseX - 6, cy + 12, PALETTE.leather.deep, 3);
          p.line(capeBaseX + 5, cy - 4, capeBaseX - 6, cy + 12, PALETTE.gold.light, 1);
        }
      },
    });

    // 2. DISTINCT LEFT & RIGHT ARMORED LEGS + KNEE COPS + CUFFED STEEL GREAVES
    const stepPhase = isWalk ? [-1, 0, 1, 0][col] : isAtk && col >= 1 ? 0.8 : 0;
    const legSpread = 4.2;
    const rLegX = cx + Math.round(pov.rx * legSpread + pov.fx * stepPhase * 6.5);
    const rLegY = cy + 15 + Math.round(pov.fz * stepPhase * 2.5) + (isWalk && col === 1 ? -3 : 0);
    const lLegX = cx + Math.round(pov.lx * legSpread - pov.fx * stepPhase * 6.5);
    const lLegY = cy + 15 - Math.round(pov.fz * stepPhase * 2.5) + (isWalk && col === 3 ? -3 : 0);

    const drawGreave = (lx: number, ly: number, zVal: number) => {
      layers.push({
        z: zVal,
        draw: () => {
          p.shadedRect(lx - 3, ly, 6, 7, PALETTE.darkIron);
          p.shadedRect(lx - 3, ly + 5, 7, 7, PALETTE.steel);
          p.rect(lx - 2, ly + 4, 4, 2, PALETTE.gold.light); // knee cop trim
          p.shadedRect(lx - 3, ly + 10, 8, 3, PALETTE.darkIron); // boot sole
        },
      });
    };
    drawGreave(rLegX, rLegY, pov.rz * 0.6 + pov.fz * stepPhase * 0.35);
    drawGreave(lLegX, lLegY, pov.lz * 0.6 - pov.fz * stepPhase * 0.35);

    // 3. LAYERED BREASTPLATE, PLEATED TABARD, BELT & DOUBLE-TIERED PAULDRONS
    const torsoW = Math.round(13 + Math.abs(pov.fz) * 4);
    layers.push({
      z: 0,
      draw: () => {
        // Pleated blue battle skirt
        p.shadedPoly(
          [
            [cx - Math.floor(torsoW / 2), cy + 7],
            [cx + Math.ceil(torsoW / 2), cy + 7],
            [cx + Math.ceil(torsoW / 2) + 2, cy + 17],
            [cx - Math.floor(torsoW / 2) - 2, cy + 17],
          ],
          PALETTE.royalBlue,
        );
        p.line(cx, cy + 8, cx, cy + 16, PALETTE.gold.light, 1);

        // Sculpted 4-tone steel cuirass
        p.shadedRect(cx - Math.floor(torsoW / 2), cy - 6, torsoW, 13, PALETTE.steel, true);
        p.line(cx - Math.floor(torsoW / 2), cy - 5, cx + Math.floor(torsoW / 2), cy - 5, PALETTE.gold.light, 1);

        // Layered leather & gold war-belt
        p.shadedRect(cx - Math.floor(torsoW / 2) - 1, cy + 6, torsoW + 2, 3, PALETTE.leather);
        if (!pov.isBack) {
          const bx = cx + Math.round(pov.fx * 2.5);
          p.shadedRect(bx - 2, cy + 5, 5, 4, PALETTE.gold);
          p.px(bx, cy + 6, PALETTE.gold.spec!);
          // Diagonal baldric strap
          p.line(cx - 5, cy - 5, cx + 5, cy + 6, PALETTE.leather.deep, 2);
          p.line(cx - 5, cy - 5, cx + 5, cy + 6, PALETTE.leather.light, 1);
        }

        // Layered sculpted pauldrons on both shoulders
        const rpx = cx + Math.round(pov.rx * 7.5);
        const lpx = cx + Math.round(pov.lx * 7.5);
        p.shadedEllipse(rpx, cy - 3, 5, 4, PALETTE.steel);
        p.rect(rpx - 3, cy - 2, 6, 1, PALETTE.gold.light);
        p.shadedEllipse(lpx, cy - 3, 5, 4, PALETTE.steel);
        p.rect(lpx - 3, cy - 2, 6, 1, PALETTE.gold.light);
      },
    });

    // 4. LEFT ARM + HERALDIC KITE SHIELD (Always anatomical left!)
    const shieldX = cx + Math.round(pov.lx * 9 + pov.fx * (isAtk ? -1.5 : 2));
    const shieldY = cy + 3 + Math.round(pov.fz * 2);
    const shieldWidth = 0.65 + Math.abs(pov.lz) * 0.38;
    layers.push({
      z: pov.lz * 1.2 + 0.15,
      draw: () => drawHeraldicShield64(p, shieldX, shieldY, shieldWidth),
    });

    // 5. EXPRESSIVE 64px JRPG HEAD & LAYERED SPIKY INDIGO HAIR
    const headX = cx + Math.round(pov.fx * 1.5);
    const headY = cy - 15 + (isHurt && col >= 2 ? 3 : 0);
    const hairSway = isIdle ? [0, 0, 1, 0][col] : isWalk ? (col % 2 === 0 ? 1 : -1) : 0;

    layers.push({
      z: 0.48,
      draw: () => {
        p.shadedRect(headX - 4, headY + 7, 8, 3, PALETTE.gold); // armored gorget

        if (pov.isBack) {
          p.shadedEllipse(headX, headY, 8, 7, PALETTE.darkHair, true);
          p.shadedPoly([[headX - 8, headY - 3], [headX - 13 + hairSway, headY - 8], [headX - 3, headY - 7]], PALETTE.darkHair);
          p.shadedPoly([[headX + 8, headY - 3], [headX + 13 + hairSway, headY - 8], [headX + 3, headY - 7]], PALETTE.darkHair);
          p.shadedPoly([[headX - 4, headY - 7], [headX + hairSway, headY - 14], [headX + 5, headY - 7]], PALETTE.darkHair);
          p.shadedRect(headX - 6, headY + 3, 12, 5, PALETTE.darkHair);
          p.line(headX - 4, headY - 5, headX + 4, headY - 5, PALETTE.darkHair.light, 1);
          p.rect(headX - 1, headY - 6, 3, 1, PALETTE.darkHair.spec!);
        } else {
          p.shadedEllipse(headX, headY + 1, 7, 7, PALETTE.skin);
          const eyeCenterX = headX + Math.round(pov.fx * 3.5);
          const eyeSpread = Math.abs(pov.fx) > 0.85 ? 0 : 3;
          const drawEye = (ex: number, ey: number) => {
            if (isHurt && col < 2) {
              p.line(ex - 1, ey, ex + 1, ey + 1, OUTLINES.indigo, 1);
              p.line(ex - 1, ey + 2, ex + 1, ey + 1, OUTLINES.indigo, 1);
            } else if (isHurt && col >= 2) {
              p.rect(ex, ey + 1, 2, 2, '#3d4c73');
              p.px(ex, ey + 1, '#fffdf2');
            } else {
              p.rect(ex, ey, 2, 4, '#1b2d69');
              p.px(ex, ey, '#ffffff');
              p.px(ex + 1, ey + 2, '#6beeff');
              p.px(ex, ey - 1, PALETTE.darkHair.deep); // determined brow
            }
          };
          if (eyeSpread === 0) drawEye(eyeCenterX, headY);
          else {
            drawEye(eyeCenterX - eyeSpread, headY);
            drawEye(eyeCenterX + eyeSpread - 1, headY);
          }

          // Layered spiky hair crown + sunlit highlight ribbon
          p.shadedEllipse(headX - Math.round(pov.fx), headY - 4, 8, 5, PALETTE.darkHair);
          const backSign = -Math.sign(pov.fx || 1);
          p.shadedPoly([[headX + backSign * 4, headY - 7], [headX + backSign * 13 + hairSway, headY - 9], [headX + backSign * 5, headY]], PALETTE.darkHair);
          p.shadedPoly([[headX - 3, headY - 8], [headX - 6 + hairSway, headY - 14], [headX + 3, headY - 8]], PALETTE.darkHair);
          p.shadedPoly([[headX + 1, headY - 8], [headX + 6 + hairSway, headY - 14], [headX + 7, headY - 6]], PALETTE.darkHair);
          p.shadedPoly([[headX + Math.round(pov.fx * 4), headY - 5], [headX + Math.round(pov.fx * 9), headY - 3], [headX + Math.round(pov.fx * 5), headY + 1]], PALETTE.darkHair);
          p.rect(headX - 7, headY - 2, 2, 6, PALETTE.darkHair.deep);
          p.rect(headX + 6, headY - 2, 2, 6, PALETTE.darkHair.deep);
          p.line(headX - 4, headY - 6, headX + 4, headY - 6, PALETTE.darkHair.light, 1);
          p.rect(headX, headY - 7, 3, 1, PALETTE.darkHair.spec!);
        }
      },
    });

    // 6. RIGHT ARM + OVERSIZED BROADSWORD + 8-POV RADIANT PIXEL SMEAR ARC
    const handX = cx + Math.round(pov.rx * 9 + pov.fx * (isWalk ? [3, 0, -3, 0][col] : 1.5));
    const handY = cy + 3 + Math.round(pov.fz * 1.5);
    const swordZ = isAtk && col >= 1 ? (pov.isBack ? -0.45 : 1.9) : pov.rz * 1.3 + 0.25;

    layers.push({
      z: swordZ,
      draw: () => {
        if (isAtk) {
          const aim = pov.aimAngle;
          const ax = Math.cos(aim);
          const ay = Math.sin(aim);
          if (col === 0) {
            const gx = cx + Math.round(pov.rx * 6 - ax * 4);
            const gy = cy - 6 - Math.round(ay * 3);
            drawBroadsword64(p, gx, gy, gx - Math.round(ax * 16) + Math.round(pov.rx * 6), gy - 15, 4);
            p.rect(gx - Math.round(ax * 16) + Math.round(pov.rx * 6) - 1, gy - 16, 3, 3, '#b8faff');
          } else if (col === 1) {
            p.drawSlashSmearArc(
              cx + Math.round(ax * 3),
              cy + Math.round(ay * 3),
              13,
              28,
              aim - Math.PI * 0.5,
              aim + Math.PI * 0.44,
              '#259be8',
              '#7ef2ff',
              '#fffef2',
            );
            const gx = cx + Math.round(ax * 7 + pov.rx * 2.5);
            const gy = cy + Math.round(ay * 5);
            drawBroadsword64(p, gx, gy, gx + Math.round(ax * 22), gy + Math.round(ay * 19), 5);
          } else if (col === 2) {
            p.drawSlashSmearArc(
              cx + Math.round(ax * 4),
              cy + Math.round(ay * 4),
              15,
              28,
              aim - Math.PI * 0.24,
              aim + Math.PI * 0.52,
              '#1c78cf',
              '#91f5ff',
              '#fffef2',
            );
            const gx = cx + Math.round(ax * 8 - pov.rx * 3);
            const gy = cy + 3 + Math.round(ay * 6);
            drawBroadsword64(p, gx, gy, gx + Math.round(ax * 19 - pov.rx * 6), gy + Math.round(ay * 16), 4);
            p.rect(cx + Math.round(ax * 24), cy + Math.round(ay * 20), 2, 2, '#ffffff');
          } else {
            const gx = cx + Math.round(pov.rx * 5 + ax * 4);
            const gy = cy + 4 + Math.round(ay * 4);
            drawBroadsword64(p, gx, gy, gx + Math.round(ax * 16), gy + Math.round(ay * 13), 4);
          }
        } else if (isHurt && col >= 2) {
          drawBroadsword64(p, handX, handY + 4, handX + Math.round(pov.rx * 12), handY + 13, 4);
        } else {
          const swordBob = isIdle ? [0, 1, 0, -1][col] : 0;
          const tipX = handX + Math.round(pov.rx * 9 + pov.fx * 8);
          const tipY = handY - 17 + swordBob + Math.round(pov.fz * 2.5);
          p.shadedEllipse(handX, handY, 3, 3, PALETTE.steel);
          drawBroadsword64(p, handX, handY + swordBob, tipX, tipY, 4.2);
          if (isIdle) {
            const t = 0.25 + col * 0.2;
            p.rect(handX + (tipX - handX) * t, handY + (tipY - handY) * t, 2, 2, '#fffef2');
          }
        }
      },
    });

    if (isHurt && col >= 2) {
      layers.push({
        z: 5,
        draw: () => p.drawDizzyStars(headX, headY - 13, 10, col * 1.4, 1),
      });
    }

    flushLayers(layers);
  });
}

/* ============================================================================
 * 2. FROST MAGE — LYRA (64x64px per frame -> 256x512 per 4x8 Motion Atlas)
 *    Pointed indigo sage hat, flowing silver hair, layered mystic robes with
 *    gold embroidery, animated teal scarf, glowing faceted crystal staff!
 * ==========================================================================*/
export function createMageAtlasSet64(): CharacterAtlasSet {
  return buildMotionAtlasSet(64, 64, OUTLINES.plum, (p, motion, pov, col) => {
    const isIdle = motion === 'idle';
    const isWalk = motion === 'walk';
    const isAtk = motion === 'attack';
    const isHurt = motion === 'hurt';

    const bob = isIdle ? [0, 1, 2, 1][col] : isWalk ? [0, -2, 0, -2][col] : isHurt ? [1, 3, 4, 5][col] : [0, -1, -1, 0][col];
    const leanAmt = isWalk ? 3 : isAtk ? [-2, 3, 4, 1][col] : isHurt ? [-4, -2, 0, 0][col] : 0;
    const cx = 32 + Math.round(pov.fx * leanAmt);
    const cy = 33 + bob + Math.round(pov.fz * leanAmt * 0.3);

    const layers: DrawLayer[] = [];

    // 1. Flowing Teal Scarf with gold tassels (drapes over back on N/NW/NE)
    const scarfSway = isWalk ? [4, 7, 5, 8][col] : [0, 1, 3, 1][col];
    const sTailX = cx - Math.round(pov.fx * (12 + scarfSway * 0.8));
    const sTailY = cy + 9 - Math.round(pov.fz * 3);
    layers.push({
      z: -pov.fz * 1.2,
      draw: () => {
        p.shadedPoly(
          [
            [cx - 4, cy - 4],
            [cx + 4, cy - 4],
            [sTailX + 4, sTailY + 4],
            [sTailX - 4, sTailY + 3],
          ],
          PALETTE.tealScarf,
        );
        p.line(sTailX - 3, sTailY + 3, sTailX + 3, sTailY + 4, PALETTE.gold.light, 1);
      },
    });

    // 2. Boots + Layered Mystic Robes + Gold Scalloped Hem + Belted Sash
    const step = isWalk ? [-4, 0, 4, 0][col] : 0;
    const hemFlare = isWalk ? 3 : 0;
    layers.push({
      z: 0,
      draw: () => {
        p.shadedRect(cx + Math.round(pov.rx * 4 + pov.fx * step) - 2, cy + 18, 5, 6, PALETTE.leather);
        p.shadedRect(cx + Math.round(pov.lx * 4 - pov.fx * step) - 2, cy + 18, 5, 6, PALETTE.leather);

        p.shadedPoly(
          [
            [cx - 7, cy - 6],
            [cx + 7, cy - 6],
            [cx + 11 + hemFlare, cy + 19],
            [cx - 11 - hemFlare, cy + 19],
          ],
          PALETTE.mageIndigo,
          true,
        );
        // Layered upper mantle
        p.shadedPoly(
          [
            [cx - 8, cy - 6],
            [cx + 8, cy - 6],
            [cx + 10, cy + 3],
            [cx - 10, cy + 3],
          ],
          PALETTE.mageIndigo,
        );
        p.line(cx - 11 - hemFlare, cy + 16, cx + 11 + hemFlare, cy + 16, PALETTE.gold.base, 2);
        p.line(cx - 10 - hemFlare, cy + 16, cx + 10 + hemFlare, cy + 16, PALETTE.gold.light, 1);
        if (!pov.isBack) {
          p.shadedRect(cx - 2 + Math.round(pov.fx * 2.5), cy - 4, 5, 19, PALETTE.tealScarf);
        }
        p.shadedRect(cx - 7, cy + 5, 14, 3, PALETTE.gold);
      },
    });

    // 3. Head, Flowing Silver Hair & Sculpted Pointed Sage Hat
    const headX = cx + Math.round(pov.fx * 1.4);
    const headY = cy - 14 + (isHurt && col >= 2 ? 3 : 0);
    const hatTipX = headX - Math.round(pov.fx * 7) + (isIdle && col === 2 ? -1 : 0);

    layers.push({
      z: 0.48,
      draw: () => {
        if (pov.isBack) {
          p.shadedPoly(
            [
              [headX - 8, headY - 2],
              [headX + 8, headY - 2],
              [headX + 10, headY + 14],
              [headX - 10, headY + 14],
            ],
            PALETTE.silverHair,
            true,
          );
        } else {
          p.shadedEllipse(headX, headY + 1, 6, 6, PALETTE.skin);
          const ex = headX + Math.round(pov.fx * 3);
          if (Math.abs(pov.fx) > 0.85) {
            p.rect(ex, headY, 2, 3, '#1a7594');
            p.px(ex, headY, '#ffffff');
          } else {
            p.rect(ex - 3, headY, 2, 3, '#1a7594');
            p.px(ex - 3, headY, '#ffffff');
            p.rect(ex + 1, headY, 2, 3, '#1a7594');
            p.px(ex + 1, headY, '#ffffff');
          }
          p.shadedRect(headX - 7, headY - 2, 3, 10, PALETTE.silverHair);
          p.shadedRect(headX + 5, headY - 2, 3, 10, PALETTE.silverHair);
        }

        // Wide curved hat brim + crooked witch crown + gold buckle band
        p.shadedEllipse(headX, headY - 4, 14, 4, PALETTE.mageIndigo);
        p.shadedPoly(
          [
            [headX - 8, headY - 5],
            [hatTipX, headY - 19],
            [headX + 8, headY - 5],
          ],
          PALETTE.mageIndigo,
          true,
        );
        p.line(headX - 7, headY - 5, headX + 8, headY - 5, PALETTE.gold.light, 2);
        if (!pov.isBack) {
          p.rect(headX + Math.round(pov.fx * 3) - 1, headY - 6, 4, 3, PALETTE.gold.spec!);
        }
      },
    });

    // 4. Tall Carved Crystal Staff (Right hand!) + Arcane Cast Flare
    const aim = pov.aimAngle;
    const ax = Math.cos(aim);
    const ay = Math.sin(aim);
    const staffX = cx + Math.round(pov.rx * 11 + (isAtk ? ax * [2, 7, 8, 4][col] : 0));
    const staffY = cy + (isAtk ? [-4, -7, -5, -2][col] + Math.round(ay * 5) : 0);

    layers.push({
      z: isAtk ? (pov.isBack ? -0.35 : 1.8) : pov.rz * 1.25 + 0.25,
      draw: () => {
        p.line(staffX, staffY + 19, staffX, staffY - 13, PALETTE.wood.deep, 3);
        p.line(staffX, staffY + 19, staffX, staffY - 13, PALETTE.wood.light, 1);
        // Gold crescent prongs holding glowing crystal
        p.shadedRect(staffX - 3, staffY - 14, 7, 3, PALETTE.gold);
        p.rect(staffX - 4, staffY - 17, 2, 4, PALETTE.gold.light);
        p.rect(staffX + 3, staffY - 17, 2, 4, PALETTE.gold.light);

        const pulse = col % 2 === 1 || isAtk ? 1 : 0;
        p.shadedEllipse(staffX, staffY - 18, 4 + pulse, 5, PALETTE.iceCrystal);
        p.px(staffX - 1, staffY - 20, '#ffffff');

        if (isAtk && (col === 1 || col === 2)) {
          p.drawSlashSmearArc(
            staffX + Math.round(ax * 3),
            staffY - 13 + Math.round(ay * 3),
            7,
            16,
            aim - Math.PI * 0.6,
            aim + Math.PI * 0.6,
            '#6f3be8',
            '#ff9c47',
            '#fffef2',
          );
          p.rect(staffX + Math.round(ax * 14), staffY - 13 + Math.round(ay * 11), 2, 2, '#ffffff');
        }
      },
    });

    if (isHurt && col >= 2) {
      layers.push({
        z: 5,
        draw: () => p.drawDizzyStars(headX, headY - 19, 10, col * 1.4, 1),
      });
    }

    flushLayers(layers);
  });
}

/* ============================================================================
 * 3. VENOM ARCHER — ROWAN (64x64px per frame -> 256x512 per 4x8 Motion Atlas)
 * ==========================================================================*/
export function createArcherAtlasSet64(): CharacterAtlasSet {
  return buildMotionAtlasSet(64, 64, OUTLINES.forest, (p, motion, pov, col) => {
    const isIdle = motion === 'idle';
    const isWalk = motion === 'walk';
    const isAtk = motion === 'attack';
    const isHurt = motion === 'hurt';

    const bob = isIdle ? [0, 1, 2, 1][col] : isWalk ? [0, -3, 0, -3][col] : isHurt ? [1, 3, 5, 5][col] : 0;
    const leanAmt = isWalk ? 3 : isAtk ? [-2, -2, 2, 0][col] : isHurt ? [-4, -2, 0, 0][col] : 0;
    const cx = 32 + Math.round(pov.fx * leanAmt);
    const cy = 32 + bob + Math.round(pov.fz * leanAmt * 0.3);

    const layers: DrawLayer[] = [];

    // 1. Back Quiver of Feathered Arrows + Emerald Cloak (prominent on N/NW/NE!)
    const backX = cx - Math.round(pov.fx * 6);
    layers.push({
      z: -pov.fz * 1.25,
      draw: () => {
        p.shadedPoly(
          [
            [backX - 7, cy - 6],
            [backX + 7, cy - 6],
            [backX + 10 - Math.round(pov.fx * 4), cy + 14],
            [backX - 10 - Math.round(pov.fx * 4), cy + 14],
          ],
          PALETTE.rangerGreen,
          true,
        );
        // Leather quiver with bright fletched arrows
        p.shadedRect(backX - 3, cy - 8, 6, 15, PALETTE.leather);
        p.rect(backX - 3, cy - 11, 2, 3, '#9cff6b');
        p.rect(backX, cy - 12, 2, 4, '#ebffe3');
        p.rect(backX + 2, cy - 10, 2, 3, '#9cff6b');
      },
    });

    // 2. Cuffed Leather Ranger Boots & Legs
    const step = isWalk ? [-1, 0, 1, 0][col] : 0;
    const drawBoot = (bx: number, by: number, zVal: number) => {
      layers.push({
        z: zVal,
        draw: () => {
          p.shadedRect(bx - 3, by, 5, 13, PALETTE.leather);
          p.rect(bx - 3, by + 5, 6, 2, PALETTE.rangerGreen.light);
          p.shadedRect(bx - 3, by + 11, 6, 3, PALETTE.leather.deep === '#331d21' ? PALETTE.darkIron : PALETTE.leather);
        },
      });
    };
    drawBoot(cx + Math.round(pov.rx * 4 + pov.fx * step * 6), cy + 14, pov.rz * 0.5);
    drawBoot(cx + Math.round(pov.lx * 4 - pov.fx * step * 6), cy + 14, pov.lz * 0.5);

    // 3. Emerald Tunic + Quilted Leather Brigandine + Belt
    layers.push({
      z: 0,
      draw: () => {
        p.shadedRect(cx - 7, cy - 6, 14, 18, PALETTE.rangerGreen);
        p.shadedRect(cx - 6, cy - 5, 12, 11, PALETTE.leather, true);
        p.shadedRect(cx - 7, cy + 6, 14, 3, PALETTE.gold);
        p.shadedEllipse(cx + Math.round(pov.rx * 7), cy - 3, 4, 3, PALETTE.leather);
        p.shadedEllipse(cx + Math.round(pov.lx * 7), cy - 3, 4, 3, PALETTE.leather);
      },
    });

    // 4. Head, Auburn Hair Bangs & Draped Emerald Hood
    const headX = cx + Math.round(pov.fx * 1.4);
    const headY = cy - 14 + (isHurt && col >= 2 ? 3 : 0);
    layers.push({
      z: 0.48,
      draw: () => {
        if (pov.isBack) {
          p.shadedEllipse(headX, headY - 1, 8, 8, PALETTE.rangerGreen, true);
          p.shadedPoly([[headX - 6, headY + 3], [headX, headY + 11], [headX + 6, headY + 3]], PALETTE.rangerGreen);
        } else {
          p.shadedEllipse(headX, headY + 1, 6, 6, PALETTE.skin);
          p.shadedRect(headX - 3 + Math.round(pov.fx * 2), headY - 3, 7, 3, PALETTE.auburnHair);
          const ex = headX + Math.round(pov.fx * 3);
          if (Math.abs(pov.fx) > 0.85) {
            p.rect(ex, headY, 2, 3, '#1a2e22');
            p.px(ex, headY, '#ffffff');
          } else {
            p.rect(ex - 3, headY, 2, 3, '#1a2e22');
            p.px(ex - 3, headY, '#ffffff');
            p.rect(ex + 1, headY, 2, 3, '#1a2e22');
            p.px(ex + 1, headY, '#ffffff');
          }
          p.shadedPoly(
            [
              [headX - 8, headY + 5],
              [headX - 9, headY - 5],
              [headX, headY - 10],
              [headX + 9, headY - 5],
              [headX + 8, headY + 5],
              [headX + 5, headY - 4],
              [headX - 5, headY - 4],
            ],
            PALETTE.rangerGreen,
          );
        }
      },
    });

    // 5. Laminated Recurve Longbow + Venom Arrow Release Smear
    const aim = pov.aimAngle;
    const ax = Math.cos(aim);
    const ay = Math.sin(aim);
    const bowX = cx + Math.round(isAtk ? ax * 11 : pov.lx * 9 + pov.fx * 3);
    const bowY = cy + Math.round(isAtk ? ay * 7 : 0);

    layers.push({
      z: isAtk ? (pov.isBack ? -0.35 : 1.8) : pov.lz * 1.2 + 0.25,
      draw: () => {
        const perpX = -ay;
        const perpY = ax;
        p.line(bowX + perpX * 11 - ax * 3, bowY + perpY * 11 - ay * 3, bowX + ax * 3, bowY + ay * 3, PALETTE.wood.light, 3);
        p.line(bowX + ax * 3, bowY + ay * 3, bowX - perpX * 11 - ax * 3, bowY - perpY * 11 - ay * 3, PALETTE.wood.mid, 3);
        p.rect(bowX + perpX * 11 - ax * 3 - 1, bowY + perpY * 11 - ay * 3 - 1, 2, 2, PALETTE.ivory.light);
        p.rect(bowX - perpX * 11 - ax * 3 - 1, bowY - perpY * 11 - ay * 3 - 1, 2, 2, PALETTE.ivory.light);

        const pull = isAtk && col <= 1 ? 7 : 1;
        p.line(bowX + perpX * 11 - ax * 3, bowY + perpY * 11 - ay * 3, bowX - ax * pull, bowY - ay * pull, '#ebe3cf', 1);
        p.line(bowX - ax * pull, bowY - ay * pull, bowX - perpX * 11 - ax * 3, bowY - perpY * 11 - ay * 3, '#ebe3cf', 1);

        if (isAtk) {
          if (col <= 1) {
            p.line(bowX - ax * pull, bowY - ay * pull, bowX + ax * 11, bowY + ay * 11, PALETTE.ivory.base, 2);
            p.rect(bowX + ax * 11 - 1, bowY + ay * 11 - 1, 4, 4, '#7dff5e');
          } else if (col === 2) {
            p.line(bowX, bowY, bowX + ax * 24, bowY + ay * 21, '#4ce639', 4);
            p.line(bowX + ax * 3, bowY + ay * 3, bowX + ax * 25, bowY + ay * 22, '#fffef2', 1);
          }
        }
      },
    });

    if (isHurt && col >= 2) {
      layers.push({
        z: 5,
        draw: () => p.drawDizzyStars(headX, headY - 12, 10, col * 1.4, 1),
      });
    }

    flushLayers(layers);
  });
}

/* ============================================================================
 * 4. GOBLIN RAIDER (64x64px per frame -> 256x512 per 4x8 Motion Atlas)
 *    Hunched 4-tone mossy goblin with notched iron cleaver (right hand) AND
 *    cracked iron-rimmed buckler shield (left arm), red bandana & big ears!
 * ==========================================================================*/
export function createGoblinAtlasSet64(): CharacterAtlasSet {
  return buildMotionAtlasSet(64, 64, OUTLINES.espresso, (p, motion, pov, col) => {
    const isIdle = motion === 'idle';
    const isWalk = motion === 'walk';
    const isAtk = motion === 'attack';
    const isHurt = motion === 'hurt';

    const bob = isIdle ? [0, 1, 2, 1][col] : isWalk ? [0, -3, 0, -3][col] : isHurt ? [1, 3, 5, 5][col] : [-1, 2, 3, 0][col];
    const leanAmt = isWalk ? 3 : isAtk ? [-3, 5, 6, 2][col] : isHurt ? [-4, -3, 0, 0][col] : 0;
    const cx = 32 + Math.round(pov.fx * leanAmt);
    const cy = 37 + bob + Math.round(pov.fz * leanAmt * 0.3);

    const layers: DrawLayer[] = [];

    // 1. Fluttering Red Bandana Tails
    const scarfSwing = isWalk ? 5 : col % 2;
    layers.push({
      z: -pov.fz * 1.15,
      draw: () => {
        const bx = cx - Math.round(pov.fx * 6);
        const tx = cx - Math.round(pov.fx * (14 + scarfSwing));
        p.shadedPoly(
          [
            [bx - 3, cy - 11],
            [bx + 3, cy - 11],
            [tx + 3, cy - 4],
            [tx - 3, cy - 1],
          ],
          PALETTE.crimsonCape,
        );
      },
    });

    // 2. Nimble Legs & Leather Harness Torso
    const step = isWalk ? [-1, 0, 1, 0][col] : 0;
    layers.push({
      z: 0,
      draw: () => {
        const lx = cx + Math.round(pov.lx * 4.5 - pov.fx * step * 5.5);
        const rx = cx + Math.round(pov.rx * 4.5 + pov.fx * step * 5.5);
        p.shadedRect(lx - 3, cy + 9, 5, 11, PALETTE.goblinSkin);
        p.shadedRect(rx - 3, cy + 9, 5, 11, PALETTE.goblinSkin);
        p.shadedRect(lx - 3, cy + 16, 6, 4, PALETTE.leather);
        p.shadedRect(rx - 3, cy + 16, 6, 4, PALETTE.leather);

        p.shadedEllipse(cx, cy + 2, 10, 8, PALETTE.leather, true);
        p.shadedRect(cx - 9, cy + 6, 18, 3, PALETTE.darkIron);
        p.shadedEllipse(cx + Math.round(pov.lx * 7), cy - 4, 4, 4, PALETTE.darkIron);
      },
    });

    // 3. Left Arm Cracked Iron-Rimmed Buckler Shield!
    const shX = cx + Math.round(pov.lx * 9.5 + pov.fx * 2);
    const shY = cy + 3 + Math.round(pov.fz * 2);
    layers.push({
      z: pov.lz * 1.2 + 0.15,
      draw: () => {
        p.shadedEllipse(shX, shY, Math.max(3, Math.round(5.5 * (0.65 + Math.abs(pov.lz) * 0.35))), 6, PALETTE.darkIron);
        p.shadedEllipse(shX, shY, Math.max(2, Math.round(4 * (0.65 + Math.abs(pov.lz) * 0.35))), 4, PALETTE.wood);
        p.rect(shX - 1, shY - 1, 2, 2, PALETTE.steel.light); // iron boss
      },
    });

    // 4. Expressive Goblin Head, Jagged Ears & Crimson Bandana
    const headX = cx + Math.round(pov.fx * 1.6);
    const headY = cy - 12 + (isHurt && col >= 2 ? 3 : 0);
    layers.push({
      z: 0.48,
      draw: () => {
        const earSpan = 8 + Math.round(Math.abs(pov.fz) * 9);
        p.shadedPoly([[headX - 5, headY - 3], [headX - earSpan, headY - 7], [headX - 6, headY + 3]], PALETTE.goblinSkin);
        p.shadedPoly([[headX + 5, headY - 3], [headX + earSpan, headY - 7], [headX + 6, headY + 3]], PALETTE.goblinSkin);
        p.shadedEllipse(headX, headY, 8, 7, PALETTE.goblinSkin, true);
        p.shadedRect(headX - 7, headY - 7, 15, 4, PALETTE.crimsonCape);

        if (!pov.isBack) {
          const ex = headX + Math.round(pov.fx * 3);
          if (Math.abs(pov.fx) > 0.85) {
            p.rect(ex, headY - 1, 4, 3, '#ffe047');
            p.px(ex + 2, headY, '#c91818');
          } else {
            p.rect(ex - 4, headY - 1, 3, 3, '#ffe047');
            p.px(ex - 3, headY, '#c91818');
            p.rect(ex + 1, headY - 1, 3, 3, '#ffe047');
            p.px(ex + 2, headY, '#c91818');
          }
          p.rect(ex - 1, headY + 4, 2, 2, PALETTE.ivory.spec!); // fang
        }
      },
    });

    // 5. Notched Iron Cleaver (Right hand!) + 8-POV Attack Smear
    const aim = pov.aimAngle;
    const ax = Math.cos(aim);
    const ay = Math.sin(aim);
    const wx = cx + Math.round(pov.rx * 10);
    const wy = cy + 1;

    layers.push({
      z: isAtk ? (pov.isBack ? -0.35 : 1.8) : pov.rz * 1.2 + 0.25,
      draw: () => {
        if (isAtk && (col === 1 || col === 2)) {
          p.drawSlashSmearArc(
            cx + Math.round(ax * 3),
            cy + Math.round(ay * 3),
            10,
            23,
            aim - Math.PI * 0.45,
            aim + Math.PI * 0.45,
            '#c93824',
            '#ff9f40',
            '#fffdf2',
          );
          p.line(cx + ax * 5, cy + ay * 5, cx + ax * 22, cy + ay * 18, PALETTE.steel.base, 6);
          p.line(cx + ax * 8, cy + ay * 7, cx + ax * 22, cy + ay * 18, PALETTE.steel.spec!, 1);
        } else if (isAtk && col === 0) {
          p.line(wx, wy - 6, wx - ax * 8, wy - 19, PALETTE.steel.base, 5);
          p.rect(wx - ax * 8 - 1, wy - 20, 3, 3, '#ff6b4a');
        } else {
          const wBob = isIdle ? col % 2 : 0;
          const tipX = wx + Math.round(pov.rx * 7 + pov.fx * 5);
          const tipY = wy - 12 + wBob;
          p.line(wx, wy + wBob, tipX, tipY, PALETTE.darkIron.mid, 6);
          p.line(wx + 1, wy + wBob, tipX + 1, tipY, PALETTE.steel.light, 2);
          // Visual notch on iron cleaver blade!
          p.px(Math.round((wx + tipX) * 0.5) + 1, Math.round((wy + tipY) * 0.5), OUTLINES.espresso);
        }
      },
    });

    if (isHurt && col >= 2) {
      layers.push({
        z: 5,
        draw: () => p.drawDizzyStars(headX, headY - 12, 9, col * 1.5, 1),
      });
    }

    flushLayers(layers);
  });
}

/* ============================================================================
 * 5. MINOTAUR BOSS — AURELIAN (128x128px per frame -> 512x1024 per 4x8 Atlas!)
 *    Horned bronze armor & spiked pauldrons, sweeping ribbed ivory horns,
 *    tattered crimson war-cape, scarred 4-tone furred chest, iron-shod hooves,
 *    and colossal double-bladed rune battleaxe with crimson shockwave smears!
 * ==========================================================================*/
export function createMinotaurAtlasSet128(): CharacterAtlasSet {
  return buildMotionAtlasSet(128, 128, OUTLINES.espresso, (p, motion, pov, col) => {
    const isIdle = motion === 'idle';
    const isWalk = motion === 'walk';
    const isAtk = motion === 'attack';
    const isHurt = motion === 'hurt';
    const isBrokenKneel = isHurt && col >= 2;

    const bob = isIdle
      ? [0, 2, 3, 1][col]
      : isWalk
        ? [0, -4, 0, -4][col]
        : isBrokenKneel
          ? 14 + (col % 2) * 2
          : isHurt
            ? [3, 6, 14, 15][col]
            : [-3, -4, 4, 2][col];
    const leanAmt = isWalk ? 4 : isAtk ? [-7, 8, 11, 5][col] : isHurt ? [-7, -4, 0, 0][col] : 0;

    const cx = 64 + Math.round(pov.fx * leanAmt);
    const cy = 67 + bob + Math.round(pov.fz * leanAmt * 0.35);

    const layers: DrawLayer[] = [];

    // 1. TATTERED CRIMSON WAR-CAPE (sweeping across bronze backplate on N/NW/NE!)
    const capeSway = isWalk ? [5, 11, 8, 12][col] : isAtk ? [4, 16, 14, 8][col] : [0, 3, 5, 2][col];
    const capeBaseX = cx - Math.round(pov.fx * 12);
    const capeTailX = cx - Math.round(pov.fx * (27 + capeSway));
    const capeTailY = cy + 34 - Math.round(pov.fz * 5);
    const capeHW = Math.round(16 + Math.abs(pov.fz) * 11);

    layers.push({
      z: -pov.fz * 1.3,
      draw: () => {
        p.shadedPoly(
          [
            [capeBaseX - capeHW, cy - 20],
            [capeBaseX + capeHW, cy - 20],
            [capeTailX + capeHW + 4, capeTailY],
            [capeTailX + 6, capeTailY - 6],
            [capeTailX - 2, capeTailY + 4],
            [capeTailX - capeHW - 3, capeTailY - 3],
          ],
          PALETTE.crimsonCape,
          true,
        );
        p.line(capeBaseX - 3, cy - 16, capeTailX - 3, capeTailY - 4, PALETTE.crimsonCape.light, 2);
        p.line(capeBaseX + 5, cy - 16, capeTailX + 6, capeTailY - 6, PALETTE.crimsonCape.deep, 2);
        if (pov.isBack) {
          p.shadedRect(capeBaseX - 15, cy - 20, 30, 6, PALETTE.bronze);
          p.shadedRect(capeBaseX - 4, cy - 20, 8, 6, PALETTE.gold);
        }
      },
    });

    // 2. MASSIVE HOOVED LEGS & BRONZE SHIN GREAVES
    const step = isWalk ? [-1, 0, 1, 0][col] : 0;
    const legBottomY = 122;
    const rLegX = cx + Math.round(pov.rx * 11.5 + pov.fx * step * 11);
    const lLegX = cx + Math.round(pov.lx * 11.5 - pov.fx * step * 11);

    const drawMinoLeg = (lx: number, zVal: number) => {
      layers.push({
        z: zVal,
        draw: () => {
          const topY = cy + 18;
          p.shadedRect(lx - 8, topY, 16, Math.max(10, legBottomY - topY - 8), PALETTE.minotaurFur, true);
          p.shadedRect(lx - 9, legBottomY - 17, 18, 10, PALETTE.bronze);
          p.rect(lx - 7, legBottomY - 15, 14, 2, PALETTE.gold.light);
          p.shadedRect(lx - 9, legBottomY - 8, 20, 8, PALETTE.hoof);
        },
      });
    };
    drawMinoLeg(rLegX, pov.rz * 0.55 + pov.fz * step * 0.3);
    drawMinoLeg(lLegX, pov.lz * 0.55 - pov.fz * step * 0.3);

    // 3. BROAD MUSCULAR TORSO, BRONZE TASSETS & HUGE SPIKED BRONZE PAULDRONS
    const torsoRx = Math.round(21 + Math.abs(pov.fz) * 6);
    layers.push({
      z: 0,
      draw: () => {
        // Armored bronze battle skirt & crimson loincloth
        p.shadedPoly(
          [
            [cx - torsoRx + 3, cy + 10],
            [cx + torsoRx - 3, cy + 10],
            [cx + torsoRx + 3, cy + 30],
            [cx - torsoRx - 3, cy + 30],
          ],
          PALETTE.bronze,
        );
        p.shadedRect(cx - 12, cy + 13, 24, 16, PALETTE.crimsonCape);
        p.shadedRect(cx - torsoRx, cy + 6, torsoRx * 2, 8, PALETTE.gold);
        if (!pov.isBack) {
          const bx = cx + Math.round(pov.fx * 5);
          p.shadedRect(bx - 7, cy + 5, 14, 10, PALETTE.bronze);
          p.rect(bx - 3, cy + 8, 6, 5, '#ff4d4d');
          p.px(bx - 1, cy + 9, '#fff2b8');
        }

        // Sculpted 4-tone muscular chest & battle scar
        p.shadedEllipse(cx, cy - 8, torsoRx, 20, PALETTE.minotaurFur, true);
        if (!pov.isBack) {
          p.shadedEllipse(cx - 8 + Math.round(pov.fx * 4), cy - 12, 9, 7, PALETTE.minotaurFur);
          p.shadedEllipse(cx + 8 + Math.round(pov.fx * 4), cy - 12, 9, 7, PALETTE.minotaurFur);
          p.line(cx - 7, cy - 17, cx + 8, cy - 4, '#e89d84', 2);
        }
        // Heavy studded leather harness
        p.line(cx - 16, cy - 23, cx + 16, cy + 7, PALETTE.leather.deep, 4);
        p.line(cx - 16, cy - 23, cx + 16, cy + 7, PALETTE.bronze.light, 1);

        // Colossal Spiked Horned-Bronze Pauldrons
        const rpX = cx + Math.round(pov.rx * 23);
        const lpX = cx + Math.round(pov.lx * 23);
        p.shadedEllipse(rpX, cy - 17, 12, 10, PALETTE.bronze, true);
        p.shadedPoly([[rpX - 4, cy - 25], [rpX + Math.round(pov.rx * 8), cy - 37], [rpX + 5, cy - 24]], PALETTE.steel);
        p.rect(rpX - 8, cy - 17, 16, 2, PALETTE.gold.light);

        p.shadedEllipse(lpX, cy - 17, 12, 10, PALETTE.bronze, true);
        p.shadedPoly([[lpX - 4, cy - 25], [lpX + Math.round(pov.lx * 8), cy - 37], [lpX + 5, cy - 24]], PALETTE.steel);
        p.rect(lpX - 8, cy - 17, 16, 2, PALETTE.gold.light);
      },
    });

    // 4. BULL HEAD, HORNED BRONZE WAR-HELMET & COLOSSAL RIBBED IVORY HORNS
    const headX = cx + Math.round(pov.fx * 4);
    const headY = cy - 32 + (isBrokenKneel ? 7 : 0);
    layers.push({
      z: 0.5,
      draw: () => {
        const hornSpread = Math.max(14, Math.round(Math.abs(pov.fz) * 38 + Math.abs(pov.fx) * 18));
        // Colossal sweeping ribbed horns
        p.shadedPoly(
          [
            [headX - 10, headY - 5],
            [headX - Math.round(hornSpread * 0.8), headY - 13],
            [headX - hornSpread, headY - 30],
            [headX - Math.round(hornSpread * 0.72), headY - 37],
            [headX - Math.round(hornSpread * 0.72), headY - 22],
            [headX - Math.round(hornSpread * 0.45), headY - 14],
            [headX - 8, headY - 13],
          ],
          PALETTE.ivory,
          true,
        );
        p.shadedPoly(
          [
            [headX + 10, headY - 5],
            [headX + Math.round(hornSpread * 0.8), headY - 13],
            [headX + hornSpread, headY - 30],
            [headX + Math.round(hornSpread * 0.72), headY - 37],
            [headX + Math.round(hornSpread * 0.72), headY - 22],
            [headX + Math.round(hornSpread * 0.45), headY - 14],
            [headX + 8, headY - 13],
          ],
          PALETTE.ivory,
          true,
        );
        // Ornate bronze horn collars
        p.shadedRect(headX - 16, headY - 12, 6, 8, PALETTE.bronze);
        p.shadedRect(headX + 10, headY - 12, 6, 8, PALETTE.bronze);

        // Bull head & Riveted Bronze War-Helmet
        p.shadedEllipse(headX, headY, 16, 14, PALETTE.minotaurFur, true);
        p.shadedPoly(
          [
            [headX - 16, headY - 4],
            [headX - 13, headY - 17],
            [headX + 13, headY - 17],
            [headX + 16, headY - 4],
            [headX + 6, headY - 7],
            [headX, headY + (pov.isBack ? -4 : 2)],
            [headX - 6, headY - 7],
          ],
          PALETTE.bronze,
          true,
        );
        p.rect(headX - 12, headY - 15, 24, 3, PALETTE.gold.light);

        if (pov.isBack) {
          p.shadedRect(headX - 12, headY - 3, 24, 13, PALETTE.bronze);
          p.shadedRect(headX - 9, headY + 7, 18, 8, PALETTE.minotaurFur);
        } else {
          const snoutX = headX + Math.round(pov.fx * 6);
          p.shadedEllipse(snoutX, headY + 8, 10, 7, PALETTE.hoof);
          p.rect(snoutX - 4, headY + 7, 3, 3, '#170a0a');
          p.rect(snoutX + 2, headY + 7, 3, 3, '#170a0a');
          // Gleaming golden nose ring
          p.ellipse(snoutX, headY + 13, 5, 4, PALETTE.gold.light);
          p.ellipse(snoutX, headY + 13, 2, 2, PALETTE.hoof.base);

          const eyeGlow = isBrokenKneel ? '#78b8d9' : '#ff3824';
          const eyeCore = isBrokenKneel ? '#e0f7ff' : '#fff066';
          const eyeBaseX = headX + Math.round(pov.fx * 5);
          if (Math.abs(pov.fx) > 0.85) {
            p.rect(eyeBaseX - 2, headY - 3, 5, 4, eyeGlow);
            p.rect(eyeBaseX, headY - 2, 2, 2, eyeCore);
          } else {
            p.rect(eyeBaseX - 8, headY - 3, 5, 4, eyeGlow);
            p.rect(eyeBaseX - 6, headY - 2, 2, 2, eyeCore);
            p.rect(eyeBaseX + 4, headY - 3, 5, 4, eyeGlow);
            p.rect(eyeBaseX + 6, headY - 2, 2, 2, eyeCore);
          }
        }
      },
    });

    // 5. COLOSSAL DOUBLE-BLADED RUNE BATTLEAXE (Right hand!) + CRIMSON SHOCKWAVE SMEAR
    const aim = pov.aimAngle;
    const ax = Math.cos(aim);
    const ay = Math.sin(aim);

    layers.push({
      z: isAtk && col >= 1 ? (pov.isBack ? -0.45 : 1.9) : pov.rz * 1.35 + 0.25,
      draw: () => {
        if (isAtk) {
          if (col === 0) {
            p.line(cx + pov.rx * 13, cy - 13, cx - ax * 13, cy - 56, PALETTE.wood.deep, 6);
            p.line(cx + pov.rx * 13, cy - 13, cx - ax * 13, cy - 56, PALETTE.wood.light, 2);
            p.shadedPoly(
              [
                [cx - ax * 13 - 22, cy - 48],
                [cx - ax * 13, cy - 61],
                [cx - ax * 13 + 24, cy - 56],
                [cx - ax * 13 + 16, cy - 37],
                [cx - ax * 13 - 16, cy - 37],
              ],
              PALETTE.steel,
            );
            p.line(cx - ax * 13 - 22, cy - 48, cx - ax * 13 + 24, cy - 56, '#ff5938', 3);
          } else if (col === 1) {
            p.drawSlashSmearArc(
              cx + Math.round(ax * 7),
              cy + Math.round(ay * 5),
              27,
              57,
              aim - Math.PI * 0.56,
              aim + Math.PI * 0.46,
              '#b81d38',
              '#ff6e42',
              '#fff7c2',
            );
            const tipX = cx + Math.round(ax * 50);
            const tipY = cy + Math.round(ay * 37);
            p.line(cx + pov.rx * 10, cy - 2, tipX, tipY, PALETTE.wood.base, 6);
            p.shadedEllipse(tipX, tipY, 13, 16, PALETTE.steel);
            p.rect(tipX - 3, tipY - 3, 6, 6, '#ff6e42');
          } else if (col === 2) {
            p.drawSlashSmearArc(
              cx + Math.round(ax * 8),
              cy + 5 + Math.round(ay * 7),
              29,
              56,
              aim - Math.PI * 0.25,
              aim + Math.PI * 0.5,
              '#9e1b32',
              '#ffb347',
              '#fffef2',
            );
            const tipX = cx + Math.round(ax * 45);
            const tipY = cy + 16 + Math.round(ay * 32);
            p.line(cx + pov.rx * 10, cy + 5, tipX, tipY, PALETTE.wood.base, 6);
            p.shadedEllipse(tipX, tipY, 13, 14, PALETTE.steel);
            p.rect(tipX + Math.round(ax * 8), tipY + 8, 5, 5, '#fff299');
          } else {
            const tipX = cx + Math.round(ax * 34 + pov.rx * 13);
            const tipY = cy + 14 + Math.round(ay * 24);
            p.line(cx + pov.rx * 13, cy + 5, tipX, tipY, PALETTE.wood.base, 6);
            p.shadedEllipse(tipX, tipY, 12, 13, PALETTE.steel);
          }
        } else if (isBrokenKneel) {
          const bx = cx + Math.round(pov.rx * 27);
          p.line(bx - 5, cy + 8, bx + 11, cy + 43, PALETTE.wood.deep, 6);
          p.shadedEllipse(bx + 8, cy + 35, 12, 10, PALETTE.darkIron);
        } else {
          const axeBob = isIdle ? [0, 2, 2, -1][col] : isWalk ? [-3, 1, 3, -1][col] : 0;
          const handX = cx + Math.round(pov.rx * 30 + pov.fx * 5);
          const handY = cy + 3 + axeBob;
          p.line(handX + 3, handY - 40, handX - 3, handY + 40, PALETTE.wood.deep, 7);
          p.line(handX + 3, handY - 40, handX - 3, handY + 40, PALETTE.wood.light, 2);
          p.shadedRect(handX - 6, handY + 36, 7, 6, PALETTE.bronze);

          const bladeW = Math.round(12 + Math.abs(pov.fz) * 6);
          p.shadedPoly(
            [
              [handX - bladeW, handY - 35],
              [handX + bladeW, handY - 39],
              [handX + bladeW + 4, handY - 19],
              [handX + bladeW - 1, handY + 1],
              [handX - bladeW, handY - 2],
              [handX - bladeW + 4, handY - 19],
            ],
            PALETTE.steel,
            true,
          );
          p.line(handX + bladeW, handY - 38, handX + bladeW + 3, handY - 19, PALETTE.steel.spec!, 2);
          p.rect(handX - 3, handY - 22, 6, 7, col % 2 === 0 ? '#ff5938' : '#ffe16b');

          // Muscular gauntlet & bronze bracer
          p.shadedEllipse(handX - Math.round(pov.rx * 4), handY + 3, 8, 7, PALETTE.minotaurFur);
          p.shadedRect(handX - Math.round(pov.rx * 4) - 4, handY, 8, 5, PALETTE.bronze);
        }
      },
    });

    if (isBrokenKneel) {
      layers.push({
        z: 5,
        draw: () => p.drawDizzyStars(headX, headY - 28, 22, col * 1.4, 2),
      });
    }

    flushLayers(layers);
  });
}
