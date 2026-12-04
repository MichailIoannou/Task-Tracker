// Multi-select, the same rules in every list that has one (desktop file-manager conventions, see
// "new-feature-shortcut-spec" in the ui-polish designs): Ctrl/Cmd+click toggles an item and makes it
// the anchor, Shift+click selects from the anchor to the item in the list's visible order (Ctrl+Shift
// adds that range), Ctrl/Cmd+A selects every visible item, Esc clears. Pure functions: the lists keep
// their own state and pass in their visible order.

/** The selected ids (in the order they were picked) and the anchor a Shift+click ranges from. */
export interface Selection {
	ids: string[];
	anchor: string | null;
}

export const NO_SELECTION: Selection = { ids: [], anchor: null };

type Keys = Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>;

/** Whether a click with these keys changes the selection (Ctrl/Cmd or Shift) rather than opening the item. */
export const isSelectClick = (e: Keys) => e.ctrlKey || e.metaKey || e.shiftKey;

/**
 * The selection after a Ctrl/Cmd or Shift click on `id`. `order` is the list's visible order.
 * `current` is the one item already open in a list that shows one item without a selection (the
 * Tasks page's open name): it counts as selected, and as the anchor, when nothing else is.
 */
export function clickSelect(
	sel: Selection,
	id: string,
	keys: Keys,
	order: readonly string[],
	current: string | null = null
): Selection {
	const base = sel.ids.length ? sel.ids : current ? [current] : [];
	const anchor = sel.anchor ?? current;
	const additive = keys.ctrlKey || keys.metaKey;
	if (keys.shiftKey && anchor !== null) {
		const range = rangeOf(order, anchor, id);
		if (range) return { ids: additive ? union(base, range) : range, anchor };
	}
	const ids = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
	return { ids, anchor: id };
}

/** The ids from `a` to `b` in `order` (either direction), or null when one is not in it. */
function rangeOf(order: readonly string[], a: string, b: string): string[] | null {
	const i = order.indexOf(a);
	const j = order.indexOf(b);
	if (i < 0 || j < 0) return null;
	return order.slice(Math.min(i, j), Math.max(i, j) + 1);
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

/** Every item of `order` selected (Ctrl/Cmd+A); the anchor stays. */
export const selectAll = (sel: Selection, order: readonly string[]): Selection => ({
	ids: [...order],
	anchor: sel.anchor ?? order[0] ?? null
});

/** `sel` without the ids that are no longer in `present` (deleted, or moved out of view). */
export function pruneSelection(sel: Selection, present: Iterable<string>): Selection {
	const keep = new Set(present);
	const ids = sel.ids.filter((id) => keep.has(id));
	const anchor = sel.anchor !== null && keep.has(sel.anchor) ? sel.anchor : null;
	return ids.length === sel.ids.length && anchor === sel.anchor ? sel : { ids, anchor };
}

/** The selected ids in the list's visible order. */
export const inOrder = (ids: readonly string[], order: readonly string[]) =>
	order.filter((id) => ids.includes(id));

/**
 * Whether a key press belongs to a field the user types in (text inputs, text areas, selects, the
 * rich-text notes editor): the list shortcuts (Ctrl/Cmd+A, Delete, Esc) leave those keys alone.
 * Checkboxes and buttons do not count, so a list's own checkboxes keep the shortcuts.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
	// Duck-typed rather than `instanceof Element`, so it also runs in the unit tests (no DOM there).
	const el = target as Element | null;
	if (typeof el?.closest !== 'function') return false;
	const field = el.closest('input, textarea, select, [contenteditable]');
	if (!field) return false;
	if (field.tagName === 'INPUT')
		return !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(
			(field as HTMLInputElement).type
		);
	return field.getAttribute('contenteditable') !== 'false';
}

/** The list shortcut a key press asks for, if any (no Alt; Ctrl or Cmd only for Select all). */
export function selectionKey(e: KeyboardEvent): 'all' | 'clear' | 'delete' | null {
	if (e.altKey || isTypingTarget(e.target)) return null;
	const mod = e.ctrlKey || e.metaKey;
	if (mod && !e.shiftKey && e.key.toLowerCase() === 'a') return 'all';
	if (mod) return null;
	if (e.key === 'Escape') return 'clear';
	if (e.key === 'Delete') return 'delete';
	return null;
}
