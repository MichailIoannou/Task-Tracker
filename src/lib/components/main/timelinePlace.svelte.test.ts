import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BREAK_TYPE, ID_TYPE } from '$lib/dnd';
import { layoutTimeline } from '$lib/timeline';
import type { Task } from '$lib/types';
import type { StripView } from './timelineEdgeExpand.svelte';
import { createTimelinePlace } from './timelinePlace.svelte';
import { at, block, NOW, WIDTH } from './timelineTestKit';

const api = vi.hoisted(() => ({
	placed: [] as [string, number][],
	breaks: [] as number[],
	placeTaskAt: (() => Promise.resolve()) as () => Promise<void>
}));
vi.mock('$lib/api', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/api')>()),
	placeTaskAt: (taskId: string, at: number) => {
		api.placed.push([taskId, at]);
		return api.placeTaskAt();
	},
	addBreakAt: (at: number) => {
		api.breaks.push(at);
		return Promise.resolve();
	}
}));
const dnd = vi.hoisted(() => ({ id: null as string | null }));
vi.mock('$lib/dnd', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/dnd')>()),
	draggedTaskId: () => dnd.id
}));

const xOf = (ms: number) => ((ms - at(9)) / 60_000) * (WIDTH / 180);

const blocks = [block('a', at(9), at(10)), block('b', at(10), at(10, 30))];
// Half an hour planned, nothing tracked: half an hour is left to place.
const card = { id: 'c', duration: 0.5, trackedSecs: 0 } as Task;

const over = (clientX: number, types: string[] = [ID_TYPE]) => {
	const e = {
		clientX,
		dataTransfer: { types, dropEffect: 'none' },
		relatedTarget: null,
		currentTarget: { contains: () => false },
		preventDefault: vi.fn(),
		stopPropagation: vi.fn()
	};
	return e as typeof e & DragEvent;
};

// The card's `dragend` is listened for on the document (a cancelled drag).
const listeners = new Map<string, () => void>();

function setup({ focus = false, strip = true } = {}, more: Partial<StripView> = {}) {
	const say = vi.fn();
	const place = createTimelinePlace({
		blocks: () => blocks,
		layout: () => layoutTimeline(blocks, WIDTH, NOW, 1, true, place.range),
		now: () => NOW,
		focus: () => focus,
		strip: () =>
			strip ? ({ getBoundingClientRect: () => ({ left: 40 }) } as HTMLElement) : undefined,
		stripLeft: () => 40,
		scrollLeft: () => 0,
		tasks: () => [card],
		say,
		...more
	});
	// The strip's left edge is at viewport x 40.
	const x = (ms: number) => 40 + xOf(ms);
	return { place, say, x };
}

beforeEach(() => {
	api.placed = [];
	api.breaks = [];
	api.placeTaskAt = () => Promise.resolve();
	dnd.id = 'c';
	listeners.clear();
	vi.stubGlobal('document', {
		addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
		removeEventListener: (type: string) => listeners.delete(type)
	});
	vi.stubGlobal('Node', class {});
});
afterEach(() => vi.unstubAllGlobals());

describe('timeAtX', () => {
	it("is the time under the pointer on the strip, to the clock's whole minute", () => {
		const { place } = setup();
		expect(place.timeAtX(40)).toBe(at(9));
		expect(place.timeAtX(40 + 100)).toBe(at(9, 12));
		expect(place.timeAtX(40 + 60)).toBe(at(9, 7)); // 7.2 minutes
	});

	it('is null without a strip', () => {
		expect(setup({ strip: false }).place.timeAtX(100)).toBeNull();
	});
});

describe('a task card held at an edge of the viewport', () => {
	afterEach(() => vi.useRealTimers());

	it('shows more of the day, past now (planned time), and the strip goes back once it leaves', () => {
		vi.useFakeTimers();
		const { place } = setup({}, { viewLeft: () => 40, viewWidth: () => WIDTH, scrollTo: () => {} });
		place.over(over(40 + WIDTH - 5));
		expect(place.active).toBe(true);
		vi.advanceTimersByTime(560);
		expect(place.range.end).toBe(at(12, 15));
		place.leave(over(0));
		expect(place.active).toBe(false);
		expect(place.range).toEqual({});
	});
});

