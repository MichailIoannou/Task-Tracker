import { readable } from 'svelte/store';
import { msUntilNextMidnight, todayKey } from '$lib/dates';

// Slack so the timer lands after midnight, not a hair before it.
const SLACK_MS = 1000;

/** Today's local date key; updates at midnight (and on wake/refocus, as timers stall during suspend). */
export const today = readable(todayKey(), (set) => {
	let timer: ReturnType<typeof setTimeout>;
	const refresh = () => {
		set(todayKey());
		clearTimeout(timer);
		timer = setTimeout(refresh, msUntilNextMidnight(new Date()) + SLACK_MS);
	};
	const onVisible = () => document.visibilityState === 'visible' && refresh();
	refresh();
	document.addEventListener('visibilitychange', onVisible);
	window.addEventListener('focus', refresh);
	return () => {
		clearTimeout(timer);
		document.removeEventListener('visibilitychange', onVisible);
		window.removeEventListener('focus', refresh);
	};
});
