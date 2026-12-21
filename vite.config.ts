import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function normalizeBasePath(raw?: string): string {
  if (!raw || raw === '/') return '/';
  let b = raw.trim();
  if (!b.startsWith('/')) b = `/${b}`;
  if (!b.endsWith('/')) b = `${b}/`;
  return b;
}

function githubPagesSpaPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'github-pages-spa-routes',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const rootOut = path.resolve(outDir);
      const indexHtml = path.join(rootOut, 'index.html');
      if (!fs.existsSync(indexHtml)) return;

      // Ensure .nojekyll exists so GitHub Pages serves _app/ directory
      fs.writeFileSync(path.join(rootOut, '.nojekyll'), '');

      // Copy index.html to 404.html and static route folders so direct deep links return HTTP 200
      fs.copyFileSync(indexHtml, path.join(rootOut, '404.html'));
      for (const route of ['weapons', 'items', 'changelog', 'cards']) {
        const dir = path.join(rootOut, route);
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(indexHtml, path.join(dir, 'index.html'));
      }
    },
  };
}

export default defineConfig({
  base: normalizeBasePath(process.env.VITE_BASE_PATH),
  plugins: [react(), tailwindcss(), githubPagesSpaPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
});
