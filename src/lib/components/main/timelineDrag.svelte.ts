import { moveStretch, resizeStretch, swapStretches } from '$lib/api';
import {
	boxOf,
	clock,
	pxOf,
	swapTarget,
	type layoutTimeline,
	type PlacedBlock,
	type TimelineBlock
} from '$lib/timeline';
import { keyStop, movePreview, resizePreview } from '$lib/timelinePreview';
import { MINUTE, type Edge } from '$lib/timelineRules';

/** A press on a block's body moves it only after this many pixels. */
const MOVE_THRESHOLD_PX = 5;

type TimelineLayout = ReturnType<typeof layoutTimeline>;

type Drag =
	| {
			kind: 'resize';
			taskId: string;
			start: number;
			edge: Edge;
			x0: number;
			/** The scroll offset at the start: scrolling during the drag moves the edge too */
			s0: number;
			edge0: number;
			pxPerMin: number;
			to: number;
			done: boolean;
	  }
	| {
			kind: 'move';
			taskId: string;
			start: number;
			x0: number;
			dx: number;
			/** The scroll offset at the start and the scale: scrolling moves the block too */
			s0: number;
			pxPerMin: number;
			/** Where the block's start would be without snapping */
			want: number;
			active: boolean;
			/** The block under the pointer, if any: releasing there swaps instead of moving */
			target: { taskId: string; start: number } | null;
			/** Released and sent to the backend: the preview stays until the call settles */
			done: boolean;
	  };

/** What the drag reads from its strip, all lazily (getters), so it stays reactive and owns no view state. */
interface TimelineDragDeps {
	/** The blocks the rules work on (all of the day) */
	blocks: () => TimelineBlock[];
	/** The live layout (read by the swap hit test and the drawn previews, never by `dragStart`) */
	layout: () => TimelineLayout;
	now: () => number;
	/** Focus mode: no swapping, no stealing from a neighbour */
	focus: () => boolean;
	strip: () => HTMLElement | undefined;
	/** Read-only: the drag never writes the scroll position */
	scrollLeft: () => number;
	/** Reports a backend error */
	say: (err: unknown) => void;
}

type ShownBlock = TimelineLayout['blocks'][number] & { removed?: boolean };

const edgeTime = (b: TimelineBlock, edge: Edge) => (edge === 'start' ? b.start : b.end);

/** Starts a backend call; a synchronous throw becomes a rejection, so the caller's `.catch` and `.finally` still run. */
function attempt(start: () => Promise<void>): Promise<void> {
	try {
		return start();
	} catch (err) {
		return Promise.reject(err);
	}
}

