import { beforeEach, describe, expect, it, vi } from 'vitest';
import { layoutTimeline, type TimelineBlock } from '$lib/timeline';
import { createTimelineDrag } from './timelineDrag.svelte';
import { EXPAND_TICK_MS } from './timelineEdgeHold';
import { at, block, NOW, WIDTH } from './timelineTestKit';

// A plain function, not a spy: a spy tracks the promise it returned, and a rejected one then counts as unhandled.
const api = vi.hoisted(() => ({
	moveStretch: (() => Promise.resolve()) as () => Promise<void>,
	resizeStretch: (() => Promise.resolve()) as () => Promise<void>,
	calls: 0,
	resizeCalls: 0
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
	}
}));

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
		layout: () => layoutTimeline(blocks, WIDTH, NOW, 1, true, drag.range),
		now: () => NOW,
		focus: () => false,
		strip: () => undefined,
		stripLeft: () => 0,
		viewWidth: () => WIDTH,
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
	api.moveStretch = () => Promise.resolve();
	api.resizeStretch = () => Promise.resolve();
});

describe('resize', () => {
	it('follows the pointer to the minute, and stays inside the strip', () => {
		const { drag, placed } = setup([first, second]);
		expect(drag.label).toBeNull();
		drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
		expect(drag.active).toBe(true);
		drag.moveResize(pointer(100)); // 12 minutes later
		expect(drag.label?.text).toBe('09:12');
		expect(placed()[0].left).toBeCloseTo(100);
		drag.moveResize(pointer(60)); // 7.2 minutes: the nearest minute
		expect(drag.label?.text).toBe('09:07');
		// Left of the strip there is nothing to drag to: the strip starts at 09:00.
		drag.moveResize(pointer(-100));
		expect(drag.label?.text).toBe('09:00');
		expect(drag.range).toEqual({});
		drag.cancel();
		expect(drag.active).toBe(false);
		expect(drag.label).toBeNull();
	});

	it("a start edge dragged into the planned part before it cuts that block's planned end there", () => {
		const p = { ...block('p', at(9), at(9, 30)), planEnd: at(10) };
		const { drag, placed } = setup([p, block('b', at(10), at(10, 30))]);
		expect(placed()[0].planWidth).toBeCloseTo(250);
		drag.startResize(pointer(500, 'pointerdown'), placed()[1], 'start');
		drag.moveResize(pointer(375)); // 09:45
		expect(drag.label?.text).toBe('09:45');
		// As `clip_end` saves it: p keeps 09:00–09:30, planned only to 09:45.
		expect(placed()[0].planWidth).toBeCloseTo(125);
		drag.cancel();
		expect(placed()[0].planWidth).toBeCloseTo(250);
	});

	it('a press and release without moving changes nothing, even off the minute', () => {
		const off = block('a', at(9) + 20_000, at(10));
		const { drag, placed } = setup([off]);
		drag.startResize(pointer(3, 'pointerdown'), placed()[0], 'start');
		drag.endResize(pointer(3, 'pointerup'));
		expect(api.resizeCalls).toBe(0);
		expect(drag.active).toBe(false);
	});

	it('keeps hold of the running block when its derived start shifts a little', () => {
		const run = { ...block('r', at(10), NOW), running: true };
		const blocks = [run];
		const { drag, placed } = setup(blocks);
		drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
		drag.moveResize(pointer(100)); // 10 px a minute: the 2.5 hours the strip always shows
		expect(drag.label?.text).toBe('10:10');
		blocks[0] = { ...run, start: run.start + 7 };
		drag.moveResize(pointer(200));
		expect(drag.label?.text).toBe('10:20');
		drag.endResize(pointer(200, 'pointerup'));
		expect(api.resizeCalls).toBe(1);
	});

	it('keeps the preview until the backend settles', async () => {
		let resolve!: () => void;
		api.resizeStretch = () => new Promise<void>((r) => (resolve = r));
		const { drag, placed, say } = setup([first, second]);
		drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
		drag.moveResize(pointer(100));
		drag.endResize(pointer(100, 'pointerup'));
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
		drag.moveResize(pointer(100));
		drag.endResize(pointer(100, 'pointerup'));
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
		expect(drag.label).toBeNull();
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

	it('drags a break block as a task block: a move, and a move over another block', async () => {
		const brk = { ...second, taskId: 'brk', isBreak: true };
		const { drag, placed } = setup([first, brk]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(660));
		expect(drag.isMoving(placed()[1])).toBe(true);
		drag.endMove(pointer(660, 'pointerup'));
		expect(api.calls).toBe(1);
		await vi.waitFor(() => expect(drag.active).toBe(false));
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(100));
		drag.endMove(pointer(100, 'pointerup'));
		expect(api.calls).toBe(2);
		await vi.waitFor(() => expect(drag.active).toBe(false));
	});

	it('released inside another block moves into it, the other drawn whole under it (a split)', async () => {
		const { drag, placed, say } = setup([first, second]);
		drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
		drag.moveMove(pointer(300)); // its start at 09:24, inside the first block (0 to 500 px)
		expect(drag.label?.text).toBe('09:24–09:54');
		expect(drag.isTarget(placed()[0])).toBe(true);
		expect(placed()[0].left).toBe(0);
		expect(placed()[0].width).toBeCloseTo(500);
		drag.endMove(pointer(300, 'pointerup'));
		expect(api.calls).toBe(1);
		await vi.waitFor(() => expect(drag.active).toBe(false));
		expect(say).not.toHaveBeenCalled();
	});

	it('dragged past the far end of another block, it lands beyond it and does not snap back', () => {
		const { drag, placed } = setup([first, second]);
		drag.startMove(pointer(100, 'pointerdown'), placed()[0]);
		drag.moveMove(pointer(100 + (1500 / 180) * 75)); // its start at 10:15, past the second's start
		expect(drag.label?.text).toBe('10:15–11:15');
		// The second block is trimmed to where the moved one begins.
		expect(placed()[1].width).toBeCloseTo((1500 / 180) * 15);
		drag.moveMove(pointer(100 + (1500 / 180) * 100)); // past the second's end too
		expect(drag.label?.text).toBe('10:40–11:40');
		expect(drag.isTarget(placed()[1])).toBe(false);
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

describe('holding at an edge of the strip', () => {
	const label = (drag: ReturnType<typeof setup>['drag']) => drag.label?.text;

	it('shows a quarter hour more of the day per tick while held at the start', () => {
		vi.useFakeTimers();
		try {
			// The block starts mid-morning so the day has room to grow before midnight.
			const a = block('a', at(9), at(10));
			const { drag, placed } = setup([a]);
			drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
			drag.moveResize(pointer(2));
			expect(label(drag)).toBe('09:00');
			vi.advanceTimersByTime(EXPAND_TICK_MS - 100);
			expect(drag.range).toEqual({});
			// The strip now starts at 08:45, and the edge under the resting pointer is there too.
			vi.advanceTimersByTime(160);
			expect(drag.range.start).toBe(at(8, 45));
			expect(label(drag)).toBe('08:45');
			vi.advanceTimersByTime(2 * EXPAND_TICK_MS);
			expect(drag.range.start).toBe(at(8, 15));
			expect(label(drag)).toBe('08:15');
			// Out of the zone the strip keeps what it shows, and grows no more.
			drag.moveResize(pointer(300));
			vi.advanceTimersByTime(5000);
			expect(drag.range.start).toBe(at(8, 15));
			drag.cancel();
			expect(drag.range).toEqual({});
		} finally {
			vi.useRealTimers();
		}
	});

	it('stops at the midnight of the day', () => {
		vi.useFakeTimers();
		try {
			const a = block('a', at(0, 20), at(1));
			const { drag, placed } = setup([a]);
			drag.startResize(pointer(40, 'pointerdown'), placed()[0], 'start');
			drag.moveResize(pointer(2));
			vi.advanceTimersByTime(10 * EXPAND_TICK_MS);
			expect(drag.range.start).toBe(at(0));
			expect(label(drag)).toBe('00:00');
			drag.cancel();
		} finally {
			vi.useRealTimers();
		}
	});

	it('a moved block expands the start too, and the move lands where the strip grew', () => {
		vi.useFakeTimers();
		try {
			const a = block('a', at(9), at(10));
			const { drag, placed } = setup([a]);
			drag.startMove(pointer(100, 'pointerdown'), placed()[0]);
			drag.moveMove(pointer(10));
			vi.advanceTimersByTime(2 * EXPAND_TICK_MS + 60);
			expect(drag.range.start).toBe(at(8, 30));
			expect(label(drag)).toBe('08:30–09:30');
			drag.endMove(pointer(10, 'pointerup'));
			expect(api.calls).toBe(1);
			// Only the click swallow's timeout is left: the hold's timer is gone.
			vi.advanceTimersByTime(1);
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it('at the end, tracked time stops at now and a planned part goes on', () => {
		vi.useFakeTimers();
		try {
			const planned = { ...block('p', at(11), at(11)), planEnd: at(11, 30) };
			const { drag, placed } = setup([first, second, planned]);
			drag.startMove(pointer(600, 'pointerdown'), placed()[1]);
			drag.moveMove(pointer(1490));
			vi.advanceTimersByTime(3 * EXPAND_TICK_MS);
			expect(drag.range).toEqual({});
			drag.cancel();
			drag.startMove(pointer(1100, 'pointerdown'), placed()[2]);
			drag.moveMove(pointer(1490));
			vi.advanceTimersByTime(2 * EXPAND_TICK_MS + 60);
			expect(drag.range.end).toBe(at(12, 30));
			drag.cancel();
		} finally {
			vi.useRealTimers();
		}
	});

	it("resize, release, resize: the second drag starts without the first one's expansion or timer", async () => {
		vi.useFakeTimers();
		try {
			const a = block('a', at(9), at(10));
			const { drag, placed } = setup([a]);
			drag.startResize(pointer(0, 'pointerdown'), placed()[0], 'start');
			drag.moveResize(pointer(2));
			vi.advanceTimersByTime(3 * EXPAND_TICK_MS + 60);
			expect(drag.range.start).toBe(at(8, 15));
			drag.endResize(pointer(2, 'pointerup'));
			expect(api.resizeCalls).toBe(1);
			expect(vi.getTimerCount()).toBe(0);
			// The strip keeps what it shows until the backend has answered.
			expect(drag.range.start).toBe(at(8, 15));
			await vi.waitFor(() => expect(drag.active).toBe(false));
			expect(drag.range).toEqual({});
			drag.startResize(pointer(100, 'pointerdown'), placed()[0], 'start');
			// Out of the zone: nothing is added.
			drag.moveResize(pointer(101));
			vi.advanceTimersByTime(5000);
			expect(drag.range).toEqual({});
			expect(label(drag)).toBe('09:00');
			drag.cancel();
		} finally {
			vi.useRealTimers();
		}
	});
});
