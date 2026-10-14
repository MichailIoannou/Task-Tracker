import { handleTime, type PlacedBlock, type TimelineBlock } from '$lib/timeline';
import { keyStop } from '$lib/timelinePreview';
import { MINUTE, type Edge, type ResizeMode } from '$lib/timelineRules';

interface KeyResizeDeps {
	blocks: () => TimelineBlock[];
	now: () => number;
	/** Focus mode: no stealing from a neighbour */
	focus: () => boolean;
	/** A block's index among the real ones (`blocks()`) */
	realIndex: (taskId: string, start: number) => number;
	/** Where the resize `d` puts its edge when dragged toward `want` (the mode's rule), or null when it refuses */
	target: (
		d: { taskId: string; start: number; edge: Edge; mode: ResizeMode },
		want: number
	) => number | null;
	/** Sends the resize to the backend */
	send: (mode: ResizeMode, b: TimelineBlock, edge: Edge, to: number) => unknown;
}

/** The keyboard on a resize handle: Left / Right move the edge one step (`keyStop`; a minute for a planned or range end). */
export function createKeyResize({ blocks, now, focus, realIndex, target, send }: KeyResizeDeps) {
	return function keyResize(
		e: KeyboardEvent,
		b: PlacedBlock,
		edge: Edge,
		mode: ResizeMode = 'edge'
	) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		if (b.continued) return;
		const all = blocks();
		const i = realIndex(b.taskId, b.start);
		if (mode === 'edge') {
			const to = keyStop(all, i, edge, e.key === 'ArrowRight' ? 1 : -1, now(), !focus());
			if (to !== null) void send(mode, all[i], edge, to);
			return;
		}
		// The planned end, or the tracked end of a fully planned block (exactly: no stealing): a minute a step.
		const at = handleTime(b, edge, mode);
		const to = target(
			{ taskId: b.taskId, start: b.start, edge, mode },
			at + (e.key === 'ArrowRight' ? MINUTE : -MINUTE)
		);
		if (to !== null && to !== at) void send(mode, all[i], edge, to);
	};
}
