import { BREAK_TAG, TAG_COLOR_CLASS } from '$lib/constants';
import type { Tag, Task, Timer } from '$lib/types';
import { dayEndOf, dayStartOf, MINUTE, TOUCH_GAP_MS } from './timelineRules';

/** One stretch of tracked time on a day's timeline; `start` / `end` are epoch milliseconds. */
export interface TimelineBlock {
	taskId: string;
	title: string;
	start: number;
	end: number;
	isBreak: boolean;
	/** The stretch being tracked right now (its end is `now`). */
	running: boolean;
	/** Where the saved part of the block ends: `end`, except for a running block merged with a saved stretch. */
	solidEnd: number;
	colorClass: string;
	/** Other tracked time (focus mode): several touching blocks of other tasks, drawn muted, with no task. */
	other?: boolean;
}

export interface PlacedBlock extends TimelineBlock {
	/** Pixels from the left edge of the strip */
	left: number;
	width: number;
}

interface TimelineTick {
	left: number;
	/** HH:MM, or null when the tick has no room for a label */
	label: string | null;
	/** On the hour (half-hour ticks are minor) */
	major: boolean;
}

interface TimelineLayout {
	/** The strip's start: the first block's start floored to the quarter hour; null when empty */
	origin: number | null;
	/** The scale in use: `fitPxPerMin * zoom` */
	pxPerMin: number;
	/** The scale at which the day (at least `MIN_SPAN_MINUTES`) exactly fills the width: the lowest zoom */
	fitPxPerMin: number;
	/** The zoom in use (the requested one clamped to 1..maxZoom) */
	zoom: number;
	maxZoom: number;
	/** Width of the whole strip: the viewport's at fit, wider when zoomed in (the viewport then scrolls) */
	contentWidth: number;
	blocks: PlacedBlock[];
	ticks: TimelineTick[];
	/** Position of the "now" marker, null when empty */
	nowLeft: number | null;
}

/** The fit scale never shows less than this much time (so early in the day the blocks stay readable). */
export const MIN_SPAN_MINUTES = 150;
/** The most the strip can be zoomed in. */
export const MAX_PX_PER_MIN = 20;
/** Tick spacings in minutes, finest first; the first with room for a label wins. */
const TICK_STEPS = [5, 15, 30, 60, 120, 180, 360, 720, 1440];
export const QUARTER = 15 * MINUTE;
/** The spacing of the candidate ticks (the finest one); the drawn ticks are a subset of them. */
const TICK_GRID = 5 * MINUTE;
/** A label needs about this much room. */
const LABEL_PX = 48;
const MIN_BLOCK_PX = 3;

export const NEUTRAL_COLOR = 'bg-primary text-primary-foreground';
export const OTHER_COLOR = 'bg-muted-foreground/30';
export const BREAK_COLOR = 'bg-muted text-muted-foreground ring-1 ring-inset ring-border';

function blockColor(task: Task, tags: Tag[], isBreak: boolean): string {
	if (isBreak) return BREAK_COLOR;
	const first = tags.find((t) => t.id === task.tagIds[0]);
	return (first && TAG_COLOR_CLASS[first.color]) || NEUTRAL_COLOR;
}

/**
 * When the stretch being tracked on `task` began: it started `elapsedSecs - trackedSecs` before the timer
 * reading was taken (`readAt`, the moment the reading arrived). Only the end of the open stretch follows
 * "now", so the start stays put between readings.
 */
function openStart(task: Task, timer: Timer, readAt: number): number {
	return readAt - Math.max(0, timer.elapsedSecs - task.trackedSecs) * 1000;
}

/**
 * Remembers when the timer last reported a new reading (a new task or elapsed time), so the open
 * stretch's start is anchored to that moment rather than to whatever "now" a render happens to use.
 * Call it with each render's timer and `now`; it returns the reading's time.
 */
export function readingClock(): (timer: Timer | null, now: number) => number {
	let seen: { taskId: string; elapsedSecs: number; at: number } | null = null;
	return (timer, now) => {
		if (!timer) {
			seen = null;
			return now;
		}
		if (seen?.taskId !== timer.taskId || seen.elapsedSecs !== timer.elapsedSecs) {
			seen = { taskId: timer.taskId, elapsedSecs: timer.elapsedSecs, at: now };
		}
		return seen.at;
	};
}

/** One stretch of a task in epoch milliseconds; `running` for the open one (its end is `now`). */
interface Span {
	start: number;
	end: number;
	running: boolean;
	solidEnd: number;
}

/**
 * Every stretch of `task`, oldest first: the saved ones plus, when it is being timed, the open one
 * derived from the timer (within a second of the last saved stretch it continues that stretch).
 */
