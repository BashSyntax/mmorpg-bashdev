import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { copyToClipboard } from './clipboard.ts';
import { generatePrompt, getAnimationConfig, normalizeAnimationType } from './generator.ts';
import { parseSpriteSize } from './size.ts';
import { savePromptToFile } from './storage.ts';
import { ANIMATION_TEMPLATES } from './templates.ts';
import {
  PromptValidationError,
  SUPPORTED_ANIMATION_TYPES,
  type AnimationType,
  type SpriteSizeSpec,
} from './types.ts';

interface ParsedCliArgs {
  readonly help: boolean;
  readonly copy: boolean;
  readonly size?: string;
  readonly positional: string[];
}

function parseCliArgs(argv: readonly string[]): ParsedCliArgs {
  let help = false;
  let copy = false;
  let size: string | undefined;
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--copy' || arg === '-c') {
      copy = true;
    } else if (arg.startsWith('--size=')) {
      size = arg.slice('--size='.length);
    } else if (arg === '--size' || arg === '-s') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new PromptValidationError(
          `Flag "${arg}" membutuhkan nilai ukuran (contoh: --size=128, --size=boss, --size=128x160).`,
        );
      }
      size = next;
      i++;
    } else {
      positional.push(arg);
    }
  }

  return { help, copy, size, positional };
}

function printHelp(): void {
  console.log(`SPRITE SHEET PROMPT GENERATOR

Penggunaan:
  npm run generate:prompt
  npm run generate:prompt -- <type> "<value>"
  npm run generate:prompt -- <type> "<value>" --size=<ukuran>
  npm run generate:prompt -- <type> "<value>" --copy

Jenis animasi yang didukung:
  idle    (wajib value)    Deskripsi lengkap karakter (MASTER REFERENCE)
  walk    (opsional)       Detail gerakan berjalan
  run     (opsional)       Detail gerakan berlari
  attack  (wajib value)    Jenis senjata, gerakan serangan, dan efek visual
  skill   (wajib value)    Deskripsi skill dan efek visual
  defend  (opsional)       Detail gerakan bertahan
  hurt    (opsional)       Detail reaksi terkena serangan
  death   (opsional)       Detail animasi kematian

Opsi:
  -s, --size    Ukuran sel sprite (opsional; default = karakter biasa)
                Preset: normal, large (96x96), boss (128x128), giant (256x256)
                Custom piksel per sel: 64, 96, 128, 192, 256, atau WxH (mis. 128x160)
  -c, --copy    Salin hasil prompt ke clipboard secara otomatis
  -h, --help    Tampilkan panduan penggunaan

Contoh:
  npm run generate:prompt -- idle "Ksatria muda zirah perak, helm berjambul merah, jubah merah, memegang pedang dan perisai"
  npm run generate:prompt -- idle "Orc Warlord raksasa bertanduk, zirah hitam, memegang kapak perang raksasa" --size=boss
  npm run generate:prompt -- attack "Hantaman kapak perang raksasa dengan gelombang kejut api" --size=128
  npm run generate:prompt -- idle "Naga kuno bersayap lebar" --size=256x192
  npm run generate:prompt -- walk
  npm run generate:prompt -- skill "Mengeluarkan bola api dengan efek partikel merah dan oranye"
  npm run generate:prompt -- death`);
}

function printMenu(): void {
  console.log('');
  console.log('SPRITE SHEET PROMPT GENERATOR');
  console.log('');
  for (const type of SUPPORTED_ANIMATION_TYPES) {
    const cfg = ANIMATION_TEMPLATES[type];
    console.log(`${cfg.menuIndex}. ${cfg.displayName}`);
  }
  console.log('');
}

function resolveMenuSelection(rawSelection: string): AnimationType {
  const trimmed = rawSelection.trim();
  if (/^\d+$/.test(trimmed)) {
    const index = Number(trimmed);
    const matched = SUPPORTED_ANIMATION_TYPES.find(
      (t) => ANIMATION_TEMPLATES[t].menuIndex === index,
    );
    if (matched) return matched;
    throw new PromptValidationError(
      `Pilihan "${trimmed}" tidak valid. Masukkan angka 1-${SUPPORTED_ANIMATION_TYPES.length} atau nama animasi (${SUPPORTED_ANIMATION_TYPES.join(', ')}).`,
    );
  }
  return normalizeAnimationType(trimmed);
}

function printGeneratedResult(prompt: string, savedRelativePath: string): void {
  const divider = '='.repeat(72);
  console.log('');
  console.log(divider);
  console.log('HASIL PROMPT SPRITE SHEET');
  console.log(divider);
  console.log(prompt);
  console.log(divider);
  console.log(`File tersimpan di: ${savedRelativePath}`);
}

async function handleClipboardCopy(prompt: string): Promise<void> {
  const result = await copyToClipboard(prompt);
  if (result.copied) {
    console.log(`Prompt berhasil disalin ke clipboard (${result.method}).`);
  } else {
    console.log(`[Fallback Clipboard] ${result.reason}`);
  }
}

interface PromptReader {
  ask(question: string): Promise<string | null>;
  close(): void;
}

/**
 * Creates a line reader that works cleanly in both interactive TTY terminals
 * (using native readline editing) and piped/non-TTY stdin (buffering all lines
 * before EOF so multi-step interactive flows never drop input).
 */
