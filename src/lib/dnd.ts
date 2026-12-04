// Native drag-and-drop for task cards. The task id travels in its own DataTransfer type (`ID_TYPE`);
// with the setting "Drag tasks out as text" on, `text/plain` carries the task as a readable line, so dropping a card into another program inserts it,
// and dropping plain text on a zone with an `ontext` handler creates tasks from it.
// The break box is dragged the same way under a type of its own (`BREAK_TYPE`): only the timeline takes it.

import { get } from 'svelte/store';
import { startBall, type BallTarget } from './dragBall';
import { dragAsText } from './stores/settings';

export const ID_TYPE = 'application/x-task-tracker-id';
/** A new break dragged from the break box: no task id, and no drop zone of task cards takes it. */
export const BREAK_TYPE = 'application/x-task-tracker-break';

export type DropKind = 'task' | 'text';

/**
 * What a drag carries, from `dataTransfer.types` (all that is readable during `dragover`).
 * A task id means an in-app move, even when text is attached; plain text counts only when
 * the zone takes text and the pointer is not over a field that should keep its own drop behaviour.
 */
export function dropKind(
	types: readonly string[],
	acceptsText: boolean,
	overEditable = false
): DropKind | null {
	if (types.includes(ID_TYPE)) return 'task';
	if (acceptsText && !overEditable && !types.includes('Files') && types.includes('text/plain'))
		return 'text';
	return null;
}

/** Whether `el` is a text field or an editor, where a dropped text is inserted by the browser. */
function isEditable(el: EventTarget | null): boolean {
	return el instanceof Element && !!el.closest('input, textarea, select, [contenteditable]');
}

/** The id of the card being dragged; `dataTransfer` data is unreadable during `dragover`. */
let draggedId: string | null = null;

/** The id of the task card being dragged now, if any (for drop targets that must preview during `dragover`). */
export function draggedTaskId(): string | null {
	return draggedId;
}

/** What a drag source carries: its DataTransfer data by type, the dragged task's id (none for a break), what its ball flies to on a drop,
 * and a label shown beside the ball ("3 tasks" when a multi-selection rides along). */
type Carried = {
	data: Record<string, string>;
	id: string | null;
	target: () => BallTarget;
	label?: string;
};

/** The timeline blocks shown now. */
const shownBlocks = () => [...document.querySelectorAll<HTMLElement>('[data-block-start]')];

type DraggedTask = {
	id: string;
	text: string;
	/** How many tasks the drag moves (the card's multi-selection, read when the drag starts); 1 by default. */
	count?: () => number;
};

/** Makes `node` draggable, carrying the task `id` and its `text` line (see `formatTasks`). */
export function draggableTask(node: HTMLElement, task: DraggedTask) {
	const source = dragSource(node, () => {
		const n = task.count?.() ?? 1;
		return {
			// The text makes the system show a text-file icon, and cannot be added later in the drag, so it is a setting.
			data: { [ID_TYPE]: task.id, ...(get(dragAsText) ? { 'text/plain': task.text } : {}) },
			id: task.id,
			target: () => task.id,
			label: n > 1 ? `${n} tasks` : undefined
		};
	});
	return {
		update(next: DraggedTask) {
			task = next;
		},
		destroy: source.destroy
	};
}

/**
 * Makes `node` (the break box) draggable like a task card: dropped on the timeline it adds a break there
 * (`timelinePlace`). On a drop its ball flies to the block that was added.
 */
export function draggableBreak(node: HTMLElement) {
	return dragSource(node, () => ({
		data: { [BREAK_TYPE]: '1' },
		id: null,
		target: () => {
			const old = new Set(shownBlocks());
			return () => shownBlocks().filter((e) => !old.has(e));
		}
	}));
}

/** A small pill beside the pointer (below and to the right of the ball) saying what the drag carries. */
function dragLabel(text: string, x: number, y: number) {
	const el = document.createElement('div');
	el.setAttribute('aria-hidden', 'true');
	el.dataset.testid = 'drag-label';
	el.className =
		'pointer-events-none fixed z-[1] rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground shadow';
	el.textContent = text;
	const move = (px: number, py: number) => {
		el.style.left = `${px + 18}px`;
		el.style.top = `${py + 12}px`;
	};
	move(x, y);
	document.body.appendChild(el);
	return { move, remove: () => el.remove() };
}