export function taskSpans(task: Task, timer: Timer | null, now: number, readAt = now): Span[] {
	const spans: Span[] = task.stretches.map((s) => ({
		start: Date.parse(s.start),
		end: Date.parse(s.end),
		running: false,
		solidEnd: Date.parse(s.end)
	}));
	if (timer?.taskId === task.id) {
		const start = openStart(task, timer, readAt);
		const last = spans.at(-1);
		// As `blocks()` in timeline.rs: the open stretch continues the last saved one when it starts
		// inside it or within a second after it.
		if (last && start >= last.start && start <= last.end + TOUCH_GAP_MS) {
			last.end = now;
			last.running = true;
		} else {
			spans.push({ start, end: now, running: true, solidEnd: now });
		}
	}
	return spans;
}

/**
 * The blocks to draw for the local day of `day` (default: `now`'s): every saved stretch of the given tasks clipped to the day,
 * plus the running one, derived from the timer (it started `elapsedSecs - trackedSecs` before `readAt`, the
 * time of the timer reading; its end is `now`; within a second of the task's last saved stretch it continues
 * that stretch). Sorted by start. For another day the running block is a plain one.
 */
export function buildBlocks(
	tasks: Task[],
	tags: Tag[],
	timer: Timer | null,
	now: number,
	readAt = now,
	day = now
): TimelineBlock[] {
	const isToday = new Date(now).toDateString() === new Date(day).toDateString();
	const dayStart = dayStartOf(day);
	const dayEnd = dayEndOf(day);
	const out: TimelineBlock[] = [];

	for (const task of tasks) {
		const isTimed = timer?.taskId === task.id;
		const isBreak =
			(isTimed && timer.isBreak) ||
			tags.some((t) => t.name === BREAK_TAG && task.tagIds.includes(t.id));
		const color = blockColor(task, tags, isBreak);
		const spans = taskSpans(task, timer, now, readAt);
		for (const s of spans) {
			if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) continue;
			const start = Math.max(s.start, dayStart);
			const end = Math.min(s.end, dayEnd);
			if (end <= start) continue;
			out.push({
				taskId: task.id,
				title: task.title,
				start,
				end,
				isBreak,
				// The running block only exists on today.
				running: s.running && isToday,
				solidEnd: Math.min(s.solidEnd, dayEnd),
				colorClass: color
			});
		}
	}
	return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

