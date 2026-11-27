import type { AnimationTemplateConfig, AnimationType, SpriteSizeSpec } from './types.ts';
import {
  VISUAL_STYLE_DESCRIPTION,
  buildBoundsAndExportRules,
  buildDirectionRules,
  buildGridAndLayoutRules,
  buildLoopRule,
  buildReferenceConsistencyRules,
  buildReferenceOpening,
  formatBulletSection,
} from './shared-rules.ts';

function formatOptionalInstructionLine(value: string, hasCustomValue: boolean): string {
  if (hasCustomValue) {
    return `Instruksi khusus tambahan: ${value}.`;
  }
  return `Detail animasi: ${value}.`;
}

function buildFourFrameSection(frames: readonly [string, string, string, string]): string {
  return [
    'Animasi di 4 kolom:',
    `  - Kolom 1: ${frames[0]}`,
    `  - Kolom 2: ${frames[1]}`,
    `  - Kolom 3: ${frames[2]}`,
    `  - Kolom 4: ${frames[3]}`,
  ].join('\n');
}

/**
 * Extensible registry of all supported animation prompt templates.
 * To add a new animation type, register its configuration here and add the key
 * to `SUPPORTED_ANIMATION_TYPES` in `types.ts`.
 */
export const ANIMATION_TEMPLATES: Readonly<Record<AnimationType, AnimationTemplateConfig>> = {
  idle: {
    type: 'idle',
    menuIndex: 1,
    displayName: 'Idle',
    animationHeading: 'IDLE (MASTER REFERENCE)',
    requiresValue: true,
    interactivePromptLabel: 'Masukkan deskripsi karakter:',
    isMasterReference: true,
    seamlessLoop: true,
    buildPrompt(value: string, _hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        'Animasi di 4 kolom: gerakan idle bernapas halus; rambut, pakaian, jubah, dan aksesori bergerak perlahan apabila tersedia. Senjata atau perlengkapan tetap diam di posisi siaga dan TIDAK menyerang.',
        ...buildDirectionRules(false),
        buildLoopRule(true),
        ...buildBoundsAndExportRules(),
      ];

      return [
        `Buatkan gambar ${VISUAL_STYLE_DESCRIPTION} untuk karakter: ${value}.`,
        '',
        'Catatan penting: Sprite sheet idle ini akan digunakan sebagai MASTER REFERENCE untuk seluruh animasi karakter berikutnya, jadi detail desain, proporsi, dan warna harus sangat jelas serta konsisten.',
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  walk: {
    type: 'walk',
    menuIndex: 2,
    displayName: 'Walk',
    animationHeading: 'BERJALAN (walk)',
    requiresValue: false,
    defaultValue: 'langkah berjalan normal yang stabil dan natural sesuai karakteristik karakter pada referensi',
    interactivePromptLabel: 'Masukkan detail animasi tambahan (opsional):',
    seamlessLoop: true,
    buildPrompt(value: string, hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        buildFourFrameSection([
          'kaki kiri melangkah ke depan.',
          'transisi gerakan langkah.',
          'kaki kanan melangkah ke depan.',
          'transisi kembali menuju frame pertama.',
        ]),
        'Gerakan kaki harus terlihat jelas di setiap arah hadap.',
        'Pakaian, rambut, jubah, dan aksesori bergerak natural mengikuti langkah apabila tersedia.',
        'Senjata atau perlengkapan tetap dipegang dengan tenang di posisi siap dan TIDAK menyerang.',
        ...buildDirectionRules(true),
        ...buildReferenceConsistencyRules(),
        buildLoopRule(true),
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('BERJALAN (walk)'),
        '',
        formatOptionalInstructionLine(value, hasCustomValue),
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  run: {
    type: 'run',
    menuIndex: 3,
    displayName: 'Run',
    animationHeading: 'BERLARI (run)',
    requiresValue: false,
    defaultValue: 'gerakan berlari cepat dan energik dengan ayunan tubuh yang mantap sesuai karakteristik karakter pada referensi',
    interactivePromptLabel: 'Masukkan detail animasi tambahan (opsional):',
    seamlessLoop: true,
    buildPrompt(value: string, hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        buildFourFrameSection([
          'kaki kiri melangkah lebar ke depan dengan dorongan lari.',
          'transisi gerakan langkah cepat (fase melayang / ayunan tubuh).',
          'kaki kanan melangkah lebar ke depan dengan dorongan lari.',
          'transisi cepat kembali menuju frame pertama.',
        ]),
        'Badan sedikit condong ke depan dan langkah lebih lebar serta dinamis dibandingkan animasi berjalan.',
        'Gerakan kaki dan ayunan lengan harus terlihat jelas serta penuh tenaga.',
        'Pakaian, rambut, jubah, dan aksesori berkibar atau bergerak lebih dinamis mengikuti kecepatan lari apabila tersedia.',
        'Senjata atau perlengkapan tetap dipegang dengan stabil saat berlari dan TIDAK menyerang.',
        ...buildDirectionRules(true),
        ...buildReferenceConsistencyRules(),
        buildLoopRule(true),
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('BERLARI (run)'),
        '',
        formatOptionalInstructionLine(value, hasCustomValue),
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  attack: {
    type: 'attack',
    menuIndex: 4,
    displayName: 'Attack',
    animationHeading: 'SERANGAN (attack)',
    requiresValue: true,
    interactivePromptLabel: 'Masukkan jenis serangan, senjata, dan efek visual:',
    seamlessLoop: false,
    buildPrompt(value: string, _hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        ...buildDirectionRules(true),
        buildFourFrameSection([
          'ancang-ancang atau persiapan serangan yang sesuai dengan jenis senjata atau gaya serangan pada detail serangan.',
          'melakukan serangan utama secara tegas disertai efek visual sesuai deskripsi pengguna.',
          'gerakan lanjutan setelah serangan (follow-through) dengan sisa efek visual yang mulai memudar.',
          'kembali ke posisi siaga seperti gambar idle referensi.',
        ]),
        'Sesuaikan seluruh gerakan pada 4 kolom secara penuh dengan detail serangan pengguna tanpa menambahkan gerakan yang bertentangan dengan deskripsi.',
        'Arah serangan dan efek visual wajib mengikuti arah hadap karakter pada masing-masing baris.',
        'Pertahankan anatomi tangan, postur tubuh, serta posisi senjata atau bagian tubuh penyerang secara konsisten.',
        ...buildReferenceConsistencyRules(),
        'Efek serangan dan ayunan senjata tidak boleh keluar dari batas sel masing-masing.',
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('SERANGAN (attack)'),
        '',
        `Detail serangan: ${value}.`,
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  skill: {
    type: 'skill',
    menuIndex: 5,
    displayName: 'Skill',
    animationHeading: 'SKILL (skill)',
    requiresValue: true,
    interactivePromptLabel: 'Masukkan deskripsi skill dan efek visual:',
    seamlessLoop: false,
    buildPrompt(value: string, _hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        ...buildDirectionRules(true),
        buildFourFrameSection([
          'persiapan atau charging energi yang sesuai dengan deskripsi skill.',
          'mengeluarkan skill utama dengan pose tegas dan efek visual sesuai deskripsi pengguna.',
          'puncak efek skill dan gerakan lanjutan (follow-through).',
          'efek menghilang dan karakter kembali ke posisi siaga seperti gambar idle referensi.',
        ]),
        'Sesuaikan gerakan dan efek visual pada 4 kolom secara akurat dengan deskripsi skill pengguna tanpa menambahkan elemen yang bertentangan.',
        'Arah pelepasan skill dan efek visual wajib mengikuti arah hadap karakter pada masing-masing baris.',
        ...buildReferenceConsistencyRules(),
        'Efek skill dan partikel tidak boleh keluar dari batas sel masing-masing.',
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('SKILL (skill)'),
        '',
        `Detail skill: ${value}.`,
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  defend: {
    type: 'defend',
    menuIndex: 6,
    displayName: 'Defend',
    animationHeading: 'BERTAHAN (defend)',
    requiresValue: false,
    defaultValue: 'posisi bertahan yang kokoh menggunakan senjata, perisai, pelindung, atau kuda-kuda tubuh sesuai perlengkapan pada referensi',
    interactivePromptLabel: 'Masukkan detail animasi tambahan (opsional):',
    seamlessLoop: false,
    buildPrompt(value: string, hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        ...buildDirectionRules(true),
        buildFourFrameSection([
          'persiapan bertahan dengan merendahkan kuda-kuda dan mengangkat pertahanan.',
          'mengambil posisi pertahanan penuh menghadap arah hadap baris.',
          'menahan serangan (tubuh sedikit mengencang dan menahan dorongan dampak).',
          'kembali ke posisi siaga seperti gambar idle referensi.',
        ]),
        'Arah pertahanan wajib menghadap sesuai arah hadap karakter pada masing-masing baris.',
        ...buildReferenceConsistencyRules([
          'Gunakan hanya perlengkapan atau gaya bertahan yang sesuai dengan karakter referensi dan detail animasi.',
        ]),
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('BERTAHAN (defend)'),
        '',
        formatOptionalInstructionLine(value, hasCustomValue),
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  hurt: {
    type: 'hurt',
    menuIndex: 7,
    displayName: 'Hurt',
    animationHeading: 'TERKENA SERANGAN (hurt)',
    requiresValue: false,
    defaultValue: 'reaksi terhentak singkat saat menerima serangan lalu segera menstabilkan kuda-kuda',
    interactivePromptLabel: 'Masukkan detail animasi tambahan (opsional):',
    seamlessLoop: false,
    buildPrompt(value: string, hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        ...buildDirectionRules(true),
        buildFourFrameSection([
          'posisi awal sesaat sebelum dampak serangan.',
          'reaksi langsung saat terkena serangan (tubuh tersentak atau menegang).',
          'tubuh sedikit terdorong ke belakang atau kehilangan keseimbangan sementara.',
          'kembali ke posisi siaga seperti gambar idle referensi.',
        ]),
        'Pertahankan arah hadap karakter tetap terkunci pada arah baris meskipun tubuh terdorong.',
        ...buildReferenceConsistencyRules(),
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('TERKENA SERANGAN (hurt)'),
        '',
        formatOptionalInstructionLine(value, hasCustomValue),
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },

  death: {
    type: 'death',
    menuIndex: 8,
    displayName: 'Death',
    animationHeading: 'KEMATIAN (death)',
    requiresValue: false,
    defaultValue: 'animasi tumbang dramatis hingga terbaring tidak bergerak di tanah',
    interactivePromptLabel: 'Masukkan detail animasi tambahan (opsional):',
    seamlessLoop: false,
    buildPrompt(value: string, hasCustomValue: boolean, sizeSpec?: SpriteSizeSpec): string {
      const rules = [
        ...buildGridAndLayoutRules(sizeSpec),
        ...buildDirectionRules(true),
        buildFourFrameSection([
          'kehilangan keseimbangan setelah menerima serangan fatal.',
          'mulai terjatuh dengan lutut melemah dan tubuh condong.',
          'tubuh jatuh menghantam permukaan dengan pakaian/jubah mengikuti gravitasi.',
          'pose akhir tumbang tidak bergerak sepenuhnya.',
        ]),
        buildLoopRule(false),
        'Pertahankan arah hadap dan orientasi tubuh karakter tetap sesuai arah hadap baris pada semua frame.',
        ...buildReferenceConsistencyRules(),
        ...buildBoundsAndExportRules(),
      ];

      return [
        buildReferenceOpening('KEMATIAN (death)'),
        '',
        formatOptionalInstructionLine(value, hasCustomValue),
        '',
        'Aturan wajib:',
        formatBulletSection(rules),
      ].join('\n');
    },
  },
};
