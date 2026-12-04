// Where updates come from. The update store (updater.svelte.ts) only talks to an `UpdateSource`, so the
// real one can be plugged in without touching the UI.
//
// GitHub / Tauri updater, when wired: a `TauriUpdateSource` built on tauri-plugin-updater
// (@tauri-apps/plugin-updater `check()` → `Update`, `update.download(onEvent)` with its
// Started / Progress / Finished events, `update.install()`) and @tauri-apps/plugin-process `relaunch()`.
// The endpoint is the GitHub release's latest.json (plugins.updater.endpoints and pubkey in
// tauri.conf.json); `notes` there gives `highlights`, and the release's whats-new.json the full blocks.
// Map the plugin's errors onto `UpdateError` kinds; then return it from `productionSource()` below.

import type { Release } from './releases';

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

/** The source until GitHub is wired: always up to date, so nothing downloads or installs. */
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

export const productionSource = (): UpdateSource => noUpdateSource;
