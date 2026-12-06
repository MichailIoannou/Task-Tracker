// A pretend update source for trying the update flow without GitHub: chosen in Settings › Developer
// (developer mode), it finds a sample 1.01b and walks it through download, install and "restart" with fake
// progress. Nothing is downloaded or installed. UI tests drive it through `window.__updateSimulation`
// (dev builds only), e.g. setting `paused` to hold the download at its current percentage.

import { writable, get } from 'svelte/store';
import { showToast } from '$lib/toasts';
import type { Release } from './releases';
import {
	UpdateError,
	type AvailableUpdate,
	type DownloadProgress,
	type UpdateSource
} from './source';

/** What the next check (and the steps after it) does. */
export type SimulatedOutcome =
	'available' | 'up-to-date' | 'offline' | 'download-failed' | 'signature-failed';

export const SIMULATED_OUTCOMES: { value: SimulatedOutcome; label: string }[] = [
	{ value: 'available', label: 'Update available' },
	{ value: 'up-to-date', label: 'Up to date' },
	{ value: 'offline', label: 'Offline' },
	{ value: 'download-failed', label: 'Download fails' },
	{ value: 'signature-failed', label: 'Signature check fails' }
];

const STORAGE_KEY = 'updateSimulation';

function readStored(): SimulatedOutcome | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return SIMULATED_OUTCOMES.some((o) => o.value === raw) ? (raw as SimulatedOutcome) : null;
	} catch {
		return null;
	}
}

/** The simulation's outcome, or null for the real source; kept in localStorage (a developer setting). */
export const updateSimulation = writable<SimulatedOutcome | null>(readStored());
updateSimulation.subscribe((value) => {
	try {
		if (value) localStorage.setItem(STORAGE_KEY, value);
		else localStorage.removeItem(STORAGE_KEY);
	} catch {}
});

/** The sample update: the 2 Dec 2026 release notes from the design. No media is bundled for it, so its
 * clips and image show the "not downloaded" placeholder. */
export const SAMPLE_UPDATE: Release = {
	version: '1.01b',
	date: '2026-12-02',
	sizeBytes: 7_400_000,
	summary: 'Tasks across days, merge duplicates, a bigger task popup',
	highlights: [
		'A Tasks page: one task across all the days it was used',
		'Merge a misspelt duplicate into the real task',
		'The task popup shows a year of use and every day at once',
		'Save errors are shown instead of lost'
	],
	blocks: [
		{ kind: 'heading', text: 'Manage a task across days' },
		{
			kind: 'text',
			text: 'The new Tasks page lists every task name with the days it was used. Pick one to see a year of use, tag or re-status several days at once, or split days off into a new task.'
		},
		{
			kind: 'clip',
			length: '0:12',
			caption: 'Tasks page: pick a task, choose days, act on them together'
		},
		{ kind: 'heading', text: 'Merge duplicates' },
		{
			kind: 'text',
			text: 'A task typed as “Stadnup” is flagged next to “Standup”. Merge it in one step: its days, time and notes move over.'
		},
		{ kind: 'clip', length: '0:08' },
		{ kind: 'heading', text: 'A bigger task popup' },
		{
			kind: 'text',
			text: 'Opening a task now shows when it was used over the past year and all of its days beside the day you opened.'
		},
		{ kind: 'clip', length: '0:10' },
		{ kind: 'image', caption: 'In a thin window the two halves become tabs.' },
		{ kind: 'heading', text: 'Also in this release' },
		{
			kind: 'list',
			items: [
				'Automatic breaks while the screen is locked or you are idle',
				'Weekly view: tags for each day',
				'Calendar: a day’s breaks are one Breaks card',
				'Save errors are shown as a message instead of being lost',
				'A bigger app icon'
			]
		}
	]
};

const wait = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((resolve, reject) => {
		const t = setTimeout(resolve, ms);
		signal?.addEventListener(
			'abort',
			() => {
				clearTimeout(t);
				reject(new DOMException('Aborted', 'AbortError'));
			},
			{ once: true }
		);
	});

export class SimulatedSource implements UpdateSource {
	/** Milliseconds per step: the check takes 4 steps, each 5% of the download one, the install `installSteps`. */
	stepMs = 120;
	installSteps = 6;
	/** Holds the download at its current percentage while true (for tests and screenshots). */
	paused = false;
	/** How often `relaunch` was called. */
	relaunches = 0;

	private get outcome(): SimulatedOutcome {
		return get(updateSimulation) ?? 'available';
	}

	async check(): Promise<AvailableUpdate | null> {
		await wait(this.stepMs * 4);
		if (this.outcome === 'offline') throw new UpdateError('offline');
		return this.outcome === 'up-to-date' ? null : SAMPLE_UPDATE;
	}

	async download(
		update: AvailableUpdate,
		onProgress: (p: DownloadProgress) => void,
		signal: AbortSignal
	): Promise<void> {
		const total = update.sizeBytes ?? 7_400_000;
		const steps = 20;
		for (let i = 0; i <= steps;) {
			onProgress({ received: Math.round((total * i) / steps), total });
			await wait(this.stepMs, signal);
			if (this.paused) continue;
			if (this.outcome === 'download-failed' && i === 8) throw new UpdateError('download-failed');
			i++;
		}
	}

	async install(): Promise<void> {
		await wait(this.stepMs * this.installSteps);
		if (this.outcome === 'signature-failed') throw new UpdateError('signature-failed');
	}

	async relaunch(): Promise<void> {
		this.relaunches++;
		showToast({
			variant: 'info',
			title: 'Restart simulated',
			detail: 'The simulated update source installs nothing; the app keeps running.'
		});
	}
}

export const simulatedSource = new SimulatedSource();

if (import.meta.env.DEV && typeof window !== 'undefined')
	(window as unknown as { __updateSimulation: SimulatedSource }).__updateSimulation =
		simulatedSource;
