// The timeline editing rules (resize an edge, move a block, swap two blocks) as pure functions on epoch
// milliseconds. `src-tauri/src/timeline.rs` is the reference; `src-tauri/src/timeline/cases.json`
// is the table both are checked against (`timeline.cases.test.ts`, `timeline/tests.rs`).
// Used by the drag preview (`resizePreview` in timeline.ts) and by the e2e fake backend, which
// injects this file's compiled text into the page — so it must stay free of imports.

export const MINUTE = 60_000;
/** The clock grid an edge snaps to. */
export const STEP = 5 * MINUTE;
export type Edge = 'start' | 'end';

/** A block of one day, sorted by (start, end). `solidEnd` is the end of the saved part. */
export interface RuleBlock {
	taskId: string;
	start: number;
	end: number;
	running?: boolean;
	/** Where the saved part ends: `end`, except for a running block merged with a saved stretch. */
	solidEnd?: number;
}

/** A block named by its task and start. */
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
}

export type EditResult = { changes: StretchChange[] } | { error: string };

/** A stop with its tie rank: 0 touches a neighbour, 1 is a whole 5 minutes, 2 is a limit. */
type Stop = [at: number, rank: number];

/**
 * Where something dragged to `to` lands among the allowed `lo..hi`: the nearest of the whole 5
 * minutes of the clock and the `special` stops (none strictly inside a zone); on a tie the lower
 * rank, then the later one.
 */