/** The drag of a card: `carried` is read when a drag starts. */
function dragSource(node: HTMLElement, carried: () => Carried) {
	node.draggable = true;
	// A card is never a text selection: with selectable text, WebKit would drag the selected text (and other
	// selected parts of the page) as a phantom image instead of the card.
	node.style.userSelect = 'none';
	node.style.webkitUserSelect = 'none';
	let activeEnd: (() => void) | null = null;
	const ondragstart = (e: DragEvent) => {
		const { data, id, target, label } = carried();
		if (e.dataTransfer) {
			// Nothing but these types: other programs prefer a URL or HTML to the text line.
			e.dataTransfer.clearData();
			for (const [type, value] of Object.entries(data)) e.dataTransfer.setData(type, value);
			// Other programs may copy the line; inside the app the drop moves the task.
			e.dataTransfer.effectAllowed = 'copyMove';
		}
		draggedId = id;
		// Belt and braces: a selection made during the press must not ride along as the drag image.
		window.getSelection()?.removeAllRanges();
		// The pick-up ball (see `startBall`) replaces the browser's drag image, which is hidden.
		const hidden = document.createElement('div');
		hidden.style.cssText = 'position:fixed;top:-10px;left:-10px;width:1px;height:1px';
		document.body.appendChild(hidden);
		e.dataTransfer?.setDragImage(hidden, 0, 0);
		setTimeout(() => hidden.remove());
		const ball = startBall(node, e.clientX, e.clientY);
		const badge = label ? dragLabel(label, e.clientX, e.clientY) : null;
		const follow = (ev: DragEvent) => {
			// The last dragover can report 0, 0 (the pointer left the window): keep the ball where it was.
			if (!(ev.clientX || ev.clientY)) return;
			ball.move(ev.clientX, ev.clientY);
			badge?.move(ev.clientX, ev.clientY);
		};
		document.addEventListener('dragover', follow, true);
		// A drag can end without a drop or dragend reaching the page (WebKitGTK lost it while dragging the running
		// task, whose card re-renders every second), which left the ball stuck. During a native drag the page gets no
		// pointer events, so a press, a release or a move with no button down means the drag is over.
		const lost = (ev: PointerEvent) => {
			if (ev.type !== 'pointermove' || ev.buttons === 0) end();
		};
		const lostTypes = ['pointerdown', 'pointerup', 'pointermove'] as const;
		// A dropped card often moves out of its list, and then it never sees its own dragend.
		const end = (ev?: Event) => {
			draggedId = null;
			badge?.remove();
			document.removeEventListener('dragover', follow, true);
			document.removeEventListener('drop', end, true);
			document.removeEventListener('dragend', end, true);
			for (const t of lostTypes) document.removeEventListener(t, lost, true);
			if (activeEnd === end) activeEnd = null;
			// The innermost drop zone the drop landed in: the card's own list means the task stays put.
			const zone = ev?.target instanceof Element ? ev.target.closest('[data-drop-zone]') : null;
			ball.end(ev?.type === 'drop', target(), !!zone?.contains(node));
		};
		activeEnd?.();
		activeEnd = end;
		document.addEventListener('drop', end, true);
		document.addEventListener('dragend', end, true);
		for (const t of lostTypes) document.addEventListener(t, lost, true);
	};
	const ondragend = () => {
		draggedId = null;
	};
	// The card's content is a link, and a drag that starts on a link is a link drag: WebKit then adds
	// the link's `tauri://` address to it. A link that is not draggable leaves the drag to `node`.
	const onpointerdown = (e: PointerEvent) => {
		const link = e.target instanceof Element ? e.target.closest('a') : null;
		if (link) link.draggable = false;
		// Drop any text selection before the press: a press inside a selection would otherwise start a native
		// drag of that selected text, which shows up as phantom page text next to the card.
		window.getSelection()?.removeAllRanges();
	};
	node.addEventListener('pointerdown', onpointerdown);
	node.addEventListener('dragstart', ondragstart);
	node.addEventListener('dragend', ondragend);

	return {
		destroy() {
			activeEnd?.();
			node.draggable = false;
			node.removeEventListener('pointerdown', onpointerdown);
			node.removeEventListener('dragstart', ondragstart);
			node.removeEventListener('dragend', ondragend);
			node.style.userSelect = '';
			node.style.webkitUserSelect = '';
		}
	};
}