/** The timeline's pointer / keyboard editing: resize an edge, move a block, swap two. */
export function createTimelineDrag(deps: TimelineDragDeps) {
	const { blocks, layout, now, focus, strip, scrollLeft, say } = deps;
	let drag: Drag | null = $state(null);
	// A drag that moved the pointer far enough must not also be a click on the block under it.
	let swallowClick = false;
	const swallowNextClick = () => {
		swallowClick = true;
		setTimeout(() => (swallowClick = false), 0);
	};

	/** A block's index among the drawn ones (`layout().blocks`) and among the real ones (`blocks()`, the rules'). */
	const indexOf = (taskId: string, start: number) =>
		layout().blocks.findIndex((b) => b.taskId === taskId && b.start === start);
	const realIndex = (taskId: string, start: number) =>
		blocks().findIndex((b) => b.taskId === taskId && b.start === start);

	/** Where a moving block (not over another block, which would swap) lands: the shared rule. */
	function movePreviewOf(d: Extract<Drag, { kind: 'move' }>) {
		if (!d.active || d.target) return null;
		return movePreview(blocks(), realIndex(d.taskId, d.start), d.want, now());
	}

	// Where a dragged edge / block would put its start (what `layoutTimeline` takes as `startAt`). Must not
	// read the layout: the layout depends on this.
	const dragStart = $derived.by(() => {
		if (drag?.kind === 'move') return movePreviewOf(drag)?.start;
		if (drag?.kind !== 'resize' || drag.edge !== 'start') return undefined;
		return resizePreview(
			blocks(),
			realIndex(drag.taskId, drag.start),
			'start',
			drag.to,
			now(),
			!focus()
		)?.to;
	});

	// What is shown: the layout, with the edges a resize drag moves (the dragged one and the pushed neighbour).
	const shown = $derived.by(() => {
		const lay = layout();
		const all = blocks();
		const out: ShownBlock[] = lay.blocks.map((b) => ({ ...b }));
		if (drag?.kind === 'move') {
			const moved = movePreviewOf(drag);
			if (moved) {
				const i = indexOf(drag.taskId, drag.start);
				Object.assign(out[i], boxOf(lay, moved.start, moved.end));
			}
			return out;
		}
		if (drag?.kind !== 'resize') return out;
		const preview = resizePreview(
			all,
			realIndex(drag.taskId, drag.start),
			drag.edge,
			drag.to,
			now(),
			!focus()
		);
		if (!preview) return out;
		const apply = (b: TimelineBlock, edge: Edge, at: number) => {
			const next = edge === 'start' ? { start: at, end: b.end } : { start: b.start, end: at };
			Object.assign(out[indexOf(b.taskId, b.start)], boxOf(lay, next.start, next.end));
		};
		apply(all[realIndex(drag.taskId, drag.start)], drag.edge, preview.to);
		if (preview.pushed) apply(all[preview.pushed.index], preview.pushed.edge, preview.pushed.at);
		// A block the edge passes completely is consumed: it disappears while dragging, and is back when the drag goes back.
		for (const k of preview.removed) out[indexOf(all[k].taskId, all[k].start)].removed = true;
		return out;
	});

	/** The label of the edge being dragged: its time and where it is on the strip. */
	const dragLabel = $derived.by(() => {
		const lay = layout();
		if (drag?.kind === 'move') {
			const moved = movePreviewOf(drag);
			if (!moved || !lay.origin) return null;
			const mid = (moved.start + moved.end) / 2;
			return {
				text: `${clock(moved.start)}–${clock(moved.end)}`,
				left: pxOf(lay, mid)
			};
		}
		if (drag?.kind !== 'resize') return null;
		const i = realIndex(drag.taskId, drag.start);
		const preview = resizePreview(blocks(), i, drag.edge, drag.to, now(), !focus());
		if (!preview || !lay.origin) return null;
		return { text: clock(preview.to), left: pxOf(lay, preview.to) };
	});

	function startResize(e: PointerEvent, b: PlacedBlock, edge: Edge) {
		if (e.button !== 0) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = {
			kind: 'resize',
			taskId: b.taskId,
			start: b.start,
			edge,
			x0: e.clientX,
			s0: scrollLeft(),
			edge0: edgeTime(b, edge),
			pxPerMin: layout().pxPerMin,
			to: edgeTime(b, edge),
			done: false
		};
	}

	function moveResize(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		const dx = e.clientX - drag.x0 + (scrollLeft() - drag.s0);
		drag.to = drag.edge0 + (dx / drag.pxPerMin) * MINUTE;
	}

	function endResize(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		const d = drag;
		const i = realIndex(d.taskId, d.start);
		const preview = resizePreview(blocks(), i, d.edge, d.to, now(), !focus());
		if (!preview || preview.to === Math.round(d.edge0) || e.type === 'pointercancel') {
			drag = null;
			return;
		}
		d.done = true;
		commit(blocks()[i], d.edge, preview.to).finally(() => {
			if (drag === d) drag = null;
		});
	}

	function commit(b: TimelineBlock, edge: Edge, to: number) {
		return attempt(() =>
			resizeStretch(
				b.taskId,
				new Date(b.start).toISOString(),
				edge,
				new Date(to).toISOString(),
				!focus()
			)
		).catch(say);
	}

	function keyResize(e: KeyboardEvent, b: PlacedBlock, edge: Edge) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		const all = blocks();
		const i = realIndex(b.taskId, b.start);
		const to = keyStop(
			all,
			i,
			edge,
			e.key === 'ArrowRight' ? 1 : -1,
			e.shiftKey,
			Date.now(),
			!focus()
		);
		if (to !== null) void commit(all[i], edge, to);
	}

	function startMove(e: PointerEvent, b: PlacedBlock) {
		if (e.button !== 0 || b.running) return;
		drag = {
			kind: 'move',
			taskId: b.taskId,
			start: b.start,
			x0: e.clientX,
			dx: 0,
			s0: scrollLeft(),
			pxPerMin: layout().pxPerMin,
			want: b.start,
			active: false,
			target: null,
			done: false
		};
	}

	function moveMove(e: PointerEvent) {
		if (drag?.kind !== 'move' || drag.done) return;
		drag.dx = e.clientX - drag.x0;
		drag.want = drag.start + ((drag.dx + (scrollLeft() - drag.s0)) / drag.pxPerMin) * MINUTE;
		if (!drag.active) {
			if (Math.abs(drag.dx) < MOVE_THRESHOLD_PX) return;
			drag.active = true;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		}
		// The strip's rect already moves with the scroll offset.
		const x = e.clientX - (strip()?.getBoundingClientRect().left ?? 0);
		const placed = layout().blocks;
		// No swapping in focus mode: the move is clamped to free space.
		const t = focus() ? null : swapTarget(placed, x, indexOf(drag.taskId, drag.start));
		drag.target = t === null ? null : { taskId: placed[t].taskId, start: placed[t].start };
	}

	function endMove(e: PointerEvent) {
		if (drag?.kind !== 'move' || drag.done) return;
		const d = drag;
		if (!d.active) {
			drag = null;
			return;
		}
		swallowNextClick();
		if (e.type === 'pointercancel') {
			drag = null;
			return;
		}
		// The preview stays until the backend's call settles (as a resize's does).
		const settle = () => {
			if (drag === d) drag = null;
		};
		if (!d.target) {
			const moved = movePreview(blocks(), realIndex(d.taskId, d.start), d.want, now());
			if (!moved || moved.start === d.start) {
				drag = null;
				return;
			}
			d.done = true;
			attempt(() =>
				moveStretch(d.taskId, new Date(d.start).toISOString(), new Date(moved.start).toISOString())
			)
				.catch(say)
				.finally(settle);
			return;
		}
		d.done = true;
		const target = d.target;
		attempt(() =>
			swapStretches(
				{ taskId: d.taskId, stretchStart: new Date(d.start).toISOString() },
				{ taskId: target.taskId, stretchStart: new Date(target.start).toISOString() }
			)
		)
			.catch(say)
			.finally(settle);
	}

	/** Cancels the drag until release; once it is sent to the backend there is nothing left to cancel. */
	function cancel() {
		if (!drag || drag.done) return;
		if (drag.kind === 'move' && drag.active) swallowNextClick();
		drag = null;
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') cancel();
	}

	const isTarget = (b: PlacedBlock) =>
		drag?.kind === 'move' && drag.target?.taskId === b.taskId && drag.target.start === b.start;
	const isMoving = (b: PlacedBlock) =>
		drag?.kind === 'move' && drag.active && drag.taskId === b.taskId && drag.start === b.start;
	// Over another block the dragged block follows the pointer (a swap); otherwise it snaps.
	const followsPointer = (b: PlacedBlock) =>
		isMoving(b) && drag?.kind === 'move' && drag.target !== null;

	return {
		/** A drag is going on (including one sent to the backend and not yet settled) */
		get active() {
			return drag !== null;
		},
		/** A body drag past the threshold: the blocks' handles are hidden */
		get moving() {
			return drag?.kind === 'move' && drag.active;
		},
		get dragStart() {
			return dragStart;
		},
		get shown() {
			return shown;
		},
		get dragLabel() {
			return dragLabel;
		},
		get swallowClick() {
			return swallowClick;
		},
		isTarget,
		isMoving,
		followsPointer,
		/** The pointer offset a block following the pointer is drawn at, else undefined */
		offsetOf: (b: PlacedBlock) =>
			followsPointer(b) && drag?.kind === 'move' ? drag.dx : undefined,
		/** This edge of this block is the one being resized */
		isResizing: (b: PlacedBlock, edge: Edge) =>
			drag?.kind === 'resize' &&
			drag.taskId === b.taskId &&
			drag.start === b.start &&
			drag.edge === edge,
		startResize,
		moveResize,
		endResize,
		commit,
		keyResize,
		startMove,
		moveMove,
		endMove,
		onKey,
		cancel
	};
}

type TimelineDrag = ReturnType<typeof createTimelineDrag>;
