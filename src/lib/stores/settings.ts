import { writable, type Writable } from 'svelte/store';
import { clamp } from '$lib/utils';
import {
	getNativeDecorations,
	getSkipRecentAnimations,
	getWindowDecorated,
	setNativeDecorations,
	setSkipRecentAnimations,
	getWheelEffect,
	setWheelEffect,
	getDragAsText,
	setDragAsText
} from '$lib/api';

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

/** The load/choose pair of a boolean setting kept by the backend; a failed save reloads the stored value. */
function backendSetting(
	store: Writable<boolean>,
	get: () => Promise<boolean>,
	set: (on: boolean) => Promise<unknown>,
	readError: string,
	afterSet?: () => void
) {
	function load() {
		// Keeps the default on failure; logged so a failing command is not silent.
		get()
			.then((on) => store.set(on))
			.catch((e) => console.error(readError, e));
	}
	async function choose(on: boolean) {
		store.set(on);
		try {
			await set(on);
		} catch {
			load();
			return;
		}
		afterSet?.();
	}
	return { load, choose };
}

/** A boolean setting kept by the backend: its store (starting at `initial`) plus the load/choose pair. */
function boolSetting(
	name: string,
	initial: boolean,
	get: () => Promise<boolean>,
	set: (on: boolean) => Promise<unknown>
) {
	const store = writable(initial);
	return { store, ...backendSetting(store, get, set, `Could not read the ${name} setting:`) };
}

/** Skip a tab's opening animation if it ran in the last 30 minutes (kept by the backend; default on). */
export const {
	store: skipRecentAnimations,
	load: loadSkipRecentAnimations,
	choose: chooseSkipRecentAnimations
} = boolSetting('skip-animations', true, getSkipRecentAnimations, setSkipRecentAnimations);

/** Wheel effect on long status lists (kept by the backend; default on). */
export const {
	store: wheelEffect,
	load: loadWheelEffect,
	choose: chooseWheelEffect
} = boolSetting('wheel-effect', true, getWheelEffect, setWheelEffect);

/** Whether a dragged task card also carries its text line for other programs (kept by the backend; default off). */
export const {
	store: dragAsText,
	load: loadDragAsText,
	choose: chooseDragAsText
} = boolSetting('drag-as-text', false, getDragAsText, setDragAsText);

/** Native window decorations setting (desktop; kept by the backend in settings.json, not here). */
export const nativeDecorations = writable(true);
/** Whether the window really has its native frame; on Wayland it follows the setting only after a restart. The own title bar shows while false. */
export const windowDecorated = writable(true);

function loadWindowDecorated() {
	getWindowDecorated()
		.then((on) => windowDecorated.set(on))
		.catch((e) => console.error('Could not read the window frame:', e));
}

const nativeDecor = backendSetting(
	nativeDecorations,
	getNativeDecorations,
	setNativeDecorations,
	'Could not read the window decorations setting:',
	// Where the window changed at once the own bar follows; on Wayland this stays as it was.
	loadWindowDecorated
);

export function loadNativeDecorations() {
	loadWindowDecorated();
	nativeDecor.load();
}
export const chooseNativeDecorations = nativeDecor.choose;
