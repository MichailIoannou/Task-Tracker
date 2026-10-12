/** What the tag picker does with a key press. Pure, so the rules can be tested without the DOM. */
export type TagKeyAction =
	| { type: 'none' }
	/** Backspace in an empty search removes the last selected tag. */
	| { type: 'remove-last' }
	/** Up/Down moves the hovered option (wrapping) to `index`; the key is consumed. */
	| { type: 'move'; index: number }
	/** Enter with a search: `then` says what happens next; the key is always consumed. */
	| { type: 'enter'; then: 'select-first' | 'create' | 'nothing' };

export interface TagKeyState {
	key: string;
	/** The search box text, as typed. */
	query: string;
	/** How many existing tags match the query. */
	matchCount: number;
	/** Whether Enter would create a new tag from the query. */
	canCreate: boolean;
	/** Index of the hovered option in the match list. */
	active: number;
	/** How many tags are selected. */
	selectedCount: number;
}

export function tagKeyAction(s: TagKeyState): TagKeyAction {
	const needle = s.query.trim().toLowerCase();
	if (s.key === 'Backspace' && s.query === '' && s.selectedCount > 0)
		return { type: 'remove-last' };
	if ((s.key === 'ArrowDown' || s.key === 'ArrowUp') && s.matchCount > 0) {
		const step = s.key === 'ArrowDown' ? 1 : -1;
		return { type: 'move', index: (s.active + step + s.matchCount) % s.matchCount };
	}
	if (s.key === 'Enter') {
		if (needle === '') return { type: 'none' };
		if (s.matchCount > 0) return { type: 'enter', then: 'select-first' };
		if (s.canCreate) return { type: 'enter', then: 'create' };
		return { type: 'enter', then: 'nothing' };
	}
	return { type: 'none' };
}
