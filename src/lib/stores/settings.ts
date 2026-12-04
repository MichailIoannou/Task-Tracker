import { writable } from 'svelte/store';
import { clamp } from '$lib/utils';
import { getSettings, getWindowDecorated, updateSettings, type Settings } from '$lib/api';

export type Theme = 'dark' | 'light';
export type Scheme = 'nord' | 'catppuccin' | 'islands';

/**
 * A writable saved in localStorage under `key`. `parse` turns the stored text (null when absent or unreadable)
 * into the value; `apply`, when given, shows the value in the document (browser only), and every change is
 * written back. Changes made in the other window arrive through the `storage` event.
 */
function persisted<T>(key: string, parse: (raw: string | null) => T, apply?: (value: T) => void) {
	let raw: string | null = null;
	try {
		raw = localStorage.getItem(key);
	} catch {}
	const store = writable<T>(parse(raw));

	store.subscribe((value) => {
		if (apply) {
			if (typeof document === 'undefined') return;
			apply(value);
		}
		try {
			localStorage.setItem(key, String(value));
		} catch {}
	});

	if (typeof window !== 'undefined') {
		window.addEventListener('storage', (e) => {
			if (e.key === key) store.set(parse(e.newValue));
		});
	}
	return store;
}

export const theme = persisted<Theme>(
	'theme',
	(raw) => (raw === 'light' ? 'light' : 'dark'),
	(value) => {
		document.documentElement.dataset.theme = value;
	}
);

export const scheme = persisted<Scheme>(
	'scheme',
	(raw) => (raw === 'catppuccin' || raw === 'islands' ? raw : 'nord'),
	(value) => {
		document.documentElement.dataset.scheme = value;
	}
);

export function toggleTheme() {
	theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
}

export const developerMode = persisted<boolean>('developerMode', (raw) => raw === 'true');

/**
 * A 0..100 setting shown as a CSS custom property on the document root. Values outside 0..100 are clamped and
 * unreadable ones fall back to `initial`. Within 2 of `initial` a value snaps to it (see `snap`).
 */
function percentSetting(key: string, initial: number, cssVar: string) {
	const store = persisted<number>(
		key,
		(raw) => {
			const n = raw === null ? initial : Number(raw);
			return Number.isFinite(n) ? clamp(n, 0, 100) : initial;
		},
		(value) => {
			document.documentElement.style.setProperty(cssVar, String(value));
		}
	);
	const snap = (n: number) => (Math.abs(n - initial) <= 2 ? initial : n);
	return { store, snap };
}

export const CONTRAST_DEFAULT = 0;

// Default 0 = the theme's own colours (see "Contrast" in app.css). Stored under `contrast2`; the old -50..50 `contrast` key is dropped so nobody keeps an odd look.
const contrastSetting = percentSetting('contrast2', CONTRAST_DEFAULT, '--contrast');
export const contrast = contrastSetting.store;
export const snapContrast = contrastSetting.snap;

try {
	localStorage.removeItem('contrast');
} catch {}

export const VIBRANCY_DEFAULT = 50;

// Default 50 = the theme's own colours (see "Vibrancy" in app.css).
const vibrancySetting = percentSetting('vibrancy', VIBRANCY_DEFAULT, '--vibrancy');
export const vibrancy = vibrancySetting.store;
export const snapVibrancy = vibrancySetting.snap;

/** The boolean settings kept by the backend that have a store here. */
type BoolKey =
	| 'skipRecentAnimations'
	| 'wheelEffect'
	| 'dragAsText'
	| 'nativeDecorations'
	| 'autoCheckUpdates'
	| 'whatsNewAfterUpdate';

const boolStores = {} as Record<BoolKey, ReturnType<typeof writable<boolean>>>;

/** Puts the backend's settings into the stores. */
function show(settings: Settings) {
	for (const key of Object.keys(boolStores) as BoolKey[]) boolStores[key].set(settings[key]);
}

/** Reads the backend settings into the stores; on failure they keep their values (logged, so a failing
 * command is not silent). */
export function loadSettings() {
	getSettings()
		.then(show)
		.catch((e) => console.error('Could not read the settings:', e));
}

/** A boolean setting kept by the backend: its store (starting at `initial`) and `choose`, which saves a
 * new value; a failed save reloads the stored settings. */
function boolSetting(key: BoolKey, initial: boolean, afterSet?: () => void) {
	const store = writable(initial);
	boolStores[key] = store;
	async function choose(on: boolean) {
		store.set(on);
		try {
			show(await updateSettings({ [key]: on }));
		} catch {
			loadSettings();
			return;
		}
		afterSet?.();
	}
	return { store, choose };
}

/** Skip a tab's opening animation if it ran in the last 30 minutes (kept by the backend; default on). */
export const { store: skipRecentAnimations, choose: chooseSkipRecentAnimations } = boolSetting(
	'skipRecentAnimations',
	true
);

/** Wheel effect on long status lists (kept by the backend; default on). */
export const { store: wheelEffect, choose: chooseWheelEffect } = boolSetting('wheelEffect', true);

/** Whether a dragged task card also carries its text line for other programs (kept by the backend; default off). */
export const { store: dragAsText, choose: chooseDragAsText } = boolSetting('dragAsText', false);

/** Look for a new version at start and every few hours (kept by the backend; default on). */
export const { store: autoCheckUpdates, choose: chooseAutoCheckUpdates } = boolSetting(
	'autoCheckUpdates',
	true
);

/** Open What's new once on the first start of a new version (kept by the backend; default on). */
export const { store: whatsNewAfterUpdate, choose: chooseWhatsNewAfterUpdate } = boolSetting(
	'whatsNewAfterUpdate',
	true
);

/** Whether the window really has its native frame; on Wayland it follows the setting only after a restart. The own title bar shows while false. */
export const windowDecorated = writable(true);

/** Desktop: reads whether the window has its native frame now. */
export function loadWindowDecorated() {
	getWindowDecorated()
		.then((on) => windowDecorated.set(on))
		.catch((e) => console.error('Could not read the window frame:', e));
}

/** Native window decorations setting (desktop; kept by the backend in settings.json, not here). */
export const { store: nativeDecorations, choose: chooseNativeDecorations } = boolSetting(
	'nativeDecorations',
	true,
	// Where the window changed at once the own bar follows; on Wayland this stays as it was.
	loadWindowDecorated
);

/** Desktop: the window frame as it is and the settings, as the Appearance card shows them. */
export function loadNativeDecorations() {
	loadWindowDecorated();
	loadSettings();
}
