import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AnimationType, SpriteSizeSpec } from './types.ts';

export interface SavedPromptFile {
  readonly absolutePath: string;
  readonly relativePath: string;
  readonly fileName: string;
}

export const DEFAULT_PROMPTS_DIR = path.resolve(process.cwd(), 'prompts');

function formatTimestamp(date: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const y = date.getFullYear();
  const mo = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const s = pad(date.getSeconds());
  return `${y}${mo}${d}-${h}${mi}${s}`;
}

function slugifyValue(raw?: string): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

/**
 * Automatically saves a generated prompt to `prompts/<type>/<unique-name>.txt`.
 * Uses exclusive file creation (`wx`) with a random hex suffix to ensure existing
 * prompt files are never overwritten.
 */
export async function savePromptToFile(
  type: AnimationType,
  promptText: string,
  value?: string,
  promptsRootDir: string = DEFAULT_PROMPTS_DIR,
  sizeSpec?: SpriteSizeSpec,
): Promise<SavedPromptFile> {
  const targetDir = path.join(promptsRootDir, type);
  await fs.mkdir(targetDir, { recursive: true });

  const timestamp = formatTimestamp(new Date());
  const sizeTag = sizeSpec ? `${sizeSpec.frameWidth}x${sizeSpec.frameHeight}` : '';
  const slug = slugifyValue(value);
  const content = promptText.endsWith('\n') ? promptText : `${promptText}\n`;

  for (let attempt = 0; attempt < 10; attempt++) {
    const uniqueSuffix = crypto.randomBytes(2).toString('hex');
    const nameParts = [type, timestamp];
    if (sizeTag) nameParts.push(sizeTag);
    if (slug) nameParts.push(slug);
    nameParts.push(uniqueSuffix);

    const fileName = `${nameParts.join('-')}.txt`;
    const absolutePath = path.join(targetDir, fileName);

    try {
      const handle = await fs.open(absolutePath, 'wx');
      try {
        await handle.writeFile(content, 'utf8');
      } finally {
        await handle.close();
      }

      return {
        absolutePath,
        relativePath: path.relative(process.cwd(), absolutePath),
        fileName,
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EEXIST') {
        continue;
      }
      throw err;
    }
  }

  throw new Error(`Gagal membuat nama file unik di direktori ${targetDir}.`);
}