export type DropSide = 'before' | 'after';

/** Whether a pointer at `y` is in the top (`before`) or bottom (`after`) half of a card's rect. */
export function dropSide(y: number, rect: { top: number; height: number }): DropSide {
	return y < rect.top + rect.height / 2 ? 'before' : 'after';
}

/** The id of the task a card dropped on `ids[index]`'s `side` must go before; `null` means the end. */
export function beforeIdFor(ids: string[], index: number, side: DropSide): string | null {
	return (side === 'before' ? ids[index] : ids[index + 1]) ?? null;
}

export type DropTarget = { index: number; side: DropSide };
type CardRect = { top: number; bottom: number; height: number };

/** The card and side under a pointer at `y`; over empty space it is after the last card, `null` with no cards. */
export function dropTarget(cards: CardRect[], y: number): DropTarget | null {
	if (!cards.length) return null;
	const index = cards.findIndex((r) => y >= r.top && y <= r.bottom);
	if (index < 0) {
		// Between cards (the gap) goes before the next card below the pointer, else the end.
		const next = cards.findIndex((r) => r.top > y);
		return next < 0 ? { index: cards.length - 1, side: 'after' } : { index: next, side: 'before' };
	}
	return { index, side: dropSide(y, cards[index]) };
}

/**
 * The y of the drop line relative to the zone's top (before adding its scroll offset), or `null` when
 * `t` is the dragged card's own slot (`own` = its index in `cards`, -1 if not in this list).
 * Clamped into `view` (the visible list rect) so a clipped card never puts the line outside it.
 */
export function lineY(
	cards: CardRect[],
	t: DropTarget | null,
	zoneTop: number,
	headerBottom: number | undefined,
	own: number,
	view: { top: number; bottom: number }
): number | null {
	const slot = t ? (t.side === 'before' ? t.index : t.index + 1) : 0;
	if (t && own >= 0 && (slot - 1 === own || slot === own)) return null;
	let y: number;
	if (!cards.length) {
		y = headerBottom !== undefined ? headerBottom - zoneTop + 6 : 8;
	} else if (slot === 0) {
		y = cards[0].top - zoneTop - 4;
	} else {
		const above = cards[slot - 1].bottom;
		const below = cards[slot]?.top;
		y = (below === undefined ? above + 4 : (above + below) / 2) - zoneTop;
	}
	return Math.min(Math.max(y, view.top - zoneTop), view.bottom - zoneTop);
}

/**
 * Keeps a drop out of the first `pinned` slots (cards that cannot be passed); `null` when the card
 * cannot be placed by position at all, or when there is no target.
 */
export function clampTarget(t: DropTarget | null, pinned: number | null): DropTarget | null {
	if (!t || pinned === null) return null;
	const slot = t.side === 'before' ? t.index : t.index + 1;
	return slot >= pinned ? t : { index: pinned - 1, side: 'after' };
}

type DropOptions = {
	/** Called with the dropped task id and, when `reorder` is on, the id to go before (`null` = the end). */
	ondrop: (taskId: string, beforeId: string | null) => void;
	/** Track the drop position among the `[data-task-id]` cards and show it as a thin line. */
	reorder?: boolean;
	/**
	 * With `reorder`: how many leading cards the dragged task cannot be dropped above, or `null` when its
	 * place is not decided by where it is dropped (no line is shown and the drop gets no position).
	 */
	pinned?: (taskId: string) => number | null;
	/** Makes the zone take dropped plain text (not a task card) and calls this with it. */
	ontext?: (text: string) => void;
};

/**
 * Makes `node` accept dropped task cards and calls `ondrop` with the task id.
 * While a card is over it, `data-drag-over` is set so callers can style it with `data-[drag-over]:` variants.
 */
