import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {defineConfig} from 'vite';

export default defineConfig({
    base: './',
    plugins: [react(), tailwindcss(), {
      name: 'pdfjs-resources',
      apply: 'build',
      generateBundle() {
        const packagePath = path.resolve(__dirname, 'node_modules', 'pdfjs-dist');
        for (const directory of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
          for (const file of readdirSync(path.join(packagePath, directory))) {
            this.emitFile({
              type: 'asset',
              fileName: `pdfjs/${directory}/${file}`,
              source: readFileSync(path.join(packagePath, directory, file)),
            });
          }
        }
        this.emitFile({ type: 'asset', fileName: 'pdfjs/LICENSE', source: readFileSync(path.join(packagePath, 'LICENSE')) });
      },
    }, {
      name: 'offline-web-shell',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const template = readFileSync(path.resolve(__dirname, 'src/offline-worker.js'), 'utf8');
          const publicDirectory = path.resolve(__dirname, 'public');
          const publicFiles = readdirSync(publicDirectory, { recursive: true, withFileTypes: true })
            .filter(file => file.isFile())
            .map(file => path.relative(publicDirectory, path.join(file.parentPath, file.name)).split(path.sep).join('/'));
          const files = [...new Set([...Object.keys(bundle), ...publicFiles])].sort();
          const hash = createHash('sha256').update(template);
          for (const file of files) {
            const output = bundle[file];
            hash.update(file).update(output?.type === 'chunk' ? output.code : output?.source ?? readFileSync(path.join(publicDirectory, file)));
          }
          const version = hash.digest('hex').slice(0, 16);
          this.emitFile({
            type: 'asset',
            fileName: 'offline-worker.js',
            source: `const VERSION = ${JSON.stringify(version)};\nconst FILES = ${JSON.stringify(files)};\n${template}`,
          });
        },
      },
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ['recharts'],
            motion: ['motion'],
            icons: ['lucide-react'],
            xlsx: ['xlsx'],
          },
        },
      },
    },
});
