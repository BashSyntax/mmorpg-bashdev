import { spawn } from 'node:child_process';

export interface ClipboardResult {
  readonly copied: boolean;
  readonly method?: string;
  readonly reason?: string;
}

interface ClipboardCommand {
  readonly command: string;
  readonly args: readonly string[];
}

function getPlatformClipboardCommands(platform: NodeJS.Platform): ClipboardCommand[] {
  switch (platform) {
    case 'darwin':
      return [{ command: 'pbcopy', args: [] }];
    case 'win32':
      return [{ command: 'clip', args: [] }];
    case 'linux':
      return [
        { command: 'wl-copy', args: [] },
        { command: 'xclip', args: ['-selection', 'clipboard'] },
        { command: 'xsel', args: ['--clipboard', '--input'] },
      ];
    default:
      return [];
  }
}

function runClipboardCommand(cmd: ClipboardCommand, text: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const child = spawn(cmd.command, cmd.args, {
        stdio: ['pipe', 'ignore', 'ignore'],
      });

      let settled = false;
      const finish = (ok: boolean) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };

      child.on('error', () => finish(false));
      child.on('close', (code) => finish(code === 0));

      child.stdin.on('error', () => finish(false));
      child.stdin.end(text, 'utf8');
    } catch {
      resolve(false);
    }
  });
}

/**
 * Copies text to the OS clipboard using native platform tools.
 * Never throws; returns a fallback status if clipboard access is unavailable.
 */
export async function copyToClipboard(text: string): Promise<ClipboardResult> {
  const commands = getPlatformClipboardCommands(process.platform);

  if (commands.length === 0) {
    return {
      copied: false,
      reason: `Platform "${process.platform}" tidak memiliki utilitas clipboard bawaan yang didukung.`,
    };
  }

  for (const cmd of commands) {
    const ok = await runClipboardCommand(cmd, text);
    if (ok) {
      return { copied: true, method: cmd.command };
    }
  }

  return {
    copied: false,
    reason:
      'Utilitas clipboard tidak tersedia atau tidak dapat diakses di lingkungan terminal ini. Anda tetap dapat menyalin prompt dari output terminal atau file .txt yang tersimpan.',
  };
}

