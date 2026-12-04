// The hints at run time, one per window: the saved state (read from and written to the backend settings,
// so the main window and the popup share it) and the sequence showing now. HintsHost.svelte decides when a
// sequence starts; HintOverlay.svelte draws it.
import { emit, emitTo } from '@tauri-apps/api/event';
import { getSettings, updateSettings } from '$lib/api';
import { showToast } from '$lib/toasts';
import {
	sequence,
	type HintContext,
	type HintSequence,
	type HintStep,
	type SequenceId
} from './sequences';
import { markSeen, parseHints, replayState, turnedOff, type HintsState } from './state';

/** Broadcast to every window after a change, so each one's copy stays current. */
export const HINTS_CHANGED = 'hints-changed';
/** The popup has no toasts: it asks the main window to show the hints-off toast for it. */
export const HINTS_SKIPPED = 'hints-skipped';

export interface ActiveHints {
	seq: HintSequence;
	/** The steps whose target was on screen when the sequence (or, after the welcome, its hints) started. */
	steps: HintStep[];
	index: number;
	/** The welcome card shows (before the steps). */
	welcome: boolean;
}

/** The steps of `seq` whose target is on the page now. */
function presentSteps(seq: HintSequence): HintStep[] {
	return seq.steps.filter((s) => document.querySelector(s.target));
}

class Hints {
	/** Which window this is (set by its HintsHost). */
	windowKind: 'main' | 'popup' = 'main';
	/** The saved state; null until read, and while nothing is saved yet (a fresh install before its welcome). */
	saved = $state<HintsState | null>(null);
	loaded = $state(false);
	active = $state<ActiveHints | null>(null);
	/** The welcome waits for the Daily page (first run, or Replay hints from Settings). */
	welcomePending = $state(false);
	context = $state<HintContext>({ popupShortcut: null });

	async load() {
		this.saved = parseHints((await getSettings()).hints);
		this.loaded = true;
	}

	/** Applies `change` to the stored state (read fresh, so a change made in the other window is kept) and saves it. */
	async change(change: (state: HintsState) => HintsState) {
		const stored = parseHints((await getSettings()).hints) ?? replayState();
		const saved = parseHints((await updateSettings({ hints: change(stored) })).hints);
		this.saved = saved;
		await emit(HINTS_CHANGED, saved);
	}

	/** Shows `id`, at step `at`, or its welcome card first. False when none of its targets is on the page. */
	start(id: SequenceId, { welcome = false, at = 0 } = {}): boolean {
		const seq = sequence(id);
		const steps = presentSteps(seq);
		if (!welcome && steps.length === 0) return false;
		this.active = { seq, steps, index: Math.min(at, Math.max(steps.length - 1, 0)), welcome };
		return true;
	}

	/** Next, a click anywhere, Enter: the next hint (from the welcome: its first hint); after the last one the sequence is seen. */
	next() {
		const a = this.active;
		if (!a) return;
		// After the welcome its hints start with the targets on the page by then.
		const steps = a.welcome ? presentSteps(a.seq) : a.steps;
		if (a.welcome && steps.length > 0) {
			this.active = { ...a, steps, index: 0, welcome: false };
		} else if (!a.welcome && a.index < steps.length - 1) {
			this.active = { ...a, index: a.index + 1 };
		} else {
			this.close();
		}
	}

	/** Esc, or the last hint's Got it: this sequence is seen. */
	close() {
		const a = this.active;
		if (!a) return;
		this.active = null;
		void this.change((s) => markSeen(s, a.seq.id));
	}

	/** Skip: hints off everywhere, with a toast whose Undo turns them back on (and here, picks up where it was). */
	async skip() {
		const a = this.active;
		if (!a) return;
		this.active = null;
		await this.change(turnedOff);
		if (this.windowKind === 'popup') {
			await emitTo('main', HINTS_SKIPPED);
			return;
		}
		this.toastHintsOff(() => this.start(a.seq.id, { welcome: a.welcome, at: a.index }));
	}

	/** The hints-off toast; Undo turns hints back on, then runs `resume`. */
	toastHintsOff(resume?: () => void) {
		showToast({
			id: 'hints-off',
			variant: 'info',
			title: 'Hints turned off',
			detail: 'Replay them in Settings.',
			action: {
				label: 'Undo',
				onClick: () => void this.change((s) => ({ ...s, on: true })).then(resume)
			}
		});
	}

	/** Settings' switch. */
	setOn(on: boolean) {
		return this.change((s) => ({ ...s, on }));
	}

	/** Settings' Replay hints: everything unseen, and the welcome again once the Daily page shows. */
	async replay() {
		await this.change(replayState);
		this.welcomePending = true;
	}
}

export const hints = new Hints();
