import {
  BACK_VIEW_LOCK_RULE,
  DIRECTION_SHORT_SEQUENCE,
  formatDirectionOrderList,
} from './directions.ts';
import type { SpriteSizeSpec } from './types.ts';

/**
 * Shared visual, layout, consistency, and export standards for all 4x8 sprite sheets.
 * Centralizing these rules guarantees identical formatting and avoids duplication.
 */

export const VISUAL_STYLE_DESCRIPTION =
  '2D pixel art sprite sheet bergaya 32-bit Japanese Anime JRPG (seperti Octopath Traveler / Star Ocean Second Story R)';

export function buildReferenceOpening(animationLabel: string): string {
  return `Gunakan desain karakter, warna, proporsi tubuh, perlengkapan, dan gaya 32-bit pixel art yang SAMA PERSIS dengan gambar referensi ini untuk membuat sprite sheet animasi ${animationLabel}.`;
}

export function buildGridAndLayoutRules(sizeSpec?: SpriteSizeSpec): string[] {
  const rules: string[] = [];

  if (sizeSpec) {
    rules.push(
      `Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), dimensi tiap sel seragam ${sizeSpec.frameWidth}x${sizeSpec.frameHeight} piksel (total kanvas sprite sheet ${sizeSpec.sheetWidth}x${sizeSpec.sheetHeight} piksel).`,
    );
  } else {
    rules.push(
      'Layout grid ketat: 4 kolom x 8 baris (total tepat 32 sprite), setiap sel memiliki dimensi yang sama.',
    );
  }

  rules.push(
    'Ukuran, proporsi tubuh, dan titik pivot karakter harus konsisten, sejajar rapi di tengah setiap sel.',
  );

  if (sizeSpec?.isLargeScale) {
    const scaleNote =
      sizeSpec.scaleTier === 'giant'
        ? 'Skala karakter/boss raksasa (giant boss): tampilkan siluet masif, gagah, dan detail 32-bit pixel art lebih kaya dengan tetap menyisakan ruang aman (padding) di tiap sel agar senjata besar, sayap, tanduk, jubah, maupun efek tidak terpotong.'
        : 'Skala karakter/boss besar: tampilkan proporsi tubuh yang lebih besar, gagah, dan detail 32-bit pixel art lebih tinggi dibanding karakter biasa, namun tetap menyisakan ruang aman (padding) di dalam tiap sel agar senjata besar, aksesori, maupun efek tidak terpotong.';
    rules.push(scaleNote);
  }

  rules.push(
    '1 baris = 1 arah hadap (POV) yang TERKUNCI SAMA di ke-4 kolomnya (JANGAN memutar arah hadap karakter ke samping/belakang antar frame dalam satu baris, termasuk saat melakukan serangan atau gerakan dinamis).',
    '4 kolom mewakili 4 frame animasi secara berurutan dari kiri ke kanan.',
  );

  return rules;
}

export function buildDirectionRules(fromReference: boolean): string[] {
  const header = fromReference
    ? `Urutan 8 baris dari atas ke bawah wajib mengikuti standar arah hadap persis seperti gambar referensi (${DIRECTION_SHORT_SEQUENCE}):`
    : `Urutan 8 baris dari atas ke bawah wajib mengikuti standar arah hadap berikut (${DIRECTION_SHORT_SEQUENCE}):`;

  return [
    `${header}\n${formatDirectionOrderList('  ')}`,
    BACK_VIEW_LOCK_RULE,
  ];
}

export function buildReferenceConsistencyRules(extraRules: string[] = []): string[] {
  return [
    'Pertahankan desain karakter, warna, proporsi tubuh, anatomi, dan perlengkapan asli persis seperti gambar idle referensi.',
    'Jangan mengubah desain karakter atau menambahkan senjata, pakaian, maupun aksesori yang tidak diminta.',
    ...extraRules,
  ];
}

export function buildBoundsAndExportRules(): string[] {
  return [
    'Senjata, anggota tubuh, dan efek visual tidak boleh melewati batas sel masing-masing; tidak boleh ada sprite yang terpotong atau bertumpuk.',
    'Tidak ada background / background benar-benar transparan dengan alpha channel (format PNG RGBA).',
    'Tanpa garis grid, tanpa bayangan lantai, tanpa teks, tanpa watermark, dan tanpa nomor frame.',
    'Crisp pixel art dengan pinggiran piksel tajam, tanpa blur atau efek antialiasing berlebihan.',
  ];
}

export function buildLoopRule(seamlessLoop: boolean): string {
  if (seamlessLoop) {
    return 'Animasi harus seamless loop (transisi dari Kolom 4 kembali ke Kolom 1 terasa halus dan menyambung).';
  }
  return 'Animasi ini BUKAN seamless loop dan TIDAK boleh kembali ke posisi idle; animasi berhenti pada pose akhir di Kolom 4.';
}

export function formatBulletSection(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}
