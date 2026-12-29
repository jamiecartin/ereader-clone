import { defineConfig } from "vite";

export default defineConfig({
  // Relative links, so the built site works from any folder, including the
  // /ereader-clone/ folder that GitHub Pages uses.
  base: "./",
  // Lists the licenses of the libraries inside the built site, which some of them require.
  build: { license: { fileName: "licenses.md" } },
  resolve: {
    // epub.js asks for JSZip by a different path than we do. Point both at one copy.
    alias: { "jszip/dist/jszip": "jszip" },
  },
});
