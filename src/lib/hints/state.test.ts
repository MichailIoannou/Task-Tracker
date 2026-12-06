import { describe, expect, it } from 'vitest';
import { SEQUENCES, SEQUENCE_IDS, sequence, stepText } from './sequences';
import {
	firstLaunch,
	knownUserState,
	markSeen,
	mayStart,
	parseHints,
	replayState,
	shownHere,
	turnedOff
} from './state';

describe('hint sequences', () => {
	it('are the eight hints of the design: first run 3, Daily 2, task popup 1, timer popup 2', () => {
		expect(SEQUENCES.map((s) => [s.id, s.steps.length])).toEqual([
			['firstRun', 3],
			['daily', 2],
			['taskPopup', 1],
			['timerPopup', 2]
		]);
		expect(SEQUENCES.reduce((n, s) => n + s.steps.length, 0)).toBe(8);
	});

	it('only the first run opens with the welcome and has no trigger; the others start on their trigger', () => {
		expect(SEQUENCES.filter((s) => s.welcome).map((s) => s.id)).toEqual(['firstRun']);
		expect(SEQUENCES.filter((s) => !s.trigger).map((s) => s.id)).toEqual(['firstRun']);
	});

	it('the timer popup says how to bring the popup back: the key where there is one, else Settings', () => {
		const hide = sequence('timerPopup').steps[1];
		expect(stepText(hide, { popupShortcut: 'Ctrl+Shift+Q' })).toBe(
			'The popup hides itself while you work. Ctrl+Shift+Q brings it back.'
		);
		expect(stepText(hide, { popupShortcut: null })).toContain('Settings → Shortcuts');
	});
});

describe('hints state', () => {
	it('a fresh install (no saved state, no tasks) gets the welcome', () => {
		expect(firstLaunch(null, 0)).toBe('welcome');
	});

	it('an upgrade (no saved state but tasks) knows the app: everything seen, hints still on', () => {
		expect(firstLaunch(null, 120)).toBe('known');
		expect(knownUserState()).toEqual({ on: true, seen: SEQUENCE_IDS });
	});

	it('with a saved state there is nothing to decide, even with no tasks', () => {
		expect(firstLaunch({ on: true, seen: [] }, 0)).toBeNull();
		expect(firstLaunch({ on: false, seen: ['firstRun'] }, 5)).toBeNull();
	});

	it('markSeen adds a sequence once', () => {
		const s = markSeen(markSeen(replayState(), 'daily'), 'daily');
		expect(s).toEqual({ on: true, seen: ['daily'] });
	});

	it('turning off keeps what was seen; replay forgets it', () => {
		expect(turnedOff({ on: true, seen: ['firstRun'] })).toEqual({ on: false, seen: ['firstRun'] });
		expect(replayState()).toEqual({ on: true, seen: [] });
	});

	it('a sequence starts by itself only with hints on, unseen, and after the first run', () => {
		const daily = sequence('daily');
		expect(mayStart(null, daily)).toBe(false);
		expect(mayStart({ on: true, seen: [] }, daily)).toBe(false);
		expect(mayStart({ on: true, seen: ['firstRun'] }, daily)).toBe(true);
		expect(mayStart({ on: false, seen: ['firstRun'] }, daily)).toBe(false);
		expect(mayStart({ on: true, seen: ['firstRun', 'daily'] }, daily)).toBe(false);
		expect(mayStart({ on: true, seen: [] }, sequence('firstRun'))).toBe(true);
	});

	it('each sequence belongs to its window, and to its page when it has one', () => {
		expect(shownHere(sequence('daily'), 'main', '/today')).toBe(true);
		expect(shownHere(sequence('daily'), 'main', '/weekly')).toBe(false);
		expect(shownHere(sequence('taskPopup'), 'main', '/calendar')).toBe(true);
		expect(shownHere(sequence('timerPopup'), 'main', '/today')).toBe(false);
		expect(shownHere(sequence('timerPopup'), 'popup', '/popup')).toBe(true);
	});

	it('reads only a well-formed saved value, dropping unknown sequence ids', () => {
		expect(parseHints(null)).toBeNull();
		expect(parseHints({ on: 'yes', seen: [] })).toBeNull();
		expect(parseHints({ on: true })).toBeNull();
		expect(parseHints({ on: false, seen: ['daily', 'gone', 3] })).toEqual({
			on: false,
			seen: ['daily']
		});
	});
});
