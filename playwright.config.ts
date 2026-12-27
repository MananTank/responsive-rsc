import { defineConfig } from "@playwright/test";

const port = 4173;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 20_000,
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  webServer: {
    command: `pnpm build && next build e2e && next start e2e -p ${port}`,
    url: `http://localhost:${port}/other`,
    timeout: 120_000,
  },
});
