import { moveStretch, resizePlannedEnd, resizeStretch, setStretchRange } from '$lib/api';
import { clock } from '$lib/dates';
import {
	boxOf,
	handleTime,
	pxOf,
	shownEnd,
	timeOf,
	type TimelineLayout,
	type PlacedBlock,
	type TimelineBlock
} from '$lib/timeline';
import { movePreview, planEndPreview, rangePreview, resizePreview } from '$lib/timelinePreview';
import { namesBlock, occ, type Edge, type ResizeMode } from '$lib/timelineRules';
import { createEdgeExpand, type StripView } from './timelineEdgeExpand.svelte';
import { createKeyResize } from './timelineKeys';
import { sendCall } from './timelineSend';

/** A press on a block's body moves it only after this many pixels. */
const MOVE_THRESHOLD_PX = 5;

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
			/** The pointer's last position on screen */
			x: number;
			/** The pixels from the pointer to the edge when it was grabbed: the edge keeps that distance */
			grab: number;
			edge0: number;
			/** Where the pointer asks the edge to be (before the rules) */
			to: number;
			/** Nothing has moved the edge yet (a press and release changes nothing) */
			still: boolean;
			/** The edge may lie after now (a planned end): the strip can expand past now */
			future: boolean;
			done: boolean;
	  }
	| {
			kind: 'move';
			taskId: string;
			start: number;
			x0: number;
			/** The pointer's last position on screen */
			x: number;
			/** The pixels from the pointer to the block's start when it was grabbed */
			grab: number;
			/** The block's occupied length (planned part included) */
			len: number;
			/** Where the block's start would be without snapping */
			want: number;
			/** The block has a planned part, which may lie after now: the strip can expand past now */
			future: boolean;
			active: boolean;
			/** Released and sent to the backend: the preview stays until the call settles */
			done: boolean;
	  };

/** The drag reads everything from its strip's view; it also reports a backend error. */
interface TimelineDragDeps extends StripView {
	/** Reports a backend error */
	say: (err: unknown) => void;
}

type ShownBlock = TimelineLayout['blocks'][number] & { removed?: boolean };

