// What is saved about the hints (settings.json `hints`, shared by the main window and the popup), and the
// rules for when a sequence may show. Pure, so it is unit tested; hints.svelte.ts does the saving.
import { SEQUENCE_IDS, type HintSequence, type SequenceId } from './sequences';

/** Hints on or off, and the sequences already seen. `null` in the settings: not decided yet (see `firstLaunch`). */
export interface HintsState {
	on: boolean;
	seen: SequenceId[];
}

/** Replay: hints on and nothing seen, so the welcome and every view's hints show again. */
export const replayState = (): HintsState => ({ on: true, seen: [] });

/** Someone who used the app before hints existed: they know the basics, so nothing shows unless replayed. */
export const knownUserState = (): HintsState => ({ on: true, seen: [...SEQUENCE_IDS] });

export function markSeen(state: HintsState, id: SequenceId): HintsState {
	return state.seen.includes(id) ? state : { ...state, seen: [...state.seen, id] };
}

export const turnedOff = (state: HintsState): HintsState => ({ ...state, on: false });

/**
 * At start-up with no saved hints state: a fresh install (no tasks yet) gets the welcome; anyone with tasks
 * used an older version, so they are marked as having seen everything (they can replay from Settings).
 * With a saved state there is nothing to decide.
 */
export function firstLaunch(
	hints: HintsState | null,
	taskCount: number
): 'welcome' | 'known' | null {
	if (hints) return null;
	return taskCount > 0 ? 'known' : 'welcome';
}

/** Whether `seq` may start by itself now: hints on, not seen, and the first run done (its welcome comes first). */
export function mayStart(hints: HintsState | null, seq: HintSequence): boolean {
	if (!hints?.on || hints.seen.includes(seq.id)) return false;
	return seq.id === 'firstRun' || hints.seen.includes('firstRun');
}

/** Whether `seq` belongs on this window and page. */
export function shownHere(seq: HintSequence, window: 'main' | 'popup', pathname: string): boolean {
	return seq.window === window && (!seq.route || pathname === seq.route);
}

/** Reads a saved value defensively: anything malformed counts as not decided. */
export function parseHints(raw: unknown): HintsState | null {
	if (!raw || typeof raw !== 'object') return null;
	const { on, seen } = raw as { on?: unknown; seen?: unknown };
	if (typeof on !== 'boolean' || !Array.isArray(seen)) return null;
	return { on, seen: seen.filter((id): id is SequenceId => SEQUENCE_IDS.includes(id)) };
}
