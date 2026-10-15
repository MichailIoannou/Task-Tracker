/**
 * Writes kits/kit/manifest.json (copied to kits/default/): every element name the kit provides, with its category,
 * description and the files of a project (read-only) that use it, kept per project:
 * `usedIn: { "<project>": ["<file path from the project's src>", ...] }`.
 * Run: `bun run build-manifest [project-name] [project-src-folder]` (default: "Task Tracker" ../Task-Tracker/src).
 * Only that project's entry is rewritten; the entries of other projects already in the manifest are kept, so
 * a second project is recorded by running it once with its own name and folder. The patterns below that find
 * the uses are not project specific; a later "scan" can fill `usedIn[<project>]` the same way.
 */
import {
	copyFileSync,
	existsSync,
	readFileSync,
	readdirSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { join, relative } from 'node:path';

const project = process.argv[2] ?? 'Task Tracker';
const appSrc = process.argv[3] ?? (process.argv[2] ? '' : '../Task-Tracker/src');
if (!appSrc) throw new Error('usage: bun run build-manifest [project-name] [project-src-folder]');
const files: string[] = [];
(function walk(dir: string) {
	for (const f of readdirSync(dir)) {
		const p = join(dir, f);
		if (statSync(p).isDirectory()) walk(p);
		else if (/\.(svelte|ts|css)$/.test(f) && !/\.test\.ts$/.test(f)) files.push(p);
	}
})(appSrc);
const text = files.map((f) => [
	relative(join(appSrc, '..'), f).replaceAll('\\', '/'),
	readFileSync(f, 'utf8')
]);
const usedIn = (re: RegExp) => text.filter(([, t]) => re.test(t)).map(([f]) => f);

type El = {
	name: string;
	category: string;
	kind: 'value' | 'component';
	description: string;
	file?: string;
	usedIn: string[] | Record<string, string[]>;
};
const els: El[] = [];

const fontDesc: Record<string, string> = {
	xs: 'Smallest text: hints, badges, timeline labels, meta lines.',
	sm: 'Default UI text: buttons, inputs, list rows, cards.',
	base: 'Body text at the root size.',
	lg: 'Card and dialog titles.',
	xl: 'Section headings.',
	'2xl': 'Large numbers and page headings.',
	'editor-h1': 'Heading 1 in the notes block editor.',
	'editor-h2': 'Heading 2 in the notes block editor.',
	'editor-h3': 'Heading 3 in the notes block editor.',
	'editor-body': 'Paragraph text in the notes block editor.',
	'editor-code': 'Inline code and code blocks in the notes block editor (monospace).'
};
for (const [k, d] of Object.entries(fontDesc)) {
	const re = k.startsWith('editor') ? /block-editor/ : new RegExp(`(?<![\\w-])text-${k}(?![\\w-])`);
	els.push({
		name: `font.${k}`,
		category: 'fonts',
		kind: 'value',
		description: d,
		usedIn: usedIn(re)
	});
}
els.push({
	name: 'font.family.sans',
	category: 'fonts',
	kind: 'value',
	description: 'UI typeface (Inter Variable) used for all text.',
	usedIn: usedIn(/font-sans|Inter Variable/)
});
els.push({
	name: 'font.family.mono',
	category: 'fonts',
	kind: 'value',
	description: 'Monospace stack for code, timers and tabular numbers.',
	usedIn: usedIn(/font-mono|ui-monospace/)
});

const weightDesc: Record<string, string> = {
	normal: 'Regular weight of body and UI text.',
	medium: 'Buttons, chips, task titles, tab labels (font-medium).',
	semibold: 'Card and dialog titles, headings, dates (font-semibold).',
	bold: 'Strong text in notes (font-bold).'
};
for (const [k, d] of Object.entries(weightDesc))
	els.push({
		name: `font.weight.${k}`,
		category: 'fonts',
		kind: 'value',
		description: d,
		usedIn: usedIn(new RegExp(`font-${k}(?![\\w-])`))
	});

const roleDesc: Record<string, [string, string]> = {
	background: ['background', 'Page background.'],
	foreground: ['text', 'Main text on the page background.'],
	card: ['background', 'Panel / card background.'],
	'card-foreground': ['text', 'Text on panels and cards.'],
	popover: ['background', 'Background of menus, popovers and dialogs.'],
	'popover-foreground': ['text', 'Text in menus, popovers and dialogs.'],
	primary: ['accent', 'Primary buttons, selection, active tab.'],
	'primary-foreground': ['text', 'Text on primary-coloured surfaces.'],
	secondary: ['background', 'Secondary buttons and chips.'],
	'secondary-foreground': ['text', 'Text on secondary surfaces.'],
	muted: ['background', 'Muted surfaces: hover rows, tracks, empty slots.'],
	'muted-foreground': ['text', 'Secondary text: hints, labels, meta.'],
	accent: ['accent', 'Accent highlights.'],
	'accent-foreground': ['text', 'Text on accent surfaces.'],
	destructive: ['accent', 'Delete / error colour.'],
	border: ['background', 'Borders and separators.'],
	input: ['background', 'Input borders.'],
	ring: ['accent', 'Focus ring.']
};
for (const [r, [group, d]] of Object.entries(roleDesc)) {
	const re = new RegExp(
		`(?:bg|text|border|ring|fill|stroke|outline|from|to|via|shadow|divide|placeholder|caret|decoration)-${r}(?![\\w-])|var\\(--${r}\\)`
	);
	els.push({
		name: `color.${r}`,
		category: 'colors',
		kind: 'value',
		description: `${d} Role: ${group}.`,
		usedIn: usedIn(re)
	});
}
for (let n = 0; n <= 15; n++) {
	const d = n >= 7 ? 'Task / tag colour (scaled by Vibrancy in the app).' : 'Base palette neutral.';
	els.push({
		name: `color.swatch.nord${n}`,
		category: 'colors',
		kind: 'value',
		description: `${d} Role: ${n >= 7 ? 'task' : 'palette'}.`,
		usedIn: usedIn(new RegExp(`nord${n}(?!\\d)`))
	});
}

// Single values of each scheme + mode in colors.json (see themeValueNames in src/lib/kit/bundle.ts).
const themeValues: [string, string, RegExp][] = [
	[
		'color.hint',
		'Faint hint text (placeholders, empty states): this % of muted-foreground mixed into the background. Role: text.',
		/text-hint|var\(--hint\)/
	],
	[
		'color.swatch-on-10',
		'Text drawn on the nord10 swatch (dark blue). Role: text.',
		/swatch-on-10/
	],
	[
		'color.one-tag-dark',
		'Black mixed into the left end of a one-tag timeline block. Role: task.',
		/one-tag-dark/
	],
	[
		'color.one-tag-light',
		'White mixed into the right end of a one-tag timeline block. Role: task.',
		/one-tag-light/
	],
	[
		'theme.radius',
		'Corner radius of the scheme in rem (Islands rounder); the rounded-sm..4xl steps are multiples of it. Role: theme.',
		/rounded-|--radius/
	]
];
for (const [name, d, re] of themeValues)
	els.push({ name, category: 'colors', kind: 'value', description: d, usedIn: usedIn(re) });

// [element name, category, description, files of the app that use it]
const comps: [string, string, string, RegExp][] = [
	[
		'control.Button',
		'buttons',
		"The app's shadcn Button: variants default, secondary, outline, ghost, destructive, link; sizes xs to lg and icon sizes. Also the showcase's own button.",
		/components\/ui\/button/
	],
	[
		'control.Toggle',
		'buttons',
		"On/off switch (copy of the app's Switch): settings toggles.",
		/components\/ui\/switch/
	],
	[
		'control.SliderNumber',
		'buttons',
		'Range slider paired with a number field: settings sizes (scale, vibrancy, contrast).',
		/type="range"/
	],
	[
		'control.NumberField',
		'buttons',
		"Number between − / + step buttons (copy of the app's NumberField): custom properties, durations, settings.",
		/\bNumberField\b/
	],
	[
		'control.Dropdown',
		'buttons',
		'Single-choice dropdown: scheme, status, settings choices.',
		/components\/ui\/select|<select/
	],
	[
		'control.ColorPicker',
		'buttons',
		"Colour swatch picker with a hex field. Exists only for the kit's own showcase (colour values); the app has no colour picker.",
		/type="color"/
	],
	[
		'control.TextField',
		'buttons',
		"Single-line text input (copy of the app's Input): quick add, rename, tag names.",
		/components\/ui\/input/
	],
	[
		'control.Tabs',
		'panels',
		'Row of tabs with an active state: the header tabs, the phone status tabs.',
		/TabNavigation|role="tab"/
	],
	[
		'control.DurationStepper',
		'buttons',
		'H:MM duration field between −15 / +15 outline buttons: task panel, timer popup, phone timer card.',
		/\bDurationStepper\b|\bDurationStep\b/
	],
	[
		'control.TagPicker',
		'buttons',
		'Tag chips followed by a borderless input with a faint hint; a popover lists matching tags and New <name>. Task panel, quick add. Reduced: sample tags.',
		/\bTagPicker\b/
	],
	[
		'control.StatusSelect',
		'buttons',
		'Borderless select showing the status chip, opening the four status chips. Task panel, task cards. Reduced: list drawn in place.',
		/\bStatusSelect\b/
	],
	[
		'button.WindowButtons',
		'buttons',
		'Minimize / maximize / close at the right of the custom title bar; close hovers red. Reduced: no window actions.',
		/\bTitleBar\b/
	],
	[
		'button.UndoRedo',
		'buttons',
		'Phone undo / redo bar: two ghost icon buttons, right-aligned.',
		/\bUndoRedoBar\b/
	],
	[
		'button.TimerButton',
		'buttons',
		'Start / resume / pause icon button of a task: record hovers red, pause hovers yellow; on task cards a faint record dot (tinted).',
		/\bTimerButton\b/
	],
	[
		'panel.Card',
		'panels',
		"The app's shadcn Card: the settings cards (Appearance, Data, Tracking, Tags, Shortcuts, Developer).",
		/components\/ui\/card/
	],
	[
		'panel.TaskCard',
		'panels',
		'Task card of the desktop task lists: record dot, title, spent time, tags; primary border while running; dashed outline while dragged.',
		/\bTaskCard\b/
	],
	[
		'panel.CompactTask',
		'panels',
		'One-line task card of the week columns and side lists: title, spent time, tags, delete button on hover.',
		/\bCompactTask\b/
	],
	[
		'panel.BreakBox',
		'panels',
		'Break total and count at the bottom left of the timeline; starts a break or resumes the task; dragged onto the timeline it adds a break.',
		/\bBreakBox\b/
	],
	[
		'panel.TagBadge',
		'panels',
		'Tag chip in the tag colour (unknown colour: neutral): task cards, task panel, tag picker.',
		/\bTagBadge\b|tagColorClass/
	],
	[
		'panel.StatusBadge',
		'panels',
		'Task status chip (Todo, In Progress, Done, No Status).',
		/\bStatusBadge\b/
	],
	[
		'panel.Dialog',
		'panels',
		'Confirm dialog: title, description, Cancel + confirm footer (delete task, rename task, merge prompt).',
		/components\/ui\/dialog/
	],
	[
		'panel.Popover',
		'panels',
		'Floating menu / popover surface with items: timeline and task context menus, tag picker, status select, date field calendar. Reduced: drawn in place.',
		/components\/ui\/popover|ContextMenu\.Content|DropdownMenu\.Content/
	],
	[
		'panel.Tooltip',
		'panels',
		'Hover description of icon buttons after a short delay (tooltipProps). Reduced: always shown.',
		/\btooltipProps\b/
	],
	[
		'panel.Toast',
		'panels',
		'Notification toast (sonner) in the popover colours: undo hints, errors. Reduced: one toast in place.',
		/svelte-sonner|components\/ui\/sonner/
	],
	[
		'panel.Calendar',
		'panels',
		'Month calendar: weekday header, day buttons with selected (primary), today (ring) and task dots; mini inside the DateField popover, large on the Calendar tab. Reduced: a sample month.',
		/shared\/Calendar|\bDateField\b/
	],
	[
		'panel.Separator',
		'panels',
		'The shadcn Separator of the app: a 1 px line in the border colour.',
		/components\/ui\/separator/
	],
	[
		'panel.TimerPopup',
		'panels',
		'Layout of the small always-on-top timer window: record dot, title, timer bar, time, close. Reduced: static bar, no window.',
		/\bTimerPopup\b/
	],
	[
		'panel.NotesEditor',
		'panels',
		'Notes editor surface (BlockEditor): focus ring, placeholder, headings / paragraphs / code in the editor fonts, floating format toolbar. Reduced: static content.',
		/\bBlockEditor\b/
	],
	[
		'panel.PhoneBottomNav',
		'panels',
		'Phone bottom navigation: five tabs with icon and label, active in primary. Reduced: in place, not fixed.',
		/\bBottomNav\b/
	],
	[
		'panel.PhoneDayStrip',
		'panels',
		'Phone Weekly day strip: seven day buttons with letter, date and hours; selected in primary, today ringed.',
		/\bDayStrip\b/
	],
	[
		'panel.PhoneDropBar',
		'panels',
		'Phone drop bar shown while a task is dragged: four status targets, the one under the finger in primary.',
		/\bDropBar\b/
	],
	[
		'panel.PhoneTaskCard',
		'panels',
		'Phone task card: record button, title, spent time and tag dots, menu button; primary border while running. Reduced: no hold-drag.',
		/\bPhoneTaskCard\b/
	],
	[
		'panel.PhoneTimerCard',
		'panels',
		'Phone timer card: round start / stop-day button, running task with pause button and time, or a hint when nothing is timed.',
		/\bTimerCard\b/
	],
	[
		'special.TrackingDot',
		'special',
		'Recording light that slowly fades out and back: green while tracking, red otherwise; the pausable one is the pause button of the running task. Task cards, header, popup.',
		/\bTrackingDot\b/
	],
	[
		'special.Timeline',
		'special',
		'Day timeline strip: tracked blocks in tag colours (gradient for several tags), breaks, break dots, planned parts, now line, hour ticks; wipes in and fades its blocks in on opening. Reduced: static sample blocks, no drag, resize or menu.',
		/import Timeline from|<Timeline\b/
	],
	[
		'special.SquigglyProgress',
		'special',
		'Current timer bar (TimerBar): a flowing wave up to a thumb; green while tracking, red otherwise, slow on a break, still when stopped. Main window and popup.',
		/\bSquigglyProgress\b|\bTimerBar\b/
	],
	[
		'special.ProgressBar',
		'special',
		'Plain progress bar of the stats (week stats, stats page): rounded fill on a muted track, counted up from 0 on opening.',
		/\bProgressBar\b/
	]
];
for (const [name, cat, d, re] of comps)
	els.push({
		name,
		category: cat,
		kind: 'component',
		file: `components/${name.split('.')[1]}.svelte`,
		description: d,
		usedIn: usedIn(re)
	});

// Keep the uses of other projects from the last manifest (an old plain list belonged to Task Tracker).
const out = 'kits/kit/manifest.json';
const before: Record<string, Record<string, string[]>> = {};
if (existsSync(out))
	for (const e of JSON.parse(readFileSync(out, 'utf8')).elements ?? [])
		before[e.name] = Array.isArray(e.usedIn) ? { 'Task Tracker': e.usedIn } : (e.usedIn ?? {});
for (const el of els) el.usedIn = { ...before[el.name], [project]: el.usedIn as string[] };

writeFileSync(
	out,
	JSON.stringify({ kit: 'UI Kit', version: 1, elements: els }, null, '\t') + '\n'
);
copyFileSync(out, 'kits/default/manifest.json');
console.log(
	`wrote ${out} and kits/default/manifest.json (${els.length} elements, uses of "${project}" from ${appSrc})`
);
