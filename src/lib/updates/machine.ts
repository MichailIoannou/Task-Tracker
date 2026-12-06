// The update flow as a pure state machine: `transition(state, event)` gives the next state, and an event
// that does not fit the current state leaves it unchanged (a late progress report after a cancel, a
// second check while downloading). The store (updater.svelte.ts) runs the source and the side effects.

import type { AvailableUpdate, UpdateErrorKind } from './source';

export type UpdateState =
	| { kind: 'idle' }
	| { kind: 'checking'; manual: boolean }
	| { kind: 'up-to-date' }
	| { kind: 'available'; update: AvailableUpdate }
	| { kind: 'downloading'; update: AvailableUpdate; received: number; total: number | null }
	| { kind: 'installing'; update: AvailableUpdate }
	| { kind: 'ready'; update: AvailableUpdate }
	/** `update` is null when the check itself failed; `received`/`total` tell where a download stopped. */
	| {
			kind: 'error';
			error: UpdateErrorKind;
			update: AvailableUpdate | null;
			received?: number;
			total?: number | null;
	  };

export type UpdateEvent =
	| { type: 'check'; manual: boolean }
	/** The check's answer; `skipped` is the version the user chose to skip (a background check ignores it). */
	| { type: 'checked'; update: AvailableUpdate | null; skipped: string | null }
	| { type: 'check-failed'; error: UpdateErrorKind }
	| { type: 'download' }
	| { type: 'progress'; received: number; total: number | null }
	| { type: 'download-failed'; error: UpdateErrorKind }
	| { type: 'cancel' }
	| { type: 'downloaded' }
	| { type: 'installed' }
	| { type: 'install-failed'; error: UpdateErrorKind }
	/** Closes an error: back to the update if there is one. */
	| { type: 'dismiss' }
	| { type: 'skip' }
	| { type: 'relaunched' };

export const initialState: UpdateState = { kind: 'idle' };

/** The update the state is about, if any. */
export function updateOf(state: UpdateState): AvailableUpdate | null {
	return 'update' in state ? state.update : null;
}

/** Busy states: a check cannot start, and the update cannot be skipped. */
const busy = (s: UpdateState) =>
	s.kind === 'checking' ||
	s.kind === 'downloading' ||
	s.kind === 'installing' ||
	s.kind === 'ready';

export function transition(state: UpdateState, event: UpdateEvent): UpdateState {
	switch (event.type) {
		case 'check':
			return busy(state) ? state : { kind: 'checking', manual: event.manual };
		case 'checked':
			if (state.kind !== 'checking') return state;
			// A background check says nothing new quietly (idle: "Last checked …"), and ignores a skipped version.
			if (!event.update) return state.manual ? { kind: 'up-to-date' } : { kind: 'idle' };
			if (!state.manual && event.update.version === event.skipped) return { kind: 'idle' };
			return { kind: 'available', update: event.update };
		case 'check-failed':
			if (state.kind !== 'checking') return state;
			// Background checks never show errors.
			return state.manual ? { kind: 'error', error: event.error, update: null } : { kind: 'idle' };
		case 'download': {
			const update = updateOf(state);
			if (!update || (state.kind !== 'available' && state.kind !== 'error')) return state;
			return { kind: 'downloading', update, received: 0, total: update.sizeBytes ?? null };
		}
		case 'progress':
			if (state.kind !== 'downloading') return state;
			return { ...state, received: event.received, total: event.total };
		case 'download-failed':
			if (state.kind !== 'downloading') return state;
			return {
				kind: 'error',
				error: event.error,
				update: state.update,
				received: state.received,
				total: state.total
			};
		case 'cancel':
			return state.kind === 'downloading' ? { kind: 'available', update: state.update } : state;
		case 'downloaded':
			return state.kind === 'downloading' ? { kind: 'installing', update: state.update } : state;
		case 'installed':
			return state.kind === 'installing' ? { kind: 'ready', update: state.update } : state;
		case 'install-failed':
			if (state.kind !== 'installing') return state;
			return { kind: 'error', error: event.error, update: state.update };
		case 'dismiss':
			if (state.kind !== 'error') return state;
			return state.update ? { kind: 'available', update: state.update } : { kind: 'idle' };
		case 'skip':
			return updateOf(state) && !busy(state) ? { kind: 'idle' } : state;
		case 'relaunched':
			return state.kind === 'ready' ? { kind: 'idle' } : state;
	}
}

/** Download progress 0..1 (0 while the size is unknown). */
export function progressOf(state: UpdateState): number {
	if (state.kind === 'installing' || state.kind === 'ready') return 1;
	if (state.kind !== 'downloading' || !state.total) return 0;
	return Math.min(1, state.received / state.total);
}
