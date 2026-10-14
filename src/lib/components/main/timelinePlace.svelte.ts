import { addBreakAt, placeTaskAt } from '$lib/api';
import { clock } from '$lib/dates';
import { BREAK_TYPE, draggedTaskId, ID_TYPE } from '$lib/dnd';
import { boxOf, timeOf, type TimelineBlock, type TimelineLayout } from '$lib/timeline';
import { addBreak, leftMs, placeTask, roundToMinute } from '$lib/timelineRules';
import type { Task } from '$lib/types';
import { sendCall } from './timelineSend';

/** What placing reads from its strip, all lazily (getters), so it stays reactive and owns no view state. */
interface TimelinePlaceDeps {
	/** The blocks the rules work on (all of the day) */
	blocks: () => TimelineBlock[];
	/** The live layout: the pointer is turned into a time on it, and the preview is drawn on it */
	layout: () => TimelineLayout;
	now: () => number;
	/** Focus mode: no card is placed */
	focus: () => boolean;
	strip: () => HTMLElement | undefined;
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
	const { blocks, layout, now, focus, strip, tasks, say } = deps;

	// A task card dragged over the strip: where it would be placed (`placeTask`, the backend's rule).
	// `taskId` null: the break box, a new break (`addBreak`).
	let placing: { taskId: string | null; at: number } | null = $state(null);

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
		const left = strip()?.getBoundingClientRect().left;
		if (lay.origin === null || left === undefined) return null;
		return roundToMinute(timeOf(lay, clientX - left));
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
				placing = null;
				document.removeEventListener('dragend', reset, true);
			};
			document.addEventListener('dragend', reset, true);
		}
		if (placing?.taskId !== taskId || placing.at !== at) placing = { taskId, at };
	}

	function leave(e: DragEvent) {
		if (e.relatedTarget instanceof Node && (e.currentTarget as Node).contains(e.relatedTarget))
			return;
		placing = null;
	}

	function drop(e: DragEvent) {
		if (!placing) return;
		e.preventDefault();
		e.stopPropagation();
		const { taskId, at } = placing;
		const ok = placePreview !== null;
		const refusal = placeResult && 'error' in placeResult.res ? placeResult.res.error : null;
		placing = null;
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
		timeAtX,
		addBreakHere,
		/** `dragenter` / `dragover` of a task card on the strip */
		over,
		leave,
		drop
	};
}
