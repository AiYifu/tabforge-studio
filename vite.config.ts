import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import * as fs from 'node:fs';
import * as path from 'node:path';

function copyDirRecursive(src: string, dst: string): void {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function syncAlphaTabAssetsPlugin(): Plugin {
  const syncAssets = () => {
    const srcDist = path.resolve(__dirname, 'node_modules/@coderline/alphatab/dist');
    const pubTarget = path.resolve(__dirname, 'public/alphatab');
    if (!fs.existsSync(srcDist)) return;

    fs.mkdirSync(pubTarget, { recursive: true });

    // Copy Bravura fonts
    const fontSrc = path.join(srcDist, 'font');
    if (fs.existsSync(fontSrc)) {
      copyDirRecursive(fontSrc, path.join(pubTarget, 'font'));
    }

    // Copy built-in General MIDI SoundFont (sonivox.sf2 / sf3)
    const sfSrc = path.join(srcDist, 'soundfont');
    if (fs.existsSync(sfSrc)) {
      copyDirRecursive(sfSrc, path.join(pubTarget, 'soundfont'));
    }

    // Copy worker, audio worklet, and core runtime scripts
    for (const fileName of [
      'alphaTab.js',
      'alphaTab.min.js',
      'alphaTab.mjs',
      'alphaTab.min.mjs',
      'alphaTab.core.mjs',
      'alphaTab.core.min.mjs',
      'alphaTab.worker.mjs',
      'alphaTab.worker.min.mjs',
      'alphaTab.worklet.mjs',
      'alphaTab.worklet.min.mjs',
    ]) {
      const f = path.join(srcDist, fileName);
      if (fs.existsSync(f)) {
        fs.copyFileSync(f, path.join(pubTarget, fileName));
      }
    }
  };

  return {
    name: 'sync-alphatab-assets',
    buildStart() {
      syncAssets();
    },
    configureServer() {
      syncAssets();
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), syncAlphaTabAssetsPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
