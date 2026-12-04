import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

/** Stamps dist/sw.js with a deterministic 12-char SHA-256 build hash for cache busting. */
function stampServiceWorkerVersionPlugin(): Plugin {
  return {
    name: 'stamp-service-worker-version',
    closeBundle() {
      const swPath = path.join(DIST_DIR, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const hash = createHash('sha256');
      for (const relPath of [
        'index.html',
        'manifest.webmanifest',
        'offline.html',
      ]) {
        const candidatePath = path.join(DIST_DIR, relPath);
        if (fs.existsSync(candidatePath)) {
          hash.update(relPath);
          hash.update(fs.readFileSync(candidatePath));
        }
      }

      const swVersion = hash.digest('hex').slice(0, 12);
      const swContent = fs.readFileSync(swPath, 'utf8');
      fs.writeFileSync(
        swPath,
        swContent.replaceAll('__CS_SW_VERSION__', swVersion),
        'utf8'
      );
    },
  };
}

export default defineConfig({
  root: __dirname,
  plugins: [react(), tailwindcss(), stampServiceWorkerVersionPlugin()],
  build: {
    outDir: DIST_DIR,
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: false,
    ws: false,
  },
});
