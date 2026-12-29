import { defineConfig, devices } from "@playwright/test";

// The tests run against the built site, in the same folder name GitHub Pages will use.
const address = "http://localhost:4173/ereader-clone/";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL: address },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run preview -- --base /ereader-clone/ --port 4173 --strictPort",
    url: address,
    reuseExistingServer: !process.env.CI,
  },
});
