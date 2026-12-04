// The Tasks page's name list with multi-select (the rules are in `$lib/selection`): the list shows
// one open name (in the URL) or, with two or more picked, a selection. One name left of a selection
// is simply the open one again; none left opens nothing.
import {
	clickSelect,
	inOrder,
	isSelectClick,
	NO_SELECTION,
	pruneSelection,
	selectAll,
	selectionKey,
	type Selection
} from '$lib/selection';

export class NameSelection {
	picks = $state<Selection>(NO_SELECTION);

	/**
	 * `order`: the names shown, in list order; `current`: the open name; `open`: opens a name (or none).
	 */
	constructor(
		private order: () => string[],
		private current: () => string | null,
		private open: (key: string | null) => void
	) {}

	/** Whether two or more names are picked (the page then shows them together). */
	get multi() {
		return this.picks.ids.length > 1;
	}

	/** Picked: in the selection, or the open name when there is none. */
	isPicked(key: string) {
		return this.multi ? this.picks.ids.includes(key) : key === this.current();
	}

	/** The picked keys in list order, then any the search hides now (`all`: every key). */
	pickedIn(all: string[]) {
		return inOrder(this.picks.ids, [...new Set([...this.order(), ...all])]);
	}

	/** Takes a new selection: with one name left that name is simply open, with none nothing is. */
	set(next: Selection) {
		if (next.ids.length > 1) {
			this.picks = next;
			return;
		}
		this.picks = { ids: [], anchor: next.anchor };
		this.open(next.ids[0] ?? null);
	}

	/** A click on a name: a plain one opens it, Ctrl/Cmd or Shift change the selection. */
	click(e: Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>, key: string) {
		if (isSelectClick(e))
			return this.set(clickSelect(this.picks, key, e, this.order(), this.current()));
		this.only(key);
	}

	/** Opens `key` alone, ending any selection; it becomes the anchor. */
	only(key: string) {
		this.picks = { ids: [], anchor: key };
		this.open(key);
	}

	deselect(key: string) {
		this.set({ ...this.picks, ids: this.picks.ids.filter((k) => k !== key) });
	}

	/** Esc: back to the open name. */
	clear() {
		this.picks = { ids: [], anchor: this.picks.anchor };
	}

	/** Names merged away (or gone) leave the selection; `present` is every key there is. */
	prune(present: string[]) {
		if (!this.multi) return;
		const next = pruneSelection(this.picks, present);
		if (next !== this.picks) this.set(next);
	}

	/** Ctrl/Cmd+A selects every name shown, Esc clears a selection; whether the key was used. */
	key(e: KeyboardEvent): boolean {
		const key = selectionKey(e);
		const order = this.order();
		if (key === 'all' && order.length) this.set(selectAll(this.picks, order));
		else if (key === 'clear' && this.multi) this.clear();
		else return false;
		return true;
	}
}
