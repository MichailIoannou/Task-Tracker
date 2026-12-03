// The timeline editing rules (resize an edge, the planned end, the tracked range; move
// blocks; place or plan a task, add a break) as pure functions on epoch milliseconds.
//
// This file is the twin of `src-tauri/src/timeline.rs` (with `timeline/place.rs`), which is the
// reference and holds the rule text: the same sections in the same order, the same helpers under
// the same names (`edge_stops` is `edgeStops`, `carve_after` is `carveAfter`), and doc comments here
// that name the Rust function and say only what differs. A rule is changed on both sides in one
// step, with a case in `src-tauri/src/timeline/cases.json`, the table both are checked against
// (`timeline.cases.test.ts`, `timeline/cases.rs`).
//
// What differs between the two sides is listed once, in PROJECT.md ("Rules shared between Rust
// and TypeScript", "The two files are laid out as twins"), including `resizePlannedEnd`.
//
// Used by the drag preview (`timelinePreview.ts`) and by the e2e fake backend, which injects this
// file's compiled text into the page — so it must stay one file, free of imports (type imports only,
// which compile away).

import type { TimelineBlock } from './timeline';
import type { Task, Timer } from './types';

// ---- Constants and types -------------------------------------------------------------------------

export const MINUTE = 60_000;
/** The clock grid an edge snaps to: the whole minute (`STEP_MS`). */
export const STEP = MINUTE;
/** The quarter hour: the strip's origin floors to it. */
export const QUARTER = 15 * MINUTE;
/** `ms` rounded to the nearest whole minute (the clock's resolution). */
export const roundToMinute = (ms: number): number => Math.round(ms / MINUTE) * MINUTE;
/** `ms` floored to its quarter hour. */
export const floorToQuarter = (ms: number): number => Math.floor(ms / QUARTER) * QUARTER;
/** Every block keeps at least this long: `MIN_MS` in timeline.rs (the shared `constants` in cases.json check it). */
export const MIN_BLOCK = MINUTE;
export type Edge = 'start' | 'end';
/** What a resize handle changes: a tracked `edge`, the `plan`ned end, or the tracked end of a fully planned block (`range`). */
export type ResizeMode = 'edge' | 'plan' | 'range';

/** A block of one day, sorted by (start, end): `Block` in blocks.rs. `solidEnd` is the end of the saved part. */
export interface RuleBlock {
	taskId: string;
	start: number;
	end: number;
	/** `Block.open`. */
	running?: boolean;
	/** Where the saved part ends: `end`, except for a running block merged with a saved stretch. */
	solidEnd?: number;
	/** A break (its task carries the Break tag): `placeTask` may take its time. */
	isBreak?: boolean;
	/** The part of a stretch of the day before, cut at midnight: a wall, never edited or taken from. */
	continued?: boolean;
	/** The end of the planned part `end..planEnd`, only when it reaches past `end` (`end == start`: fully planned). Planned time is occupied like tracked time. */
	planEnd?: number;
}

/** A timeline block named by its task and the start of its stretch (epoch ms). Any `TimelineBlock` fits. */
export interface BlockRef {
	taskId: string;
	start: number;
}

/** One block's new span; `from` names it by its start before the change. */
export interface StretchChange {
	taskId: string;
	from: number;
	start: number;
	end: number;
	running: boolean;
	/** The block was consumed by a growing edge: its stretch is removed (`start` / `end` are its old span). */
	removed?: boolean;
	/** The block is new (`placeTask`): a stretch is added, `from` is its start (a planned one carries `planEnd`). */
	added?: boolean;
	/** The new planned end (null: the plan is cleared; missing: it stays). Set by `resizePlannedEnd`, and by
	 * `moveStretch`, which carries a block's planned part with it. */
	planEnd?: number | null;
}

/** What a rule returns (Rust: `Result<Outcome, String>`, the refusal texts are the same). */
export type EditResult = { changes: StretchChange[] } | { error: string };

// ---- Blocks and changes (TS only) ----------------------------------------------------------------
// Rust has no such section: Rust reads these from `Block` (`plan_end`, `solid_end`) and writes the `Store` instead.

/** Where a block's occupied time ends: its planned end, else its (tracked) end (`Block.plan_end`). */
export const occ = (b: RuleBlock) =>
	b.planEnd !== undefined && b.planEnd > b.end ? b.planEnd : b.end;

/** Where the saved part of a block ends (`Block.solid_end`). */
const solid = (b: RuleBlock) => b.solidEnd ?? b.end;

