import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  // Browser tests share one isolated SQLite DB; serialize writes between specs.
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3210', trace: 'retain-on-failure' },
  webServer: {
    command: 'node --import tsx tests/start-server.ts',
    url: 'http://127.0.0.1:3210',
    reuseExistingServer: false,
    timeout: 120000,
  },
})
