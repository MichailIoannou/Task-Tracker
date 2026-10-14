import { isBreakTask } from '$lib/constants';
import { clock } from '$lib/dates';
import { isTagColor, NEUTRAL_TAG_COLOR, tagColorClass } from '$lib/tagColors';
import type { Tag, Task, Timer } from '$lib/types';
import {
	dayEndOf,
	dayStartOf,
	MINUTE,
	floorToQuarter,
	TOUCH_GAP_MS,
	type Edge,
	type ResizeMode
} from './timelineRules';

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
	/** End of the planned range `start..planEnd`, only when it reaches past `end`: `end..planEnd` is planned, not tracked (start == end: fully planned). */
	planEnd?: number;
	/**
	 * The running block only: where the timer reaches its planned time (when after now). Drawn as a planned
	 * part (up to the next block), but not occupied: the rules and the backend (`all_blocks` in blocks.rs)
	 * only see the saved `planEnd`.
	 */
	duePlanEnd?: number;
	/** The stretch began on an earlier day: `start` is this day's midnight. Shown, but edited on the day it began. */
	continued?: boolean;
	colorClass: string;
	/** Every tag's colour key, in tag order (absent for a break or no tags): the block is a left-to-right gradient of them (`blockGradient`). */
	tagColors?: string[];
	/** Other tracked time (focus mode): several touching blocks of other tasks, drawn muted, with no task. */
	other?: boolean;
}

export interface PlacedBlock extends TimelineBlock {
	/** Pixels from the left edge of the strip */
	left: number;
	/** Width of the tracked part `start..end` (0 for a fully planned block) */
	width: number;
	/** Width of the planned part `end..planEnd` (0 without one), drawn right of the tracked part */
	planWidth: number;
	/** The leading part of the planned part that lies before now (drawn filled; the rest is outlined only) */
	planFill: number;
	/** A short break drawn as a small dot instead of a segment (`isBreakDot`): it can be moved, not resized. */
	dot?: boolean;
	/** Joined flat to the previous / next block of the same task across a dot break: no gap, square corners there. */
	joinLeft?: boolean;
	joinRight?: boolean;
	/** The joined run (strip px) a block belongs to: its gradient spans the whole run, so the run reads as one bar. */
	run?: { left: number; width: number };
	/** A piece of a joined run other than its widest: it draws no title (the run shows it once). */
	untitled?: boolean;
}

interface TimelineTick {
	left: number;
	/** HH:MM, or null when the tick has no room for a label */
	label: string | null;
	/** On the hour (half-hour ticks are minor) */
	major: boolean;
}

