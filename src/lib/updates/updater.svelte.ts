// The update store: runs the update source through the state machine (machine.ts), keeps what the UI
// shows (the dialog, What's new) and raises the update toasts. One instance, started by the (main) layout
// on desktop.

import { get } from 'svelte/store';
import { getSettings, updateSettings } from '$lib/api';
import { APP_VERSION } from '$lib/constants';
import { autoCheckUpdates, developerMode } from '$lib/stores/settings';
import { dismissToast, showToast } from '$lib/toasts';
import { initialState, transition, updateOf, type UpdateEvent, type UpdateState } from './machine';
import { BUNDLED_RELEASES, type Release } from './releases';
import { simulatedSource, updateSimulation } from './simulatedSource';
import { productionSource, UpdateError, type UpdateErrorKind, type UpdateSource } from './source';
import { isNewer, startupWhatsNew } from './version';

/** Background checks: at start and this often after (while the setting is on). */
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
/** One toast for the update itself (found, ready, download stopped), another for a failed manual check. */
const UPDATE_TOAST = 'update';
const CHECK_TOAST = 'update-check';

export type WhatsNewTab = 'notes' | 'releases';

const errorKind = (e: unknown, fallback: UpdateErrorKind) =>
	e instanceof UpdateError ? e.kind : fallback;

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

class Updater {
	state = $state.raw<UpdateState>(initialState);
	/** When the last check answered (this session). */
	lastChecked = $state<Date | null>(null);
	dialogOpen = $state(false);
	/** The What's new panel: which release it shows (null: closed) and, in a thin window, which tab. */
	whatsNew = $state<{ version: string; tab: WhatsNewTab } | null>(null);
	/** The version the last update came from; What's new tags it "Updated from". */
	updatedFrom = $state<string | null>(null);
	skippedVersion = $state<string | null>(null);

	private started = false;
	private abort: AbortController | null = null;

	/** The simulated source in developer mode when chosen there, else the real one. */
	private get source(): UpdateSource {
		return get(developerMode) && get(updateSimulation) ? simulatedSource : productionSource();
	}

	/** The update being offered, downloaded or installed, if any. */
	get update(): Release | null {
		return updateOf(this.state);
	}

	/** Every release What's new can show, newest first: an offered update, then the bundled ones. */
	get releases(): Release[] {
		const update = this.update;
		return update && !BUNDLED_RELEASES.some((r) => r.version === update.version)
			? [update, ...BUNDLED_RELEASES]
			: BUNDLED_RELEASES;
	}

	/** Start-up (once): reads the update settings, opens What's new on the first start of a new
	 * version, and starts the background checks. */
	async start() {
		if (this.started) return;
		this.started = true;
		let settings;
		try {
			settings = await getSettings();
		} catch (e) {
			console.error('Could not read the update settings:', e);
			return;
		}
		this.skippedVersion = settings.skippedVersion;
		this.updatedFrom = settings.updatedFrom;
		const startup = startupWhatsNew(
			settings.lastSeenVersion,
			APP_VERSION,
			settings.whatsNewAfterUpdate
		);
		if (startup.updatedFrom) this.updatedFrom = startup.updatedFrom;
		if (startup.remember)
			updateSettings({
				lastSeenVersion: APP_VERSION,
				...(startup.updatedFrom ? { updatedFrom: startup.updatedFrom } : {})
			}).catch((e) => console.error('Could not save the app version:', e));
		if (startup.show) this.openWhatsNew();
		if (settings.autoCheckUpdates) this.check();
		setInterval(() => {
			if (get(autoCheckUpdates)) this.check();
		}, CHECK_EVERY_MS);
	}

	/** Looks for a new version. Only a `manual` check reports errors and shows a skipped version. */
	async check(manual = false) {
		if (!this.send({ type: 'check', manual })) return;
		dismissToast(CHECK_TOAST);
		try {
			const found = await this.source.check();
			this.lastChecked = new Date();
			const update = found && isNewer(found.version, APP_VERSION) ? found : null;
			this.send({ type: 'checked', update, skipped: this.skippedVersion });
		} catch (e) {
			this.send({ type: 'check-failed', error: errorKind(e, 'offline') });
		}
	}

