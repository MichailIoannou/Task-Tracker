export type PopupKey = 'toggle-pause' | 'shorter' | 'longer' | 'type' | null;

/** What a key does in the popup while no text field is focused: space pauses / resumes, `-` `_` shorten and `=` `+` lengthen by 15 minutes, any letter starts typing a new task. Shortcuts with Ctrl / Alt / Meta are left alone. */
export function popupKeyAction(
	e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>
): PopupKey {
	if (e.ctrlKey || e.altKey || e.metaKey) return null;
	if (e.key === ' ') return 'toggle-pause';
	if (e.key === '-' || e.key === '_') return 'shorter';
	if (e.key === '=' || e.key === '+') return 'longer';
	if (/^\p{L}$/u.test(e.key)) return 'type';
	return null;
}
