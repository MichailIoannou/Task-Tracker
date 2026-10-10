// The drag previews and the arrow-key steps: where a dragged edge, a moved block or an edge stepped with
// the keyboard would land, by the backend's rules (`timelineRules.ts`). Kept apart from `timeline.ts`.
import { moveStretch, nextStop, resizeStretches, type Edge } from './timelineRules';
import { QUARTER, type TimelineBlock } from './timeline';

/** A resize in progress: where the dragged edge ends up and which neighbour edge it pushes. */
export interface ResizePreview {
	to: number;
	/** The edge of the adjacent block that moves with it, if the drag grows into that block. */
	pushed: { index: number; edge: Edge; at: number } | null;
	/** Indices (in `blocks`) of the blocks the edge passes completely: consumed, gone once released. */
	removed: number[];
}

/**
 * Where dragging an edge of `blocks[i]` toward `want` lands: `resizeStretches` (the backend's
 * rules), with a drag past now stopping at now. `blocks` are sorted by start. Null when the rule
 * refuses (the end of the running block, which is fixed at now).
 */
export function resizePreview(
	blocks: TimelineBlock[],
	i: number,
	edge: Edge,
	want: number,
	now: number,
	steal = true
): ResizePreview | null {
	const b = blocks[i];
	if (!b) return null;
	const res = resizeStretches(blocks, b, edge, Math.min(want, now), now, steal);
	if ('error' in res) return null;
	const own = res.changes.find((c) => c.taskId === b.taskId && c.from === b.start);
	const to = own ? (edge === 'start' ? own.start : own.end) : edge === 'start' ? b.start : b.end;
	const indexOf = (c: { taskId: string; from: number }) =>
		blocks.findIndex((k) => k.taskId === c.taskId && k.start === c.from);
	const removed = res.changes
		.filter((c) => c.removed)
		.map(indexOf)
		.filter((k) => k >= 0);
	const other = res.changes.find((c) => c !== own && !c.removed);
	const index = other ? indexOf(other) : -1;
	if (!other || index < 0) return { to, pushed: null, removed };
	return {
		to,
		pushed: {
			index,
			edge: edge === 'end' ? 'start' : 'end',
			at: edge === 'end' ? other.start : other.end
		},
		removed
	};
}

/**
 * Where dragging the body of `blocks[i]` so that its start is at `want` lands (`moveStretch`, the
 * backend's rule): the new span, or null when the rule refuses (the running block).
 */
export function movePreview(
	blocks: TimelineBlock[],
	i: number,
	want: number,
	now: number
): { start: number; end: number } | null {
	const b = blocks[i];
	if (!b) return null;
	const res = moveStretch(blocks, b, want, now);
	if ('error' in res) return null;
	const own = res.changes.find((c) => c.taskId === b.taskId && c.from === b.start);
	return own ? { start: own.start, end: own.end } : { start: b.start, end: b.end };
}

/**
 * Where an edge goes on ← / → (`dir` -1 / 1): the previous / next stop; with Shift, 15 minutes
 * on, then the nearest stop. Null when it would not move.
 */
export function keyStop(
	blocks: TimelineBlock[],
	i: number,
	edge: Edge,
	dir: 1 | -1,
	shift: boolean,
	now: number,
	steal = true
): number | null {
	const b = blocks[i];
	if (!b) return null;
	const at = edge === 'start' ? b.start : b.end;
	const to = shift
		? (resizePreview(blocks, i, edge, at + dir * QUARTER, now, steal)?.to ?? null)
		: nextStop(blocks, b, edge, dir, now, steal);
	return to === null || to === at ? null : to;
}
