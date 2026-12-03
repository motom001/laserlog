import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://localhost:4173',
    // Tests start as someone who has seen the tours (it starts by itself on a first visit) and shows surveys as a
    // list (the sketch is the default); the tests of the tour and the sketch start from there on their own.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:4173',
          localStorage: [
            { name: 'laserlog.tour', value: 'seen' },
            { name: 'laserlog.sketchTour', value: 'seen' },
            { name: 'laserlog.shapeTour', value: 'seen' },
            { name: 'laserlog.connectExplained', value: 'seen' },
            { name: 'laserlog.v1', value: '{"surveyView":"list"}' },
          ],
        },
      ],
    },
    ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: !process.env.CI },
});
