import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// The unit tests get their own config instead of vite.config.js: the sveltekit() plugin there
// rewrites `.svelte-kit/` when it starts, which reloads the app running in `tauri dev`.
// The plain svelte plugin compiles the runes in `*.svelte.ts`; `$lib` is what the tests use of SvelteKit.
// A test that needs more of it (`$app/...`) gets an alias or a mock here.
export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: { $lib: fileURLToPath(new URL("./src/lib", import.meta.url)) },
  },
  define: {
    __PHONE__: "false",
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Keeps transformed modules on disk between runs (Vitest's doctor suggests it): repeated runs skip
    // most of the transform. The cache is node_modules/.vitest-cache (gone with a reinstall);
    // `bunx vitest run --clearCache` empties it.
    fsModuleCache: true,
  },
});