/** A block with nothing tracked, only planned time (skipped by `joinTouching`). */
const fullyPlanned = (b: RuleBlock) => b.end <= b.start && occ(b) > b.start;

/** `b` with the span `start..end`. */
const change = (b: RuleBlock, start: number, end: number): StretchChange => ({
	taskId: b.taskId,
	from: b.start,
	start,
	end,
	running: !!b.running
});

/** A consumed block: its stretch goes. */
const removal = (b: RuleBlock): StretchChange => ({ ...change(b, b.start, b.end), removed: true });

/**
 * The blocks after an edit: each change applied to its block (a change without `planEnd` keeps the
 * block's), consumed blocks dropped, added ones joined, all sorted by start then end.
 */
export function applyChanges(blocks: RuleBlock[], changes: StretchChange[]): RuleBlock[] {
	const out = blocks.flatMap((b): RuleBlock[] => {
		const ch = changes.find((x) => !x.added && x.taskId === b.taskId && x.from === b.start);
		if (!ch) return [b];
		if (ch.removed) return [];
		return [
			{
				...b,
				start: ch.start,
				end: ch.end,
				planEnd: ch.planEnd === undefined ? b.planEnd : (ch.planEnd ?? undefined)
			}
		];
	});
	for (const x of changes)
		if (x.added)
			out.push({
				taskId: x.taskId,
				start: x.start,
				end: x.end,
				running: x.running,
				...(x.planEnd ? { planEnd: x.planEnd } : {})
			});
	return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

// ---- Times, days and the nearest stop ------------------------------------------------------------

/** A stop with its tie rank: 0 touches a neighbour, 1 is a whole minute, 2 is a limit. */
type Stop = [at: number, rank: number];
/** An open interval no stop may lie in. */
type Zone = [from: number, to: number];

/** `pick` in timeline.rs: the stop nearest `to` in `lo..hi`; on a tie the lower rank, then the later one. */
function pick(to: number, lo: number, hi: number, special: Stop[], zones: Zone[] = []): number {
	hi = Math.max(hi, lo);
	const c = Math.min(Math.max(to, lo), hi);
	const floor = Math.floor(c / STEP) * STEP;
	const all: Stop[] = [[floor, 1], [floor + STEP, 1], ...special];
	let best: Stop | null = null;
	for (const s of all) {
		if (s[0] < lo || s[0] > hi || zones.some(([z, y]) => s[0] > z && s[0] < y)) continue;
		if (!best) {
			best = s;
			continue;
		}
		const d = Math.abs(s[0] - to) - Math.abs(best[0] - to);
		if (d < 0 || (d === 0 && (s[1] < best[1] || (s[1] === best[1] && s[0] > best[0])))) best = s;
	}
	return best ? best[0] : c;
}

/** `day_start`: the local midnight of the day of `ms` (a time of the day, not a date as in Rust). */
export function dayStartOf(ms: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** `day_end`: the next local midnight after the day of `ms`. */
export function dayEndOf(ms: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/** `until`: the latest an edit may reach on the day of `at`: now, or the day's end when that comes first. */
const until = (at: number, now: number) => Math.min(now, dayEndOf(at));

// ---- Finding the block ---------------------------------------------------------------------------
// Rust's `locate` also parses the time and builds the day's blocks; here the caller hands them in.

/** The running block's start is derived from the timer: a start this close still names it. */
export const RUNNING_SLACK_MS = 3000;

/** `b` is the block of task `taskId` starting at `start` (the running one's start may have shifted 3 s). */
export function namesBlock(
	b: { taskId: string; start: number; running?: boolean },
	taskId: string,
	start: number
): boolean {
	return (
		b.taskId === taskId &&
		(b.start === start || (!!b.running && Math.abs(b.start - start) <= RUNNING_SLACK_MS))
	);
}

/** `find`: the block `r` names (-1: none). */
function find(blocks: RuleBlock[], r: BlockRef): number {
	return blocks.findIndex((b) => namesBlock(b, r.taskId, r.start));
}

// ---- Carving: what a cleared span does to the blocks in it ---------------------------------------
// Rust returns each cut block with its `Cut` and writes it in `apply_cuts`; here the cut is the change.

/**
 * `carve_after`: the changes that clear the span `lo..hi` among the `blocks` after it, oldest first.
 * A block cut at its end (`Cut::End`) ends at `lo`, one cut at its start (`Cut::Start`) starts at `hi`.
 */
export function carveAfter(blocks: RuleBlock[], lo: number, hi: number): StretchChange[] {
	const changes: StretchChange[] = [];
	for (const n of blocks) {
		const atStart = n.start < hi && hi < occ(n);
		const atEnd = n.start < lo && lo < occ(n);
		if (!n.running && n.start >= lo && occ(n) <= hi) changes.push(removal(n));
		else if (atEnd && !atStart) changes.push(clipped(n, lo));
		else if (atStart) changes.push(change(n, hi, Math.max(n.end, hi)));
		if (n.running) break;
	}
	return changes;
}

/**
 * `carve_before`: the changes that clear the time from `lo` up to a start edge moving earlier, among
 * the `blocks` before that edge, oldest first. As in Rust it is `carveAfter` with no far edge.
 */
export function carveBefore(blocks: RuleBlock[], lo: number): StretchChange[] {
	return carveAfter(blocks, lo, Infinity);
}

// ---- Writing an edit -----------------------------------------------------------------------------
// Rust writes the store, the timer, the sums and the log here; the TS twin returns the changes and
// joins touching blocks (`joinTouching`, TS only: in Rust `changes::normalise` joins them after
// every edit, `Task::merge_stretches`), and
// `settle` / `describe` (the sums, the log) have nothing to do in a preview.

/** Stretches of one task this close (or overlapping) are one: `TOUCH_GAP_MS` in store.rs (`Task::merge_stretches`). */
export const TOUCH_GAP_MS = 1000;

/**
 * Joins touching stretches of one task in the preview, as the backend does (`Task::merge_stretches`).
 * `blocks` are the blocks before the edit, `changes` what the edit did to them.
 */
function joinTouching(blocks: RuleBlock[], changes: StretchChange[]): StretchChange[] {
	const out = [...changes];
	const now = blocks
		.flatMap((b) => {
			if (b.continued || fullyPlanned(b)) return [];
			const c = out.find((x) => x.taskId === b.taskId && x.from === b.start);
			if (c?.removed) return [];
			// `saved`: where the saved part ends (a running block's end is now, past it); `plan`: the planned end.
			const plan = (c?.planEnd === undefined ? b.planEnd : c.planEnd) ?? 0;
			return [
				{ b, start: c?.start ?? b.start, end: c?.end ?? b.end, saved: c?.end ?? solid(b), plan }
			];
		})
		.sort((m, n) => m.start - n.start || m.end - n.end);
	const put = (c: StretchChange) => {
		const at = out.findIndex((x) => x.taskId === c.taskId && x.from === c.from);
		if (at < 0) out.push(c);
		else out[at] = c;
	};
	const last = new Map<string, (typeof now)[number]>();
	for (const f of now) {
		const prev = last.get(f.b.taskId);
		if (
			prev &&
			f.start - prev.saved <= TOUCH_GAP_MS &&
			dayStartOf(prev.start) === dayStartOf(f.start)
		) {
			// One block is left, the running one if there is one (it keeps its identity).
			const keep = f.b.running && !prev.b.running ? f : prev;
			const drop = keep === f ? prev : f;
			keep.start = Math.min(prev.start, f.start);
			keep.end = Math.max(prev.end, f.end);
			keep.saved = Math.max(prev.saved, f.saved);
			// The joined block keeps the later planned end (as `merge_stretches`).
			keep.plan = Math.max(prev.plan, f.plan);
			put({
				...change(keep.b, keep.start, keep.end),
				planEnd: keep.plan > keep.end ? keep.plan : null
			});
			put(removal(drop.b));
			last.set(f.b.taskId, keep);
		} else last.set(f.b.taskId, f);
	}
	return out;
}

// ---- The stops of an edge ------------------------------------------------------------------------

/** `EdgeStops`: what an edge may do: its range `lo..hi`, the stops in it and the zones no stop may lie in. */
interface EdgeStops {
	lo: number;
	hi: number;
	stops: Stop[];
	zones: Zone[];
}

/** `EdgeStops::new`: a limit inside a zone moves to the zone's edge, and both limits are stops. */
function newEdgeStops(lo: number, hi: number, stops: Stop[], zones: Zone[]): EdgeStops {
	const z = zones.find(([from, to]) => hi > from && hi < to);
	if (z) hi = z[0];
	hi = Math.max(hi, lo);
	return { lo, hi, stops: [[lo, 2], [hi, 2], ...stops], zones };
}

/** `EdgeStops::pick`: where an edge dragged to `want` lands. */
const pickStop = (p: EdgeStops, want: number) => pick(want, p.lo, p.hi, p.stops, p.zones);

/** `eaten`: the stops and the zone of a block an edge may pass, from its `near` edge to its `far` one. */
function eaten(near: number, far: number, stops: Stop[], zones: Zone[]) {
	const [lo, hi] = [Math.min(near, far), Math.max(near, far)];
	stops.push([near, 0], [far, 0]);
	const keep = far > near ? far - MIN_BLOCK : far + MIN_BLOCK;
	if (keep > lo && keep < hi) stops.push([keep, 2]);
	const k = Math.min(Math.max(keep, lo), hi);
	zones.push([Math.min(far, k), Math.max(far, k)]);
}

/** `edge_stops`: the stops for `edge` of `blocks[i]` (null for the end of the running block). */
function edgeStops(
	blocks: RuleBlock[],
	i: number,
	edge: Edge,
	now: number,
	steal: boolean
): EdgeStops | null {
	const b = blocks[i];
	const stops: Stop[] = [];
	const zones: Zone[] = [];
	if (edge === 'end') {
		if (b.running) return null;
		const lo = b.start + MIN_BLOCK;
		let hi = until(b.start, now);
		const beyond = blocks.slice(i + 1);
		if (steal) {
			for (const n of beyond) {
				if (n.running) {
					stops.push([n.start, 0]);
					hi = Math.min(hi, Math.max(n.start, solid(n) - MIN_BLOCK));
					break;
				}
				eaten(n.start, occ(n), stops, zones);
			}
		} else if (beyond.length) {
			hi = Math.min(hi, beyond[0].start);
			stops.push([beyond[0].start, 0]);
		}
		return newEdgeStops(lo, hi, stops, zones);
	}
	let lo = dayStartOf(b.start);
	const hi = Math.max(b.start, solid(b) - MIN_BLOCK);
	const before = blocks.slice(0, i);
	// The facing edge of `p` is the last stop.
	const wall = (p: RuleBlock) => {
		lo = Math.max(lo, occ(p));
		stops.push([occ(p), 0]);
	};
	if (steal) {
		for (const p of before.reverse()) {
			// TS only: a block continued from the day before is a wall, never passed.
			if (p.continued) {
				wall(p);
				break;
			}
			eaten(occ(p), p.start, stops, zones);
		}
	} else if (before.length) wall(before[before.length - 1]);
	return newEdgeStops(lo, hi, stops, zones);
}

/**
 * TS only (the arrow keys): the stop after (`dir` 1) or before (-1) the edge's current time, or
 * null when there is none (or the edge is fixed). The stops are the ones `resizeStretches` snaps
 * to; an edge off the grid is just a starting position.
 */
export function nextStop(
	blocks: RuleBlock[],
	target: BlockRef,
	edge: Edge,
	dir: 1 | -1,
	now: number,
	steal = true
): number | null {
	const i = find(blocks, target);
	const r = i < 0 ? null : edgeStops(blocks, i, edge, now, steal);
	if (!r) return null;
	const at = edge === 'end' ? blocks[i].end : blocks[i].start;
	const all = r.stops.map((s) => s[0]);
	for (let t = Math.ceil(r.lo / STEP) * STEP; t <= r.hi; t += STEP) all.push(t);
	const ahead = all.filter(
		(t) =>
			t >= r.lo &&
			t <= r.hi &&
			!r.zones.some(([z, y]) => t > z && t < y) &&
			(dir > 0 ? t > at : t < at)
	);
	return ahead.length ? (dir > 0 ? Math.min(...ahead) : Math.max(...ahead)) : null;
}

// ---- The edits: an edge, the planned end, the tracked range --------------------------------------

/**
 * `resize` in timeline.rs (the rule text is there): moves one `edge` of `target` (one of `blocks`,
 * the blocks of its day sorted by start) toward `to`. Returns the changed blocks, in the order of
 * the Rust log line: the cut neighbours nearest the edge first (a consumed one as `removed: true`),
 * then the target; or the refusal. `steal` is true by default.
 */
export function resizeStretches(
	blocks: RuleBlock[],
	target: BlockRef,
	edge: Edge,
	to: number,
	now: number,
	steal = true
): EditResult & { at?: number } {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (to > now) return { error: 'An edge cannot be moved into the future' };
	// Nothing tracked (a fully planned block, or an empty stretch): no tracked edges.
	if (!b.running && b.end <= b.start)
		return { error: 'A planned block has no tracked edges: set its tracked range instead' };
	const p = edgeStops(blocks, i, edge, now, steal);
	if (!p) return { error: 'The end of the running block is now and cannot be moved' };
	if (edge === 'end' && p.lo > now) return { error: 'An edge cannot be moved into the future' };
	const at = pickStop(p, to);
	let cuts: StretchChange[] = [];
	// A later block already overlapping `b.end` is clipped at the old end (`b.end`), as in Rust.
	if (edge === 'end' && steal && at > b.end) cuts = carveAfter(blocks.slice(i + 1), b.end, at);
	// Nearest the edge first (`carveBefore` goes oldest first).
	if (edge === 'start' && steal && at < b.start)
		cuts = carveBefore(blocks.slice(0, i), at).reverse();
	const moved = edge === 'end' ? change(b, b.start, at) : change(b, at, b.end);
	const stays = at === (edge === 'end' ? b.end : b.start);
	// `at`: where the edge lands, also when the target is joined into a block of its own task (the running
	// one keeps its identity) and its own change is then a removal.
	return { changes: joinTouching(blocks, stays ? cuts : [...cuts, moved]), at };
}

/**
 * `resize_planned` in timeline.rs: moves the planned end of `target` toward `to`; at or before the
 * tracked end the plan is cleared (`planEnd: null`). Differs: refused for every running block (Rust
 * refuses only the one with nothing saved yet).
 */
export function resizePlannedEnd(blocks: RuleBlock[], target: BlockRef, to: number): EditResult {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (b.running) return { error: 'The planned end of the running block cannot be moved here' };
	const n = blocks[i + 1];
	const lo = b.end > b.start ? b.end : b.start + MIN_BLOCK;
	const hi = n ? n.start : dayEndOf(b.start);
	if (lo > hi) return { error: 'There is no room there' };
	const at = pickStop(newEdgeStops(lo, hi, n ? [[n.start, 0]] : [], []), to);
	const planEnd = at > b.end ? at : null;
	if ((planEnd ?? b.end) === occ(b)) return { changes: [] };
	return { changes: [{ ...change(b, b.start, b.end), planEnd }] };
}

/**
 * `set_tracked_range` in timeline.rs: sets the tracked range `start..end` of `target` exactly. The
 * change always carries `planEnd` (the kept one, or null when the new end reaches it).
 */
export function setTrackedRange(
	blocks: RuleBlock[],
	target: BlockRef,
	start: number,
	end: number,
	now: number
): EditResult {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (b.running) return { error: 'The running block cannot be edited' };
	if (dayStartOf(start) !== dayStartOf(b.start) || end < start)
		return { error: "The tracked range must start on the block's day and end after its start" };
	if (end > now) return { error: 'Tracked time cannot be in the future' };
	const planEnd = occ(b);
	const planned = planEnd > b.end && planEnd > end;
	const len = end - start;
	if ((len === 0 && !planned) || (len > 0 && len < MIN_BLOCK))
		return { error: 'A tracked range is at least a minute' };
	const occupied = planned ? planEnd : end;
	// Only a new overlap is refused (see the Rust comment).
	const prev = blocks[i - 1];
	const next = blocks[i + 1];
	if (
		(prev && start < Math.min(occ(prev), b.start)) ||
		(next && occupied > Math.max(next.start, planEnd))
	)
		return { error: 'That range overlaps another block' };
	return { changes: [{ ...change(b, start, end), planEnd: planned ? planEnd : null }] };
}

// ---- The edits: a whole block (move, delete) -----------------------------------------------
// `delete_block` (Rust only) has no twin: nothing of it is previewed.

/**
 * `b` laid at `start`: its tracked length and its planned part go with it. TS only as a helper: Rust
 * writes the same twice: `set_span` from the saved (sub-millisecond) stamps and `move_block` from
 * milliseconds.
 */
function shifted(b: RuleBlock, start: number): StretchChange {
	const moved = change(b, start, start + (b.end - b.start));
	return occ(b) > b.end ? { ...moved, planEnd: start + (occ(b) - b.start) } : moved;
}

/** `not_past_now`: the latest start of a block with `tracked` ms tracked (none: any, it is all planned). */
const notPastNow = (now: number, tracked: number) => (tracked > 0 ? now - tracked : Infinity);

/**
 * `move_block` in timeline.rs: moves `target` toward the start `to`, keeping its length; with `steal`
 * (the default) over the other blocks, taking the time it lands on (`moveOver`). Differs: a block
 * `continued` from the day before is a wall the move stops at.
 */
export function moveStretch(
	blocks: RuleBlock[],
	target: BlockRef,
	to: number,
	now: number,
	steal = true
): EditResult {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (b.running) return { error: 'The running block cannot be moved' };
	if (steal) return moveOver(blocks, i, to, now);
	// The whole planned range moves; its tracked part may not reach into the future.
	const len = occ(b) - b.start;
	const tracked = b.end - b.start;
	const prev = blocks[i - 1];
	const next = blocks[i + 1];
	const lo = prev ? occ(prev) : dayStartOf(b.start);
	const limit = next ? next.start : dayEndOf(b.start);
	const latest = Math.max(Math.min(limit - len, notPastNow(now, tracked)), lo);
	const at = pick(to, lo, latest, [
		[lo, prev ? 0 : 1],
		[latest, 0]
	]);
	if (at === b.start) return { changes: [] };
	return { changes: joinTouching(blocks, [shifted(b, at)]) };
}

/** `move_over` in timeline.rs: `blocks[i]` moved toward the start `to` over the other blocks. */
function moveOver(blocks: RuleBlock[], i: number, to: number, now: number): EditResult {
	const b = blocks[i];
	const len = occ(b) - b.start;
	const tracked = b.end - b.start;
	const others = blocks.filter((_, k) => k !== i);
	// TS only: a block continued from the day before is a wall.
	const walls = others.filter((n) => n.continued).map(occ);
	let lo = Math.max(dayStartOf(b.start), ...walls);
	let hi = Math.min(dayEndOf(b.start) - len, notPastNow(now, tracked));
	const open = others.find((n) => n.running);
	// Its tracked part is a wall: before it or after now, the side nearer `to` (`move_over`). Its end is
	// now (TS: at least now).
	const wall = open && Math.max(open.end, now);
	if (open && wall !== undefined) {
		const before = open.start - len;
		if (wall <= hi && (before < lo || wall - to <= to - before)) lo = Math.max(lo, wall);
		else hi = Math.min(hi, before);
	}
	if (hi < lo) return { error: 'There is no room there' };
	const touching: Stop[] = others.flatMap((n): Stop[] => [
		[occ(n), 0],
		[n.start - len, 0]
	]);
	const at = pick(to, lo, hi, [[lo, 1], [hi, 0], ...touching]);
	if (at === b.start) return { changes: [] };
	const end = at + len;
	const changes: StretchChange[] = [shifted(b, at)];
	const tails: RuleBlock[] = [];
	// The open block's planned part it reaches into is cut back to its start (`open_plan`).
	if (open && wall !== undefined && occ(open) > at && at >= wall)
		changes.push({ ...change(open, open.start, open.end), planEnd: at > open.end ? at : null });
	for (const n of others) {
		if (n.running || occ(n) <= at || n.start >= end) continue;
		if (n.start < at && end < occ(n)) {
			// Landed inside it: it keeps both ends, the tail a block of its own.
			const tail: RuleBlock = { taskId: n.taskId, start: end, end: Math.max(n.end, end) };
			if (occ(n) > tail.end) tail.planEnd = occ(n);
			tails.push(tail);
			const added: StretchChange = { ...change(tail, tail.start, tail.end), added: true };
			if (tail.planEnd !== undefined) added.planEnd = tail.planEnd;
			changes.push(clipped(n, at), added);
		} else if (n.start >= at && occ(n) <= end) changes.push(removal(n));
		else if (n.start < at) changes.push(clipped(n, at));
		else changes.push(change(n, end, Math.max(n.end, end)));
	}
	return { changes: joinTouching([...blocks, ...tails], changes) };
}

/** `clip_end`: `n` cut back to end at `to`, its tracked and its planned end. */
function clipped(n: RuleBlock, to: number): StretchChange {
	const end = Math.min(n.end, to);
	const plan = Math.min(occ(n), to);
	return { ...change(n, n.start, end), planEnd: plan > end ? plan : null };
}

// ---- Placing a task, a planned block, a break: `timeline/place.rs` -------------------------------

/** The shortest stretch a placed task spawns (less time left gets this much): `FALLBACK_SECS`. */
export const FALLBACK_STRETCH = QUARTER;

/** `block_at`: the block whose occupied range (its planned part included) holds `at`. */
const blockAt = (blocks: RuleBlock[], at: number) =>
	blocks.find((b) => b.start <= at && at < occ(b));

/** `free_at`: a drop or click within the last second of a block (not the running one) begins at its end. */
function freeAt(blocks: RuleBlock[], at: number): number {
	const b = blockAt(blocks, at);
	return b && !b.running && occ(b) - at < TOUCH_GAP_MS ? occ(b) : at;
}

/**
 * `place_task` in timeline/place.rs (the rule text is there): places a task's `remaining` time
 * (plan minus tracked) at `at`. Returns the cut blocks and the new stretch (`added: true`; `running`
 * when it reaches now and no timer runs; the tail of a split block is `added` too). Differs: a
 * block `continued` from the day before is never stolen from.
 */
export function placeTask(
	blocks: RuleBlock[],
	taskId: string,
	remaining: number,
	at: number,
	now: number
): EditResult {
	if (at >= now) return planTask(blocks, taskId, remaining, at, now);
	at = freeAt(blocks, at);
	const ownRunning = blocks.some((b) => b.running && b.taskId === taskId);
	const hit = blockAt(blocks, at);
	const len = Math.max(remaining, FALLBACK_STRETCH);
	const wall = (from: number) =>
		blocks.find((b) => b.start > from && (b.running || !b.isBreak))?.start ?? Infinity;
	// The block the stretch is cut out of (a stretch of another task, by a task with under a quarter hour left).
	let stolen: RuleBlock | undefined;
	let start = at;
	let limit: number;
	if (hit?.running) {
		return { error: 'That time is taken' };
	} else if (!hit) {
		if (ownRunning) return { error: 'The task is already running' };
		limit = Math.min(at + len, wall(at));
	} else if (at >= hit.end) {
		// The planned part of a block (a break's too) is not free either.
		return { error: 'That time is taken' };
	} else if (hit.isBreak) {
		// A break goes whole to the task dropped on it (it joins the running one's block).
		start = hit.start;
		limit = hit.end;
	} else if (ownRunning) {
		return { error: 'The task is already running' };
	} else if (remaining < FALLBACK_STRETCH && hit.taskId !== taskId && !hit.continued) {
		// Starts at the drop and takes a quarter hour from the stretch, at most to its end.
		stolen = hit;
		limit = Math.min(at + FALLBACK_STRETCH, hit.end);
	} else {
		return { error: 'That time is taken' };
	}
	const end = Math.min(limit, until(start, now));
	// Reaching now (not stopped short by the length, a block or the day's end) starts the timer.
	const running = !blocks.some((b) => b.running) && end === now;
	if (end <= start) return { error: 'There is no room there' };
	const fresh: RuleBlock = { taskId, start, end, running };
	// Cut out of the middle of a stretch, it keeps both ends: the tail is a stretch of its own.
	const tail: RuleBlock | undefined =
		stolen && stolen.start < start && end < stolen.end
			? { taskId: stolen.taskId, start: end, end: stolen.end, running: false }
			: undefined;
	const changes =
		tail && stolen ? [change(stolen, stolen.start, start)] : carveAfter(blocks, start, end);
	const joined = joinTouching(tail ? [...blocks, fresh, tail] : [...blocks, fresh], [
		...changes,
		change(fresh, start, end),
		...(tail ? [change(tail, tail.start, tail.end)] : [])
	]);
	const isNew = (c: StretchChange) =>
		(c.taskId === taskId && c.from === start) ||
		(!!tail && c.taskId === tail.taskId && c.from === tail.start);
	return {
		changes: joined
			.filter((c) => !(c.removed && c.taskId === taskId && c.from === start))
			.map((c) => (isNew(c) ? { ...c, added: true } : c))
	};
}

/** `free_end` in timeline/place.rs: the end of a free span of up to `len` from `at`, cut at the next block's start and the day's end. */
function freeEnd(blocks: RuleBlock[], at: number, len: number): number {
	const next = Math.min(Infinity, ...blocks.filter((b) => b.start > at).map((b) => b.start));
	return Math.min(at + len, next, dayEndOf(at));
}

/**
 * `plan_task` in timeline/place.rs: places a task at or after `now` as one fully planned block of
 * its `remaining` time, added by `addPlanned`.
 */
export function planTask(
	blocks: RuleBlock[],
	taskId: string,
	remaining: number,
	at: number,
	now: number
): EditResult {
	if (at < now) return { error: 'Planned time starts now or later' };
	at = freeAt(blocks, at);
	if (blockAt(blocks, at)) return { error: 'That time is taken' };
	const len = Math.max(remaining, FALLBACK_STRETCH);
	const end = freeEnd(blocks, at, len);
	if (end - at < MIN_BLOCK) return { error: 'There is no room there' };
	return addPlanned(blocks, taskId, at, end, now);
}

/** `add_planned` in timeline/place.rs: adds a fully planned block `start..end` for a task. */
export function addPlanned(
	blocks: RuleBlock[],
	taskId: string,
	start: number,
	end: number,
	now: number
): EditResult {
	if (start < now) return { error: 'Planned time starts now or later' };
	if (end - start < MIN_BLOCK || end > dayEndOf(start))
		return { error: 'A planned block lasts at least a minute and stays within one day' };
	if (blocks.some((b) => b.start < end && start < occ(b))) return { error: 'That time is taken' };
	return {
		changes: [{ taskId, from: start, start, end: start, planEnd: end, running: false, added: true }]
	};
}

/** The length of a break added by a click on empty space: `ADDED_BREAK_MS`. */
export const ADDED_BREAK = QUARTER;

/**
 * `add_break` in timeline/place.rs: where a break added by a click at `at` goes (the span only: the
 * caller makes the task); `planned` at or after `now`. `blocks` must include any block continued
 * from the day before.
 */
export function addBreak(
	blocks: RuleBlock[],
	at: number,
	now: number
): { start: number; end: number; planned: boolean } | { error: string } {
	at = freeAt(blocks, at);
	if (blockAt(blocks, at)) return { error: 'That time is taken' };
	const planned = at >= now;
	const free = freeEnd(blocks, at, ADDED_BREAK);
	const end = planned ? free : Math.min(free, now);
	if (end - at < MIN_BLOCK) return { error: 'There is no room there' };
	return { start: at, end, planned };
}

/** `Task::left_secs` in store.rs, in ms: plan minus tracked time (zero or less when none is left); `placeTask`'s `remaining`. */
export function leftMs(task: { duration: number; trackedSecs: number }): number {
	return Math.round(task.duration * 3600_000) - task.trackedSecs * 1000;
}

// ---- The spans of a task (TS only): `blocks()` and `day_snapped` in blocks.rs --------------------
// Rust builds these inside `blocks()`; the timeline (`buildBlocks`) and the e2e fake backend share this.

/**
 * When the stretch being tracked on `task` began: it started `elapsedSecs - trackedSecs` before the timer
 * reading was taken (`readAt`, the moment the reading arrived). Only the end of the open stretch follows
 * "now", so the start stays put between readings.
 */
function openStart(task: Task, timer: Timer, readAt: number): number {
	return readAt - Math.max(0, timer.elapsedSecs - task.trackedSecs) * 1000;
}

/**
 * Whether an open block starting at `start` continues a saved stretch of `task`: it lies inside one or
 * within `TOUCH_GAP_MS` after its end (`blocks::continues` in blocks.rs, the owner of the rule). Asked
 * once, when the timer starts or its open start moves; the answer is `Timer.continues`.
 */
export function continuesStretch(task: Task, start: number): boolean {
	return task.stretches.some(
		(s) => Date.parse(s.start) <= start && start <= Date.parse(s.end) + TOUCH_GAP_MS
	);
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
 * derived from the timer (when the timer `continues` a saved stretch, it continues the last one starting at or
 * before its start; never decided from the computed start, which wobbles by up to a second). The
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
		// The last saved stretch starting at or before it, even when a later (planned) one follows, when the
		// timer continues one (`Timer.continues`, as `all_blocks` in blocks.rs).
		const last = timer.continues ? spans.findLast((s) => s.start <= start) : undefined;
		// The timer's time still to go is drawn as planned after now (a break has none); it is not saved, so
		// it is not occupied either (the rules see the saved planEnd only, as blocks.rs).
		const due = readAt + (timer.plannedSecs - timer.elapsedSecs) * 1000;
		const duePlanEnd = !timer.isBreak && due > now ? due : undefined;
		if (last) {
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

// ---- The plan after an edit (TS only here): `Task::fit_duration` in store.rs ----------------------
// Rust has no section for it: `settle` (in "Writing an edit") runs `fit_duration` after every edit.

/**
 * `Task::fit_duration` in store.rs (run by `settle`): the duration (hours) of a task at rest after a
 * timeline edit: its plan `duration`, raised to its tracked time, exactly, when that grew past it
 * (cases with `minutes` in `cases.json`).
 */
export function fitDuration(duration: number, trackedSecs: number): number {
	return Math.max(duration, trackedSecs / 3600);
}