describe('a task card over the strip', () => {
	it('previews the block it would add, labelled at its middle', () => {
		const { place, x } = setup();
		expect(place.preview).toBeNull();
		expect(place.label).toBeNull();
		const e = over(x(at(11)));
		place.over(e);
		expect(e.preventDefault).toHaveBeenCalled();
		expect(e.dataTransfer.dropEffect).toBe('copy');
		expect(place.preview?.text).toBe('11:00–11:30');
		expect(place.preview?.left).toBeCloseTo(xOf(at(11)));
		expect(place.preview?.width).toBeCloseTo(xOf(at(11, 30)) - xOf(at(11)));
		expect(place.label?.text).toBe('11:00–11:30');
		expect(place.label?.left).toBeCloseTo(xOf(at(11, 15)));
	});

	it('is ignored in focus mode, for a drag that is no task card, and without a dragged id', () => {
		const focused = setup({ focus: true });
		const e = over(focused.x(at(11)));
		focused.place.over(e);
		expect(e.preventDefault).not.toHaveBeenCalled();
		expect(focused.place.preview).toBeNull();

		const { place, x } = setup();
		const text = over(x(at(11)), ['text/plain']);
		place.over(text);
		expect(text.preventDefault).not.toHaveBeenCalled();
		dnd.id = null;
		const noId = over(x(at(11)));
		place.over(noId);
		expect(noId.preventDefault).not.toHaveBeenCalled();
		expect(place.preview).toBeNull();
	});

	it('shows nothing where the rule refuses, but still takes the drop', () => {
		const { place, x } = setup();
		const e = over(x(at(9, 30))); // on block a
		place.over(e);
		expect(e.preventDefault).toHaveBeenCalled();
		expect(place.preview).toBeNull();
		expect(place.label).toBeNull();
	});

	it('leaving the strip ends the preview; moving onto a child of it does not', () => {
		const { place, x } = setup();
		place.over(over(x(at(11))));
		const child = new Node();
		place.leave({
			relatedTarget: child,
			currentTarget: { contains: (n: unknown) => n === child }
		} as unknown as DragEvent);
		expect(place.preview).not.toBeNull();
		place.leave(over(0));
		expect(place.preview).toBeNull();
	});

	it("a cancelled drag (the card's dragend) ends the preview, and the listener goes", () => {
		const { place, x } = setup();
		place.over(over(x(at(11))));
		place.over(over(x(at(11, 5))));
		expect(listeners.size).toBe(1);
		listeners.get('dragend')!();
		expect(place.preview).toBeNull();
		expect(listeners.size).toBe(0);
	});
});

describe('dropping the card', () => {
	it('sends the placement at the previewed time and ends the preview', () => {
		const { place, say, x } = setup();
		place.over(over(x(at(11))));
		const e = over(x(at(11)));
		place.drop(e);
		expect(e.preventDefault).toHaveBeenCalled();
		expect(e.stopPropagation).toHaveBeenCalled();
		expect(api.placed).toEqual([['c', at(11)]]);
		expect(place.preview).toBeNull();
		expect(say).not.toHaveBeenCalled();
	});

	it("says the rule's refusal and sends nothing", () => {
		const { place, say, x } = setup();
		place.over(over(x(at(9, 30))));
		place.drop(over(x(at(9, 30))));
		expect(api.placed).toEqual([]);
		expect(say).toHaveBeenCalledTimes(1);
		expect(say.mock.calls[0][0]).toEqual(expect.any(String));
		expect(say.mock.calls[0][0]).not.toBe('That time cannot take the task');
	});

	it('of a card that is not among the tasks is refused in general words', () => {
		const { place, say, x } = setup();
		dnd.id = 'unknown';
		place.over(over(x(at(11))));
		place.drop(over(x(at(11))));
		expect(api.placed).toEqual([]);
		expect(say).toHaveBeenCalledWith('That time cannot take the task');
	});

	it('without a card over the strip does nothing', () => {
		const { place, say } = setup();
		const e = over(500);
		place.drop(e);
		expect(e.preventDefault).not.toHaveBeenCalled();
		expect(say).not.toHaveBeenCalled();
	});

	it('reports a failed backend call', async () => {
		api.placeTaskAt = () => Promise.reject(new Error('no'));
		const { place, say, x } = setup();
		place.over(over(x(at(11))));
		place.drop(over(x(at(11))));
		await Promise.resolve();
		await Promise.resolve();
		expect(say).toHaveBeenCalledWith(new Error('no'));
	});
});

describe('the break box over the strip', () => {
	it('previews a quarter hour, less where a block or now comes first', () => {
		const { place, x } = setup();
		dnd.id = null;
		const e = over(x(at(11)), [BREAK_TYPE]);
		place.over(e);
		expect(e.preventDefault).toHaveBeenCalled();
		expect(place.label?.text).toBe('11:00–11:15');
		expect(place.preview?.width).toBeCloseTo(xOf(at(11, 15)) - xOf(at(11)), 3);
		// Stopped by now (12:00), and by the next block (a, from 09:00).
		place.over(over(x(at(11, 50)), [BREAK_TYPE]));
		expect(place.label?.text).toBe('11:50–12:00');
		place.over(over(x(at(8, 50)), [BREAK_TYPE]));
		expect(place.label?.text).toBe('08:50–09:00');
	});

	it('dropped, adds the break at the previewed time', () => {
		const { place, say, x } = setup();
		place.over(over(x(at(11)), [BREAK_TYPE]));
		const e = over(x(at(11)), [BREAK_TYPE]);
		place.drop(e);
		expect(e.preventDefault).toHaveBeenCalled();
		expect(api.breaks).toEqual([at(11)]);
		expect(api.placed).toEqual([]);
		expect(place.preview).toBeNull();
		expect(say).not.toHaveBeenCalled();
	});

	it('dropped on taken time, says the refusal and adds nothing', () => {
		const { place, say, x } = setup();
		place.over(over(x(at(9, 30)), [BREAK_TYPE]));
		expect(place.preview).toBeNull();
		place.drop(over(x(at(9, 30)), [BREAK_TYPE]));
		expect(api.breaks).toEqual([]);
		expect(say).toHaveBeenCalledWith('That time is taken');
	});
});

describe('addBreakHere', () => {
	it('adds a break on free time', () => {
		const { place, say } = setup();
		place.addBreakHere(at(11));
		expect(api.breaks).toEqual([at(11)]);
		expect(say).not.toHaveBeenCalled();
	});

	it('says the refusal on taken time and sends nothing', () => {
		const { place, say } = setup();
		place.addBreakHere(at(9, 30));
		expect(api.breaks).toEqual([]);
		expect(say).toHaveBeenCalledWith('That time is taken');
	});
});