/** The timeline's pointer / keyboard editing: resize an edge, move a block (over the others, taking their time). */
export function createTimelineDrag(deps: TimelineDragDeps) {
	const { blocks, layout, now, focus, stripLeft, scrollLeft, say, viewLeft, viewWidth, scrollTo } =
		deps;
	let drag: Drag | null = $state(null);
	// A drag that moved the pointer far enough must not also be a click on the block under it.
	let swallowClick = false;
	const swallowNextClick = () => {
		swallowClick = true;
		setTimeout(() => (swallowClick = false), 0);
	};

	/**
	 * Where the pointer of `d` asks its edge (a move: the block's start) to be: the time under it on the live
	 * strip, kept inside what the strip shows (holding at an edge shows more, `createEdgeExpand`).
	 */
	function wanted(d: Drag): number {
		const lay = layout();
		const origin = lay.origin ?? 0;
		const t = timeOf(lay, d.x - stripLeft() + d.grab);
		const hi = shownEnd(lay) - (d.kind === 'move' ? d.len : 0);
		return Math.min(Math.max(t, origin), Math.max(hi, origin));
	}

	/** Reads the dragged time again from where the pointer is: the strip moved under it (scrolled, expanded). */
	function retime() {
		if (!drag || drag.done) return;
		if (drag.kind === 'resize') drag.to = wanted(drag);
		else if (drag.active) drag.want = wanted(drag);
	}

	// A drag held at an edge of the viewport scrolls the strip, then shows more of the day (`hold.range`).
	const hold = createEdgeExpand({
		drag: () => drag,
		layout,
		now,
		stripLeft,
		viewLeft,
		viewWidth,
		scrollLeft,
		scrollTo,
		retime,
		onStep: () => {
			if (drag?.kind === 'resize') drag.still = false;
			retime();
		}
	});

	/** Ends the drag: its preview and what it added to the strip go. */
	function drop() {
		removeWindowResize();
		hold.stop();
		drag = null;
		hold.clear();
	}

	/**
	 * A resize follows the pointer and ends on its release wherever these happen, not only on its handle: the
	 * preview can take the dragged block off the strip (its end reaching the running block of the same task
	 * joins the two), which removes the handle and its pointer capture with it. Without these the release was
	 * lost, the drag stayed half done (its preview on screen, nothing sent) and hovering any handle moved it.
	 */
	function onWindowResizeMove(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		if (e.buttons === 0) endResize(e);
		else moveResize(e);
	}

	function onWindowResizeRelease(e: PointerEvent) {
		removeWindowResize();
		endResize(e);
	}

	function addWindowResize() {
		globalThis.window?.addEventListener('pointermove', onWindowResizeMove);
		globalThis.window?.addEventListener('pointerup', onWindowResizeRelease);
		globalThis.window?.addEventListener('pointercancel', onWindowResizeRelease);
	}

	function removeWindowResize() {
		globalThis.window?.removeEventListener('pointermove', onWindowResizeMove);
		globalThis.window?.removeEventListener('pointerup', onWindowResizeRelease);
		globalThis.window?.removeEventListener('pointercancel', onWindowResizeRelease);
	}

	/** A block's index among the drawn ones (`layout().blocks`) and among the real ones (`blocks()`, the rules'). */
	const indexOf = (taskId: string, start: number) =>
		layout().blocks.findIndex((b) => namesBlock(b, taskId, start));
	const realIndex = (taskId: string, start: number) =>
		blocks().findIndex((b) => namesBlock(b, taskId, start));

	/** The edge resize `d` dragged toward `want`, by the shared rule (null when it refuses). */
	const edgePreview = (d: { taskId: string; start: number; edge: Edge }, want: number) =>
		resizePreview(blocks(), realIndex(d.taskId, d.start), d.edge, want, now(), !focus());

	/** Where the resize `d` puts its edge when dragged toward `want` (the mode's rule), or null when it refuses. */
	function target(
		d: { taskId: string; start: number; edge: Edge; mode: ResizeMode },
		want: number
	): number | null {
		const i = realIndex(d.taskId, d.start);
		if (d.mode === 'range') return rangePreview(blocks(), i, want, now());
		if (d.mode === 'plan') return planEndPreview(blocks(), i, want);
		return edgePreview(d, want)?.to ?? null;
	}

	/** Where a moving block lands and what it takes from the blocks under it: the shared rule. */
	const moveOf = $derived.by(() => {
		const d = drag;
		if (d?.kind !== 'move' || !d.active) return null;
		return movePreview(blocks(), realIndex(d.taskId, d.start), d.want, now(), !focus());
	});

	/** The edge-mode resize being dragged: where it lands and what it pushes or consumes (computed once per change). */
	const resizeOf = $derived.by(() => {
		const d = drag;
		return d?.kind === 'resize' && d.mode === 'edge' ? edgePreview(d, d.to) : null;
	});

	// What is shown: the layout, with the edges a resize drag moves (the dragged one and the pushed neighbour).
	const shown = $derived.by(() => {
		const lay = layout();
		const all = blocks();
		const out: ShownBlock[] = lay.blocks.map((b) => ({ ...b }));
		/** The drawn copy of a real block. */
		const drawnOf = (b: { taskId: string; start: number }) => out[indexOf(b.taskId, b.start)];
		/** Hides the real blocks at `indices` (the edit covers them whole). */
		const markRemoved = (indices: number[]) => {
			for (const k of indices) {
				const o = drawnOf(all[k]);
				if (o) o.removed = true;
			}
		};
		// A neighbour whose planned end the edit sets (`clip_end` cuts it, null clears it) is drawn with it.
		const replan = (o: ShownBlock | undefined, end: number, planEnd: number | null | undefined) => {
			if (!o || planEnd === undefined) return;
			o.planWidth = planEnd === null ? 0 : Math.max(pxOf(lay, planEnd) - pxOf(lay, end), 0);
			o.planFill = Math.min(o.planWidth, o.planFill);
		};
		if (drag?.kind === 'move') {
			const moved = moveOf;
			if (moved) {
				const self = drawnOf(drag);
				if (self) Object.assign(self, boxOf(lay, moved.start, moved.end));
				// The blocks it lands on: trimmed, or (covered whole) gone; a split one stays whole under it.
				for (const c of moved.cut) {
					const o = drawnOf(all[c.index]);
					if (o) Object.assign(o, boxOf(lay, c.start, c.end));
					replan(o, c.end, c.planEnd);
				}
				markRemoved(moved.removed);
			}
			return out;
		}
		if (drag?.kind !== 'resize') return out;
		if (drag.mode === 'range') {
			const b = all[realIndex(drag.taskId, drag.start)];
			const at = target(drag, drag.to);
			const o = drawnOf(drag);
			if (at !== null && o) {
				Object.assign(o, boxOf(lay, b.start, at));
				o.planWidth = Math.max(pxOf(lay, b.planEnd ?? b.end) - pxOf(lay, at), 0);
				o.planFill = Math.min(o.planWidth, o.planFill);
			}
			return out;
		}
		if (drag.mode === 'plan') {
			const at = target(drag, drag.to);
			const i = indexOf(drag.taskId, drag.start);
			if (at !== null && i >= 0) {
				const b = out[i];
				const px = (ms: number) => pxOf(lay, ms) - pxOf(lay, b.end);
				b.planWidth = Math.max(px(at), 0);
				b.planFill = Math.min(b.planWidth, Math.max(px(Math.min(at, now())), 0));
			}
			return out;
		}
		const preview = resizeOf;
		if (!preview) return out;
		const apply = (b: TimelineBlock, edge: Edge, at: number, planEnd?: number | null) => {
			const next = edge === 'start' ? { start: at, end: b.end } : { start: b.start, end: at };
			const o = drawnOf(b);
			if (o) Object.assign(o, boxOf(lay, next.start, next.end));
			replan(o, next.end, planEnd);
		};
		apply(all[realIndex(drag.taskId, drag.start)], drag.edge, preview.to);
		const pushed = preview.pushed;
		if (pushed) apply(all[pushed.index], pushed.edge, pushed.at, pushed.planEnd);
		// A block the edge passes completely is consumed: it disappears while dragging, and is back when the drag goes back.
		markRemoved(preview.removed);
		return out;
	});

	/** The label of the edge being dragged: its time and where it is on the strip. */
	const dragLabel = $derived.by(() => {
		const lay = layout();
		if (drag?.kind === 'move') {
			const moved = moveOf;
			if (!moved || !lay.origin) return null;
			const mid = (moved.start + moved.end) / 2;
			return {
				text: `${clock(moved.start)}–${clock(moved.end)}`,
				left: pxOf(lay, mid)
			};
		}
		if (drag?.kind !== 'resize') return null;
		const at = drag.mode === 'edge' ? (resizeOf?.to ?? null) : target(drag, drag.to);
		return at === null || !lay.origin ? null : { text: clock(at), left: pxOf(lay, at) };
	});

	/** Sends a backend call, reporting a failure; with a drag `d`, its preview is released once the call settles. */
	function commit(call: () => Promise<void>, d?: Drag) {
		const sent = sendCall(call, say);
		return d ? sent.finally(() => release(d)) : sent;
	}

	function startResize(e: PointerEvent, b: PlacedBlock, edge: Edge, mode: ResizeMode = 'edge') {
		if (e.button !== 0 || b.continued) return;
		const at = handleTime(b, edge, mode);
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drop();
		drag = {
			kind: 'resize',
			taskId: b.taskId,
			start: b.start,
			edge,
			mode,
			x0: e.clientX,
			x: e.clientX,
			grab: pxOf(layout(), at) - (e.clientX - stripLeft()),
			edge0: at,
			to: at,
			still: true,
			future: mode === 'plan',
			done: false
		};
		addWindowResize();
	}

	function moveResize(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		// No button down any more: the release happened where the events don't reach us (as `moveMove`).
		if (e.buttons === 0) {
			endResize(e);
			return;
		}
		if (e.clientX !== drag.x0) drag.still = false;
		drag.x = e.clientX;
		drag.to = wanted(drag);
		hold.watch(e.clientX, { start: drag.edge === 'start', end: drag.edge === 'end' });
	}

	/** Ends the drag `d` unless a newer one has replaced it. */
	function release(d: Drag) {
		if (drag === d) drop();
	}

	function endResize(e: PointerEvent) {
		if (drag?.kind !== 'resize' || drag.done) return;
		const d = drag;
		removeWindowResize();
		hold.stop();
		const at = d.still ? null : target(d, d.to);
		if (at === null || at === Math.round(d.edge0) || e.type === 'pointercancel') {
			drop();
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

	const keyResize = createKeyResize({ blocks, now, focus, realIndex, target, send });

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
		drop();
		drag = {
			kind: 'move',
			taskId: b.taskId,
			start: b.start,
			x0: e.clientX,
			x: e.clientX,
			grab: pxOf(layout(), b.start) - (e.clientX - stripLeft()),
			len: occ(b) - b.start,
			want: b.start,
			future: occ(b) > b.end,
			active: false,
			done: false
		};
	}

	function moveMove(e: PointerEvent) {
		if (drag?.kind !== 'move' || drag.done) return;
		// No button down any more: the release happened where the events don't reach us. End the drag here,
		// rather than following the pointer again on re-entry.
		if (e.buttons === 0) {
			endMove(e);
			return;
		}
		drag.x = e.clientX;
		if (!drag.active) {
			if (Math.abs(e.clientX - drag.x0) < MOVE_THRESHOLD_PX) return;
			drag.active = true;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		}
		drag.want = wanted(drag);
		hold.watch(e.clientX, { start: true, end: true });
	}

	function endMove(e: PointerEvent) {
		if (drag?.kind !== 'move' || drag.done) return;
		const d = drag;
		hold.stop();
		if (!d.active) {
			drop();
			return;
		}
		swallowNextClick();
		if (e.type === 'pointercancel') {
			drop();
			return;
		}
		// The preview stays until the backend's call settles (as a resize's does).
		const moved = moveOf;
		if (!moved || moved.start === d.start) {
			drop();
			return;
		}
		d.done = true;
		const steal = !focus();
		void commit(() => moveStretch({ taskId: d.taskId, start: d.start }, moved.start, steal), d);
	}

	/** Cancels the drag until release; once it is sent to the backend there is nothing left to cancel. */
	function cancel() {
		if (!drag || drag.done) return;
		if (drag.kind === 'move' && drag.active) swallowNextClick();
		removeWindowRelease();
		drop();
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') cancel();
	}

	/** `b` is a block the moving one takes time from (highlighted). */
	const isTarget = (b: PlacedBlock) =>
		!!moveOf?.taken.some((k) => {
			const t = blocks()[k];
			return !!t && namesBlock(b, t.taskId, t.start);
		});
	const isMoving = (b: PlacedBlock) =>
		drag?.kind === 'move' && drag.active && namesBlock(b, drag.taskId, drag.start);

	return {
		/** A drag is going on (including one sent to the backend and not yet settled) */
		get active() {
			return drag !== null;
		},
		/** A body drag past the threshold: the blocks' handles are hidden */
		get moving() {
			return drag?.kind === 'move' && drag.active;
		},
		/** What a drag held at an edge of the strip has added to it (`layoutTimeline`'s `range`) */
		get range() {
			return hold.range;
		},
		/** The strip scrolled under a live drag: its time is read again from the pointer */
		retime,
		get shown() {
			return shown;
		},
		/** The label of the edge (or block) being dragged: its time and where it is on the strip */
		get label() {
			return dragLabel;
		},
		get swallowClick() {
			return swallowClick;
		},
		isTarget,
		isMoving,
		/** This edge of this block is the one being resized */
		isResizing: (b: PlacedBlock, edge: Edge, mode: ResizeMode = 'edge') =>
			drag?.kind === 'resize' &&
			namesBlock(b, drag.taskId, drag.start) &&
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
