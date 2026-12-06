// The real update source: tauri-plugin-updater reads the latest.json of the newest GitHub release (the
// endpoint and public key are in tauri.conf.json), downloads the installer and checks its signature;
// @tauri-apps/plugin-process restarts the app. scripts/release.mjs makes the latest.json, putting the
// release's notes in its `notes` field as JSON (see `releaseFromNotes`).
//
// Windows runs the downloaded installer to install, and that ends the app (the installer starts it
// again), so there the install waits for Restart; elsewhere it installs straight after the download.

import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import type { Release } from './releases';
import { UpdateError, type AvailableUpdate, type UpdateSource } from './source';

/** The notes of a release from latest.json: the release script's JSON, or plain text as a fallback. */
export function releaseFromNotes(
	notes: string | undefined,
	version: string,
	date?: string
): Release {
	const day = (date ?? new Date().toISOString()).slice(0, 10);
	try {
		const parsed = JSON.parse(notes ?? '') as Partial<Release>;
		if (parsed && typeof parsed === 'object' && Array.isArray(parsed.blocks))
			return {
				version: parsed.version ?? version,
				date: parsed.date ?? day,
				summary: parsed.summary ?? '',
				highlights: parsed.highlights ?? [],
				sizeBytes: parsed.sizeBytes,
				blocks: parsed.blocks
			};
	} catch {
		// Plain text: below.
	}
	const lines = (notes ?? '')
		.split('\n')
		.map((l) => l.replace(/^[-*]\s*/, '').trim())
		.filter(Boolean);
	return {
		version,
		date: day,
		summary: lines[0] ?? '',
		highlights: lines.slice(0, 4),
		blocks: lines.length ? [{ kind: 'list', items: lines }] : []
	};
}

const installsOnRestart = () => navigator.userAgent.includes('Windows');

const aborted = () => new DOMException('Aborted', 'AbortError');

export function tauriUpdateSource(): UpdateSource {
	/** The plugin's handle of the offered update, by version: it holds the downloaded installer. */
	const pending = new Map<string, Update>();
	/** The update whose installer is downloaded and verified. */
	let downloaded: Update | null = null;

	return {
		async check(): Promise<AvailableUpdate | null> {
			let update: Update | null;
			try {
				update = await check();
			} catch (e) {
				throw new UpdateError('offline', String(e));
			}
			if (!update) return null;
			const release = releaseFromNotes(update.body, update.version, update.date);
			pending.set(release.version, update);
			return release;
		},

		async download(release, onProgress, signal) {
			const update = pending.get(release.version);
			if (!update) throw new UpdateError('download-failed', 'check again first');
			let received = 0;
			let total: number | null = release.sizeBytes ?? null;
			// The plugin cannot stop a download: a cancelled one finishes unseen and is ignored.
			const done = update.download((event) => {
				if (event.event === 'Started') total = event.data.contentLength ?? total;
				if (event.event === 'Progress') received += event.data.chunkLength;
				if (!signal.aborted) onProgress({ received, total });
			});
			const cancelled = new Promise<never>((_, reject) => {
				if (signal.aborted) reject(aborted());
				signal.addEventListener('abort', () => reject(aborted()), { once: true });
			});
			try {
				await Promise.race([done, cancelled]);
				downloaded = update;
			} catch (e) {
				if (e instanceof DOMException) throw e;
				const message = String(e);
				throw new UpdateError(
					/signature/i.test(message) ? 'signature-failed' : 'download-failed',
					message
				);
			}
		},

		async install() {
			if (installsOnRestart()) return;
			try {
				await downloaded?.install();
			} catch (e) {
				throw new UpdateError('signature-failed', String(e));
			}
		},

		async relaunch() {
			// On Windows this runs the installer, which ends the app and starts the new version.
			if (installsOnRestart() && downloaded) await downloaded.install();
			await relaunch();
		}
	};
}
