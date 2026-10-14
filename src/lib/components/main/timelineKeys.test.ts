import { describe, expect, it, vi } from 'vitest';
import type { PlacedBlock, TimelineBlock } from '$lib/timeline';
import * as preview from '$lib/timelinePreview';
import { MINUTE, type ResizeMode } from '$lib/timelineRules';
import { createKeyResize } from './timelineKeys';

const at = (h: number, m = 0) => new Date(2026, 9, 9, h, m).getTime();
const blk = (start: number, end: number): TimelineBlock => ({
	taskId: 'a',
	title: 'a',
	start,
	end,
	isBreak: false,
	running: false,
	solidEnd: end,
	colorClass: ''
});
const key = (k: string) => ({ key: k, preventDefault: vi.fn() }) as unknown as KeyboardEvent;

function setup(target: number | null = at(10, 31), focus = false) {
	const all = [blk(at(9), at(10))];
	const send = vi.fn();
	const targetFn = vi.fn((_d: unknown, _want: number) => target);
	const keyResize = createKeyResize({
		blocks: () => all,
		now: () => at(12),
		focus: () => focus,
		realIndex: () => 0,
		target: targetFn,
		send
	});
	const placed = (extra: object = {}) => ({ ...all[0], ...extra }) as unknown as PlacedBlock;
	return { all, send, targetFn, keyResize, placed };
}

describe('createKeyResize', () => {
	it('ignores other keys', () => {
		const { keyResize, placed, send } = setup();
		const e = key('a');
		keyResize(e, placed(), 'end');
		expect(e.preventDefault).not.toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it('ArrowRight moves a tracked end to the next stop after it', () => {
		const { keyResize, placed, send, all } = setup();
		const e = key('ArrowRight');
		keyResize(e, placed(), 'end');
		expect(e.preventDefault).toHaveBeenCalled();
		expect(send).toHaveBeenCalledTimes(1);
		expect(send).toHaveBeenCalledWith('edge', all[0], 'end', at(10, 1));
	});

	it('ArrowLeft moves a tracked end to the previous stop', () => {
		const { keyResize, placed, send, all } = setup();
		keyResize(key('ArrowLeft'), placed(), 'end');
		expect(send).toHaveBeenCalledWith('edge', all[0], 'end', at(9, 59));
	});

	it('does nothing but prevent default on a continued block', () => {
		const { keyResize, placed, send } = setup();
		const e = key('ArrowRight');
		keyResize(e, placed({ continued: true }), 'end');
		expect(e.preventDefault).toHaveBeenCalled();
		expect(send).not.toHaveBeenCalled();
	});

	it('passes steal = false to keyStop in focus mode, true otherwise', () => {
		const spy = vi.spyOn(preview, 'keyStop');
		for (const focus of [true, false]) {
			const { keyResize, placed } = setup(null, focus);
			keyResize(key('ArrowRight'), placed(), 'end');
			expect(spy.mock.lastCall?.[5]).toBe(!focus);
		}
		spy.mockRestore();
	});

	it.each<ResizeMode>(['plan', 'range'])(
		'%s mode: ArrowRight asks the rule for a minute later',
		(mode) => {
			const { keyResize, placed, send, targetFn, all } = setup(at(10, 1));
			keyResize(key('ArrowRight'), placed({ planEnd: at(10) }), 'end', mode);
			expect(targetFn.mock.calls[0]?.[1]).toBe(at(10) + MINUTE);
			expect(targetFn.mock.calls[0]?.[0]).toMatchObject({ edge: 'end', mode });
			expect(send).toHaveBeenCalledWith(mode, all[0], 'end', at(10, 1));
		}
	);

	it('plan mode: ArrowLeft asks the rule for a minute earlier', () => {
		const { keyResize, placed, send, targetFn } = setup(at(9, 59));
		keyResize(key('ArrowLeft'), placed({ planEnd: at(10) }), 'end', 'plan');
		expect(targetFn.mock.calls[0]?.[1]).toBe(at(10) - MINUTE);
		expect(send).toHaveBeenCalledTimes(1);
	});

	it('sends nothing when the rule lands on the handle itself', () => {
		const { keyResize, placed, send } = setup(at(10));
		keyResize(key('ArrowRight'), placed({ planEnd: at(10) }), 'end', 'plan');
		expect(send).not.toHaveBeenCalled();
	});

	it('sends nothing when the rule refuses', () => {
		const { keyResize, placed, send } = setup(null);
		keyResize(key('ArrowLeft'), placed({ planEnd: at(10) }), 'end', 'plan');
		expect(send).not.toHaveBeenCalled();
	});
});
