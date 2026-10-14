# Task Tracker - Completed Tasks

Tasks moved here from `TASKS.md` once they are done and checked, newest at the bottom: the order is the order of **completion**, while the time in each heading is when the task was written, so headings do not rise evenly (the completion time is on the `Completed` line). Everything here is moved to `Archive/Completed/<day>.md` when the next loop starts (`scripts/archive-completed.py --all`), so this file shows one loop's work. Each keeps its original creation time and gets a completion date and a one-line outcome. Never read by agents, only appended to.

---

### [2026-10-14 09:35:49] UI Kit A: audit, kit format and default kit (big)
Completed 2026-10-14 09:52.
Goal: G-1014-0839

Work in `../Task-Tracker-UI-Kit` (next to this repo); this repo is not changed. Check what exists there first; keep what works. Audit the existing kit against every point of the note below and list what is missing in the report. Then define the kit format (components folder, fonts and colors as plain values in their own folder, one element-name list), the default kit that an import can never delete/overwrite, and the per-element fallback loader (missing or failing component -> default, error recorded, no crash). Acceptance: every element of this app (fonts, colors/themes, buttons, panels, timeline, progress bar) exists as a standalone component or value in the default kit; the saved kit, the export and what the app will read are the same format.

> Added again: the first implementation (loop 20, tasks "UI Kit 1/4" to "UI Kit 4/4", in ../Task-Tracker-UI-Kit) was incomplete; it was built from a shortened copy of this note. Check every point below against what exists there, complete what is missing (keep what already works), and see every tab in a browser before it is done.
> Big task (do last): UI Kit project
> Goal: one source of truth for all visual elements, so they are consistent and reusable, and can be inspected, tuned and referenced in isolation.
> Deliverable: a second project in the folder `Task-Tracker-UI-Kit` right next to this repo (not inside it), on the same stack (tauri+svelte+shadcn) so elements render the same as in this app. It holds a component library (the source of truth) and a showcase app that displays it.
> Copy, don't move: every visual element of this app is copied there as a small standalone component. This app is not changed by this task.
> Elements to cover: fonts (and sizes), colors/themes, buttons, panels, special components (timeline, progress bar).
> Row layout: one row per element, 4 columns:
> a. showcase: the live component
> b. name: a unique name
> c. description: what it does and where it is used
> d. controls: state (percentage filled, active/selected/hovered/dragged, etc.) and design (size, color, speed, animation easing, etc.)
> Layout and presentation of the showcase app:
> a. Not one long page: one tab per category (Fonts, Colors, Buttons, Panels, Special components), each tab lists only its own rows. A search box finds an element by name across all tabs.
> b. Built from its own library: every control in the showcase is a kit component. A color is edited with the kit's color picker, a boolean (selected/unselected) with the kit's toggle, a number (size, speed, percentage) with the kit's slider and number field, a choice (easing, variant) with the kit's dropdown. Controls that this app does not have yet (e.g. a color picker) are added to the kit as new components with their own row.
> c. Light/dark switch for the whole showcase, plus a choice of the background the component sits on (page, panel, timeline), so it is seen on the surface it is really used on.
> d. Fonts tab: each font and size shown with sample text, as a scale from smallest to largest. Colors tab: swatches grouped by role (background, text, accent, task colors), each showing its value and its contrast against the text drawn on it, with a warning when the text is hard to read.
> e. States side by side: besides the live component, a row can expand to show all its states at once (normal, hovered, active, selected, disabled, dragged) so they can be compared without clicking through the controls.
> f. Animated components get a replay button, and the speed control can slow them down to inspect them.
> g. Unsaved changes: a changed value is marked in its row, with "reset" (back to the saved value) and "save" per row, and a "save all" for the tab. Nothing is written until save is pressed.
> h. The description column lists the files of this app where the element is used, and the name can be copied with one click.
> Saving: design changes made with the controls can be saved from the showcase app, they are written back to the library's files. Once this app uses the library, a saved change should show up in it with no build/export step if possible, otherwise after one build/export.
> Export and import (important): the entire kit (components, fonts, colors) can be exported as one unit, and a different kit can be imported in its place, so more than one kit can be worked on in the project. The components/fonts/colors that live in the project are themselves just one kit in the export format, not something separate from it: what is saved, what is exported and what this app will later read are the same thing.
> What a kit contains: code and values. Complex elements (buttons, panels, timeline, progress bar, anything with animation) are component files with their code; fonts and colors are plain values in their own folder (rule b). Importing values should need no build; importing component files may need a rebuild (or the dev server's reload), that is accepted.
> Missing elements in an imported kit (fallbacks):
> a. The project ships with one complete default kit (the copy of this app's elements) that an import can never delete or overwrite.
> b. Every kit is checked against the same list of element names. Anything the imported kit does not define is taken from the default kit, per element: a missing color gets the default value, a missing color picker gets the default color picker. This also covers the controls the showcase itself is built from.
> c. Never silent: a fallen-back row is marked "not in this kit, using default" with a button to copy it into the kit so it can be edited, and the import ends with a summary of what was missing.
> d. A component that is present but fails to load (broken or incompatible code) is treated as missing: default is used and the row shows the error, the showcase does not crash.
> e. Safety switch: the showcase's own controls can be drawn with the loaded kit or with the default kit, so a kit with a broken toggle or unreadable colors can still be fixed from inside the showcase.
> Rules:
> a. Complex components may be shown with reduced behavior (e.g. the timeline without real task dragging or a tracked task as its source).
> b. Fonts and colors get a showcase row but are exported as plain values in their own folder, only complex elements get a component file. No full component for a font or a color.
> c. Content that changes is not a visual component: the title "Monday" turning to "Tuesday" is just text, its font is the visual element.
> Not part of this task (separate task, wait for my confirmation after I am satisfied with the showcase): migrating this app to take all its visual elements from the library, with no option to use a visual element that does not come from it.
- **Outcome:** Kit audited; format, default kit, fallback loader in place; 18 missing elements and font weights copied (93 elements); KIT.md written. Not yet seen in a browser (task F).

### [2026-10-14 09:35:49] UI Kit B: showcase shell and kit-built controls (big)
Completed 2026-10-14 10:07.
Goal: G-1014-0839

Work in `../Task-Tracker-UI-Kit` (next to this repo); this repo is not changed. Check what exists there first; keep what works. Showcase app: one tab per category (Fonts, Colors, Buttons, Panels, Special components), search across all tabs, 4-column rows (showcase, name with one-click copy, description with files of this app that use it, controls), light/dark switch and background choice (page, panel, timeline). All controls are kit components: color picker, toggle, slider, number field, dropdown (new kit components with their own rows). Safety switch: draw the showcase's controls with the loaded or the default kit. Depends on UI Kit A. Check every tab in a browser.

> Added again: the first implementation (loop 20, tasks "UI Kit 1/4" to "UI Kit 4/4", in ../Task-Tracker-UI-Kit) was incomplete; it was built from a shortened copy of this note. Check every point below against what exists there, complete what is missing (keep what already works), and see every tab in a browser before it is done.
> Big task (do last): UI Kit project
> Goal: one source of truth for all visual elements, so they are consistent and reusable, and can be inspected, tuned and referenced in isolation.
> Deliverable: a second project in the folder `Task-Tracker-UI-Kit` right next to this repo (not inside it), on the same stack (tauri+svelte+shadcn) so elements render the same as in this app. It holds a component library (the source of truth) and a showcase app that displays it.
> Copy, don't move: every visual element of this app is copied there as a small standalone component. This app is not changed by this task.
> Elements to cover: fonts (and sizes), colors/themes, buttons, panels, special components (timeline, progress bar).
> Row layout: one row per element, 4 columns:
> a. showcase: the live component
> b. name: a unique name
> c. description: what it does and where it is used
> d. controls: state (percentage filled, active/selected/hovered/dragged, etc.) and design (size, color, speed, animation easing, etc.)
> Layout and presentation of the showcase app:
> a. Not one long page: one tab per category (Fonts, Colors, Buttons, Panels, Special components), each tab lists only its own rows. A search box finds an element by name across all tabs.
> b. Built from its own library: every control in the showcase is a kit component. A color is edited with the kit's color picker, a boolean (selected/unselected) with the kit's toggle, a number (size, speed, percentage) with the kit's slider and number field, a choice (easing, variant) with the kit's dropdown. Controls that this app does not have yet (e.g. a color picker) are added to the kit as new components with their own row.
> c. Light/dark switch for the whole showcase, plus a choice of the background the component sits on (page, panel, timeline), so it is seen on the surface it is really used on.
> d. Fonts tab: each font and size shown with sample text, as a scale from smallest to largest. Colors tab: swatches grouped by role (background, text, accent, task colors), each showing its value and its contrast against the text drawn on it, with a warning when the text is hard to read.
> e. States side by side: besides the live component, a row can expand to show all its states at once (normal, hovered, active, selected, disabled, dragged) so they can be compared without clicking through the controls.
> f. Animated components get a replay button, and the speed control can slow them down to inspect them.
> g. Unsaved changes: a changed value is marked in its row, with "reset" (back to the saved value) and "save" per row, and a "save all" for the tab. Nothing is written until save is pressed.
> h. The description column lists the files of this app where the element is used, and the name can be copied with one click.
> Saving: design changes made with the controls can be saved from the showcase app, they are written back to the library's files. Once this app uses the library, a saved change should show up in it with no build/export step if possible, otherwise after one build/export.
> Export and import (important): the entire kit (components, fonts, colors) can be exported as one unit, and a different kit can be imported in its place, so more than one kit can be worked on in the project. The components/fonts/colors that live in the project are themselves just one kit in the export format, not something separate from it: what is saved, what is exported and what this app will later read are the same thing.
> What a kit contains: code and values. Complex elements (buttons, panels, timeline, progress bar, anything with animation) are component files with their code; fonts and colors are plain values in their own folder (rule b). Importing values should need no build; importing component files may need a rebuild (or the dev server's reload), that is accepted.
> Missing elements in an imported kit (fallbacks):
> a. The project ships with one complete default kit (the copy of this app's elements) that an import can never delete or overwrite.
> b. Every kit is checked against the same list of element names. Anything the imported kit does not define is taken from the default kit, per element: a missing color gets the default value, a missing color picker gets the default color picker. This also covers the controls the showcase itself is built from.
> c. Never silent: a fallen-back row is marked "not in this kit, using default" with a button to copy it into the kit so it can be edited, and the import ends with a summary of what was missing.
> d. A component that is present but fails to load (broken or incompatible code) is treated as missing: default is used and the row shows the error, the showcase does not crash.
> e. Safety switch: the showcase's own controls can be drawn with the loaded kit or with the default kit, so a kit with a broken toggle or unreadable colors can still be fixed from inside the showcase.
> Rules:
> a. Complex components may be shown with reduced behavior (e.g. the timeline without real task dragging or a tracked task as its source).
> b. Fonts and colors get a showcase row but are exported as plain values in their own folder, only complex elements get a component file. No full component for a font or a color.
> c. Content that changes is not a visual component: the title "Monday" turning to "Tuesday" is just text, its font is the visual element.
> Not part of this task (separate task, wait for my confirmation after I am satisfied with the showcase): migrating this app to take all its visual elements from the library, with no option to use a visual element that does not come from it.
- **Outcome:** Showcase shell: tabs, search, 4-column rows, theme/background switch; every control is a kit component; safety switch rescues broken kits (scoped default colours). Seen in a browser.
