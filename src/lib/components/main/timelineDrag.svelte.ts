import {
	moveStretch,
	placeTaskAt,
	resizePlannedEnd,
	resizeStretch,
	setStretchRange,
	swapStretches
} from '$lib/api';
import { clock } from '$lib/dates';
import { draggedTaskId, ID_TYPE } from '$lib/dnd';
import {
	boxOf,
	handleTime,
	isBlock,
	pxOf,
	swapTarget,
	type TimelineLayout,
	type PlacedBlock,
	type TimelineBlock
} from '$lib/timeline';
import {
	keyStop,
	movePreview,
	planEndPreview,
	rangePreview,
	resizePreview
} from '$lib/timelinePreview';
import { MINUTE, placeTask, STEP, type Edge, type ResizeMode } from '$lib/timelineRules';
import type { Task } from '$lib/types';
import { createEdgeHold, EDGE_ZONE_PX } from './timelineEdgeHold';

/** A press on a block's body moves it only after this many pixels. */
const MOVE_THRESHOLD_PX = 5;

export {
	EDGE_ZONE_PX,
	EXPAND_DELAY_MS,
	EXPAND_POLL_MS,
	EXPAND_STEP_MS,
	EXPAND_TICK_MS,
	expansionSteps
} from './timelineEdgeHold';

type Drag =
	| {
			kind: 'resize';
			taskId: string;
			start: number;
			edge: Edge;
			/**
			 * `edge`: a tracked edge. `plan`: the planned end (the right edge of the planned part), only planned time changes.
			 * `range`: the tracked end of a fully planned block, its tracked range is set exactly (`set_stretch_range`).
			 */
			mode: ResizeMode;
			x0: number;
			/** The scroll offset at the start: scrolling during the drag moves the edge too */
			s0: number;
			edge0: number;
			pxPerMin: number;
			to: number;
			/** `to` before the expansion is taken off */
			raw: number;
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
			/** `want` before the expansion is taken off */
			raw: number;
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
	/** The viewport's left edge on screen (falls back to the strip's) */
	viewLeft?: () => number | undefined;
	/** Read-only: the drag never writes the scroll position */
	scrollLeft: () => number;
	/** Reports a backend error */
	say: (err: unknown) => void;
	/** The tasks of the day, to look up a dragged card's plan and tracked time */
	tasks: () => Task[];
}

type ShownBlock = TimelineLayout['blocks'][number] & { removed?: boolean };

