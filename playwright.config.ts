import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const local = '/opt/pw-browsers/chromium';
export default defineConfig({
  testDir: 'e2e', timeout: 30_000, fullyParallel: true, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off', serviceWorkers: 'block' },
  webServer: [
    { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
    // The same app with accounts switched on. The tests stand in for the server, so no real project is used.
    { command: 'npx vite build --outDir dist-sync --logLevel error && npx vite preview --outDir dist-sync --port 4174 --strictPort --bypass-lock', port: 4174, reuseExistingServer: true, env: { VITE_SUPABASE_URL: 'https://accounts.test', VITE_SUPABASE_KEY: 'public-test-key' } },
  ],
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: existsSync(local) ? { executablePath: local } : {} } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
