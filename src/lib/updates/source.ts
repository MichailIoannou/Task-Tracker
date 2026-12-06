// Where updates come from. The update store (updater.svelte.ts) only talks to an `UpdateSource`, so the
// real one can be plugged in without touching the UI.
//
// The real one is tauriSource.ts (GitHub releases through tauri-plugin-updater).

import { isPhone } from '$lib/platform';
import { UPDATER_CONFIGURED } from './github';
import type { Release } from './releases';
import { tauriUpdateSource } from './tauriSource';

/** A newer version offered by the source; `release` carries its notes (at least the highlights). */
export type AvailableUpdate = Release;

/** Why a step failed: no connection, a download that broke off, or a file whose signature is wrong. */
export type UpdateErrorKind = 'offline' | 'download-failed' | 'signature-failed';

export class UpdateError extends Error {
	constructor(
		readonly kind: UpdateErrorKind,
		message?: string
	) {
		super(message ?? kind);
	}
}

export type DownloadProgress = { received: number; total: number | null };

export interface UpdateSource {
	/** A newer version than the running one, or null when up to date. Throws `UpdateError` ('offline'). */
	check(): Promise<AvailableUpdate | null>;
	/** Downloads `update`, reporting progress. Throws `UpdateError` ('offline' / 'download-failed'), or an
	 * AbortError when `signal` aborts. */
	download(
		update: AvailableUpdate,
		onProgress: (p: DownloadProgress) => void,
		signal: AbortSignal
	): Promise<void>;
	/** Checks the signature and installs the downloaded update. Throws `UpdateError` ('signature-failed'). */
	install(update: AvailableUpdate): Promise<void>;
	/** Restarts the app into the installed version. */
	relaunch(): Promise<void>;
}

/** No updates (the browser, the phone, or a build without the signing key): always up to date. */
export const noUpdateSource: UpdateSource = {
	check: async () => null,
	download: async () => {
		throw new UpdateError('download-failed', 'no update source');
	},
	install: async () => {
		throw new UpdateError('signature-failed', 'no update source');
	},
	relaunch: async () => {}
};

let real: UpdateSource | null = null;

/** The GitHub releases in the desktop app once the release key is set up; otherwise no updates. */
export function productionSource(): UpdateSource {
	if (isPhone || !UPDATER_CONFIGURED || !('__TAURI_INTERNALS__' in window)) return noUpdateSource;
	return (real ??= tauriUpdateSource());
}
