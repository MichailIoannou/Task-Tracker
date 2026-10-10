import { writable } from 'svelte/store';
import { getNativeDecorations, getWindowDecorated, setNativeDecorations } from '$lib/api';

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

export const CONTRAST_DEFAULT = 0;

// 0..100, default 0 = the theme's own colours (see "Contrast" in app.css). Stored under `contrast2`; the old -50..50 `contrast` key is dropped so nobody keeps an odd look.
// Within 2 of the default it snaps to it.
export function snapContrast(n: number): number {
	return Math.abs(n - CONTRAST_DEFAULT) <= 2 ? CONTRAST_DEFAULT : n;
}
function parseContrast(raw: string | null): number {
	const n = raw === null ? CONTRAST_DEFAULT : Number(raw);
	return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : CONTRAST_DEFAULT;
}

try {
	localStorage.removeItem('contrast');
} catch {}

export const contrast = persisted('contrast2', parseContrast, (value) => {
	document.documentElement.style.setProperty('--contrast', String(value));
});

export const VIBRANCY_DEFAULT = 50;

// 0..100, default 50 = the theme's own colours (see "Vibrancy" in app.css). Within 2 of the default it snaps to it.
export function snapVibrancy(n: number): number {
	return Math.abs(n - VIBRANCY_DEFAULT) <= 2 ? VIBRANCY_DEFAULT : n;
}

function parseVibrancy(raw: string | null): number {
	const n = raw === null ? VIBRANCY_DEFAULT : Number(raw);
	return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : VIBRANCY_DEFAULT;
}

export const vibrancy = persisted('vibrancy', parseVibrancy, (value) => {
	document.documentElement.style.setProperty('--vibrancy', String(value));
});

/** Native window decorations setting (desktop; kept by the backend in settings.json, not here). */
export const nativeDecorations = writable(true);
/** Whether the window really has its native frame; on Wayland it follows the setting only after a restart. The own title bar shows while false. */
export const windowDecorated = writable(true);

export function loadNativeDecorations() {
	getWindowDecorated()
		.then((on) => windowDecorated.set(on))
		.catch((e) => console.error('Could not read the window frame:', e));
	getNativeDecorations()
		.then((on) => nativeDecorations.set(on))
		// Keeps the default; logged so a failing command is not silent.
		.catch((e) => console.error('Could not read the window decorations setting:', e));
}

export async function chooseNativeDecorations(on: boolean) {
	nativeDecorations.set(on);
	try {
		await setNativeDecorations(on);
	} catch {
		loadNativeDecorations();
		return;
	}
	// Where the window changed at once the own bar follows; on Wayland this stays as it was.
	getWindowDecorated().then(
		(v) => windowDecorated.set(v),
		() => {}
	);
}