	/** Downloads the offered update, then installs it (signature check included). */
	async download() {
		if (!this.send({ type: 'download' })) return;
		const update = this.update!;
		const source = this.source;
		const abort = new AbortController();
		this.abort = abort;
		try {
			await source.download(update, (p) => this.send({ type: 'progress', ...p }), abort.signal);
		} catch (e) {
			if (!isAbort(e))
				this.send({ type: 'download-failed', error: errorKind(e, 'download-failed') });
			return;
		} finally {
			if (this.abort === abort) this.abort = null;
		}
		if (!this.send({ type: 'downloaded' })) return;
		try {
			await source.install(update);
			this.send({ type: 'installed' });
		} catch (e) {
			this.send({ type: 'install-failed', error: errorKind(e, 'signature-failed') });
		}
	}

	cancelDownload() {
		this.abort?.abort();
		this.send({ type: 'cancel' });
	}

	/** Closes an error: back to the offered update, if any. */
	dismissError() {
		this.send({ type: 'dismiss' });
	}

	/** Hides the offered version: background checks no longer announce it. */
	skip() {
		const update = this.update;
		if (!update || !this.send({ type: 'skip' })) return;
		this.skippedVersion = update.version;
		this.dialogOpen = false;
		updateSettings({ skippedVersion: update.version }).catch((e) =>
			console.error('Could not save the skipped version:', e)
		);
	}

	/** Restarts into the installed update. */
	async restart() {
		if (this.state.kind !== 'ready') return;
		this.dialogOpen = false;
		await this.source.relaunch();
		this.send({ type: 'relaunched' });
	}

	openDialog() {
		this.dialogOpen = true;
	}

	closeDialog() {
		this.dialogOpen = false;
	}

	openWhatsNew(version = APP_VERSION, tab: WhatsNewTab = 'notes') {
		this.whatsNew = { version, tab };
	}

	closeWhatsNew() {
		this.whatsNew = null;
	}

	/** Applies `event`; false when it did not fit the current state (nothing changed). */
	private send(event: UpdateEvent): boolean {
		const prev = this.state;
		const next = transition(prev, event);
		if (next === prev) return false;
		this.state = next;
		this.announce(prev, next);
		return true;
	}

	/** The toasts (and the signature dialog) a change of state brings. */
	private announce(prev: UpdateState, next: UpdateState) {
		const update = updateOf(next);
		const v = update?.version;
		if (next.kind === 'available' && prev.kind === 'checking') {
			showToast({
				id: UPDATE_TOAST,
				variant: 'info',
				title: `Task Tracker ${v} is available`,
				detail: `${update!.summary}.`,
				persistent: true,
				secondary: { label: 'Later', onClick: () => {} },
				action: { label: 'View', onClick: () => this.openWhatsNew(v) }
			});
		} else if (next.kind === 'ready') {
			showToast({
				id: UPDATE_TOAST,
				variant: 'success',
				title: `${v} is ready to install`,
				detail: 'Restart when it suits you: the header keeps a Restart button.',
				persistent: true,
				secondary: { label: 'Later', onClick: () => {} },
				action: { label: 'Restart', onClick: () => this.restart() }
			});
		} else if (next.kind === 'error' && next.error === 'signature-failed') {
			// Stays a dialog with the explanation.
			dismissToast(UPDATE_TOAST);
			this.dialogOpen = true;
		} else if (next.kind === 'error' && update) {
			showToast({
				id: UPDATE_TOAST,
				variant: 'error',
				title: `The ${v} download stopped`,
				detail: 'The connection dropped. Nothing was installed.',
				persistent: true,
				secondary: { label: 'Dismiss', onClick: () => this.dismissError() },
				action: { label: 'Try again', onClick: () => this.download() }
			});
		} else if (next.kind === 'error') {
			showToast({
				id: CHECK_TOAST,
				variant: 'warning',
				title: 'Can’t check for updates',
				detail: 'GitHub can’t be reached. Check your connection.',
				persistent: true,
				secondary: { label: 'Dismiss', onClick: () => this.dismissError() },
				action: { label: 'Try again', onClick: () => this.check(true) }
			});
		} else if (prev.kind !== next.kind && (next.kind === 'downloading' || next.kind === 'idle')) {
			// Downloading, skipped or restarted: the offer is no longer news.
			dismissToast(UPDATE_TOAST);
		}
		if (prev.kind === 'error' && next.kind !== 'error') dismissToast(CHECK_TOAST);
	}
}

export const updater = new Updater();
