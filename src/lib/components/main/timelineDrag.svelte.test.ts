import { beforeEach, describe, expect, it, vi } from 'vitest';
import { layoutTimeline, type TimelineBlock } from '$lib/timeline';
import { createTimelineDrag, EXPAND_DELAY_MS, EXPAND_TICK_MS } from './timelineDrag.svelte';

// A plain function, not a spy: a spy tracks the promise it returned, and a rejected one then counts as unhandled.
const api = vi.hoisted(() => ({
	moveStretch: (() => Promise.resolve()) as () => Promise<void>,
	resizeStretch: (() => Promise.resolve()) as () => Promise<void>,
	swapStretches: (() => Promise.resolve()) as () => Promise<void>,
	calls: 0,
	resizeCalls: 0,
	swapCalls: 0
}));
vi.mock('$lib/api', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/api')>()),
	moveStretch: () => {
		api.calls++;
		return api.moveStretch();
	},
	resizeStretch: () => {
		api.resizeCalls++;
		return api.resizeStretch();
	},
	swapStretches: () => {
		api.swapCalls++;
		return api.swapStretches();
	}
}));

const at = (h: number, m = 0) => new Date(2026, 9, 9, h, m).getTime();
const NOW = at(12);
const WIDTH = 1500; // 09:00 to 12:00 = 180 min: 8.33 px per minute

const block = (taskId: string, start: number, end: number): TimelineBlock => ({
	taskId,
	title: taskId,
	start,
	end,
	isBreak: false,
	running: false,
	solidEnd: end,
	colorClass: ''
});

const pointer = (clientX: number, type = 'pointermove') =>
	({
		button: 0,
		clientX,
		pointerId: 1,
		type,
		preventDefault() {},
		currentTarget: { setPointerCapture() {} }
	}) as unknown as PointerEvent;

function setup(blocks: TimelineBlock[]) {
	const say = vi.fn();
	const drag = createTimelineDrag({
		blocks: () => blocks,
		layout: () => layoutTimeline(blocks, WIDTH, NOW, 1, true, drag.dragStart),
		now: () => NOW,
		focus: () => false,
		tasks: () => [],
		strip: () => undefined,
		scrollLeft: () => 0,
		say
	});
	const placed = () => drag.shown;
	return { drag, say, placed };
}

const first = block('a', at(9), at(10));
const second = block('b', at(10), at(10, 30));

beforeEach(() => {
	api.calls = 0;
	api.resizeCalls = 0;
	api.swapCalls = 0;
	api.moveStretch = () => Promise.resolve();
	api.resizeStretch = () => Promise.resolve();
	api.swapStretches = () => Promise.resolve();
});

describe('resize', () => {
	it('previews the first block start going earlier as dragStart', () => {
		const { drag, placed } = setup([first, second]);
		expect(drag.dragStart).toBeUndefined();
		drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
		expect(drag.active).toBe(true);
		drag.moveResize(pointer(-100)); // about 12 minutes earlier
		expect(drag.dragStart).toBeLessThan(first.start);
		expect(drag.label?.text).toBe('08:50');
		drag.cancel();
		expect(drag.active).toBe(false);
		expect(drag.dragStart).toBeUndefined();
	});

	it('keeps the preview until the backend settles', async () => {
		let resolve!: () => void;
		api.resizeStretch = () => new Promise<void>((r) => (resolve = r));
		const { drag, placed, say } = setup([first, second]);
		drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
		drag.moveResize(pointer(-100));
		drag.endResize(pointer(-100, 'pointerup'));
		expect(api.resizeCalls).toBe(1);
		expect(drag.active).toBe(true);
		resolve();
		await vi.waitFor(() => expect(drag.active).toBe(false));
		expect(say).not.toHaveBeenCalled();
	});

	it('clears after a rejection and reports it', async () => {
		const err = new Error('refused');
		api.resizeStretch = () => Promise.reject(err);
		const { drag, placed, say } = setup([first, second]);
		drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
		drag.moveResize(pointer(-100));
		drag.endResize(pointer(-100, 'pointerup'));
		await vi.waitFor(() => expect(drag.active).toBe(false));
		expect(say).toHaveBeenCalledWith(err);
	});
});

