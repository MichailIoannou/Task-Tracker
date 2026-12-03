// The drag previews and the arrow-key steps: where a dragged edge, a moved block or an edge stepped with
// the keyboard would land, by the backend's rules (`timelineRules.ts`). Kept apart from `timeline.ts`.
import {
	moveStretch,
	nextStop,
	resizePlannedEnd,
	MINUTE,
	resizeStretches,
	roundToMinute,
	setTrackedRange,
	occ,
	type Edge
} from './timelineRules';
import type { TimelineBlock } from './timeline';

/** The index in `blocks` of the block a change `c` is about (not `skip`), or -1. */
function changeIndex(
	blocks: TimelineBlock[],
	c: { taskId: string; from: number },
	skip = -1
): number {
	return blocks.findIndex((k, n) => n !== skip && k.taskId === c.taskId && k.start === c.from);
}

/** A resize in progress: where the dragged edge ends up and which neighbour edge it pushes. */
export interface ResizePreview {
	to: number;
	/**
	 * The edge of the adjacent block that moves with it, if the drag grows into that block; `planEnd` its new
	 * planned end as the change has it (null: cleared, missing: it stays).
	 */
	pushed: { index: number; edge: Edge; at: number; planEnd?: number | null } | null;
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
	// Joined into the running block of its task, the block's own change is a removal: the edge still lands
	// at `res.at`, which is what a release sends.
	const to =
		res.at ?? (own ? (edge === 'start' ? own.start : own.end) : edge === 'start' ? b.start : b.end);
	const indexOf = (c: { taskId: string; from: number }) => changeIndex(blocks, c);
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
			at: edge === 'end' ? other.start : other.end,
			...(other.planEnd !== undefined ? { planEnd: other.planEnd } : {})
		},
		removed
	};
}

/** A move in progress: the moved block's new span, and what it does to the blocks it lands on. */
export interface MovePreview {
	start: number;
	end: number;
	/** Indices (in `blocks`) of the blocks it covers whole: consumed, gone once released. */
	removed: number[];
	/**
	 * The blocks it trims (index, new span, and new planned end as the change has it: null cleared, missing
	 * kept); a block it lands inside (split) is not among them. The running block's planned part cut back is.
	 */
	cut: { index: number; start: number; end: number; planEnd?: number | null }[];
	/** Indices of the blocks it takes time from (cut, split or consumed). */
	taken: number[];
}

/**
 * Where dragging the body of `blocks[i]` so that its start is at `want` lands (`moveStretch`, the
 * backend's rule; `steal` false keeps it between its neighbours): the new span and the blocks it
 * takes time from, or null when the rule refuses (the running block, no room).
 */
export function movePreview(
	blocks: TimelineBlock[],
	i: number,
	want: number,
	now: number,
	steal = true
): MovePreview | null {
	const b = blocks[i];
	if (!b) return null;
	const res = moveStretch(blocks, b, want, now, steal);
	if ('error' in res) return null;
	const own = res.changes.find((c) => c.taskId === b.taskId && c.from === b.start);
	// Joined into a block of its own task, it is drawn as the joined block.
	const joined = res.changes.find((c) => c.taskId === b.taskId && !c.removed && !c.added);
	const span = own && !own.removed ? own : (joined ?? b);
	const indexOf = (c: { taskId: string; from: number }) => changeIndex(blocks, c, i);
	// A block with a new tail (`added`) was split: it is drawn whole, under the moved block.
	const split = new Set(res.changes.filter((c) => c.added).map((c) => c.taskId));
	const others = res.changes
		.filter((c) => !c.added)
		.map((c) => ({ c, index: indexOf(c) }))
		.filter(({ index }) => index >= 0);
	return {
		start: span.start,
		end: span.end,
		removed: others.filter(({ c }) => c.removed).map(({ index }) => index),
		cut: others
			.filter(({ c }) => !c.removed && !split.has(c.taskId))
			.map(({ c, index }) => ({
				index,
				start: c.start,
				end: c.end,
				...(c.planEnd !== undefined ? { planEnd: c.planEnd } : {})
			})),
		taken: others.map(({ index }) => index)
	};
}

/**
 * Where an edge goes on ← / → (`dir` -1 / 1): the previous / next stop (a whole minute or a
 * neighbour's edge). Null when it would not move.
 */
export function keyStop(
	blocks: TimelineBlock[],
	i: number,
	edge: Edge,
	dir: 1 | -1,
	now: number,
	steal = true
): number | null {
	const b = blocks[i];
	if (!b) return null;
	const at = edge === 'start' ? b.start : b.end;
	const to = nextStop(blocks, b, edge, dir, now, steal);
	return to === null || to === at ? null : to;
}

/**
 * Where dragging the planned end of `blocks[i]` toward `want` lands (`resizePlannedEnd`, the backend's
 * rule; the end may lie in the future): the new planned end, the tracked end when the plan is cleared,
 * or null when the rule refuses (the running block).
 */
export function planEndPreview(blocks: TimelineBlock[], i: number, want: number): number | null {
	const b = blocks[i];
	if (!b) return null;
	const res = resizePlannedEnd(blocks, b, want);
	if ('error' in res) return null;
	const own = res.changes[0];
	return own ? (own.planEnd ?? b.end) : (b.planEnd ?? b.end);
}

/**
 * Where the tracked end of the fully planned block `blocks[i]` goes when dragged toward `want`
 * (`setTrackedRange`, the backend's rule, set exactly): to the whole minute, clamped to a minute
 * after the start, now and the next block's start (or the block's own planned end, when later).
 * Null when the rule refuses anyway.
 */
export function rangePreview(
	blocks: TimelineBlock[],
	i: number,
	want: number,
	now: number
): number | null {
	const b = blocks[i];
	if (!b) return null;
	const next = blocks[i + 1];
	const hi = next ? Math.max(next.start, occ(b)) : Infinity;
	const to = Math.min(Math.max(roundToMinute(want), b.start + MINUTE), now, hi);
	return 'error' in setTrackedRange(blocks, b, b.start, to, now) ? null : to;
}