/** 5 minutes a step (Shift: 15). */
const stepOf = (e: KeyboardEvent) => (e.shiftKey ? 3 * STEP : STEP);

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
	const { blocks, layout, now, focus, strip, scrollLeft, say, tasks, viewLeft } = deps;
	let drag: Drag | null = $state(null);
	// A drag that moved the pointer far enough must not also be a click on the block under it.
	let swallowClick = false;
	const swallowNextClick = () => {
		swallowClick = true;
		setTimeout(() => (swallowClick = false), 0);
	};

	const hold = createEdgeHold({
		live: () => !!drag && !drag.done,
		onChange: () => {
			if (drag?.kind === 'resize') drag.to = hold.adjust(drag.raw);
			else if (drag?.kind === 'move') drag.want = hold.adjust(drag.raw);
		}
	});

	/** Called on each pointer move of a drag that can change the day's start. */
	function watchEdge(x: number) {
		const left = viewLeft?.() ?? strip()?.getBoundingClientRect().left ?? 0;
		hold.watch(x <= left + EDGE_ZONE_PX);
	}

	/** A block's index among the drawn ones (`layout().blocks`) and among the real ones (`blocks()`, the rules'). */
	const indexOf = (taskId: string, start: number) =>
		layout().blocks.findIndex((b) => isBlock(b, taskId, start));
	const realIndex = (taskId: string, start: number) =>
		blocks().findIndex((b) => isBlock(b, taskId, start));

	/** Where the resize `d` puts its edge when dragged toward `want` (the mode's rule), or null when it refuses. */
	function target(
		d: { taskId: string; start: number; edge: Edge; mode: ResizeMode },
		want: number
	): number | null {
		const i = realIndex(d.taskId, d.start);
		if (d.mode === 'range') return rangePreview(blocks(), i, want, now());
		if (d.mode === 'plan') return planEndPreview(blocks(), i, want);
		return resizePreview(blocks(), i, d.edge, want, now(), !focus())?.to ?? null;
	}

	/** Where a moving block (not over another block, which would swap) lands: the shared rule. */
	function movePreviewOf(d: Extract<Drag, { kind: 'move' }>) {
		if (!d.active || d.target) return null;
		return movePreview(blocks(), realIndex(d.taskId, d.start), d.want, now());
	}

	// Where a dragged edge / block would put its start (what `layoutTimeline` takes as `startAt`). Must not
	// read the layout: the layout depends on this.
	const dragStart = $derived.by(() => {
		if (drag?.kind === 'move') return movePreviewOf(drag)?.start;
		if (drag?.kind !== 'resize' || drag.edge !== 'start' || drag.mode !== 'edge') return undefined;
		return target(drag, drag.to) ?? undefined;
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
		if (drag.mode === 'range') {
			const b = all[realIndex(drag.taskId, drag.start)];
			const at = target(drag, drag.to);
			const o = out[indexOf(drag.taskId, drag.start)];
			if (at !== null && o) {
				Object.assign(o, boxOf(lay, b.start, at));
				o.planWidth = Math.max((((b.planEnd ?? b.end) - at) / MINUTE) * lay.pxPerMin, 0);
				o.planFill = Math.min(o.planWidth, o.planFill);
			}
			return out;
		}
		if (drag.mode === 'plan') {
			const at = target(drag, drag.to);
			const i = indexOf(drag.taskId, drag.start);
			if (at !== null && i >= 0) {
				const b = out[i];
				const px = (ms: number) => ((ms - b.end) / MINUTE) * lay.pxPerMin;
				b.planWidth = Math.max(px(at), 0);
				b.planFill = Math.min(b.planWidth, Math.max(px(Math.min(at, now())), 0));
			}
			return out;
		}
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
		const at = target(drag, drag.to);
		return at === null || !lay.origin ? null : { text: clock(at), left: pxOf(lay, at) };
	});

	// A task card dragged over the strip: where it would be placed (`placeTask`, the backend's rule).
	let placing: { taskId: string; at: number } | null = $state(null);

	/** What dropping the dragged card at `placing` would add, or null when the rule refuses. */
	const placeResult = $derived.by(() => {
		if (!placing) return null;
		const task = tasks().find((t) => t.id === placing!.taskId);
		if (!task) return null;
		const remaining = Math.round(task.duration * 3600_000) - task.trackedSecs * 1000;
		return { task, res: placeTask(blocks(), task.id, remaining, placing.at, now()) };
	});

	/** The span a drop would give the task (a stretch, or planned time when dropped at or after now). */
	function placeChange(r: NonNullable<typeof placeResult>) {
		if ('error' in r.res) return null;
		const { task, res } = r;
		return (
			res.changes.find((k) => k.added && k.taskId === task.id) ??
			res.changes.find((k) => k.taskId === task.id && !k.removed) ??
			null
		);
	}

	const placePreview = $derived.by(() => {
		const c = placeResult && placeChange(placeResult);
		if (!c) return null;
		const lay = layout();
		// A planned block's span runs to its planned end.
		const end = c.planEnd ?? c.end;
		return { ...boxOf(lay, c.start, end), text: `${clock(c.start)}–${clock(end)}` };
	});

	function timeAt(e: DragEvent): number | null {
		const lay = layout();
		const left = strip()?.getBoundingClientRect().left;
		if (lay.origin === null || left === undefined) return null;
		// To the whole minute, as the clock shows it.
		return (
			Math.round((lay.origin + ((e.clientX - left) / lay.pxPerMin) * MINUTE) / MINUTE) * MINUTE
		);
	}

	function placeOver(e: DragEvent) {
		if (focus() || !e.dataTransfer?.types.includes(ID_TYPE)) return;
		const taskId = draggedTaskId();
		const at = timeAt(e);
		if (!taskId || at === null) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
		if (!placing) {
			// A cancelled drag (Escape) fires neither dragleave nor drop here, only dragend on the card.
			const reset = () => {
				placing = null;
				document.removeEventListener('dragend', reset, true);
			};
			document.addEventListener('dragend', reset, true);
		}
		if (placing?.taskId !== taskId || placing.at !== at) placing = { taskId, at };
	}

	function placeLeave(e: DragEvent) {
		if (e.relatedTarget instanceof Node && (e.currentTarget as Node).contains(e.relatedTarget))
			return;
		placing = null;
	}

	function placeDrop(e: DragEvent) {
		if (!placing) return;
		e.preventDefault();
		e.stopPropagation();
		const { taskId, at } = placing;
		const ok = placePreview !== null;
		const refusal = placeResult && 'error' in placeResult.res ? placeResult.res.error : null;
		placing = null;
		if (!ok) {
			say(refusal ?? 'That time cannot take the task');
			return;
		}
		void commit(() => placeTaskAt(taskId, at));
	}

	/** Sends a backend call, reporting a failure; with a drag `d`, its preview is released once the call settles. */
	function commit(call: () => Promise<void>, d?: Drag) {
		const sent = attempt(call).catch(say);
		return d ? sent.finally(() => release(d)) : sent;
	}

	function startResize(e: PointerEvent, b: PlacedBlock, edge: Edge, mode: ResizeMode = 'edge') {
		if (e.button !== 0 || b.continued) return;
		const at = handleTime(b, edge, mode);
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = {
			kind: 'resize',
			taskId: b.taskId,
			start: b.start,
			edge,
			mode,
			x0: e.clientX,
			s0: scrollLeft(),
			edge0: at,
			pxPerMin: layout().pxPerMin,
			to: at,
			raw: at,
			done: false
		};
		hold.stop();
	}

	function moveResize(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		const dx = e.clientX - drag.x0 + (scrollLeft() - drag.s0);
		drag.raw = drag.edge0 + (dx / drag.pxPerMin) * MINUTE;
		drag.to = hold.adjust(drag.raw);
		if (drag.edge === 'start') watchEdge(e.clientX);
	}

	/** Ends the drag `d` unless a newer one has replaced it. */
	function release(d: Drag) {
		if (drag === d) drag = null;
	}

	function endResize(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		const d = drag;
		hold.stop();
		const at = target(d, d.to);
		if (at === null || at === Math.round(d.edge0) || e.type === 'pointercancel') {
			drag = null;
			return;
		}
		d.done = true;
		const b = blocks()[realIndex(d.taskId, d.start)];
		void send(d.mode, b, d.edge, at, d);
	}

	/** Sends a resize to the backend by its mode: a tracked edge, the planned end, or (`range`) the tracked range `start..to` of a fully planned block. */
	function send(mode: ResizeMode, b: TimelineBlock, edge: Edge, to: number, d?: Drag) {
		return commit(
			() =>
				mode === 'range'
					? setStretchRange(b, b.start, to)
					: mode === 'plan'
						? resizePlannedEnd(b, to)
						: resizeStretch(b, edge, to, !focus()),
			d
		);
	}

	function keyResize(e: KeyboardEvent, b: PlacedBlock, edge: Edge, mode: ResizeMode = 'edge') {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		if (b.continued) return;
		const all = blocks();
		const i = realIndex(b.taskId, b.start);
		if (mode === 'edge') {
			const to = keyStop(
				all,
				i,
				edge,
				e.key === 'ArrowRight' ? 1 : -1,
				e.shiftKey,
				now(),
				!focus()
			);
			if (to !== null) void send(mode, all[i], edge, to);
			return;
		}
		// The planned end, or the tracked end of a fully planned block (exactly: no snapping, no stealing).
		const at = handleTime(b, edge, mode);
		const to = target(
			{ taskId: b.taskId, start: b.start, edge, mode },
			at + (e.key === 'ArrowRight' ? stepOf(e) : -stepOf(e))
		);
		if (to !== null && to !== at) void send(mode, all[i], edge, to);
	}

	/** A release anywhere (the pointer may have left the strip with the button down): ends a body drag once. */
	function removeWindowRelease() {
		globalThis.window?.removeEventListener('pointerup', onWindowRelease);
		globalThis.window?.removeEventListener('pointercancel', onWindowRelease);
	}

	function onWindowRelease(e: PointerEvent) {
		removeWindowRelease();
		if (drag?.kind === 'move' && !drag.done) endMove(e);
	}

	function startMove(e: PointerEvent, b: PlacedBlock) {
		if (e.button !== 0 || b.running || b.continued) return;
		globalThis.window?.addEventListener('pointerup', onWindowRelease);
		globalThis.window?.addEventListener('pointercancel', onWindowRelease);
		drag = {
			kind: 'move',
			taskId: b.taskId,
			start: b.start,
			x0: e.clientX,
			dx: 0,
			s0: scrollLeft(),
			pxPerMin: layout().pxPerMin,
			want: b.start,
			raw: b.start,
			active: false,
			target: null,
			done: false
		};
		hold.stop();
	}

	function moveMove(e: PointerEvent) {
		if (drag?.kind !== 'move' || drag.done) return;
		// No button down any more: the release happened where the events don't reach us. End the drag here,
		// rather than following the pointer again on re-entry.
		if (e.buttons === 0) {
			endMove(e);
			return;
		}
		drag.dx = e.clientX - drag.x0;
		drag.raw = drag.start + ((drag.dx + (scrollLeft() - drag.s0)) / drag.pxPerMin) * MINUTE;
		drag.want = hold.adjust(drag.raw);
		if (!drag.active) {
			if (Math.abs(drag.dx) < MOVE_THRESHOLD_PX) return;
			drag.active = true;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		}
		// The strip's rect already moves with the scroll offset.
		watchEdge(e.clientX);
		const x = e.clientX - (strip()?.getBoundingClientRect().left ?? 0);
		const placed = layout().blocks;
		// No swapping in focus mode: the move is clamped to free space.
		const t = focus() ? null : swapTarget(placed, x, indexOf(drag.taskId, drag.start));
		drag.target = t === null ? null : { taskId: placed[t].taskId, start: placed[t].start };
	}

	function endMove(e: PointerEvent) {
		if (drag?.kind !== 'move' || drag.done) return;
		const d = drag;
		hold.stop();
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
		if (!d.target) {
			const moved = movePreview(blocks(), realIndex(d.taskId, d.start), d.want, now());
			if (!moved || moved.start === d.start) {
				drag = null;
				return;
			}
			d.done = true;
			void commit(() => moveStretch({ taskId: d.taskId, start: d.start }, moved.start), d);
			return;
		}
		d.done = true;
		const target = d.target;
		void commit(() => swapStretches({ taskId: d.taskId, start: d.start }, target), d);
	}

	/** Cancels the drag until release; once it is sent to the backend there is nothing left to cancel. */
	function cancel() {
		if (!drag || drag.done) return;
		if (drag.kind === 'move' && drag.active) swallowNextClick();
		hold.stop();
		removeWindowRelease();
		drag = null;
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') cancel();
	}

	const isTarget = (b: PlacedBlock) =>
		drag?.kind === 'move' && !!drag.target && isBlock(b, drag.target.taskId, drag.target.start);
	const isMoving = (b: PlacedBlock) =>
		drag?.kind === 'move' && drag.active && isBlock(b, drag.taskId, drag.start);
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
		/** The label over the strip: a task card's placement while one is dragged over, else the edge's. */
		get label() {
			return placePreview
				? { text: placePreview.text, left: placePreview.left + placePreview.width / 2 }
				: dragLabel;
		},
		get swallowClick() {
			return swallowClick;
		},
		/** The block a dragged task card would add, drawn over the strip (null: none, or refused) */
		get placePreview() {
			return placePreview;
		},
		placeOver,
		placeLeave,
		placeDrop,
		isTarget,
		isMoving,
		followsPointer,
		/** The pointer offset a block following the pointer is drawn at, else undefined */
		offsetOf: (b: PlacedBlock) =>
			followsPointer(b) && drag?.kind === 'move' ? drag.dx : undefined,
		/** This edge of this block is the one being resized */
		isResizing: (b: PlacedBlock, edge: Edge, mode: ResizeMode = 'edge') =>
			drag?.kind === 'resize' &&
			isBlock(b, drag.taskId, drag.start) &&
			drag.edge === edge &&
			(drag.mode === 'plan') === (mode === 'plan'),
		startResize,
		moveResize,
		endResize,
		keyResize,
		startMove,
		moveMove,
		endMove,
		onKey,
		cancel
	};
}
