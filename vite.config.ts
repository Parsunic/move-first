import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes dist/sw.js with the list of built files, so the app works offline after the first visit. */
const offline = (dist = 'dist'): Plugin => ({
  name: 'offline',
  apply: 'build',
  configResolved(c) { dist = c.build.outDir; },
  closeBundle() {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    const files = walk(dist).filter((f) => !f.endsWith('sw.js')).sort(), hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(f));
    const urls = files.map((f) => '/' + relative(dist, f)).map((f) => (f === '/index.html' ? '/' : f));
    writeFileSync(join(dist, 'sw.js'), readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(urls)));
  },
});

/** Serves Stockfish at /engine. The script finds the wasm file next to it by name, so neither gets a hash. */
const ENGINE: Record<string, [file: string, type: string]> = {
  '/engine/stockfish.js': ['node_modules/stockfish/bin/stockfish-19-lite-single.js', 'text/javascript'],
  '/engine/stockfish.wasm': ['node_modules/stockfish/bin/stockfish-19-lite-single.wasm', 'application/wasm'],
  '/engine/COPYING.txt': ['node_modules/stockfish/Copying.txt', 'text/plain'],
};
const stockfish = (): Plugin => ({
  name: 'stockfish',
  configureServer(server) {
    server.middlewares.use((req, res, next) => { const f = ENGINE[req.url?.split('?')[0] ?? '']; if (!f) return next(); res.setHeader('Content-Type', f[1]); res.end(readFileSync(f[0])); });
  },
  generateBundle() { for (const [url, [file]] of Object.entries(ENGINE)) this.emitFile({ type: 'asset', fileName: url.slice(1), source: readFileSync(file) }); },
});

export default defineConfig({ plugins: [react(), stockfish(), offline()], build: { target: 'es2022', chunkSizeWarningLimit: 4000 } });
