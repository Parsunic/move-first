import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const local = '/opt/pw-browsers/chromium';
export default defineConfig({
  testDir: 'e2e', timeout: 30_000, fullyParallel: true, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off', serviceWorkers: 'block' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: existsSync(local) ? { executablePath: local } : {} } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
