import path from "node:path";
import { rm } from "node:fs/promises";
import { generateSW } from "workbox-build";

const outputDirectory = path.resolve("dist/public");
const serviceWorkerPath = path.join(outputDirectory, "sw.js");
await rm(serviceWorkerPath, { force: true });
const result = await generateSW({
  globDirectory: outputDirectory,
  swDest: serviceWorkerPath,
  globPatterns: ["assets/*.{js,css}", "icons/*.png", "registerSW.js", "manifest.webmanifest"],
  dontCacheBustURLsMatching: /^assets\//,
  skipWaiting: true,
  clientsClaim: true,
  cleanupOutdatedCaches: true,
  runtimeCaching: [
    {
      urlPattern: ({ request }) => request.mode === "navigate",
      handler: "NetworkOnly",
    },
  ],
});

console.log(`Service worker ready: ${result.count} precached entries.`);