export interface TimelineLayout {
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

/** More of the day than the blocks span, shown while a drag is held at an edge of the strip (epoch ms). */
export interface TimelineRange {
	start?: number;
	end?: number;
}

/** The fit scale never shows less than this much time (so early in the day the blocks stay readable). */
export const MIN_SPAN_MINUTES = 150;
/** The most the strip can be zoomed in. */
export const MAX_PX_PER_MIN = 20;
/** Tick spacings in minutes, finest first; the first with room for a label wins. */
const TICK_STEPS = [5, 15, 30, 60, 120, 180, 360, 720, 1440];
/** The spacing of the candidate ticks (the finest one); the drawn ticks are a subset of them. */
const TICK_GRID = 5 * MINUTE;
/** A timer reading this close to where the last one's elapsed time puts it continues that reading. */
const READING_SLACK_MS = 1500;
/** A label needs about this much room. */
const LABEL_PX = 48;
const MIN_BLOCK_PX = 3;
/** A break shorter than this, and narrower than `TITLE_MIN_PX`, is drawn as a dot over a continuous task bar. */
export const BREAK_DOT_MAX_MS = 5 * MINUTE;
/** A block shows its title once it has this much room; a break this wide is drawn as its own segment. */
export const TITLE_MIN_PX = 44;

/**
 * The inline gradient of a block's tag colours: fill and outline share it. Two or more colours blend left to right;
 * one blends from a slightly darker version of itself (left) to a slightly lighter one (right), so it sits with its
 * multi-tag neighbours. None for no colours, or for one that is not a tag colour (the block keeps its plain class colour).
 *
 * The black mixed into a one-tag block's left end is `--one-tag-dark`, the white mixed into its right end
 * `--one-tag-light`: black shifts a pale colour most and white a dark one, so every colour gets a visible sweep.
 * Both are set per palette beside its tag colours (`app.css` for Nord and the default, `themes/*.css`), chosen at
 * the default Vibrancy so that each end stays nearer its own tag colour than any other tag's (some are close
 * neighbours); a lower Vibrancy brings all tag colours closer together and shrinks that margin with them.
 */
export function blockGradient(colors?: string[]): string | undefined {
	if (!colors || colors.length === 0) return undefined;
	if (colors.length === 1) {
		if (!isTagColor(colors[0])) return undefined;
		const own = `var(--color-${colors[0]})`;
		return `linear-gradient(to right, color-mix(in oklab, ${own} calc(100% - var(--one-tag-dark)), black), color-mix(in oklab, ${own} calc(100% - var(--one-tag-light)), white))`;
	}
	const stops = colors.map((c) =>
		isTagColor(c) ? `var(--color-${c})` : `var(--color-${NEUTRAL_TAG_COLOR})`
	);
	return `linear-gradient(to right, ${stops.join(', ')})`;
}

export const OTHER_COLOR = 'bg-muted-foreground/30';
export const BREAK_COLOR = 'bg-muted text-muted-foreground ring-1 ring-inset ring-border';

function blockColor(task: Task, tags: Tag[], isBreak: boolean): string {
	if (isBreak) return BREAK_COLOR;
	const first = tags.find((t) => t.id === task.tagIds[0]);
	return tagColorClass(first?.color);
}

function blockTagColors(task: Task, tags: Tag[], isBreak: boolean): string[] {
	if (isBreak) return [];
	return task.tagIds.flatMap((id) => tags.find((t) => t.id === id)?.color ?? []);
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
 * Call it with each render's timer and `now`; it returns the reading's time. A reading that follows the
 * last one on the clock (within `READING_SLACK_MS`) continues it; anything else (the elapsed time was
 * edited, the timer was resumed) is anchored to `now` again.
 */
export function readingClock(): (timer: Timer | null, now: number) => number {
	let seen: { taskId: string; elapsedSecs: number; at: number } | null = null;
	return (timer, now) => {
		if (!timer) {
			seen = null;
			return now;
		}
		if (seen?.taskId !== timer.taskId) {
			seen = { taskId: timer.taskId, elapsedSecs: timer.elapsedSecs, at: now };
		} else if (seen.elapsedSecs !== timer.elapsedSecs) {
			// A tick of the same session arrives a few milliseconds early or late: its time is counted on from
			// the last reading, so the open block's start (and with it the block's identity) stays put.
			const due = seen.at + (timer.elapsedSecs - seen.elapsedSecs) * 1000;
			const at = Math.abs(now - due) <= READING_SLACK_MS ? due : now;
			seen = { taskId: timer.taskId, elapsedSecs: timer.elapsedSecs, at };
		}
		return seen.at;
	};
}

/** One stretch of a task in epoch milliseconds; `running` for the open one (its end is `now`). */
export type Span = Pick<
	TimelineBlock,
	'start' | 'end' | 'running' | 'solidEnd' | 'planEnd' | 'duePlanEnd'
>;

/**
 * Where a span of `start..end` starts: at the local midnight it crosses when `start` lies within a
 * second before it (`day_snapped` in blocks.rs, the owner of the rule). The timer counts whole seconds,
 * so the task continued after the midnight roll-over starts up to a second before midnight.
 */
function daySnapped(start: number, end: number): number {
	const next = dayEndOf(start);
	return end >= next && next - start <= TOUCH_GAP_MS ? next : start;
}

/**
 * Every stretch of `task`, oldest first: the saved ones plus, when it is being timed, the open one
 * derived from the timer (within a second of the last saved stretch it continues that stretch). The
 * open one keeps only its saved plan (as blocks.rs); where the timer reaches its planned time (when that
 * is after now) is its `duePlanEnd`.
 */
export function taskSpans(task: Task, timer: Timer | null, now: number, readAt = now): Span[] {
	const spans: Span[] = task.stretches.map((s) => ({
		start: Date.parse(s.start),
		end: Date.parse(s.end),
		running: false,
		solidEnd: Date.parse(s.end),
		...(s.planEnd ? { planEnd: Date.parse(s.planEnd) } : {})
	}));
	if (timer?.taskId === task.id) {
		const start = openStart(task, timer, readAt);
		const last = spans.at(-1);
		// The timer's time still to go is drawn as planned after now (a break has none); it is not saved, so
		// it is not occupied either (the rules see the saved planEnd only, as blocks.rs).
		const due = readAt + (timer.plannedSecs - timer.elapsedSecs) * 1000;
		const duePlanEnd = !timer.isBreak && due > now ? due : undefined;
		// As `blocks()` in blocks.rs (the single owner of the rule): the open stretch continues the last saved one when it starts
		// inside it or within a second after it.
		if (last && start >= last.start && start <= last.end + TOUCH_GAP_MS) {
			last.end = now;
			last.running = true;
			if (duePlanEnd !== undefined) last.duePlanEnd = duePlanEnd;
		} else {
			spans.push({
				start,
				end: now,
				running: true,
				solidEnd: now,
				...(duePlanEnd !== undefined ? { duePlanEnd } : {})
			});
		}
	}
	for (const s of spans) s.start = daySnapped(s.start, Math.max(s.end, s.planEnd ?? s.end));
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
		const isBreak = (isTimed && timer.isBreak) || isBreakTask(task, tags);
		const color = blockColor(task, tags, isBreak);
		const tagColors = blockTagColors(task, tags, isBreak);
		const spans = taskSpans(task, timer, now, readAt);
		for (const s of spans) {
			if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) continue;
			const start = Math.max(s.start, dayStart);
			if (start >= dayEnd) continue;
			const end = Math.max(Math.min(s.end, dayEnd), start);
			const planEnd = s.planEnd !== undefined ? Math.min(s.planEnd, dayEnd) : undefined;
			const planned = planEnd !== undefined && planEnd > end;
			const due = s.running && isToday && s.duePlanEnd !== undefined ? s.duePlanEnd : undefined;
			if (end <= start && !planned) continue;
			out.push({
				taskId: task.id,
				title: task.title,
				start,
				end,
				isBreak,
				// The running block only exists on today.
				running: s.running && isToday,
				solidEnd: Math.min(s.solidEnd, dayEnd),
				...(planned ? { planEnd } : {}),
				...(due !== undefined ? { duePlanEnd: Math.min(due, dayEnd) } : {}),
				...(s.start < dayStart ? { continued: true } : {}),
				colorClass: color,
				...(tagColors.length > 0 ? { tagColors } : {})
			});
		}
	}
	return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * `Title · HH:MM–HH:MM · 1h 15m`. A running block's `planned until` is the timer's due time
 * (`duePlanEnd`), on purpose not the drawn end `layoutTimeline` cuts at the next block's start.
 */
export function blockLabel(b: TimelineBlock): string {
	if (b.planEnd !== undefined && b.end <= b.start) {
		return `${b.title} · ${clock(b.start)}–${clock(b.planEnd)} · ${durationLabel(b.planEnd - b.start)} · planned`;
	}
	const until = Math.max(b.planEnd ?? 0, b.duePlanEnd ?? 0);
	const planned = until > b.end ? ` · planned until ${clock(until)}` : '';
	return `${b.title} · ${clock(b.start)}–${clock(b.end)} · ${durationLabel(b.end - b.start)}${planned}`;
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
 * The blocks of the focus mode: those of the `focusTaskIds` as they are, the rest as muted `other` blocks
 * with no task, touching ones (within a second) merged into one (a block with a planned part is never merged, its plan is kept). `blocks` are sorted by start.
 */
export function mergeOthers(
	blocks: TimelineBlock[],
	focusTaskIds: readonly string[]
): TimelineBlock[] {
	const out: TimelineBlock[] = [];
	for (const b of blocks) {
		if (focusTaskIds.includes(b.taskId)) {
			out.push(b);
			continue;
		}
		const last = out.at(-1);
		// A planned part stays a block of its own: it is drawn outlined, never merged into tracked time.
		if (
			last?.other &&
			last.planEnd === undefined &&
			b.planEnd === undefined &&
			b.duePlanEnd === undefined &&
			b.start <= last.end + TOUCH_GAP_MS
		) {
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
			...(b.planEnd !== undefined ? { planEnd: b.planEnd } : {}),
			...(b.duePlanEnd !== undefined ? { duePlanEnd: b.duePlanEnd } : {}),
			colorClass: OTHER_COLOR,
			other: true
		});
	}
	return out;
}

/** `Break HH:MM, 1m`: the hover text of a break drawn as a dot. */
export function breakDotLabel(b: Pick<TimelineBlock, 'start' | 'end'>): string {
	return `Break ${clock(b.start)}, ${durationLabel(b.end - b.start)}`;
}

/**
 * A break is drawn as a dot (not a segment) while it is short (under `BREAK_DOT_MAX_MS`) and narrow on screen
 * (`widthPx` under `TITLE_MIN_PX`); never the running break or one with a planned part. Visual only.
 */
export function isBreakDot(
	b: Pick<TimelineBlock, 'isBreak' | 'running' | 'planEnd' | 'start' | 'end'>,
	widthPx: number
): boolean {
	return (
		b.isBreak &&
		!b.running &&
		b.planEnd === undefined &&
		b.end - b.start < BREAK_DOT_MAX_MS &&
		widthPx < TITLE_MIN_PX
	);
}

/**
 * Turns short breaks into dots (`isBreakDot`): the block before a dot (touching it) is drawn on over the
 * break's time, so the bar has no hole, and joined flat to the next block when that is the same task (and
 * touches); a joined run shares one gradient (`run`) and draws its title once, on its widest piece. Mutates `placed` (sorted by start).
 */
function drawBreakDots(placed: PlacedBlock[], px: (ms: number) => number) {
	placed.forEach((b, i) => {
		if (!isBreakDot(b, px(b.end) - px(b.start))) return;
		b.dot = true;
		const prev = placed[i - 1];
		const next = placed[i + 1];
		if (!prev || prev.isBreak || prev.width <= 0 || prev.planWidth > 0) return;
		if (prev.end < b.start - TOUCH_GAP_MS) return;
		prev.width = Math.max(prev.width, px(b.end) - prev.left);
		if (
			next &&
			!next.isBreak &&
			next.taskId === prev.taskId &&
			next.start <= b.end + TOUCH_GAP_MS
		) {
			prev.joinRight = true;
			next.joinLeft = true;
		}
	});
	let group: PlacedBlock[] = [];
	const flush = () => {
		if (group.length > 1) {
			const left = group[0].left;
			const last = group[group.length - 1];
			const run = { left, width: last.left + last.width - left };
			for (const g of group) g.run = run;
			const widest = group.reduce((w, g) => (g.width > w.width ? g : w));
			for (const g of group) if (g !== widest) g.untitled = true;
		}
		group = [];
	};
	for (const b of placed) {
		if (b.dot) continue;
		if (!group.at(-1)?.joinRight) flush();
		group.push(b);
	}
	flush();
}

/** `Other tracked time HH:MM–HH:MM` */
export function otherLabel(b: TimelineBlock): string {
	return `Other tracked time ${clock(b.start)}–${clock(b.end)}`;
}

/**
 * The strip's origin for `ms`: its quarter hour, not before the local midnight of `dayMs`.
 * Shared by the empty and the non-empty layouts.
 */
function originAt(ms: number, dayMs: number): number {
	return Math.max(floorToQuarter(ms), dayStartOf(dayMs));
}

/**
 * Places the blocks in a strip with a `width` px viewport. The strip starts at the first block's start
 * (floored to the quarter hour) and runs to `now` (or the last block's end if later). At `zoom` 1 (fit)
 * the span, but at least `MIN_SPAN_MINUTES`, exactly fills the width: early in the day the right part is
 * still-empty future time. Zooming in multiplies the scale (up to `MAX_PX_PER_MIN`, never below fit) and the
 * content gets wider than the viewport. Ticks run to the end of the content. With `showNow` false (a day
 * that is not today) the strip ends at the last block and has no now marker. `range` (a drag held at an
 * edge of the strip, `timelineEdgeExpand.svelte.ts`) shows more of the day: the origin goes back to `range.start`
 * (floored to the quarter hour, not before the day's midnight) and the strip reaches `range.end` (not past
 * the day's end); it never shows less than without it.
 */
export function layoutTimeline(
	blocks: TimelineBlock[],
	width: number,
	now: number,
	zoom = 1,
	showNow = true,
	range?: TimelineRange
): TimelineLayout {
	const w = Math.max(width, 0);
	if (blocks.length === 0 || w <= 0) {
		// An empty day shown as today still has an origin, so a card can be dropped on it: the strip spans
		// the minimum width up to now (not before the day's midnight). Other empty days have none.
		const origin = showNow ? originAt(now - MIN_SPAN_MINUTES * MINUTE, now) : null;
		return {
			origin,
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
	const firstQ = floorToQuarter(blocks[0].start);
	const earlier = range?.start === undefined ? firstQ : originAt(range.start, blocks[0].start);
	const origin = Math.min(firstQ, earlier);
	// Where each block's drawn planned part ends: its saved plan, or the running block's due plan cut at
	// the next block's start (it is not occupied, so it never overlaps one).
	const drawnPlanEnd = blocks.map((b, i) => {
		if (b.duePlanEnd === undefined) return b.planEnd;
		const next = blocks.slice(i + 1).find((n) => n.start >= b.end)?.start ?? Infinity;
		const due = Math.min(b.duePlanEnd, next);
		return due > (b.planEnd ?? b.end) ? due : b.planEnd;
	});
	const until = range?.end === undefined ? 0 : Math.min(range.end, dayEndOf(blocks[0].start));
	const endMs = Math.max(
		showNow ? now : 0,
		until,
		...blocks.map((b, i) => drawnPlanEnd[i] ?? b.end)
	);
	const spanMin = Math.max((endMs - origin) / MINUTE, 1);
	const fitPxPerMin = w / Math.max(spanMin, MIN_SPAN_MINUTES);
	const maxZoom = Math.max(1, MAX_PX_PER_MIN / fitPxPerMin);
	const z = Math.min(Math.max(Number.isFinite(zoom) ? zoom : 1, 1), maxZoom);
	const pxPerMin = fitPxPerMin * z;
	const contentWidth = Math.max(w, spanMin * pxPerMin);
	const px = (ms: number) => pxOf({ origin, pxPerMin }, ms);

	// A block's right edge is always exactly where it ends (the running one sits on the now line): a tiny
	// block grows leftwards to its minimum width instead of past its end.
	const placed = blocks.map((b, i) => {
		const tracked = b.end > b.start;
		const left = tracked ? Math.min(px(b.start), px(b.end) - MIN_BLOCK_PX) : px(b.start);
		const planEnd = drawnPlanEnd[i];
		const planWidth = planEnd === undefined ? 0 : Math.max(0, px(planEnd) - px(b.end));
		const planFill = Math.min(planWidth, Math.max(0, px(Math.min(planEnd ?? 0, now)) - px(b.end)));
		return { ...b, left, width: tracked ? px(b.end) - left : 0, planWidth, planFill };
	});
	drawBreakDots(placed, px);

	// The finest spacing with room for a label; whole hours every 2nd / 3rd / ... hour when crowded.
	const stepMin = TICK_STEPS.find((m) => m * pxPerMin >= LABEL_PX) ?? 1440;
	const lastMs = timeOf({ origin, pxPerMin }, contentWidth);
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
			label: left + LABEL_PX <= contentWidth + 12 ? clock(t) : null,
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

/** The strip position (px) of a time (the layout's scale and origin). */
export function pxOf(layout: Pick<TimelineLayout, 'origin' | 'pxPerMin'>, ms: number): number {
	return ((ms - (layout.origin ?? 0)) / MINUTE) * layout.pxPerMin;
}

/** The time (ms) at a strip position (px): the inverse of `pxOf`. */
export function timeOf(layout: Pick<TimelineLayout, 'origin' | 'pxPerMin'>, px: number): number {
	return (layout.origin ?? 0) + (px / layout.pxPerMin) * MINUTE;
}

/** The latest time the strip shows. */
export const shownEnd = (lay: TimelineLayout) => timeOf(lay, lay.contentWidth);

/** The position of an interval on the strip (the layout's scale and origin). */
export function boxOf(
	layout: Pick<TimelineLayout, 'origin' | 'pxPerMin'>,
	start: number,
	end: number
): { left: number; width: number } {
	const left = pxOf(layout, start);
	return { left, width: Math.max(pxOf(layout, end) - left, MIN_BLOCK_PX) };
}

/** The time a resize handle of `b` sits at: the planned end (mode `plan`), or the start / end. */
export function handleTime(
	b: { start: number; end: number; planEnd?: number },
	edge: Edge,
	mode: ResizeMode
): number {
	return mode === 'plan' ? (b.planEnd ?? b.end) : edge === 'start' ? b.start : b.end;
}

/** How wide the resize handles on each side of a block are, by the block's width. */
export function handleWidth(blockWidth: number): number {
	if (blockWidth >= 14) return 6;
	if (blockWidth >= 8) return 3;
	return 0;
}

/** Classes of a block's tracked part: its colour, the corners (flat where the planned part, the running end or a block joined across a dot break meets it), the padding and the state rings. */
export function blockClass(
	b: Pick<PlacedBlock, 'colorClass' | 'running' | 'planWidth' | 'width' | 'joinLeft' | 'joinRight'>,
	titleMinPx: number,
	isTarget: boolean,
	isMoving: boolean
): string {
	return [
		b.colorClass,
		'flex h-full items-center overflow-hidden',
		b.joinLeft ? 'rounded-l-none' : 'rounded-l-sm border-l border-background',
		b.running || b.planWidth > 0 || b.joinRight
			? 'rounded-r-none'
			: 'rounded-r-sm border-r border-background',
		b.width >= titleMinPx ? 'px-1.5' : '',
		'text-xs outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
		b.running ? 'brightness-110' : '',
		isTarget ? 'ring-2 ring-ring ring-inset' : '',
		isMoving ? 'opacity-70 shadow-md' : ''
	]
		.filter(Boolean)
		.join(' ');
}