function pick(
	to: number,
	lo: number,
	hi: number,
	special: Stop[],
	zones: [number, number][] = []
): number {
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

/** The start of the day of `ms`: the local midnight. */
export function dayStartOf(ms: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** The end of the day of `ms`: the next local midnight. */
export function dayEndOf(ms: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/**
 * Where an edge of `blocks[i]` may go (`lo..hi`), its stops, and the zones (open intervals) no stop
 * may lie in. Null for the running block's end. With `steal` the blocks beyond the edge can be
 * passed: each one's near and far edge is a stop, and so is the minute before its far edge (a
 * partly eaten block keeps one) but no stop lies in that last minute; the running block is never
 * passed and keeps a minute of its open session. With `steal` false the adjacent block's facing
 * edge is the last stop: nothing is taken from it.
 */
function edgeStops(
	blocks: RuleBlock[],
	i: number,
	edge: Edge,
	now: number,
	steal: boolean
): { lo: number; hi: number; stops: Stop[]; zones: [number, number][] } | null {
	const b = blocks[i];
	let lo: number;
	let hi: number;
	const stops: Stop[] = [];
	const zones: [number, number][] = [];
	if (edge === 'end') {
		if (b.running) return null;
		lo = b.start + MINUTE;
		hi = Math.min(now, dayEndOf(b.start));
		const beyond = steal ? blocks.slice(i + 1) : blocks.slice(i + 1, i + 2);
		for (const n of beyond) {
			stops.push([n.start, 0]);
			if (!steal) {
				hi = Math.min(hi, n.start);
				break;
			}
			if (n.running) {
				hi = Math.min(hi, Math.max(n.start, solid(n) - MINUTE));
				break;
			}
			stops.push([n.end, 0]);
			const keep = n.end - MINUTE;
			if (keep > n.start) stops.push([keep, 2]);
			zones.push([Math.max(n.start, keep), n.end]);
		}
	} else {
		lo = dayStartOf(b.start);
		hi = Math.max(b.start, solid(b) - MINUTE);
		const before = steal ? blocks.slice(0, i).reverse() : blocks.slice(Math.max(0, i - 1), i);
		for (const p of before) {
			stops.push([p.end, 0]);
			if (!steal) {
				lo = Math.max(lo, p.end);
				break;
			}
			stops.push([p.start, 0]);
			const keep = p.start + MINUTE;
			if (keep < p.end) stops.push([keep, 2]);
			zones.push([p.start, Math.min(p.end, keep)]);
		}
	}
	// A limit inside a zone (a block crossing the day's end) moves to the zone's edge.
	const z = zones.find(([from, to]) => hi > from && hi < to);
	if (z) hi = z[0];
	hi = Math.max(hi, lo);
	return { lo, hi, stops: [[lo, 2], [hi, 2], ...stops], zones };
}

/**
 * The stop after (`dir` 1) or before (-1) the edge's current time, or null when there is none
 * (or the edge is fixed). The stops are the ones `resizeStretches` snaps to; an edge off the grid
 * is just a starting position.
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

/** Stretches of one task this close (or overlapping) are one: `TOUCH_GAP_MS` in store.rs (`Task::merge_stretches`). */
export const TOUCH_GAP_MS = 1000;

/**
 * The result of an edit with the stretches that now touch joined: of two blocks of one task on one
 * local day, the later starting at, before or within a second of the earlier one's end (neither
 * running — the open block is attached to its saved stretch by the backend), the earlier gets the
 * later's end (a change) and the later is removed. `blocks` are the blocks before the edit, `changes`
 * what the edit did to them.
 */
function joinTouching(blocks: RuleBlock[], changes: StretchChange[]): StretchChange[] {
	const out = [...changes];
	const now = blocks
		.flatMap((b) => {
			const c = out.find((x) => x.taskId === b.taskId && x.from === b.start);
			return c?.removed ? [] : [{ b, start: c?.start ?? b.start, end: c?.end ?? b.end }];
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
			!prev.b.running &&
			!f.b.running &&
			f.start - prev.end <= TOUCH_GAP_MS &&
			dayStartOf(prev.start) === dayStartOf(f.start)
		) {
			prev.end = Math.max(prev.end, f.end);
			put(change(prev.b, prev.start, prev.end));
			put(removal(f.b));
		} else last.set(f.b.taskId, f);
	}
	return out;
}

const solid = (b: RuleBlock) => b.solidEnd ?? b.end;
const change = (b: RuleBlock, start: number, end: number): StretchChange => ({
	taskId: b.taskId,
	from: b.start,
	start,
	end,
	running: !!b.running
});

/** A consumed block: its stretch goes. */
const removal = (b: RuleBlock): StretchChange => ({ ...change(b, b.start, b.end), removed: true });

/** The block `r` names; the running block's start is derived, so 3 s of slack (as in timeline.rs). */
function find(blocks: RuleBlock[], r: BlockRef): number {
	return blocks.findIndex(
		(b) =>
			b.taskId === r.taskId &&
			(b.start === r.start || (!!b.running && Math.abs(b.start - r.start) <= 3000))
	);
}

/**
 * Moves one `edge` of `target` (one of `blocks`, the blocks of its day sorted by start) toward
 * `to`, to the nearest stop: the whole 5 minutes of the clock, the near and far edge of every block
 * it passes, the block's own minute, and now (or the end of its day, the next midnight, if that is
 * earlier) for an end. A tie prefers a block's edge, then the 5-minute stop. Nothing in the
 * future. A growing edge takes the time of the blocks it grows into: a block it passes completely
 * is consumed (a change with `removed: true`), the one it stops inside is shortened and keeps at
 * least a minute (the edge then lands on the nearer of "a minute before its far edge" and "it is
 * consumed", a tie consuming). The running block is never consumed and keeps a minute of its open
 * session; its end is fixed at now. With `steal` false (the default is true) the adjacent block
 * (the running one too) is a wall: the edge stops at its facing edge and nothing is taken.
 * Returns the changed blocks (the target, the shortened neighbour, the consumed ones), or the refusal.
 */
export function resizeStretches(
	blocks: RuleBlock[],
	target: BlockRef,
	edge: Edge,
	to: number,
	now: number,
	steal = true
): EditResult {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (to > now) return { error: 'An edge cannot be moved into the future' };
	const r = edgeStops(blocks, i, edge, now, steal);
	if (!r) return { error: 'The end of the running block is now and cannot be moved' };
	if (edge === 'end' && r.lo > now) return { error: 'An edge cannot be moved into the future' };
	const at = pick(to, r.lo, r.hi, r.stops, r.zones);
	const changes: StretchChange[] = [];
	if (edge === 'end') {
		if (steal && at > b.end) {
			for (const n of blocks.slice(i + 1)) {
				if (!n.running && n.start >= b.end && n.end <= at) changes.push(removal(n));
				else if (n.start < at && at < n.end) changes.push(change(n, at, n.end));
				if (n.running) break;
			}
		}
		if (at !== b.end) changes.push(change(b, b.start, at));
	} else {
		if (steal && at < b.start) {
			for (const p of blocks.slice(0, i).reverse()) {
				if (!p.running && p.start >= at && p.end <= b.start) changes.push(removal(p));
				else if (p.start < at && at < p.end) changes.push(change(p, p.start, at));
			}
		}
		if (at !== b.start) changes.push(change(b, at, b.end));
	}
	return { changes: joinTouching(blocks, changes) };
}

/**
 * Moves `target` in time toward the start `to`, keeping its length, inside the free space between
 * its neighbours (not past now or the end of its day, not before midnight). It lands on the
 * nearest of: a whole 5 minutes for its start, its start touching the previous block's end, its
 * end touching the next block's start (or now, or the end of the day); touching wins a tie. Never steals or jumps; refused for the running block.
 */
export function moveStretch(
	blocks: RuleBlock[],
	target: BlockRef,
	to: number,
	now: number
): EditResult {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (b.running) return { error: 'The running block cannot be moved' };
	const len = b.end - b.start;
	const p = blocks[i - 1];
	const n = blocks[i + 1];
	const lo = p ? p.end : dayStartOf(b.start);
	const until = Math.min(now, dayEndOf(b.start));
	const latest = Math.max((n ? Math.min(n.start, until) : until) - len, lo);
	const at = pick(to, lo, latest, [
		[lo, p ? 0 : 1],
		[latest, 0]
	]);
	return { changes: at === b.start ? [] : joinTouching(blocks, [change(b, at, at + len)]) };
}

/**
 * Switches the places of `a` and `b`: the blocks from the earlier to the later one are laid out
 * again from the earlier one's start with the two exchanged, each keeping its length and the gaps
 * keeping their order. Refused when the running block is among them.
 */
export function swapStretches(blocks: RuleBlock[], a: BlockRef, b: BlockRef): EditResult {
	const ia = find(blocks, a);
	const ib = find(blocks, b);
	if (ia < 0 || ib < 0) return { error: 'That block no longer exists' };
	const [i, j] = ia < ib ? [ia, ib] : [ib, ia];
	if (i === j) return { changes: [] };
	const seg = blocks.slice(i, j + 1);
	if (seg.some((s) => s.running)) return { error: 'The running block cannot be moved' };
	const gaps = seg.slice(1).map((s, k) => Math.max(0, s.start - seg[k].end));
	const order = seg.map((_, k) => k);
	[order[0], order[order.length - 1]] = [order[order.length - 1], order[0]];
	let cursor = seg[0].start;
	const changes: StretchChange[] = [];
	order.forEach((k, p) => {
		const s = seg[k];
		const end = cursor + (s.end - s.start);
		if (cursor !== s.start || end !== s.end) changes.push(change(s, cursor, end));
		cursor = end + (gaps[p] ?? 0);
	});
	return { changes: joinTouching(blocks, changes) };
}
