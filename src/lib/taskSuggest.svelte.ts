import type { Tag, Task } from '$lib/types';
import {
	exactPastTask,
	existingTagIds,
	pastTasks,
	suggestTasks,
	withoutHidden
} from '$lib/taskSuggest';

/** The next highlighted row (-1 = none) after an arrow key among `count` rows: Down from none picks the first, Up from none the last; Down wraps from the last to the first, Up from the first goes back to none. */
export function moveHighlight(
	current: number,
	count: number,
	key: 'ArrowUp' | 'ArrowDown'
): number {
	if (count <= 0) return -1;
	return key === 'ArrowDown'
		? current < 0
			? 0
			: (current + 1) % count
		: (current < 0 ? count : current) - 1;
}

/**
 * What TaskQuickAdd and TimerPopup share when a typed name is matched against past tasks: the past
 * tasks, the suggestions for the text, the exact-name lookup and the arrow-key highlight.
 * All inputs are getters so the results stay reactive.
 */
export function createTaskSuggest(source: {
	tasks: () => Task[];
	tags: () => Tag[];
	text: () => string;
	/** True while no suggestions should be offered (after one was picked or submitted). */
	hidden?: () => boolean;
	/** Title keys hidden from autocomplete: never suggested (a name typed in full still finds its tags). */
	hiddenTitles?: () => readonly string[];
	limit?: number;
}) {
	const past = $derived(pastTasks(source.tasks(), source.tags()));
	const suggestions = $derived(
		source.hidden?.()
			? []
			: suggestTasks(
					withoutHidden(past, source.hiddenTitles?.() ?? []),
					source.text(),
					source.limit
				)
	);
	const exact = $derived(exactPastTask(past, source.text()));
	let highlight = $state(-1);

	return {
		/** The past task named exactly like the text, if any. */
		get exact() {
			return exact;
		},
		get suggestions() {
			return suggestions;
		},
		/** Index of the highlighted suggestion, -1 for none. */
		get highlight() {
			return highlight;
		},
		/** The existing tag ids of the past task named `title` (default: the typed text); empty when none. */
		tagIdsFor(title = source.text()): string[] {
			return existingTagIds(exactPastTask(past, title), source.tags());
		},
		/** Moves the highlight for an arrow key over the current suggestions. */
		move(key: 'ArrowUp' | 'ArrowDown') {
			highlight = moveHighlight(highlight, suggestions.length, key);
		},
		clearHighlight() {
			highlight = -1;
		}
	};
}
