import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const ENV_CATEGORIES = ['ground', 'trees', 'rocks', 'plants', 'props', 'buildings'] as const;

function scanEnvironmentPngs(publicDir: string): string[] {
  const envRoot = path.join(publicDir, 'environment');
  const files: string[] = [];
  if (!fs.existsSync(envRoot)) return files;

  for (const cat of ENV_CATEGORIES) {
    const dir = path.join(envRoot, cat);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (entry.toLowerCase().endsWith('.png') && !entry.endsWith('.tmp.png')) {
        files.push(`${cat}/${entry}`);
      }
    }
  }
  files.sort();
  return files;
}

/**
 * Dynamically serves `/environment/manifest.json` during `vite dev` (scanning `public/environment/`
 * live on every request so newly dropped PNGs appear immediately on reload with zero 404 console spam)
 * and emits `dist/environment/manifest.json` during `vite build`.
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
        const files = scanEnvironmentPngs(publicDir);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ files }));
      });
    },
    generateBundle() {
      const files = scanEnvironmentPngs(publicDir);
      this.emitFile({
        type: 'asset',
        fileName: 'environment/manifest.json',
        source: JSON.stringify({ files }, null, 2),
      });
    },
  };
}

function scanSpritePngs(publicDir: string): Record<string, string[]> {
  const spritesRoot = path.join(publicDir, 'sprites');
  const folders: Record<string, string[]> = {};
  if (!fs.existsSync(spritesRoot)) return folders;

  for (const entry of fs.readdirSync(spritesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const dir = path.join(spritesRoot, entry.name);
    const pngs = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.png') && !f.endsWith('.tmp.png'))
      .sort();
    folders[entry.name] = pngs;
  }
  return folders;
}

/**
 * Dynamically serves `/sprites/manifest.json` during `vite dev` (scanning `public/sprites/<folder>/`
 * live on every request so newly added NPC/Monster PNGs appear immediately on reload with zero 404 errors)
 * and emits `dist/sprites/manifest.json` during `vite build`.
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
        const folders = scanSpritePngs(publicDir);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ folders }));
      });
    },
    generateBundle() {
      const folders = scanSpritePngs(publicDir);
      this.emitFile({
        type: 'asset',
        fileName: 'sprites/manifest.json',
        source: JSON.stringify({ folders }, null, 2),
      });
    },
  };
}

export default defineConfig({
  plugins: [environmentManifestPlugin(), spriteManifestPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
});
