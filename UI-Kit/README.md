# UI Kit

One source of truth for visual elements of any program: a component library (the **kit**) and a showcase app
that displays it. Built on the same stack as Task Tracker, its first project (Tauri 2 + SvelteKit + Svelte 5 + Tailwind v4 + shadcn-svelte);
`src/app.css` and `src/themes/*` are copies of the app's theme CSS, so elements render the same.
Task Tracker (the first project that uses it) is not changed and does not use the kit yet.

## Run

```sh
bun install
bun run dev          # showcase in the browser at http://127.0.0.1:1430 (saving works through the dev server)
bun run tauri dev    # the same as a desktop window (saving works through the save_kit_files command)
bun run build        # static production build in build/
bunx vite preview    # the built showcase at http://127.0.0.1:1430, with the same save/import endpoints
```

Port 1430, so it can run next to Task Tracker (1420).

## Kit format

Full format, component contract and the audit against the task note: [KIT.md](KIT.md).

```
kits/kit/               the active kit (edited and saved by the showcase)
  manifest.json         the element names this kit provides (name, category, kind, description, usedIn per project)
  values/fonts.json     font families and the size scale (plain values, no component)
  values/colors.json    colours per scheme (nord, catppuccin, islands) and mode (dark, light):
                        roles (background, foreground, ...), swatches nord0..15, swatch text colours
  values/components.json design values of the component elements, keyed by element name
                        (radius, padding, ...), passed to the component as props
  components/*.svelte   one small standalone component per element
kits/<slug>/            imported kits, same layout (every kit is a folder under kits/) (created by Import, removable with Delete kit)
kits/default/           the shipped default kit; never written or deleted by the showcase (read-only in the picker)
fixtures/*.kit.json     test kits: incomplete (names, files, values missing) and broken (Card fails to load,
                        Toggle fails to render); regenerate with `bun run make-fixtures`
```

- `kits/default/manifest.json` is the required list. Every kit is checked against its element names; each
  name is resolved from the chosen kit, falling back to `kits/default/` per element (name not in the kit
  manifest, missing file, failed import, failed render, missing value). A name missing from the kit manifest
  uses the default value too, even when the kit's value file still has one; unknown names are ignored (listed
  apart, not counted as fallbacks). Every fallback is listed in the banner
  at the top of the showcase (never silent), and the element's row says "Not in this kit, using default" with
  the reason (a load error included) and a **Copy default into kit** button (copies its manifest entry, its
  component file and its missing values from `kits/default/`).
- **Kit picker, Export, Import, Delete kit** (top right; kit controls that fall back to the default kit's if they fail, see KIT.md):
  the picker chooses `kits/kit/`, an imported kit or `kits/default/`. Export downloads the whole kit (manifest,
  values, component sources) as one `<name>.kit.json`; Import checks such a file, writes it to `kits/<slug>/`
  (replacing a kit of that name after a prompt; never `kits/kit/` or `kits/default/`), switches to it and shows a
  summary of what it was missing. Under `bun run dev` / `bun run tauri dev` kits load through Vite (hot reload). A built
  showcase (Tauri build, or `vite preview`) reads `kits/*/` from disk at start (`read_kits` /
  `GET /__kit/read`), so saved and imported **values** show with no rebuild; a component file added after the
  build falls back to the default with "file added after this build (rebuild to load it)". After a write the page reloads
  until Vite lists the new files (up to 10 tries), then says so instead of showing another kit. Save and
  Save all are hidden while `kits/default/` is shown.
- **Safe controls** (checkbox top right, or `?safe=1`) draws the showcase's own controls (search, dropdowns,
  tabs, Save buttons) with `kits/default/`, for when a broken kit breaks them; the rows still show the kit.

## Tests

`bun test` runs the unit tests of the kit logic (`tests/`, on `fixtures/`): kit checks, fallbacks, the
import summary, failed loads, and that the default kit can never be written.

## Showcase

Tabs per category (Fonts, Colors, Buttons, Panels, Special components), a search box that finds an element
by name across all tabs, scheme + dark/light switch, and the background the elements are shown on (page,
panel, timeline). Each row: live element, name (click to copy), description with the app files that use it,
controls. Component rows have state controls (demo props, never saved), design controls
(`values/components.json`) and an expandable row showing every state side by side (normal, hovered, active,
selected, disabled, dragged, as the element has them; forced through a `state` prop); `src/lib/showcase/specs.ts`
lists both per element. Animated elements (Special components: timeline strip, squiggly timer bar, stats progress
bar) also get a **Replay** button (bumps their `replay` prop) and a **Speed** control (below 1× slows every
animation down); their durations and easing are design values. The timeline is reduced to static sample blocks. Edits are drafts (kept per browser session) until **Save** (row) or **Save all** (tab), which
write `kits/kit/values/*.json` (Save all of a component tab writes only that tab's elements); Vite then hot-reloads the change, no build step.

## Scripts

- `bun run extract-values` regenerates `kits/kit/values/colors.json` from `src/app.css` + `src/themes/*.css`.
- `bun run build-manifest` regenerates `kits/kit/manifest.json` and copies it to `kits/default/manifest.json`; `bun run build-manifest [project-name]
  [project-src-folder]` scans that project (default Task Tracker, `../Task-Tracker/src`, read-only) for the files
  that use each element and records them under that project's name in `usedIn` (see KIT.md).

After changing the default deliberately, copy `kits/kit/` over `kits/default/` by hand.