function createPromptReader(): PromptReader {
  if (input.isTTY) {
    const rl = readline.createInterface({ input, output });
    let closed = false;
    rl.on('close', () => {
      closed = true;
    });

    return {
      async ask(question: string): Promise<string | null> {
        if (closed) return null;
        try {
          return await rl.question(question);
        } catch {
          return null;
        }
      },
      close(): void {
        rl.close();
      },
    };
  }

  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  const bufferedLines: string[] = [];
  const waitingResolvers: Array<(line: string | null) => void> = [];
  let eof = false;

  rl.on('line', (line) => {
    const resolver = waitingResolvers.shift();
    if (resolver) {
      resolver(line);
    } else {
      bufferedLines.push(line);
    }
  });

  rl.on('close', () => {
    eof = true;
    while (waitingResolvers.length > 0) {
      waitingResolvers.shift()?.(null);
    }
  });

  return {
    ask(question: string): Promise<string | null> {
      output.write(question);
      if (bufferedLines.length > 0) {
        const nextLine = bufferedLines.shift()!;
        output.write(`${nextLine}\n`);
        return Promise.resolve(nextLine);
      }
      if (eof) {
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        waitingResolvers.push((line) => {
          if (line !== null) output.write(`${line}\n`);
          resolve(line);
        });
      });
    },
    close(): void {
      rl.close();
    },
  };
}

async function runInteractiveMode(autoCopy: boolean, initialSize?: string): Promise<void> {
  const reader = createPromptReader();

  try {
    printMenu();

    let selectedType: AnimationType | null = null;
    while (!selectedType) {
      const answer = await reader.ask('Pilih jenis animasi: ');
      if (answer === null) {
        throw new PromptValidationError('Input dibatalkan sebelum memilih jenis animasi.');
      }

      try {
        selectedType = resolveMenuSelection(answer);
      } catch (err) {
        if (err instanceof PromptValidationError) {
          console.error(`Error: ${err.message}`);
        } else {
          throw err;
        }
      }
    }

    const config = getAnimationConfig(selectedType);
    let valueInput = '';

    while (true) {
      const answer = await reader.ask(`${config.interactivePromptLabel} `);
      if (answer === null) {
        if (config.requiresValue) {
          throw new PromptValidationError(
            `Input dibatalkan. Parameter value wajib diisi untuk animasi "${selectedType}".`,
          );
        }
        valueInput = '';
        break;
      }

      const trimmed = answer.trim();
      if (config.requiresValue && trimmed.length === 0) {
        console.error(
          `Error: Parameter value wajib diisi untuk animasi "${selectedType}". Silakan coba lagi.`,
        );
        continue;
      }

      valueInput = trimmed;
      break;
    }

    let sizeInput: string | undefined = initialSize;
    let sizeSpec: SpriteSizeSpec | undefined =
      initialSize !== undefined ? parseSpriteSize(initialSize) : undefined;

    if (initialSize === undefined) {
      while (true) {
        const answer = await reader.ask(
          'Ukuran sprite/sel (opsional, Enter=default, contoh: large, boss, giant, 128, 128x160): ',
        );
        if (answer === null || answer.trim().length === 0) {
          sizeInput = undefined;
          sizeSpec = undefined;
          break;
        }
        try {
          sizeSpec = parseSpriteSize(answer);
          sizeInput = answer.trim();
          break;
        } catch (err) {
          if (err instanceof PromptValidationError) {
            console.error(`Error: ${err.message}`);
          } else {
            throw err;
          }
        }
      }
    }

    const prompt = generatePrompt(selectedType, valueInput, { size: sizeInput });
    const saved = await savePromptToFile(selectedType, prompt, valueInput, undefined, sizeSpec);
    printGeneratedResult(prompt, saved.relativePath);

    if (autoCopy) {
      await handleClipboardCopy(prompt);
    } else {
      const copyAnswer = await reader.ask('Salin prompt ke clipboard? (y/N): ');
      if (copyAnswer && /^(y|ya|yes)$/i.test(copyAnswer.trim())) {
        await handleClipboardCopy(prompt);
      }
    }
  } finally {
    reader.close();
  }
}

async function runDirectMode(args: ParsedCliArgs): Promise<void> {
  const [rawType, ...valueParts] = args.positional;
  const rawValue = valueParts.join(' ').trim();

  const validType = normalizeAnimationType(rawType);
  const sizeSpec = parseSpriteSize(args.size);
  const prompt = generatePrompt(validType, rawValue, { size: args.size });
  const saved = await savePromptToFile(validType, prompt, rawValue, undefined, sizeSpec);

  printGeneratedResult(prompt, saved.relativePath);

  if (args.copy) {
    await handleClipboardCopy(prompt);
  }
}

async function main(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));

  if (parsed.help) {
    printHelp();
    return;
  }

  if (parsed.positional.length === 0) {
    await runInteractiveMode(parsed.copy, parsed.size);
    return;
  }

  await runDirectMode(parsed);
}

main().catch((err: unknown) => {
  if (err instanceof PromptValidationError) {
    console.error(`\n[Validasi Error] ${err.message}`);
    console.error('Jalankan "npm run generate:prompt -- --help" untuk melihat panduan penggunaan.\n');
    process.exit(1);
  }

  const message = err instanceof Error ? err.message : String(err);
  console.error(`\n[Error] Gagal menjalankan Sprite Sheet Prompt Generator: ${message}\n`);
  process.exit(1);
});