function hhmm(ms: number): string {
	const d = new Date(ms);
	return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** `Title · HH:MM–HH:MM · 1h 15m` */
export function blockLabel(b: TimelineBlock): string {
	return `${b.title} · ${hhmm(b.start)}–${hhmm(b.end)} · ${durationLabel(b.end - b.start)}`;
}

function durationLabel(ms: number): string {
	const secs = Math.round(ms / 1000);
	if (secs < 60) return `${secs}s`;
	const mins = Math.round(secs / 60);
	const h = Math.floor(mins / 60);
	if (h === 0) return `${mins}m`;
	return mins % 60 === 0 ? `${h}h` : `${h}h ${mins % 60}m`;
}

/**
 * The blocks of the focus mode: those of `focusTaskId` as they are, the rest as muted `other` blocks
 * with no task, touching ones (within a second) merged into one. `blocks` are sorted by start.
 */
export function mergeOthers(blocks: TimelineBlock[], focusTaskId: string): TimelineBlock[] {
	const out: TimelineBlock[] = [];
	for (const b of blocks) {
		if (b.taskId === focusTaskId) {
			out.push(b);
			continue;
		}
		const last = out.at(-1);
		if (last?.other && b.start <= last.end + TOUCH_GAP_MS) {
			last.end = Math.max(last.end, b.end);
			last.solidEnd = last.end;
			continue;
		}
		out.push({
			taskId: '',
			title: 'Other tracked time',
			start: b.start,
			end: b.end,
			isBreak: false,
			running: false,
			solidEnd: b.end,
			colorClass: OTHER_COLOR,
			other: true
		});
	}
	return out;
}

/** `Other tracked time HH:MM–HH:MM` */
export function otherLabel(b: TimelineBlock): string {
	return `Other tracked time ${hhmm(b.start)}–${hhmm(b.end)}`;
}

/**
 * Places the blocks in a strip with a `width` px viewport. The strip starts at the first block's start
 * (floored to the quarter hour) and runs to `now` (or the last block's end if later). At `zoom` 1 (fit)
 * the span, but at least `MIN_SPAN_MINUTES`, exactly fills the width: early in the day the right part is
 * still-empty future time. Zooming in multiplies the scale (up to `MAX_PX_PER_MIN`, never below fit) and the
 * content gets wider than the viewport. Ticks run to the end of the content. With `showNow` false (a day
 * that is not today) the strip ends at the last block and has no now marker. While the first block's
 * start is dragged earlier, `startAt` (its previewed start) pulls the origin back to it (floored to the quarter
 * hour, not before the day's midnight): the strip grows to the left with the drag.
 */
export function layoutTimeline(
	blocks: TimelineBlock[],
	width: number,
	now: number,
	zoom = 1,
	showNow = true,
	startAt?: number
): TimelineLayout {
	const w = Math.max(width, 0);
	if (blocks.length === 0 || w <= 0) {
		return {
			origin: null,
			pxPerMin: w / MIN_SPAN_MINUTES,
			fitPxPerMin: w / MIN_SPAN_MINUTES,
			zoom: 1,
			maxZoom: 1,
			contentWidth: w,
			blocks: [],
			ticks: [],
			nowLeft: null
		};
	}
	const firstQ = Math.floor(blocks[0].start / QUARTER) * QUARTER;
	const d0 = new Date(blocks[0].start);
	const midnight = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
	const earlier =
		startAt === undefined ? firstQ : Math.max(Math.floor(startAt / QUARTER) * QUARTER, midnight);
	const origin = Math.min(firstQ, earlier);
	const endMs = Math.max(showNow ? now : 0, ...blocks.map((b) => b.end));
	const spanMin = Math.max((endMs - origin) / MINUTE, 1);
	const fitPxPerMin = w / Math.max(spanMin, MIN_SPAN_MINUTES);
	const maxZoom = Math.max(1, MAX_PX_PER_MIN / fitPxPerMin);
	const z = Math.min(Math.max(Number.isFinite(zoom) ? zoom : 1, 1), maxZoom);
	const pxPerMin = fitPxPerMin * z;
	const contentWidth = Math.max(w, spanMin * pxPerMin);
	const px = (ms: number) => ((ms - origin) / MINUTE) * pxPerMin;

	// A block's right edge is always exactly where it ends (the running one sits on the now line): a tiny
	// block grows leftwards to its minimum width instead of past its end.
	const placed = blocks.map((b) => {
		const left = Math.min(px(b.start), px(b.end) - MIN_BLOCK_PX);
		return { ...b, left, width: px(b.end) - left };
	});

	// The finest spacing with room for a label; whole hours every 2nd / 3rd / ... hour when crowded.
	const stepMin = TICK_STEPS.find((m) => m * pxPerMin >= LABEL_PX) ?? 1440;
	const lastMs = origin + (contentWidth / pxPerMin) * MINUTE;
	const ticks: TimelineTick[] = [];
	const first = Math.ceil(origin / TICK_GRID) * TICK_GRID;
	for (let t = first; t <= lastMs; t += TICK_GRID) {
		const d = new Date(t);
		const m = d.getMinutes();
		const onStep =
			stepMin < 60
				? (d.getHours() * 60 + m) % stepMin === 0
				: m === 0 && d.getHours() % (stepMin / 60) === 0;
		if (!onStep) continue;
		const left = px(t);
		ticks.push({
			left,
			label: left + LABEL_PX <= contentWidth + 12 ? hhmm(t) : null,
			major: m === 0
		});
	}
	return {
		origin,
		pxPerMin,
		fitPxPerMin,
		zoom: z,
		maxZoom,
		contentWidth,
		blocks: placed,
		ticks,
		nowLeft: showNow ? px(now) : null
	};
}

/** Local `HH:MM` of a time. */
export function clock(ms: number): string {
	return hhmm(ms);
}

/** The strip position (px) of a time (the layout's scale and origin). */
export function pxOf(layout: Pick<TimelineLayout, 'origin' | 'pxPerMin'>, ms: number): number {
	return ((ms - (layout.origin ?? 0)) / MINUTE) * layout.pxPerMin;
}

/** The position of an interval on the strip (the layout's scale and origin). */
export function boxOf(
	layout: Pick<TimelineLayout, 'origin' | 'pxPerMin'>,
	start: number,
	end: number
): { left: number; width: number } {
	const left = pxOf(layout, start);
	return { left, width: Math.max(pxOf(layout, end) - left, MIN_BLOCK_PX) };
}

/** How wide the resize handles on each side of a block are, by the block's width. */
export function handleWidth(blockWidth: number): number {
	if (blockWidth >= 14) return 6;
	if (blockWidth >= 8) return 3;
	return 0;
}

/** The index of the block (other than `except`) under strip position `x` that can take a swap. */
export function swapTarget(blocks: PlacedBlock[], x: number, except: number): number | null {
	const i = blocks.findIndex((b, k) => k !== except && x >= b.left && x < b.left + b.width);
	return i >= 0 && !blocks[i].running ? i : null;
}
