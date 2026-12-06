// The task cards selected on the board shown: Daily, Weekly or the Calendar's day panel (the rules are
// in `$lib/selection`). One board at a time: `CardSelectionBar` clears it when the view, the day or the
// week changes. The board order is the document order of the selectable cards, which is reading
// order column by column on every board.
import { get, writable } from 'svelte/store';
import type { Task } from '$lib/types';
import {
	clickSelect,
	inOrder,
	isSelectClick,
	NO_SELECTION,
	pruneSelection,
	selectAll,
	type Selection
} from '$lib/selection';

export const cardSelection = writable<Selection>(NO_SELECTION);

/** Marks a selectable card (its value is the task id); not `data-task-id`, which timeline blocks carry too. */
const CARD_ATTR = 'data-select-card';

/** The ids of the selectable cards on the page, in board order. */
export const boardOrder = () =>
	[...document.querySelectorAll<HTMLElement>(`[${CARD_ATTR}]`)].map(
		(el) => el.getAttribute(CARD_ATTR) ?? ''
	);

export const selectAllCards = () => cardSelection.update((s) => selectAll(s, boardOrder()));
export const clearCards = () => cardSelection.set(NO_SELECTION);
/** Drops the selected cards that are no longer on the board (deleted, or moved to another day). */
export const pruneCards = () => cardSelection.update((s) => pruneSelection(s, boardOrder()));

/** The ids a drag of card `id` carries: the selection in board order when the card is in it, else the card alone. */
export function dragGroup(id: string): string[] {
	const { ids } = get(cardSelection);
	return ids.includes(id) ? inOrder(ids, boardOrder()) : [id];
}

/**
 * The tasks a drop of card `id` moves when it carries a multi-selection (looked up in `all`, in board
 * order); null when the card was dragged alone, which the drop handles as before.
 */
export function droppedGroup(id: string, all: Task[]): Task[] | null {
	const ids = dragGroup(id);
	return ids.length > 1 ? ids.flatMap((g) => all.find((t) => t.id === g) ?? []) : null;
}

/**
 * Makes `node` (the wrapper of a task card) selectable: Ctrl/Cmd+click and Shift+click change the
 * selection instead of opening the card; a plain click opens it as before and clears the selection.
 * Listens in the capture phase so the card's link never sees a modified click (which would open a
 * new window).
 */
export function selectableCard(node: HTMLElement, id: string) {
	node.setAttribute(CARD_ATTR, id);
	const onclick = (e: MouseEvent) => {
		if (isSelectClick(e)) {
			e.preventDefault();
			e.stopPropagation();
			cardSelection.update((s) => clickSelect(s, id, e, boardOrder()));
		} else if (get(cardSelection).ids.length) clearCards();
	};
	node.addEventListener('click', onclick, true);
	return {
		update(next: string) {
			id = next;
			node.setAttribute(CARD_ATTR, id);
		},
		destroy() {
			node.removeEventListener('click', onclick, true);
			node.removeAttribute(CARD_ATTR);
		}
	};
}
