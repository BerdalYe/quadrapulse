import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Writes dist/sw.js with a precache list of every built file (offline PWA).
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'qp-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else if (!f.endsWith('sw.js') && !f.endsWith('.map')) files.push('./' + relative(outDir, p).split('\\').join('/'));
        }
      };
      walk(outDir);
      const version = Date.now().toString(36);
      const tpl = readFileSync('src/sw-template.js', 'utf8');
      writeFileSync(join(outDir, 'sw.js'), tpl.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
    }
  };
}

export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
  plugins: [serviceWorker()],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 600000 }
} as any);