export function taskDropZone(node: HTMLElement, options: DropOptions) {
	let { ondrop, reorder, ontext, pinned } = options;

	node.setAttribute('data-drop-zone', '');
	const setOver = (over: boolean) => node.toggleAttribute('data-drag-over', over);
	const cards = () => [...node.querySelectorAll<HTMLElement>('[data-task-id]')];

	// One absolutely positioned line, so showing it never shifts the layout.
	const line = document.createElement('div');
	line.setAttribute('aria-hidden', 'true');
	line.className = 'pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-primary';
	line.hidden = true;
	const attachLine = () => {
		if (getComputedStyle(node).position === 'static') node.style.position = 'relative';
		node.append(line);
	};
	if (reorder) attachLine();
	const clearMarks = () => (line.hidden = true);

	/** Draws the line where a card dropped at `t` would land; hidden when that is the dragged card's own spot. */
	function showLine(t: DropTarget | null) {
		if (draggedId !== null && pinned?.(draggedId) === null) return clearMarks();
		const els = cards();
		const rects = els.map((c) => c.getBoundingClientRect());
		const box = node.getBoundingClientRect();
		// The visible part of the list: cards may be clipped by their scrolling parent.
		const view = (els[0]?.closest('[role=list]') ?? node).getBoundingClientRect();
		const own = els.findIndex((c) => draggedId !== null && c.dataset.taskId === draggedId);
		const y = lineY(
			rects,
			t,
			box.top,
			node.querySelector('header')?.getBoundingClientRect().bottom,
			own,
			view
		);
		if (y === null) return clearMarks();
		line.style.top = `${y + node.scrollTop - 1}px`;
		line.hidden = false;
	}

	/** The card and side under the pointer; over empty space it is after the last card. */
	function target(y: number, id: string | null = draggedId): DropTarget | null {
		const t = dropTarget(
			cards().map((c) => c.getBoundingClientRect()),
			y
		);
		return id !== null && pinned ? clampTarget(t, pinned(id)) : t;
	}

	const kindOf = (e: DragEvent) =>
		dropKind(e.dataTransfer?.types ?? [], !!ontext, isEditable(e.target));

	const onDragOver = (e: DragEvent) => {
		const kind = kindOf(e);
		if (!kind) return;
		e.preventDefault();
		// For text the source decides (a copy or a move); a card moves.
		if (kind === 'task' && e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		setOver(true);
		if (kind === 'text' || !reorder) return;
		showLine(target(e.clientY));
	};
	const onDragLeave = (e: DragEvent) => {
		// Moving onto a child also fires dragleave (relatedTarget may be null); only clear when the pointer left the node.
		const r = node.getBoundingClientRect();
		const inside =
			e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
		if (!inside) reset();
	};
	// A cancelled drag (Esc) fires no dragleave or drop on the zone, only dragend on the source.
	const reset = () => {
		setOver(false);
		clearMarks();
	};
	const onDrop = (e: DragEvent) => {
		// A nested zone already took this drop (it prevents default); only clear the highlight.
		const kind = kindOf(e);
		if (!kind) return;
		const taken = e.defaultPrevented;
		e.preventDefault();
		reset();
		if (taken) return;
		if (kind === 'text') {
			const text = e.dataTransfer?.getData('text/plain');
			if (text) ontext?.(text);
			return;
		}
		const id = e.dataTransfer?.getData(ID_TYPE);
		if (!id) return;
		const t = reorder ? target(e.clientY, id) : null;
		const ids = cards().map((c) => c.dataset.taskId ?? '');
		ondrop(id, t ? beforeIdFor(ids, t.index, t.side) : null);
	};

	node.addEventListener('dragover', onDragOver);
	node.addEventListener('dragleave', onDragLeave);
	node.addEventListener('drop', onDrop);
	document.addEventListener('dragend', reset);

	return {
		update(next: DropOptions) {
			({ ondrop, reorder, ontext, pinned } = next);
			if (reorder && !line.isConnected) attachLine();
		},
		destroy() {
			node.removeEventListener('dragover', onDragOver);
			node.removeEventListener('dragleave', onDragLeave);
			node.removeEventListener('drop', onDrop);
			document.removeEventListener('dragend', reset);
			line.remove();
		}
	};
}
