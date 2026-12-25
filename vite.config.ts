import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes dist/sw.js with the list of built files, so the app works offline after the first visit. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    const files = walk('dist').filter((f) => !f.endsWith('sw.js')).sort(), hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(f));
    const urls = files.map((f) => '/' + relative('dist', f)).map((f) => (f === '/index.html' ? '/' : f));
    writeFileSync('dist/sw.js', readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(urls)));
  },
});

export default defineConfig({ plugins: [react(), offline()], build: { target: 'es2022', chunkSizeWarningLimit: 4000 } });
