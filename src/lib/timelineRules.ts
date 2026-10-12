// The timeline editing rules (resize an edge, move or swap blocks, place or plan a task, resize a
// planned end) as pure functions on epoch milliseconds. `src-tauri/src/timeline.rs` is the
// reference; `src-tauri/src/timeline/cases.json` is the table both are checked against
// (`timeline.cases.test.ts`, `timeline/cases.rs`).
// Used by the drag preview (`resizePreview` in timelinePreview.ts) and by the e2e fake backend, which
// injects this file's compiled text into the page — so it must stay free of imports.

export const MINUTE = 60_000;
/** The clock grid an edge snaps to. */
export const STEP = 5 * MINUTE;
/** The quarter hour: the strip's origin floors to it, and a keyboard nudge moves an edge by it. */
export const QUARTER = 15 * MINUTE;
/** Every block keeps at least this long: `MIN_MS` in timeline.rs (the shared `constants` in cases.json check it). */
export const MIN_BLOCK = MINUTE;
export type Edge = 'start' | 'end';
/** What a resize handle changes: a tracked `edge`, the `plan`ned end, or the tracked end of a fully planned block (`range`). */
export type ResizeMode = 'edge' | 'plan' | 'range';

/** A block of one day, sorted by (start, end). `solidEnd` is the end of the saved part. */
export interface RuleBlock {
	taskId: string;
	start: number;
	end: number;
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
	/** The block is new (`placeTask`): a stretch is added, `from` is its start (a planned one carries `planEnd`). */
	added?: boolean;
	/** The new planned end (null: the plan is cleared; missing: it stays). Set by `resizePlannedEnd`, and by
	 * `moveStretch` / `swapStretches`, which carry a block's planned part with it. */
	planEnd?: number | null;
}

export type EditResult = { changes: StretchChange[] } | { error: string };

/** Where a block's occupied time ends: its planned end, else its (tracked) end. */
export const occ = (b: RuleBlock) =>
	b.planEnd !== undefined && b.planEnd > b.end ? b.planEnd : b.end;

