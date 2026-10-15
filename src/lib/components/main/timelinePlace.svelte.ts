import { addBreakAt, placeTaskAt } from '$lib/api';
import { clock } from '$lib/dates';
import { BREAK_TYPE, draggedTaskId, ID_TYPE } from '$lib/dnd';
import { boxOf, timeOf, type TimelineBlock, type TimelineLayout } from '$lib/timeline';
import { addBreak, leftMs, placeTask, roundToMinute } from '$lib/timelineRules';
import type { Task } from '$lib/types';
import { createEdgeExpand, type StripView } from './timelineEdgeExpand.svelte';
import { sendCall } from './timelineSend';

/** Placing reads everything from its strip's view; it also looks up the dragged card's task. */
interface TimelinePlaceDeps extends StripView {
	/** The tasks of the day, to look up a dragged card's plan and tracked time */
	tasks: () => Task[];
	/** Reports a refusal or a backend error */
	say: (err: unknown) => void;
}

/**
 * Adding to the strip at the pointer's time: a task card dragged over it and dropped (`placeTask`, the
 * backend's rule), the break box dragged over it and dropped (`addBreak`), and the empty-space menu's
 * time and break.
 */
export function createTimelinePlace(deps: TimelinePlaceDeps) {
	const { blocks, layout, now, focus, strip, stripLeft, tasks, say } = deps;
	const { viewLeft, viewWidth, scrollLeft, scrollTo } = deps;

	// A task card dragged over the strip: where it would be placed (`placeTask`, the backend's rule).
	// `taskId` null: the break box, a new break (`addBreak`). `x`: the pointer's last viewport x.
	let placing: { taskId: string | null; at: number; x: number } | null = $state(null);

	// A card held at an edge of the viewport scrolls the strip, then shows more of the day, as a moved
	// block does (`timelineDrag`); planned time may lie after now, so the strip can expand past now.
	const held = { done: false, future: true };
	const hold = createEdgeExpand({
		// One object for the whole drag: `expand` checks the drag is still the same after a tick.
		drag: () => (placing ? held : null),
		layout,
		now,
		stripLeft,
		viewLeft,
		viewWidth,
		scrollLeft,
		scrollTo,
		retime,
		onStep: retime
	});

	/** Reads the placing time again from the pointer: the strip moved under it (scrolled, expanded). */
	function retime() {
		if (!placing) return;
		const at = timeAtX(placing.x);
		if (at !== null && at !== placing.at) placing = { ...placing, at };
	}

	/** The card left the strip, was dropped or the drag was cancelled: the preview and what the hold added go. */
	function stop() {
		placing = null;
		hold.stop();
		hold.clear();
	}

	/** What dropping the dragged card at `placing` would add, or null when the rule refuses. */
	const placeResult = $derived.by(() => {
		if (!placing || placing.taskId === null) return null;
		const task = tasks().find((t) => t.id === placing!.taskId);
		if (!task) return null;
		return { task, res: placeTask(blocks(), task.id, leftMs(task), placing.at, now()) };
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

	const span = (start: number, end: number) => ({
		...boxOf(layout(), start, end),
		text: `${clock(start)}–${clock(end)}`
	});

	const placePreview = $derived.by(() => {
		if (placing?.taskId === null) {
			// A quarter hour, less when the next block, now or the day's end comes first.
			const res = addBreak(blocks(), placing.at, now());
			return 'error' in res ? null : span(res.start, res.end);
		}
		const c = placeResult && placeChange(placeResult);
		// A planned block's span runs to its planned end.
		return c ? span(c.start, c.planEnd ?? c.end) : null;
	});

	/** The time under viewport x `clientX` on the live strip, to the whole minute as the clock shows it (null: no strip yet). */
	function timeAtX(clientX: number): number | null {
		const lay = layout();
		if (lay.origin === null || !strip()) return null;
		return roundToMinute(timeOf(lay, clientX - stripLeft()));
	}

	const timeAt = (e: DragEvent) => timeAtX(e.clientX);

	/** Adds a break at `at` (a right-click on empty space); a refusal shows as the strip's notice, as for a drop. */
	function addBreakHere(at: number) {
		const res = addBreak(blocks(), at, now());
		if ('error' in res) {
			say(res.error);
			return;
		}
		void sendCall(() => addBreakAt(at), say);
	}

	function over(e: DragEvent) {
		const types = e.dataTransfer?.types ?? [];
		const isBreak = types.includes(BREAK_TYPE);
		if (focus() || !(isBreak || types.includes(ID_TYPE))) return;
		const taskId = isBreak ? null : draggedTaskId();
		const at = timeAt(e);
		if ((!isBreak && !taskId) || at === null) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
		if (!placing) {
			// A cancelled drag (Escape) fires neither dragleave nor drop here, only dragend on the card.
			const reset = () => {
				stop();
				document.removeEventListener('dragend', reset, true);
			};
			document.addEventListener('dragend', reset, true);
		}
		if (placing?.taskId !== taskId || placing.at !== at || placing.x !== e.clientX)
			placing = { taskId, at, x: e.clientX };
		hold.watch(e.clientX, { start: true, end: true });
	}

	function leave(e: DragEvent) {
		if (e.relatedTarget instanceof Node && (e.currentTarget as Node).contains(e.relatedTarget))
			return;
		stop();
	}

	function drop(e: DragEvent) {
		if (!placing) return;
		e.preventDefault();
		e.stopPropagation();
		const { taskId, at } = placing;
		const ok = placePreview !== null;
		const refusal = placeResult && 'error' in placeResult.res ? placeResult.res.error : null;
		stop();
		// The break box: the same rule and refusals as the menu's "Add break".
		if (taskId === null) return addBreakHere(at);
		if (!ok) {
			say(refusal ?? 'That time cannot take the task');
			return;
		}
		void sendCall(() => placeTaskAt(taskId, at), say);
	}

	return {
		/** The block a dragged task card would add, drawn over the strip (null: none, or refused) */
		get preview() {
			return placePreview;
		},
		/** The label over the strip while a card is dragged over it: the placement's times, at its middle */
		get label() {
			return placePreview
				? { text: placePreview.text, left: placePreview.left + placePreview.width / 2 }
				: null;
		},
		/** A card (or the break box) is dragged over the strip: the scroll leaves the strip to the hold */
		get active() {
			return placing !== null;
		},
		retime,
		/** What a card held at an edge has added to the strip (`layoutTimeline`'s `range`) */
		get range() {
			return hold.range;
		},
		timeAtX,
		addBreakHere,
		/** `dragenter` / `dragover` of a task card on the strip */
		over,
		leave,
		drop
	};
}
