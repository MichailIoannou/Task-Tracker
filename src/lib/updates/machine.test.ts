import { describe, expect, it } from 'vitest';
import {
	initialState,
	progressOf,
	transition,
	type UpdateEvent,
	type UpdateState
} from './machine';
import type { Release } from './releases';

const update: Release = {
	version: '1.06',
	date: '2026-12-02',
	summary: 'Sample',
	highlights: [],
	sizeBytes: 1000,
	blocks: []
};

/** The state after `events` from idle. */
const run = (...events: UpdateEvent[]) => events.reduce(transition, initialState as UpdateState);

const check = (manual = false): UpdateEvent => ({ type: 'check', manual });
const found: UpdateEvent = { type: 'checked', update, skipped: null };

describe('update state machine', () => {
	it('walks check → available → download → install → ready → restart', () => {
		let s = run(check());
		expect(s).toEqual({ kind: 'checking', manual: false });
		s = transition(s, found);
		expect(s).toEqual({ kind: 'available', update });
		s = transition(s, { type: 'download' });
		expect(s).toEqual({ kind: 'downloading', update, received: 0, total: 1000 });
		s = transition(s, { type: 'progress', received: 420, total: 1000 });
		expect(progressOf(s)).toBeCloseTo(0.42);
		s = transition(s, { type: 'downloaded' });
		expect(s).toEqual({ kind: 'installing', update });
		expect(progressOf(s)).toBe(1);
		s = transition(s, { type: 'installed' });
		expect(s).toEqual({ kind: 'ready', update });
		expect(transition(s, { type: 'relaunched' })).toEqual({ kind: 'idle' });
	});

	it('no update: up to date after a manual check, quietly idle after a background one', () => {
		const none: UpdateEvent = { type: 'checked', update: null, skipped: null };
		expect(run(check(true), none)).toEqual({ kind: 'up-to-date' });
		expect(run(check(), none)).toEqual({ kind: 'idle' });
	});

	it('a background check ignores the skipped version, a manual one shows it', () => {
		const skipped: UpdateEvent = { type: 'checked', update, skipped: '1.06' };
		expect(run(check(), skipped)).toEqual({ kind: 'idle' });
		expect(run(check(true), skipped)).toEqual({ kind: 'available', update });
	});

	it('a failed background check stays silent, a manual one is an error', () => {
		const failed: UpdateEvent = { type: 'check-failed', error: 'offline' };
		expect(run(check(), failed)).toEqual({ kind: 'idle' });
		const s = run(check(true), failed);
		expect(s).toEqual({ kind: 'error', error: 'offline', update: null });
		expect(transition(s, { type: 'dismiss' })).toEqual({ kind: 'idle' });
	});

	it('a stopped download keeps the update: dismiss goes back to it, download retries', () => {
		const s = run(
			check(),
			found,
			{ type: 'download' },
			{ type: 'progress', received: 300, total: 1000 },
			{
				type: 'download-failed',
				error: 'download-failed'
			}
		);
		expect(s).toEqual({
			kind: 'error',
			error: 'download-failed',
			update,
			received: 300,
			total: 1000
		});
		expect(transition(s, { type: 'dismiss' })).toEqual({ kind: 'available', update });
		expect(transition(s, { type: 'download' }).kind).toBe('downloading');
	});

	it('a failed signature check is an error with the update', () => {
		const s = run(
			check(),
			found,
			{ type: 'download' },
			{ type: 'downloaded' },
			{
				type: 'install-failed',
				error: 'signature-failed'
			}
		);
		expect(s).toEqual({ kind: 'error', error: 'signature-failed', update });
	});

	it('cancel goes back to the offer; late progress is ignored', () => {
		const s = run(check(), found, { type: 'download' }, { type: 'cancel' });
		expect(s).toEqual({ kind: 'available', update });
		expect(transition(s, { type: 'progress', received: 900, total: 1000 })).toBe(s);
	});

	it('skip hides the offer, but not while busy', () => {
		expect(run(check(), found, { type: 'skip' })).toEqual({ kind: 'idle' });
		const downloading = run(check(), found, { type: 'download' });
		expect(transition(downloading, { type: 'skip' })).toBe(downloading);
	});

	it('no second check while checking, downloading, installing or ready', () => {
		for (const s of [
			run(check()),
			run(check(), found, { type: 'download' }),
			run(check(), found, { type: 'download' }, { type: 'downloaded' }),
			run(check(), found, { type: 'download' }, { type: 'downloaded' }, { type: 'installed' })
		])
			expect(transition(s, check(true))).toBe(s);
		// From an offer or an error a new check may start.
		expect(transition(run(check(), found), check(true)).kind).toBe('checking');
	});

	it('events that do not fit leave the state as it is', () => {
		const idle = run();
		for (const e of [
			found,
			{ type: 'download' },
			{ type: 'downloaded' },
			{ type: 'installed' },
			{ type: 'relaunched' },
			{ type: 'dismiss' },
			{ type: 'skip' }
		] as UpdateEvent[])
			expect(transition(idle, e)).toBe(idle);
	});

	it('progress is 0 while the size is unknown', () => {
		const s = run(
			check(),
			{ type: 'checked', update: { ...update, sizeBytes: undefined }, skipped: null },
			{
				type: 'download'
			}
		);
		expect(s).toMatchObject({ kind: 'downloading', total: null });
		expect(progressOf(s)).toBe(0);
	});
});
