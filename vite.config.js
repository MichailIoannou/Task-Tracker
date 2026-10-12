import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

const lucideIcons = [
  "arrow-left", "bold", "calendar", "check", "chevron-down", "chevron-up",
  "circle-check", "circle-dot", "clock", "code", "copy", "hash",
  "heading-1", "heading-2", "heading-3", "info", "italic", "keyboard",
  "link", "list", "list-ordered", "list-todo", "loader-2", "minus",
  "moon", "octagon-x", "plus", "quote", "settings", "square",
  "square-check", "square-code", "strikethrough", "sun", "tags", "timer",
  "trash-2", "triangle-alert", "type", "x",
];

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [tailwindcss(), sveltekit()],

  // Build-time flag for the phone layout: true in the Android build (Tauri sets
  // TAURI_ENV_PLATFORM) and in a browser preview started with `bun run dev:phone`.
  define: {
    __PHONE__: JSON.stringify(process.env.TAURI_ENV_PLATFORM === "android" || process.env.VITE_PHONE === "1"),
  },

  // Dev-only: pre-bundle every dependency the app imports up front, so the dev server does not
  // re-optimise mid-session (which reloads the page and breaks requests for the old bundle).
  // The svelte/* sub-paths are already added by vite-plugin-svelte. When the dev server reports
  // "new dependencies optimized", add the new import path here.
  optimizeDeps: {
    include: [
      "bits-ui",
      "svelte-sonner",
      "tailwind-variants",
      "cn",
      "devalue",
      "@lucide/svelte",
      ...lucideIcons.map((icon) => `@lucide/svelte/icons/${icon}`),
      "@tauri-apps/api/core",
      "@tauri-apps/api/event",
      "@tauri-apps/api/webviewWindow",
      "@tauri-apps/api/window",
      "@tauri-apps/plugin-dialog",
      "@tiptap/core",
      "@tiptap/extension-task-item",
      "@tiptap/extension-task-list",
      "@tiptap/markdown",
      "@tiptap/starter-kit",
      "@tiptap/suggestion",
    ],
  },

  // Dev-only: the SSR side (SvelteKit loads the route modules there even with ssr = false) pre-bundled
  // svelte/* into node_modules/.vite/deps_ssr, and that bundle was re-made mid-session. Svelte is
  // already in ssr.noExternal (vite-plugin-svelte), so leave it unbundled; Vite then loads it from
  // node_modules directly. Excluding "svelte" also covers its sub-paths (svelte/store, ...).
  ssr: {
    optimizeDeps: {
      exclude: ["svelte"],
    },
  },

  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`, and the docs and logs, which change
      //    constantly during development and would reload the running app
      // `.claude` holds the loop's state: the status line rewrites usage.json on every Claude Code turn
      ignored: [
        "**/src-tauri/**", "**/Project Overview/**", "**/logs/**", "**/Publish/**", "**/e2e/**",
        "**/.claude/**", "**/scripts/**", "**/.idea/**", "**/.run/**",
      ],
    },
  },
}));
