import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const ENV_CATEGORIES = ['ground', 'trees', 'rocks', 'plants', 'props', 'buildings'] as const;
const ENV_IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;
const ENV_EXT_PRIORITY: Record<string, number> = {
  '.png': 0,
  '.webp': 1,
  '.jpeg': 2,
  '.jpg': 3,
};

function scanEnvironmentAssets(publicDir: string): string[] {
  const envRoot = path.join(publicDir, 'environment');
  const files: string[] = [];
  if (!fs.existsSync(envRoot)) return files;

  for (const cat of ENV_CATEGORIES) {
    const dir = path.join(envRoot, cat);
    if (!fs.existsSync(dir)) continue;
    const byStem = new Map<string, { file: string; prio: number }>();
    for (const entry of fs.readdirSync(dir)) {
      const lower = entry.toLowerCase();
      if (!ENV_IMAGE_EXT_RE.test(lower) || lower.includes('.tmp.')) continue;
      const ext = path.extname(lower);
      const stem = lower.slice(0, -ext.length);
      const prio = ENV_EXT_PRIORITY[ext] ?? 9;
      const existing = byStem.get(stem);
      if (!existing || prio < existing.prio) {
        byStem.set(stem, { file: entry, prio });
      }
    }
    for (const { file } of byStem.values()) {
      files.push(`${cat}/${file}`);
    }
  }
  files.sort();
  return files;
}

/**
 * Dynamically serves `/environment/manifest.json` during `vite dev` (scanning `public/environment/`
 * live on every request so newly dropped PNG/JPEG/WebP textures appear immediately on reload with
 * zero 404 console spam) and emits `dist/environment/manifest.json` during `vite build`.
 */
function environmentManifestPlugin(): Plugin {
  let publicDir = path.resolve(process.cwd(), 'public');
  return {
    name: 'hd2d-environment-manifest',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    configureServer(server) {
      server.middlewares.use('/environment/manifest.json', (_req, res) => {
        const files = scanEnvironmentAssets(publicDir);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ files }));
      });
    },
    generateBundle() {
      const files = scanEnvironmentAssets(publicDir);
      this.emitFile({
        type: 'asset',
        fileName: 'environment/manifest.json',
        source: JSON.stringify({ files }, null, 2),
      });
    },
  };
}

function scanSpriteManifest(publicDir: string): {
  folders: Record<string, string[]>;
  clipManifests: Record<string, string>;
} {
  const spritesRoot = path.join(publicDir, 'sprites');
  const folders: Record<string, string[]> = {};
  const clipManifests: Record<string, string> = {};
  if (!fs.existsSync(spritesRoot)) return { folders, clipManifests };

  for (const entry of fs.readdirSync(spritesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const dir = path.join(spritesRoot, entry.name);
    const entries = fs.readdirSync(dir);
    const pngs = entries
      .filter((f) => f.toLowerCase().endsWith('.png') && !f.endsWith('.tmp.png'))
      .sort();
    folders[entry.name] = pngs;

    const preferredClipJson = `${entry.name}_clips.json`;
    if (entries.includes(preferredClipJson)) {
      clipManifests[entry.name] = preferredClipJson;
    } else if (entries.includes('clips.json')) {
      clipManifests[entry.name] = 'clips.json';
    }
  }
  return { folders, clipManifests };
}

/**
 * Dynamically serves `/sprites/manifest.json` during `vite dev` (scanning `public/sprites/<folder>/`
 * live on every request so newly added NPC/Monster PNGs and clip manifests appear immediately on
 * reload with zero 404 errors) and emits `dist/sprites/manifest.json` during `vite build`.
 */
function spriteManifestPlugin(): Plugin {
  let publicDir = path.resolve(process.cwd(), 'public');
  return {
    name: 'hd2d-sprite-manifest',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    configureServer(server) {
      server.middlewares.use('/sprites/manifest.json', (_req, res) => {
        const manifest = scanSpriteManifest(publicDir);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(manifest));
      });
    },
    generateBundle() {
      const manifest = scanSpriteManifest(publicDir);
      this.emitFile({
        type: 'asset',
        fileName: 'sprites/manifest.json',
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

export default defineConfig({
  plugins: [environmentManifestPlugin(), spriteManifestPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          if (id.includes('node_modules/pixelfx')) {
            return 'pixelfx-vendor';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
