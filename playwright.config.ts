import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://127.0.0.1:4178/hanoi-2027/' },
  projects: [
    { name: '375x812', use: { ...devices['iPhone SE'], defaultBrowserType: 'chromium', viewport: { width: 375, height: 812 } } },
    { name: '390x844', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', viewport: { width: 390, height: 844 } } },
    { name: '768x1024', use: { viewport: { width: 768, height: 1024 } } },
    { name: '1440x900', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'node tests/serve.mjs',
    url: 'http://127.0.0.1:4178/hanoi-2027/',
  },
})
