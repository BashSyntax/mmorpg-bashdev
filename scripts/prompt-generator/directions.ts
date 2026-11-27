import type { DirectionSpec } from './types.ts';

/**
 * Standard 8-direction (8-POV) row order matching `src/entities/Direction8.ts`.
 * Row 1..8 (top to bottom) is strictly identical across all animation sprite sheets.
 */
export const DIRECTION_ROWS: readonly DirectionSpec[] = [
  { row: 1, code: 'S', labelId: 'Hadap Depan', labelEn: 'South / S', isBackView: false },
  { row: 2, code: 'SW', labelId: 'Hadap Serong Depan-Kiri', labelEn: 'South-West / SW', isBackView: false },
  { row: 3, code: 'W', labelId: 'Hadap Kiri', labelEn: 'West / W', isBackView: false },
  { row: 4, code: 'NW', labelId: 'Hadap Serong Belakang-Kiri', labelEn: 'North-West / NW', isBackView: true },
  { row: 5, code: 'N', labelId: 'Hadap Belakang', labelEn: 'North / N', isBackView: true },
  { row: 6, code: 'NE', labelId: 'Hadap Serong Belakang-Kanan', labelEn: 'North-East / NE', isBackView: true },
  { row: 7, code: 'E', labelId: 'Hadap Kanan', labelEn: 'East / E', isBackView: false },
  { row: 8, code: 'SE', labelId: 'Hadap Serong Depan-Kanan', labelEn: 'South-East / SE', isBackView: false },
] as const;

export const DIRECTION_SHORT_SEQUENCE = DIRECTION_ROWS.map((d) => d.code).join(', ');

/**
 * Renders the canonical 8-row direction list for inclusion in generated prompts.
 */
export function formatDirectionOrderList(indent = '  '): string {
  return DIRECTION_ROWS.map(
    (d) => `${indent}${d.row}. Baris ${d.row}: ${d.labelId} (${d.labelEn}).`,
  ).join('\n');
}

/**
 * Shared back-view lock rule for rows 4, 5, and 6 (NW, N, NE).
 */
export const BACK_VIEW_LOCK_RULE =
  'Khusus baris 4, 5, dan 6 (NW, N, NE), karakter wajib tetap memperlihatkan bagian punggung pada seluruh 4 kolom; jika karakter memiliki jubah, tas, sayap, atau perlengkapan punggung, bagian belakangnya harus selalu terlihat jelas.';

