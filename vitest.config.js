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
  },
});