/** A block with nothing tracked, only planned time: it has no tracked edges to resize. */
const fullyPlanned = (b: RuleBlock) => b.end <= b.start && occ(b) > b.start;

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
 * A block passed by a dragged edge, from its `near` edge to its `far` one (as Rust's `eaten`): both
 * are stops, and so is the minute before `far` (a partly eaten block keeps one); no stop lies in
 * that last minute.
 */
function eaten(near: number, far: number, stops: Stop[], zones: [number, number][]) {
	const [lo, hi] = [Math.min(near, far), Math.max(near, far)];
	stops.push([near, 0], [far, 0]);
	const keep = far > near ? far - MIN_BLOCK : far + MIN_BLOCK;
	if (keep > lo && keep < hi) stops.push([keep, 2]);
	const k = Math.min(Math.max(keep, lo), hi);
	zones.push([Math.min(far, k), Math.max(far, k)]);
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
		lo = b.start + MIN_BLOCK;
		hi = Math.min(now, dayEndOf(b.start));
		const beyond = steal ? blocks.slice(i + 1) : blocks.slice(i + 1, i + 2);
		for (const n of beyond) {
			if (!steal || n.running) {
				stops.push([n.start, 0]);
				hi = Math.min(hi, steal ? Math.max(n.start, solid(n) - MIN_BLOCK) : n.start);
				break;
			}
			eaten(n.start, occ(n), stops, zones);
		}
	} else {
		lo = dayStartOf(b.start);
		hi = Math.max(b.start, solid(b) - MIN_BLOCK);
		const before = steal ? blocks.slice(0, i).reverse() : blocks.slice(Math.max(0, i - 1), i);
		for (const p of before) {
			if (!steal || p.continued) {
				stops.push([occ(p), 0]);
				lo = Math.max(lo, occ(p));
				break;
			}
			eaten(occ(p), p.start, stops, zones);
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
	if (fullyPlanned(b))
		return { error: 'A planned block has no tracked edges: set its tracked range instead' };
	const r = edgeStops(blocks, i, edge, now, steal);
	if (!r) return { error: 'The end of the running block is now and cannot be moved' };
	if (edge === 'end' && r.lo > now) return { error: 'An edge cannot be moved into the future' };
	const at = pick(to, r.lo, r.hi, r.stops, r.zones);
	const changes: StretchChange[] = [];
	if (edge === 'end') {
		if (steal && at > b.end) {
			changes.push(...carveAfter(blocks.slice(i + 1), b.end, at));
		}
		if (at !== b.end) changes.push(change(b, b.start, at));
	} else {
		if (steal && at < b.start) {
			changes.push(...carveBefore(blocks.slice(0, i), at).reverse());
		}
		if (at !== b.start) changes.push(change(b, at, b.end));
	}
	return { changes: joinTouching(blocks, changes) };
}

/**
 * The changes that clear the span `lo..hi` among the `blocks` after it (an end edge moving later;
 * oldest first, none overlapping): a block inside it is consumed (never the running one), one
 * straddling an edge is trimmed to it (cut at its start when it straddles both). Stops after the
 * running block. Oldest first. `carve_after` in timeline.rs.
 */
export function carveAfter(blocks: RuleBlock[], lo: number, hi: number): StretchChange[] {
	const changes: StretchChange[] = [];
	for (const n of blocks) {
		const atStart = n.start < hi && hi < occ(n);
		const atEnd = n.start < lo && lo < occ(n);
		// A planned part is occupied too: a block planned into the span is cut (or consumed) like a tracked one.
		if (!n.running && n.start >= lo && occ(n) <= hi) changes.push(removal(n));
		else if (atEnd && !atStart) changes.push(change(n, n.start, Math.min(n.end, lo)));
		else if (atStart) changes.push(change(n, hi, Math.max(n.end, hi)));
		if (n.running) break;
	}
	return changes;
}

/**
 * The changes that clear the time from `lo` up to a start edge moving earlier among the `blocks`
 * before that edge (oldest first): one reaching past `lo`, even by a few milliseconds, keeps its start
 * and ends at `lo`; one starting at or after `lo` is consumed. Never cut at its start: these blocks all
 * lie before the edge, and the running block (the last one) never does. Oldest first. `carve_before`
 * in timeline.rs.
 */
export function carveBefore(blocks: RuleBlock[], lo: number): StretchChange[] {
	const changes: StretchChange[] = [];
	for (const n of blocks) {
		if (!n.running && n.start >= lo) changes.push(removal(n));
		else if (n.start < lo && lo < occ(n)) changes.push(change(n, n.start, Math.min(n.end, lo)));
		if (n.running) break;
	}
	return changes;
}

/**
 * Moves `target` in time toward the start `to`, keeping its length, inside the free space between
 * its neighbours (not before midnight). Its planned part moves with it: the whole planned range must
 * fit before the next block (or the end of its day), the tracked part must stay before now. It lands
 * on the nearest of: a whole 5 minutes for its start, its start touching the previous block's end,
 * the latest start allowed; touching wins a tie. Never steals or jumps; refused for the running
 * block. Mirrors `move_block` in timeline.rs.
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
	const len = occ(b) - b.start;
	const tracked = b.end - b.start;
	const p = blocks[i - 1];
	const n = blocks[i + 1];
	const lo = p ? occ(p) : dayStartOf(b.start);
	const limit = n ? n.start : dayEndOf(b.start);
	const latest = Math.max(Math.min(limit - len, now - tracked), lo);
	const at = pick(to, lo, latest, [
		[lo, p ? 0 : 1],
		[latest, 0]
	]);
	if (at === b.start) return { changes: [] };
	const moved = change(b, at, at + tracked);
	return {
		changes: joinTouching(blocks, [occ(b) > b.end ? { ...moved, planEnd: at + len } : moved])
	};
}

/**
 * Switches the places of `a` and `b`: the blocks from the earlier to the later one are laid out
 * again from the earlier one's start with the two exchanged, each keeping its length (planned part
 * included, which moves with it) and the gaps keeping their order. Refused when the running block
 * is among them or tracked time would land after `now`. Mirrors `swap` in timeline.rs.
 */
export function swapStretches(
	blocks: RuleBlock[],
	a: BlockRef,
	b: BlockRef,
	now = Infinity
): EditResult {
	const ia = find(blocks, a);
	const ib = find(blocks, b);
	if (ia < 0 || ib < 0) return { error: 'That block no longer exists' };
	const [i, j] = ia < ib ? [ia, ib] : [ib, ia];
	if (i === j) return { changes: [] };
	const seg = blocks.slice(i, j + 1);
	if (seg.some((s) => s.running)) return { error: 'The running block cannot be moved' };
	if (seg.some((s) => s.continued)) return { error: 'A block from the day before is edited there' };
	const gaps = seg.slice(1).map((s, k) => Math.max(0, s.start - occ(seg[k])));
	const order = seg.map((_, k) => k);
	[order[0], order[order.length - 1]] = [order[order.length - 1], order[0]];
	let cursor = seg[0].start;
	const changes: StretchChange[] = [];
	order.forEach((k, p) => {
		const s = seg[k];
		const end = cursor + (occ(s) - s.start);
		if (cursor !== s.start || end !== occ(s)) {
			const moved = change(s, cursor, cursor + (s.end - s.start));
			changes.push(occ(s) > s.end ? { ...moved, planEnd: end } : moved);
		}
		cursor = end + (gaps[p] ?? 0);
	});
	if (changes.some((c) => c.end > now))
		return { error: 'Tracked time cannot be moved into the future' };
	return { changes: joinTouching(blocks, changes) };
}

/** The spawned stretch of a task with no time left to track (tracked >= plan). */
export const FALLBACK_STRETCH = 15 * MINUTE;

/**
 * Places a task's remaining time on the timeline: in the past a tracked stretch, at or after `now` one
 * fully planned block (`planTask`). Mirrors `place_task` in timeline/place.rs, which holds the rule text;
 * `src-tauri/src/timeline/cases.json` is the shared contract both are tested against.
 */
export function placeTask(
	blocks: RuleBlock[],
	taskId: string,
	remaining: number,
	at: number,
	now: number
): EditResult {
	if (at >= now) return planTask(blocks, taskId, remaining, at, now);
	const own = blocks.some((b) => b.running && b.taskId === taskId);
	const hit = blocks.find((b) => b.start <= at && at < occ(b));
	const wallAfter = (from: number) =>
		blocks.find((b) => b.start > from && (b.running || !b.isBreak))?.start ?? Infinity;
	const len = remaining > 0 ? remaining : FALLBACK_STRETCH;
	// The planned part of a block is taken.
	if (hit && at >= hit.end) return { error: 'That time is taken' };
	let start = at;
	let limit: number;
	let stolen: RuleBlock | undefined;
	if (!hit) {
		if (own) return { error: 'The task is already running' };
		limit = Math.min(start + len, wallAfter(start));
	} else if (hit.running) {
		return { error: 'That time is taken' };
	} else if (hit.isBreak) {
		// A break goes whole to the task dropped on it (it joins the running one's block).
		start = hit.start;
		limit = hit.end;
	} else if (own) {
		return { error: 'The task is already running' };
	} else if (remaining <= 0 && hit.taskId !== taskId && !hit.continued) {
		// Starts at the drop and takes a quarter hour from the stretch, at most to its end.
		stolen = hit;
		limit = Math.min(start + FALLBACK_STRETCH, hit.end);
	} else {
		return { error: 'That time is taken' };
	}
	const caps = [limit, dayEndOf(start)];
	const running = !blocks.some((b) => b.running) && now <= Math.min(...caps);
	const end = running ? now : Math.min(...caps, now);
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

/**
 * Moves the planned end of `target` (the right edge of a planned part: only planned time changes, never
 * tracked time) toward `to`: mirrors `resize_planned` in timeline.rs (cases in `cases.json`). It snaps to
 * the whole 5 minutes and the next block's start, may lie in the future, stays inside the block's day
 * and never reaches the next block; at or before the tracked end it clears the plan (`planEnd: null`);
 * a fully planned block keeps a minute. Refused for the running block.
 */
export function resizePlannedEnd(blocks: RuleBlock[], target: BlockRef, to: number): EditResult {
	const i = find(blocks, target);
	if (i < 0) return { error: 'That block no longer exists' };
	const b = blocks[i];
	if (b.running) return { error: 'The running block has nothing saved to plan after yet' };
	const n = blocks[i + 1];
	const lo = b.end > b.start ? b.end : b.start + MIN_BLOCK;
	const hi = n ? n.start : dayEndOf(b.start);
	if (lo > hi) return { error: 'There is no room there' };
	const at = pick(to, lo, hi, [[lo, 2], [hi, 2], ...(n ? ([[n.start, 0]] as Stop[]) : [])]);
	const planEnd = at > b.end ? at : null;
	if ((planEnd ?? b.end) === occ(b)) return { changes: [] };
	return { changes: [{ ...change(b, b.start, b.end), planEnd }] };
}

/**
 * Plans a task in the future, at or after `now`: the span `at..end` lasts the task's remaining time (a
 * quarter hour when none is left), stopping at the next block's start or the day's end. Refused where a
 * block (planned part included) occupies `at` or less than a minute is free. Mirrors `plan_task` (the
 * span it passes to `add_planned`); the task's planned time does not change.
 */
export function planTask(
	blocks: RuleBlock[],
	taskId: string,
	remaining: number,
	at: number,
	now: number
): EditResult {
	if (at < now) return { error: 'Planned time starts now or later' };
	if (blocks.some((b) => b.start <= at && at < occ(b))) return { error: 'That time is taken' };
	const wall = blocks.find((b) => b.start > at)?.start ?? Infinity;
	const end = Math.min(at + (remaining > 0 ? remaining : FALLBACK_STRETCH), wall, dayEndOf(at));
	if (end - at < MIN_BLOCK) return { error: 'There is no room there' };
	return addPlanned(blocks, taskId, at, end, now);
}

/**
 * Sets the tracked range `start..end` of a block (`set_tracked_range`, the reference): exactly, no snapping
 * or stealing, on the block's day, by `now`, a minute long (or empty for a block planned beyond it) and
 * clear of the neighbours' occupied ranges (an overlap already there is left alone). The planned end stays
 * unless the new end reaches it. Refused for the running block.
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
	const prev = blocks[i - 1];
	const next = blocks[i + 1];
	if (
		(prev && start < Math.min(occ(prev), b.start)) ||
		(next && occupied > Math.max(next.start, planEnd))
	)
		return { error: 'That range overlaps another block' };
	return { changes: [{ ...change(b, start, end), planEnd: planned ? planEnd : null }] };
}

/**
 * Adds a fully planned block for a task (`add_planned`): `start..end` from `now` on, within one day, at
 * least a minute long and free of every block's occupied range.
 */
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

/**
 * The duration (hours) of a task at rest after a timeline edit: it keeps its plan `duration` (planned
 * segments never change it, planned time need not be on the timeline), raised to its tracked time,
 * exactly, when that grew past it. Mirrors `Task::fit_duration` in store.rs (cases with `minutes` in
 * `cases.json`).
 */
export function fitDuration(duration: number, trackedSecs: number): number {
	return Math.max(duration, trackedSecs / 3600);
}