describe('move', () => {
	it('is a click below the threshold: no preview, nothing sent', () => {
		const { drag, placed } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		expect(drag.active).toBe(true);
		drag.moveMove(pointer(603));
		expect(drag.moving).toBe(false);
		expect(drag.dragStart).toBeUndefined();
		drag.endMove(pointer(603, 'pointerup'));
		expect(drag.active).toBe(false);
		expect(drag.swallowClick).toBe(false);
		expect(api.calls).toBe(0);
	});

	it('keeps the preview until the backend settles', async () => {
		let resolve!: () => void;
		api.moveStretch = () => new Promise<void>((r) => (resolve = r));
		const { drag, placed, say } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660)); // 7 minutes later
		expect(drag.moving).toBe(true);
		expect(drag.isMoving(placed()[1])).toBe(true);
		drag.endMove(pointer(660, 'pointerup'));
		expect(api.calls).toBe(1);
		expect(drag.active).toBe(true);
		expect(drag.swallowClick).toBe(true);
		resolve();
		await vi.waitFor(() => expect(drag.active).toBe(false));
		expect(say).not.toHaveBeenCalled();
	});

	it('clears after a rejection and reports it', async () => {
		const err = new Error('refused');
		api.moveStretch = () => Promise.reject(err);
		const { drag, placed, say } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660));
		drag.endMove(pointer(660, 'pointerup'));
		await vi.waitFor(() => expect(drag.active).toBe(false));
		expect(say).toHaveBeenCalledWith(err);
	});

	it('released over another block swaps the two, not moves one', async () => {
		const { drag, placed, say } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(100)); // over the first block, which spans 0 to 500 px
		expect(drag.isTarget(placed()[0])).toBe(true);
		drag.endMove(pointer(100, 'pointerup'));
		expect(api.swapCalls).toBe(1);
		expect(api.calls).toBe(0);
		await vi.waitFor(() => expect(drag.active).toBe(false));
		expect(say).not.toHaveBeenCalled();
	});
});

describe('move released outside the strip', () => {
	it('a window pointerup ends the drag and sends the move once', async () => {
		vi.stubGlobal('window', new EventTarget());
		const { drag, placed } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660)); // 7 minutes later, pointer then leaves the strip
		window.dispatchEvent(new Event('pointerup'));
		expect(api.calls).toBe(1);
		await vi.waitFor(() => expect(drag.active).toBe(false));
		vi.unstubAllGlobals();
		// A later pointer move with the button up does not drag the block again.
		drag.moveMove({ ...pointer(900), buttons: 0 } as unknown as PointerEvent);
		expect(drag.moving).toBe(false);
		expect(api.calls).toBe(1);
	});

	it('a move with no button down ends the drag instead of following the pointer on re-entry', async () => {
		const { drag, placed } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660));
		expect(drag.moving).toBe(true);
		drag.moveMove({ ...pointer(700), buttons: 0 } as unknown as PointerEvent);
		expect(api.calls).toBe(1);
		await vi.waitFor(() => expect(drag.active).toBe(false));
	});
});

describe('Escape', () => {
	const escape = { key: 'Escape' } as KeyboardEvent;

	it('cancels an active drag', () => {
		const { drag, placed } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660));
		drag.onKey(escape);
		expect(drag.active).toBe(false);
		expect(drag.swallowClick).toBe(true);
	});

	it('ignores other keys and a drag already sent to the backend', async () => {
		let resolve!: () => void;
		api.moveStretch = () => new Promise<void>((r) => (resolve = r));
		const { drag, placed } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660));
		drag.onKey({ key: 'a' } as KeyboardEvent);
		expect(drag.active).toBe(true);
		drag.endMove(pointer(660, 'pointerup'));
		drag.onKey(escape);
		expect(drag.active).toBe(true);
		resolve();
		await vi.waitFor(() => expect(drag.active).toBe(false));
	});
});

describe('holding at the start of the day', () => {
	it('moves the dragged start earlier while held, and keeps it after leaving the zone', () => {
		vi.useFakeTimers();
		try {
			// The block starts mid-morning so the day has room to grow before midnight.
			const a = block('a', at(9), at(10));
			const { drag, placed } = setup([a]);
			drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
			drag.moveResize(pointer(2));
			const t0 = drag.dragStart!;
			vi.advanceTimersByTime(EXPAND_DELAY_MS - 100);
			expect(drag.dragStart).toBe(t0);
			// 80 steps of 9 s = 12 minutes.
			vi.advanceTimersByTime(100 + 79 * EXPAND_TICK_MS);
			const held = drag.dragStart!;
			expect(held).toBeLessThan(t0);
			// Leaving the zone does not give the time back.
			drag.moveResize(pointer(30));
			vi.advanceTimersByTime(5000);
			expect(drag.dragStart!).toBeLessThan(a.start);
			drag.cancel();
		} finally {
			vi.useRealTimers();
		}
	});

	it("resize, release, resize: the second drag starts without the first one's expansion or timer", () => {
		vi.useFakeTimers();
		try {
			const a = block('a', at(9), at(10));
			const { drag, placed } = setup([a]);
			drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
			drag.moveResize(pointer(2));
			vi.advanceTimersByTime(EXPAND_DELAY_MS + 80 * EXPAND_TICK_MS);
			expect(drag.dragStart!).toBeLessThan(a.start);
			drag.endResize(pointer(2, 'pointerup'));
			expect(vi.getTimerCount()).toBe(0);
			drag.cancel();
			drag.startResize(pointer(100, 'pointerdown'), placed()[0], 'start');
			// Out of the zone: nothing is taken off.
			drag.moveResize(pointer(100));
			expect(drag.dragStart).toBe(a.start);
			vi.advanceTimersByTime(5000);
			expect(drag.dragStart).toBe(a.start);
			drag.cancel();
		} finally {
			vi.useRealTimers();
		}
	});
});
