// Browser test of the built release (npm run e2e:release). Needs network access for jsDelivr and Google Fonts.
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'release.spec.ts',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5199', trace: 'off' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: { command: 'node scripts/preview-release.mjs', url: 'http://localhost:5199', reuseExistingServer: false, timeout: 30_000 }
})
