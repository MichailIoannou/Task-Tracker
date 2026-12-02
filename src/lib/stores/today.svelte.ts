import { msUntilNextMidnight, todayKey } from '$lib/dates';

// Slack so the timer lands after midnight, not a hair before it.
const SLACK_MS = 1000;

let key = $state(todayKey());
let watching = false;

// Keeps `key` current: at midnight, and on wake/refocus (timers stall during suspend). Started by
// the first read and kept for the app's lifetime (one timer, two listeners). Not a createSubscriber
// per read: with a subscription per template read, the phone views that show today in many cells
// slowed to a crawl (each re-render tore the watchers down and set them up again).
function watch() {
	let timer: ReturnType<typeof setTimeout>;
	const refresh = () => {
		key = todayKey();
		clearTimeout(timer);
		timer = setTimeout(refresh, msUntilNextMidnight(new Date()) + SLACK_MS);
	};
	timer = setTimeout(refresh, msUntilNextMidnight(new Date()) + SLACK_MS);
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') refresh();
	});
	window.addEventListener('focus', refresh);
	// The date may have changed since the module loaded; set from a microtask, not from the read.
	if (key !== todayKey()) queueMicrotask(refresh);
}

/** Today's local date key; updates at midnight (and on wake/refocus). `today.current` is reactive. */
export const today = {
	get current() {
		if (!watching && typeof window !== 'undefined') {
			watching = true;
			watch();
		}
		return key;
	}
};
