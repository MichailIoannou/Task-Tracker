// A fake Tauri backend that lives inside the page, so the real frontend runs in a plain browser.
//
// `installFakeBackend` is serialised by Playwright (`page.addInitScript`) and runs in the page before
// any app code, so it must stay self-contained: no imports, no references to the outer scope.
// It fakes what `@tauri-apps/api` reads, the same way `@tauri-apps/api/mocks` does (`mockIPC` with
// `shouldMockEvents`, plus `mockWindows`), but inlined because the mocks module is not loadable
// before the page's own bundle: `window.__TAURI_INTERNALS__` (invoke, transformCallback,
// unregisterCallback, runCallback, metadata) and `window.__TAURI_EVENT_PLUGIN_INTERNALS__`.
//
// It is test support, not a second backend: no persistence (state lives in the page and starts from the fixture).
// It does keep planned durations to the minute, as Rust's `round_minute_secs` does, except after a
// timeline edit (Rust's `Task::fit_duration`: the plan stays, raised to the tracked time, exactly, when that
// grew past it; planned segments never change it).
//
// Known differences from the real Rust backend (src-tauri/src/):
// - `add_break_at` does not move the day's start as `applyChanges` does.
// - `place_task_at` starts no timer and no day, where Rust's `place_task` begins timing when the rules say `running`.
// - The window frame follows the setting at once on every platform. Rust does so only where the platform
//   allows (not Wayland, not the phone); elsewhere the change waits for the next start (settings.rs).
// - No crediting on a normal task switch or on pause: the session is not credited to the task it leaves
//   (tracking.rs `start_timer_with`, `pause_timer_with`).
// - No midnight rollover: a timer running past midnight is not split (day.rs `roll_over`).
// - No normalise pass: timeline edits do join touching stretches (through the shared rules), but other edits do not, and the day start is trimmed but the late-start lead-in (`late_secs`) is not kept
//   (changes.rs `normalise`, which the Rust `apply` runs after every operation).
// - Cross-day operations announce no timer change for a renamed timed task and log nothing (crossday.rs `record`).
// - Undo / redo (history.rs) is a plain snapshot of tasks, tags, hidden titles, day and timer, recorded by the
//   `DATA_COMMANDS` list below when a command changed any of them: no 100-step cap, and the timer comes back
//   as it was (Rust carries the seconds run since into a still-timed task). Settings are not part of it, as in Rust.
// - Nothing is written when a timer starts (Rust writes the open stretch when the timer stops): an edit of
//   an open block with no saved stretch only moves the timer's elapsed time (as Rust's `set_start`).

import type { DayTracker, Tag, Task, Timer } from '../src/lib/types';
import type { EditResult, RuleBlock } from '../src/lib/timelineRules';

export interface Fixture {
	tasks: Task[];
	tags: Tag[];
	/** Title keys hidden from autocomplete (`hiddenTitles` in data.json). */
	hiddenTitles?: string[];
	day?: DayTracker | null;
}

export interface FakeOptions {
	/** Local YYYY-MM-DD; what "today" means for new tasks, breaks and the day tracker. */
	today: string;
	/** Count the running timer up once a second. Off by default so screenshots are stable. */
	tick?: boolean;
	/** Window label this page claims to be. */
	label?: string;
	/** The colours new tags cycle through, in the backend's order (`NEW_TAG_COLORS` in src/lib/tagColors.ts). */
	tagColors: string[];
	/** Stored settings that differ from the defaults (settings.rs `Settings`), e.g. `{ lastSeenVersion: '1.02a' }`. */
	settings?: Record<string, unknown>;
	/** The saved onboarding hints (settings.json `hints`); `null`: none saved yet, as on a fresh install. */
	hints: { on: boolean; seen: string[] } | null;
}

/** What `window.__fake` gives a test. Everything is a live reference into the fake's state. */
export interface FakeHandle {
	tasks: Task[];
	tags: Tag[];
	hiddenTitles: string[];
	timer: Timer | null;
	day: DayTracker | null;
	/** Whether the popup was last told to grow for its hints (`set_popup_expanded`). */
	popupExpanded: boolean;
	/** Every command the page invoked, in order (plugin:event traffic left out). */
	calls: { cmd: string; args: Record<string, unknown> }[];
	logs: unknown[];
	/** What the system file pickers return (null: cancelled); set it before clicking. */
	dialog: { open: string | null; save: string | null };
	/** Emit a backend event to the page's listeners. */
	emit(event: string, payload?: unknown): void;
}

export const BREAK_TAG_ID = 'tag-break';
export const BREAK_TAG_NAME = 'Break';

export function emptyFixture(): Fixture {
	return {
		tasks: [],
		tags: [{ id: BREAK_TAG_ID, name: BREAK_TAG_NAME, color: 'nord3', track: false }]
	};
}

function pad(n: number) {
	return String(n).padStart(2, '0');
}

/** Dates are relative to `today` (local YYYY-MM-DD), so the fixture looks the same on any day. */
export function seedFixture(today: string): Fixture {
	const at = (key: string, offset: number) => {
		const d = new Date(key + 'T12:00:00');
		d.setDate(d.getDate() + offset);
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
	};
	const monday = at(today, -((new Date(today + 'T12:00:00').getDay() + 6) % 7));
	// Other days of this week (Monday-based), whichever weekday today is.
	const others = [0, 1, 2, 3, 4, 5, 6].map((i) => at(monday, i)).filter((d) => d !== today);
	const stamp = today + 'T09:00:00.000Z';
	let n = 0;
	const task = (p: Partial<Task> & Pick<Task, 'title' | 'status'>): Task => ({
		id: 'task-' + ++n,
		date: today,
		duration: 0.5,
		tagIds: [],
		description: '',
		customProperties: [],
		completedAt: p.status === 'done' ? stamp : null,
		createdAt: stamp,
		updatedAt: stamp,
		tracked: false,
		trackedSecs: 0,
		stretches: [],
		...p
	});
	// Stretches of today, each task's trackedSecs being their sum.
	const span = (from: string, to: string) => ({
		start: `${today}T${from}:00`,
		end: `${today}T${to}:00`
	});
	const longTitle =
		'Prepare the quarterly planning review including budget forecasts, hiring plans and the long list of open risks';
	return {
		tags: [
			{ id: BREAK_TAG_ID, name: BREAK_TAG_NAME, color: 'nord3', track: false },
			{ id: 'tag-work', name: 'Work', color: 'nord10', track: true },
			{ id: 'tag-home', name: 'Home', color: 'nord14', track: true },
			{ id: 'tag-learn', name: 'Learning', color: 'nord15', track: true }
		],
		tasks: [
			task({
				title: 'Write the weekly report',
				status: 'todo',
				date: null,
				duration: 1,
				tagIds: ['tag-work']
			}),
			task({ title: 'Review pull requests', status: 'todo', duration: 1.5, tagIds: ['tag-work'] }),
			task({ title: longTitle, status: 'todo', duration: 2, tagIds: ['tag-work', 'tag-learn'] }),
			task({
				id: 'task-notes',
				title: 'Design notes',
				status: 'in-progress',
				duration: 1.25,
				tagIds: ['tag-learn'],
				tracked: true,
				trackedSecs: 4500,
				stretches: [span('08:15', '09:00'), span('09:15', '09:45')],
				description:
					'# Plan\n\nSome **bold** words and a [link](https://example.com).\n\n- first point\n- second point\n\nA closing paragraph.\n'
			}),
			task({
				title: 'Fix the flaky sync',
				status: 'in-progress',
				duration: 0.75,
				tagIds: ['tag-work'],
				tracked: true,
				trackedSecs: 2700,
				stretches: [span('09:45', '10:30')]
			}),
			task({
				title: 'Buy groceries',
				status: 'done',
				duration: 0.5,
				tagIds: ['tag-home'],
				tracked: true,
				trackedSecs: 1800,
				stretches: [span('10:30', '11:00')]
			}),
			task({
				title: 'Morning email triage',
				status: 'done',
				duration: 0.25,
				tagIds: ['tag-work'],
				tracked: true,
				trackedSecs: 900,
				stretches: [span('08:00', '08:15')]
			}),
			task({
				title: BREAK_TAG_NAME,
				status: 'done',
				duration: 0.25,
				tagIds: [BREAK_TAG_ID],
				tracked: true,
				trackedSecs: 900,
				stretches: [span('09:00', '09:15')]
			}),
			task({ title: 'Read a chapter', status: 'no-status', duration: 0.5, tagIds: ['tag-learn'] }),
			task({
				title: 'Plan the weekend trip with a very long list of things to bring along',
				status: 'no-status',
				date: others[0],
				duration: 3,
				tagIds: ['tag-home']
			}),
			task({
				title: 'Team sync',
				status: 'todo',
				date: others[1],
				duration: 1,
				tagIds: ['tag-work']
			}),
			task({ title: 'Dentist', status: 'todo', date: others[2], duration: 1 }),
			task({
				title: 'Deploy the release',
				status: 'done',
				date: others[3],
				duration: 2,
				tagIds: ['tag-work']
			}),
			task({
				title: 'Gym',
				status: 'in-progress',
				date: others[4],
				duration: 1,
				tagIds: ['tag-home']
			})
		]
	};
}

/** Runs in the page. */
export function installFakeBackend({
	fixture,
	options
}: {
	fixture: Fixture;
	options: FakeOptions;
}): void {
	const w = window as any;
	const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null));
	const now = () => new Date().toISOString();
	// Same id as BREAK_TAG_ID: this function is serialised into the page, which cannot read the module's constants.
	const breakTagId = 'tag-break';
	const breakTagName = 'Break'; // same as BREAK_TAG_NAME, for the same reason

	// The per-device settings (settings.rs `Settings`); `update_settings` clamps as Rust does.
	const settings = {
		popupMonitor: null as string | null,
		minSegmentSecs: 60,
		nativeDecorations: true,
		skipRecentAnimations: true,
		wheelEffect: true,
		dragAsText: false,
		autoBreak: { onLock: true, onIdle: true, idleMins: 10 },
		autoCheckUpdates: true,
		whatsNewAfterUpdate: true,
		// Absent, as on a fresh install: What's new does not open.
		lastSeenVersion: null as string | null,
		updatedFrom: null as string | null,
		skippedVersion: null as string | null,
		hints: clone(options.hints) as { on: boolean; seen: string[] } | null,
		...options.settings
	};
	const state = {
		hiddenTitles: clone(fixture.hiddenTitles ?? []) as string[],
		tasks: clone(fixture.tasks) as Task[],
		tags: clone(fixture.tags) as Tag[],
		timer: null as Timer | null,
		day: clone(fixture.day ?? null) as DayTracker | null,
		calls: [] as { cmd: string; args: Record<string, unknown> }[],
		logs: [] as unknown[],
		dialog: { open: null, save: null } as { open: string | null; save: string | null },
		popupExpanded: false
	};
	if (!state.tags.some((t) => t.name === breakTagName))
		state.tags.unshift({ id: breakTagId, name: breakTagName, color: 'nord3', track: false });
	const breakTag = () => state.tags.find((t) => t.name === breakTagName)!;

	// --- events: the same shape as mockIPC({ shouldMockEvents: true }) ---
	w.__TAURI_INTERNALS__ ??= {};
	w.__TAURI_EVENT_PLUGIN_INTERNALS__ ??= {};
	const I = w.__TAURI_INTERNALS__;
	const callbacks = new Map<number, (data: unknown) => unknown>();
	const listeners = new Map<string, number[]>();
	const registerCallback = (cb: (data: unknown) => unknown, once = false) => {
		const id = crypto.getRandomValues(new Uint32Array(1))[0];
		callbacks.set(id, (data) => {
			if (once) callbacks.delete(id);
			return cb && cb(data);
		});
		return id;
	};
	const emit = (event: string, payload?: unknown) => {
		for (const handler of listeners.get(event) ?? []) {
			// Listeners get a copy, like data that crossed the IPC boundary.
			callbacks.get(handler)?.({ event, id: handler, payload: clone(payload) });
		}
	};
	I.transformCallback = registerCallback;
	I.unregisterCallback = (id: number) => callbacks.delete(id);
	I.runCallback = (id: number, data: unknown) => callbacks.get(id)?.(data);
	I.callbacks = callbacks;
	w.__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener = (_event: string, id: number) =>
		callbacks.delete(id);
	// mockWindows: this page is the "main" window (or the popup, if a test asks).
	const label = options.label ?? 'main';
	I.metadata = {
		currentWindow: { label },
		currentWebview: { windowLabel: label, label }
	};

	// --- the backend ---
	const today = options.today;
	// Rust: `short_break_secs` (day.rs), a break under this is handed to the task started next.
	const SHORT_BREAK_SECS = 450;
	// Rust: `round_minute_secs` (timer.rs), durations are kept to the minute.
	const roundMinuteHours = (secs: number) => Math.round(secs / 60) / 60;
	// Rust `is_break`: a task carrying the Break tag (the fake has one tag, `breakTagId`).
	const isBreakTask = (t: Task) => t.tagIds.includes(breakTagId);
	// Rust: `START_SLACK_SECS` (day.rs), the day's start moves only when a block is further off than this.
	const DAY_START_SLACK_MS = 1000;
	/** Local YYYY-MM-DD of a date. */
	const dateKey = (d: Date) => d.toLocaleDateString('sv-SE');
	const find = (id: string) => state.tasks.find((t) => t.id === id);
	/** Index of the task's stretch starting at `stretchStart` (-1 when there is none). */
	const findStretch = (t: ReturnType<typeof find>, stretchStart: string) =>
		t?.stretches.findIndex((s) => Date.parse(s.start) === Date.parse(stretchStart)) ?? -1;
	/** What a timeline command aims at: the blocks of its day and the reference to its block. */
	const target = ({ taskId, stretchStart }: { taskId: string; stretchStart: string }) =>
		[blocksOf(stretchStart), { taskId, start: Date.parse(stretchStart) }] as const;
	/** The seconds of a task timer's session: its elapsed time, less `backdated`, past the task's credited total (`session_secs`). */
	const sessionSecs = (t: Timer, backdated = 0) =>
		Math.max(0, t.elapsedSecs - backdated - (find(t.taskId)?.trackedSecs ?? 0));
	const announceTimer = () => emit('timer-tick', state.timer);
	const announceDay = () => emit('day-changed', state.day);

	function createTask(p: Partial<Task>): Task {
		const stamp = now();
		const task: Task = {
			id: crypto.randomUUID(),
			title: '',
			date: null,
			duration: 0,
			status: 'todo',
			tagIds: [],
			description: '',
			customProperties: [],
			completedAt: p.status === 'done' ? stamp : null,
			createdAt: stamp,
			updatedAt: stamp,
			tracked: false,
			trackedSecs: 0,
			stretches: [],
			...p
		};
		state.tasks.push(task);
		emit('task-created', task);
		return task;
	}

	function startDayIfNeeded() {
		if (state.day && !state.day.frozenSince) return;
		state.day = {
			date: today,
			startedAt: now(),
			frozenSince: null
		};
		announceDay();
	}

	// `carried`: seconds of a session under the minimum that the break starts with (`begin_break`).
	function beginBreak(resumeTaskId: string | null, carried = 0) {
		const brk = createTask({
			title: breakTagName,
			date: today,
			status: 'in-progress',
			tagIds: [breakTag().id],
			tracked: true
		});
		state.timer = {
			taskId: brk.id,
			plannedSecs: 0,
			elapsedSecs: carried,
			isBreak: true,
			resumeTaskId
		};
	}

	function endBreak() {
		const t = state.timer;
		if (!t?.isBreak) return;
		const brk = find(t.taskId);
		if (brk) {
			brk.status = 'done';
			brk.completedAt = now();
			brk.trackedSecs = t.elapsedSecs;
			emit('task-updated', brk);
		}
		state.timer = null;
	}

	// The timeline commands apply the shared rules (`src/lib/timelineRules.ts`, injected as
	// `window.__timelineRules` by `e2e/fake/timelineRules.ts`); every stretch is a block and
	// the timed task's open block is derived from the timer by the same rule as the app's (`taskSpans`).
	// The open-block rule itself is owned by `blocks()` in src-tauri/src/blocks.rs.
	const rules = () => w.__timelineRules as typeof import('../src/lib/timelineRules');
	// Keeps a task's stretches in order: `taskSpans` continues the timed task's last stretch touching the timer's start into the running block.
	const sortStretches = (task: Task) =>
		task.stretches.sort((m, n) => Date.parse(m.start) - Date.parse(n.start));
	const blocksOf = (onDayOf?: string): (RuleBlock & { task: Task; i: number })[] =>
		state.tasks
			.flatMap((task) =>
				rules()
					.taskSpans(task, state.timer, Date.now())
					.map((s, i) => ({
						task,
						i,
						taskId: task.id,
						start: s.start,
						end: s.end,
						...(s.planEnd && s.planEnd > s.end ? { planEnd: s.planEnd } : {}),
						isBreak: isBreakTask(task),
						running: s.running,
						solidEnd: s.solidEnd
					}))
			)
			.filter(
				(b) => !onDayOf || new Date(b.start).toDateString() === new Date(onDayOf).toDateString()
			)
			.sort((a, b) => a.start - b.start || a.end - b.end);
	/** Writes the changed stretches back and settles each task by the seconds its stretches changed. */
	const applyChanges = (res: EditResult) => {
		if ('error' in res) throw res.error;
		const all = blocksOf();
		const delta = new Map<Task, number>();
		const gone: typeof all = [];
		for (const c of res.changes) {
			if (c.added) {
				// A new stretch for its task (`placeTask`; a fully planned one in the future).
				const o = find(c.taskId)!;
				o.stretches.push({
					start: new Date(c.start).toISOString(),
					end: new Date(c.end).toISOString(),
					...(c.planEnd ? { planEnd: new Date(c.planEnd).toISOString() } : {})
				});
				delta.set(o, (delta.get(o) ?? 0) + (c.end - c.start) / 1000);
				continue;
			}
			// The open block's start is derived from the clock, which has moved on since the rule ran: a start
			// within a few seconds names it (as Rust's `find`, `RUNNING_SLACK_MS`).
			const b = all.find(
				(k) =>
					k.taskId === c.taskId &&
					(k.start === c.from || (k.running && Math.abs(k.start - c.from) <= 3000))
			);
			// A placed stretch joined into the running block of its task (`joinTouching`) was never saved:
			// the running block's own change below carries its time.
			if (!b) continue;
			if (c.removed) {
				// Consumed: the stretch goes (below, once every index is used), its length is lost.
				delta.set(b.task, (delta.get(b.task) ?? 0) - (b.end - b.start) / 1000);
				gone.push(b);
				continue;
			}
			const secs = (c.end - c.start - (b.end - b.start)) / 1000;
			if (!b.task.stretches[b.i]) {
				// The open block with nothing saved: only the timer's elapsed time moves (Rust `set_start`).
				if (state.timer?.taskId === b.taskId) {
					state.timer.elapsedSecs = Math.max(0, state.timer.elapsedSecs + secs);
					state.timer.continues = rules().continuesStretch(b.task, c.start);
					announceTimer();
				}
				continue;
			}
			delta.set(b.task, (delta.get(b.task) ?? 0) + secs);
			// The planned end stays with the stretch unless the change sets it (`resizePlannedEnd`).
			const plan =
				c.planEnd === undefined
					? b.task.stretches[b.i].planEnd
					: c.planEnd === null
						? undefined
						: new Date(c.planEnd).toISOString();
			b.task.stretches[b.i] = {
				start: new Date(c.start).toISOString(),
				end: new Date(c.end).toISOString(),
				...(plan && Date.parse(plan) > c.end ? { planEnd: plan } : {})
			};
		}
		for (const b of gone.sort((m, n) => n.i - m.i)) b.task.stretches.splice(b.i, 1);
		for (const [task, secs] of delta) {
			settle(task, secs);
		}
		// The day starts where its first block starts, earlier or later (as Store::trim_day_start does).
		const first = blocksOf(now())[0];
		if (
			state.day &&
			first &&
			Math.abs(Date.parse(state.day.startedAt) - first.start) > DAY_START_SLACK_MS
		) {
			state.day = { ...state.day, startedAt: new Date(first.start).toISOString() };
			announceDay();
		}
	};
	// After a timeline edit of one task: its tracked time moves by `deltaSecs`, its stretches are sorted.
	// A timed task keeps its plan and its elapsed time follows the change; a task at rest is re-fitted
	// (`Task::fit_duration`: it keeps its plan, raised to its tracked time when that grew past it).
	const settle = (task: Task, deltaSecs: number) => {
		const timed = state.timer?.taskId === task.id;
		if (deltaSecs) {
			task.trackedSecs = Math.max(0, task.trackedSecs + deltaSecs);
			if (timed) {
				state.timer!.elapsedSecs = Math.max(0, state.timer!.elapsedSecs + deltaSecs);
				announceTimer();
			}
		}
		sortStretches(task);
		if (!timed) task.duration = rules().fitDuration(task.duration, task.trackedSecs);
		task.updatedAt = now();
		emit('task-updated', task);
	};

	// --- cross-day tasks (crossday.rs) ---
	/** Rust `title_key`: trimmed, inner whitespace collapsed, lower-cased. */
	const titleKey = (title: string) => String(title).trim().replace(/\s+/g, ' ').toLowerCase();
	const members = (key: string) =>
		key ? state.tasks.filter((t) => titleKey(t.title) === key && !isBreakTask(t)) : [];
	/** Undated first, then the newest date (Rust `members_newest_first`). */
	const newestFirst = (list: Task[]) =>
		[...list].sort((a, b) =>
			!a.date || !b.date
				? (a.date ? 1 : 0) - (b.date ? 1 : 0)
				: a.date < b.date
					? 1
					: a.date > b.date
						? -1
						: 0
		);
	const retitle = (list: Task[], title: string) => {
		for (const t of list.filter((t) => t.title !== title)) {
			t.title = title;
			t.updatedAt = now();
			emit('task-updated', t);
		}
	};
	/** Rust `merge_day_twins` (run by `normalise`): a day's same-named tasks become the earliest one. */
	const mergeDayTwins = () => {
		const first = new Map<string, Task>();
		for (const t of [...state.tasks]) {
			if (!t.date || isBreakTask(t)) continue;
			const k = `${t.date}|${t.title.trim().toLowerCase()}`;
			const kept = first.get(k);
			if (kept) handlers.merge_tasks({ keepId: kept.id, absorbedId: t.id });
			else first.set(k, t);
		}
	};
	/** Rust `retitle_everywhere`: `from`'s days and the days of the task already named `title` get `title`; a hidden `from` hands its state to a new name. */
	const retitleEverywhere = (from: string, title: string) => {
		const to = titleKey(title);
		const list = members(from);
		if (to !== from) {
			const target = members(to);
			if (state.hiddenTitles.includes(from)) {
				state.hiddenTitles = state.hiddenTitles.filter((k) => k !== from);
				if (!target.length) state.hiddenTitles.push(to);
				emit('hidden-titles-changed', state.hiddenTitles);
			}
			list.push(...target);
		}
		retitle(list, title);
		mergeDayTwins();
	};

	// --- undo / redo: snapshots of the data, as history.rs keeps (simplified, see the header) ---
	type Snap = {
		tasks: Task[];
		tags: Tag[];
		hiddenTitles: string[];
		day: DayTracker | null;
		timer: Timer | null;
	};
	const snap = (): Snap =>
		clone({
			tasks: state.tasks,
			tags: state.tags,
			hiddenTitles: state.hiddenTitles,
			day: state.day,
			timer: state.timer
		});
	const undoStack: Snap[] = [];
	const redoStack: Snap[] = [];
	// The commands that go through `changes::apply` in Rust and so are recorded there.
	const DATA_COMMANDS = new Set([
		'create_task',
		'update_task',
		'delete_task',
		'merge_tasks',
		'move_task',
		'create_tag',
		'update_tag',
		'delete_tag',
		'start_timer',
		'pause_timer',
		'resume_timer',
		'resize_stretch',
		'move_stretch',
		'delete_stretch',
		'resize_planned_end',
		'set_stretch_range',
		'place_task_at',
		'add_break_at',
		'start_day',
		'stop_day',
		'rename_task_everywhere',
		'merge_tasks_everywhere',
		'split_task_days',
		'set_tag_everywhere',
		'set_task_hidden',
		'apply_batch'
	]);
	/** Swaps the current data with the newest snapshot of `from`, keeping the current one on `to`. */
	const step = (from: Snap[], to: Snap[]) => {
		const target = from.pop();
		if (!target) return false;
		to.push(snap());
		state.tasks = target.tasks;
		state.tags = target.tags;
		state.hiddenTitles = target.hiddenTitles;
		state.day = target.day;
		state.timer = target.timer;
		// Rust's `reload_everything`: the frontend reloads tasks and tags, the day and the timer.
		emit('tags-changed');
		announceDay();
		announceTimer();
		return true;
	};

	const handlers: Record<string, (a: any) => unknown> = {
		get_tasks: () => clone(state.tasks),
		// Mirrors stats.rs: breaks and Track-off tags are left out of the tracked sums.
		get_stats: ({ start, kind }) => {
			const day = (d: Date) => d.toISOString().slice(0, 10);
			const from = new Date(`${start}T00:00:00Z`);
			const to = new Date(from);
			if (kind === 'week') to.setUTCDate(to.getUTCDate() + 6);
			else {
				to.setUTCMonth(to.getUTCMonth() + 1);
				to.setUTCDate(to.getUTCDate() - 1);
			}
			const byDay: { date: string; trackedSecs: number; completed: number }[] = [];
			for (const d = new Date(from); d <= to; d.setUTCDate(d.getUTCDate() + 1))
				byDay.push({ date: day(d), trackedSecs: 0, completed: 0 });
			const stats = {
				start,
				end: day(to),
				trackedSecs: 0,
				plannedSecs: 0,
				completed: 0,
				byTag: [] as { tagId: string | null; trackedSecs: number }[],
				byDay
			};
			const byTag = new Map<string | null, number>();
			for (const t of state.tasks) {
				const row = byDay.find((r) => r.date === t.date);
				if (!row || isBreakTask(t)) continue;
				if (t.status === 'done') (stats.completed++, row.completed++);
				if (t.tagIds.some((id: string) => state.tags.find((g) => g.id === id)?.track === false))
					continue;
				row.trackedSecs += t.trackedSecs;
				stats.trackedSecs += t.trackedSecs;
				if (!t.tracked) stats.plannedSecs += Math.round(Math.max(0, t.duration) * 3600);
				if (t.trackedSecs > 0)
					for (const id of t.tagIds.length ? t.tagIds : [null])
						byTag.set(id, (byTag.get(id) ?? 0) + t.trackedSecs);
			}
			stats.byTag = [...byTag].map(([tagId, trackedSecs]) => ({ tagId, trackedSecs }));
			stats.byTag.sort((a, b) => b.trackedSecs - a.trackedSecs);
			return stats;
		},
		create_task: ({ task }) => createTask({ ...task }),
		update_task: ({ task }) => {
			const i = state.tasks.findIndex((t) => t.id === task.id);
			if (i < 0) throw `task ${task.id} not found`;
			const done = task.status === 'done' && !task.completedAt;
			// Tracked time and stretches belong to the backend; tracked time is the stretch sum.
			const { trackedSecs, stretches, tracked } = state.tasks[i];
			state.tasks[i] = {
				...task,
				trackedSecs,
				stretches,
				tracked,
				updatedAt: now(),
				completedAt: done ? now() : task.completedAt
			};
			emit('task-updated', state.tasks[i]);
			// The running timer follows its task's duration.
			if (state.timer && !state.timer.isBreak && state.timer.taskId === task.id) {
				state.timer.plannedSecs = Math.round(task.duration * 3600);
				announceTimer();
			}
			return clone(state.tasks[i]);
		},
		delete_task: ({ id }) => {
			state.tasks = state.tasks.filter((t) => t.id !== id);
			emit('task-deleted', id);
			if (state.timer?.taskId === id) {
				state.timer = null;
				announceTimer();
			}
		},
		find_day_twin: ({ id, title }) => {
			const me = find(id);
			if (!me?.date || isBreakTask(me)) return null;
			const name = String(title).trim().toLowerCase();
			const twin = state.tasks.find(
				(t) =>
					t.id !== id &&
					t.date === me.date &&
					t.title.trim().toLowerCase() === name &&
					!isBreakTask(t)
			);
			return twin ? clone(twin) : null;
		},
		merge_tasks: ({ keepId, absorbedId }) => {
			const keep = find(keepId);
			const gone = find(absorbedId);
			if (!keep || !gone || keep === gone) throw `task ${keepId} / ${absorbedId} not found`;
			if (isBreakTask(keep) || isBreakTask(gone)) throw 'breaks cannot be merged';
			const keptSecs = keep.trackedSecs;
			keep.stretches = [...keep.stretches, ...gone.stretches];
			sortStretches(keep);
			keep.trackedSecs += gone.trackedSecs;
			keep.tracked = keep.tracked || gone.tracked;
			keep.tagIds = [...new Set([...keep.tagIds, ...gone.tagIds])];
			keep.description = [keep.description, gone.description].filter((d) => d.trim()).join('\n\n');
			keep.customProperties = [
				...keep.customProperties,
				...gone.customProperties.filter((p) => !keep.customProperties.some((k) => k.id === p.id))
			];
			// Rust: a timer on the absorbed task keeps its plan (the absorbed duration); otherwise a
			// tracked task's duration is re-derived from its tracked time, an untracked one adds up.
			const timer = state.timer;
			let goneTimed = false;
			if (timer) {
				if (timer.taskId === absorbedId) {
					goneTimed = true;
					timer.taskId = keepId;
					timer.elapsedSecs += keptSecs;
					keep.duration = gone.duration;
				} else if (timer.taskId === keepId) timer.elapsedSecs += gone.trackedSecs;
				if (timer.resumeTaskId === absorbedId) timer.resumeTaskId = keepId;
			}
			const timed = goneTimed || (!!timer && timer.taskId === keepId && !timer.isBreak);
			if (!timed) {
				if (keep.tracked) keep.duration = roundMinuteHours(keep.trackedSecs);
				else keep.duration += gone.duration;
			}
			if (timer) announceTimer();
			state.tasks = state.tasks.filter((t) => t !== gone);
			keep.updatedAt = now();
			emit('task-updated', keep);
			emit('task-deleted', absorbedId);
			return clone(keep);
		},
		// Cross-day tasks (crossday.rs): every non-break task with the same title key is one task.
		get_hidden_titles: () => clone(state.hiddenTitles),
		get_task_days: ({ title }) =>
			newestFirst(members(titleKey(title))).map((t) => ({
				id: t.id,
				date: t.date,
				status: t.status,
				trackedSecs: t.trackedSecs,
				duration: t.duration,
				description: t.description,
				tagIds: t.tagIds
			})),
		rename_task_everywhere: ({ title, newTitle }) => {
			const next = String(newTitle).trim();
			if (!next) throw 'a task needs a name';
			const from = titleKey(title);
			const n = members(from).length;
			if (!n) throw `no task named "${String(title).trim()}"`;
			retitleEverywhere(from, next);
			return n;
		},
		merge_tasks_everywhere: ({ keepTitle, absorbedTitle }) => {
			const [keep, gone] = [titleKey(keepTitle), titleKey(absorbedTitle)];
			if (keep === gone) throw 'cannot merge a task into itself';
			const kept = newestFirst(members(keep))[0];
			const n = members(gone).length;
			if (!kept || !n) throw 'no such task';
			retitleEverywhere(gone, kept.title);
			return n;
		},
		split_task_days: ({ ids, newTitle }) => {
			const next = String(newTitle).trim();
			if (!next) throw 'a task needs a name';
			const list = (ids as string[]).map((id) => find(id));
			if (
				!list.length ||
				list.some((t) => !t || isBreakTask(t) || titleKey(t.title) === titleKey(next))
			)
				throw 'cannot split these days off under that name';
			retitle(list as Task[], next);
			mergeDayTwins();
			return list.length;
		},
		set_tag_everywhere: ({ title, tagId, on }) => {
			if (!state.tags.some((g) => g.id === tagId)) throw 'tag not found';
			if (tagId === breakTagId) throw "the Break tag cannot be set on a task's days";
			const list = members(titleKey(title)).filter((t) => t.tagIds.includes(tagId) !== on);
			for (const t of list) {
				t.tagIds = on ? [...t.tagIds, tagId] : t.tagIds.filter((g) => g !== tagId);
				t.updatedAt = now();
				emit('task-updated', t);
			}
			return list.length;
		},
		set_task_hidden: ({ title, hidden }) => {
			const key = titleKey(title);
			if (hidden === state.hiddenTitles.includes(key)) return;
			state.hiddenTitles = hidden
				? [...state.hiddenTitles, key]
				: state.hiddenTitles.filter((k) => k !== key);
			emit('hidden-titles-changed', state.hiddenTitles);
		},
		// batch.rs: the steps run through the single commands' handlers; one failing step puts everything back.
		apply_batch: ({ ops }) => {
			const before = snap();
			const commands: Record<string, string> = {
				update: 'update_task',
				delete: 'delete_task',
				move: 'move_task',
				hide: 'set_task_hidden',
				tag: 'set_tag_everywhere',
				merge: 'merge_tasks_everywhere'
			};
			try {
				for (const { op, ...args } of ops as { op: string }[]) handlers[commands[op]](args);
			} catch (e) {
				state.tasks = before.tasks;
				state.tags = before.tags;
				state.hiddenTitles = before.hiddenTitles;
				state.day = before.day;
				state.timer = before.timer;
				emit('tags-changed');
				throw e;
			}
			return ops.length;
		},
		move_task: ({ id, beforeId }) => {
			const task = find(id);
			if (!task) throw `task ${id} not found`;
			state.tasks = state.tasks.filter((t) => t !== task);
			const at = beforeId ? state.tasks.findIndex((t) => t.id === beforeId) : -1;
			state.tasks.splice(at < 0 ? state.tasks.length : at, 0, task);
			emit(
				'tasks-reordered',
				state.tasks.map((t) => t.id)
			);
		},

		get_tags: () => clone(state.tags),
		create_tag: ({ name }) => {
			const known = state.tags.find((t) => t.name.toLowerCase() === String(name).toLowerCase());
			if (known) return clone(known);
			const tag: Tag = {
				id: crypto.randomUUID(),
				name,
				color: options.tagColors[state.tags.length % options.tagColors.length],
				track: true
			};
			state.tags.push(tag);
			emit('tags-changed');
			return clone(tag);
		},
		update_tag: ({ tag }) => {
			const i = state.tags.findIndex((t) => t.id === tag.id);
			if (i < 0) throw `tag ${tag.id} not found`;
			// Break keeps its name and stays untracked.
			state.tags[i] =
				state.tags[i].name === breakTagName ? { ...tag, name: breakTagName, track: false } : tag;
			emit('tags-changed');
			return clone(state.tags[i]);
		},
		delete_tag: ({ id }) => {
			if (state.tags.find((t) => t.id === id)?.name === breakTagName)
				throw 'The Break tag cannot be deleted';
			state.tags = state.tags.filter((t) => t.id !== id);
			for (const t of state.tasks) t.tagIds = t.tagIds.filter((x) => x !== id);
			emit('tags-changed');
		},

		get_timer: () => clone(state.timer),
		start_timer: ({ taskId, elapsedSecs }) => {
			const task = find(taskId);
			if (!task) throw `task ${taskId} not found`;
			startDayIfNeeded();
			// What the timer was on: a break resumes the task it interrupted.
			const prev = state.timer;
			const resumeTaskId = prev?.isBreak ? prev.resumeTaskId : (prev?.taskId ?? null);
			const short =
				!!prev?.isBreak && prev.taskId !== taskId && prev.elapsedSecs < SHORT_BREAK_SECS;
			// A session under the minimum is not credited to its task: its seconds go to the task started
			// next, as a short break's do (`micro_session`); a Break-tagged task takes none.
			const session =
				prev && !prev.isBreak && prev.taskId !== taskId
					? sessionSecs(prev, elapsedSecs ?? 0)
					: null;
			const micro = session !== null && session < settings.minSegmentSecs && !isBreakTask(task);
			// A short break is absorbed by the task started next: its card goes and its exact seconds move onto that task (`settle_break`).
			const extra = short ? prev!.elapsedSecs : micro ? session! : 0;
			if (short) {
				state.tasks = state.tasks.filter((t) => t.id !== prev!.taskId);
				emit('task-deleted', prev!.taskId);
				state.timer = null;
			} else if (prev?.isBreak) endBreak();
			if (!task.date) {
				task.date = today;
				emit('task-updated', task);
			}
			if (isBreakTask(task)) {
				// A Break-tagged task runs as a break, not as a task.
				task.status = 'in-progress';
				emit('task-updated', task);
				state.timer = {
					taskId,
					plannedSecs: 0,
					elapsedSecs: task.trackedSecs,
					isBreak: true,
					resumeTaskId
				};
				announceTimer();
				return;
			}
			state.timer = {
				taskId,
				// 25 minutes when the task has no plan: `DEFAULT_PLAN_SECS` in day.rs.
				plannedSecs: Math.round((task.duration || 25 / 60) * 3600) + extra,
				elapsedSecs: (task.tracked ? task.trackedSecs : (elapsedSecs ?? 0)) + extra,
				isBreak: false,
				resumeTaskId: null
			};
			// Decided once, from the open start now (`blocks::continues`).
			state.timer.continues = rules().continuesStretch(
				task,
				Date.now() - Math.max(0, state.timer.elapsedSecs - task.trackedSecs) * 1000
			);
			announceTimer();
		},
		pause_timer: () => {
			const running = state.timer;
			if (!running || running.isBreak) return;
			// A session under the minimum is not credited: its seconds start the break (`pause_timer_with`).
			const session = sessionSecs(running);
			beginBreak(running.taskId, session < settings.minSegmentSecs ? session : 0);
			announceTimer();
		},
		resume_timer: () => {
			const t = state.timer;
			if (!t?.isBreak) return;
			const back = t.resumeTaskId ? find(t.resumeTaskId) : undefined;
			// Nothing to return to: the break keeps running.
			if (!back) return;
			endBreak();
			state.timer = {
				taskId: back.id,
				plannedSecs: Math.round(back.duration * 3600),
				elapsedSecs: back.trackedSecs,
				isBreak: false,
				resumeTaskId: null
			};
			announceTimer();
		},

		resize_stretch: ({ block, edge, to, steal }) => {
			const [blocks, at] = target(block);
			return applyChanges(
				rules().resizeStretches(blocks, at, edge, Date.parse(to), Date.now(), steal ?? true)
			);
		},
		move_stretch: ({ block, toStart, steal }) => {
			const [blocks, at] = target(block);
			return applyChanges(
				rules().moveStretch(blocks, at, Date.parse(toStart), Date.now(), steal ?? true)
			);
		},
		delete_stretch: ({ block: { taskId, stretchStart } }) => {
			const t = find(taskId);
			const i = findStretch(t, stretchStart);
			if (!t || i < 0) throw 'That block no longer exists';
			// Only the open block is refused (Rust `saved_not_open`): the stretch it continues, or none.
			if (blocksOf().some((b) => b.task === t && b.i === i && b.running)) {
				throw 'The running block cannot be deleted';
			}
			const [gone] = t.stretches.splice(i, 1);
			settle(t, -(Date.parse(gone.end) - Date.parse(gone.start)) / 1000);
		},
		// Planned time: the planned end follows the shared rules; the other commands are minimal (Rust is the reference).
		resize_planned_end: ({ block, to }) => {
			const [blocks, at] = target(block);
			return applyChanges(rules().resizePlannedEnd(blocks, at, Date.parse(to)));
		},
		set_stretch_range: ({ block, start, end }) => {
			const [blocks, at] = target(block);
			return applyChanges(
				rules().setTrackedRange(blocks, at, Date.parse(start), Date.parse(end), Date.now())
			);
		},

		place_task_at: ({ taskId, at }) => {
			const t = find(taskId);
			if (!t) throw 'That task no longer exists';
			const start = Date.parse(at);
			const res = rules().placeTask(blocksOf(at), taskId, rules().leftMs(t), start, Date.now());
			// The placed task keeps its plan (at least its tracked time): the rest stays off the timeline.
			applyChanges(res);
		},

		// A click on empty space: a new Break task with one stretch (`addBreak`, Rust's `add_break`); at or after now a fully planned one.
		add_break_at: ({ at }) => {
			const start = Date.parse(at);
			const res = rules().addBreak(blocksOf(at), start, Date.now());
			if ('error' in res) throw res.error;
			const stretch = {
				start: new Date(res.start).toISOString(),
				end: new Date(res.planned ? res.start : res.end).toISOString(),
				...(res.planned ? { planEnd: new Date(res.end).toISOString() } : {})
			};
			const brk = createTask({
				title: breakTagName,
				date: dateKey(new Date(start)),
				status: 'done',
				tagIds: [breakTagId],
				stretches: [stretch]
			});
			brk.tracked = !res.planned;
			settle(brk, res.planned ? 0 : (res.end - res.start) / 1000);
		},

		get_day: () => clone(state.day),
		start_day: () => {
			if (state.day && !state.day.frozenSince) return;
			startDayIfNeeded();
			if (!state.timer) beginBreak(null);
			announceTimer();
		},
		stop_day: () => {
			if (!state.day || state.day.frozenSince) return;
			state.timer = null;
			state.day = { ...state.day, frozenSince: now() };
			announceDay();
			announceTimer();
		},

		undo: () => step(undoStack, redoStack),
		redo: () => step(redoStack, undoStack),

		// Harmless stubs.
		show_popup: () => null,
		dismiss_popup: () => null,
		// Only remembered (the page's viewport does not grow): specs read it from `window.__fake.popupExpanded`.
		set_popup_expanded: (a) => void (state.popupExpanded = Boolean(a.expanded)),
		get_popup_shortcut: () => null, // as on Linux: no built-in key
		get_popup_monitors: () => [
			{ name: 'Fake monitor', width: 1920, height: 1080, primary: true, chosen: true }
		],
		set_popup_monitor: () => null,
		get_settings: () => clone(settings),
		// The same clamps as settings.rs `Settings::apply` (minimum segment 0..=3600 s, idle time 1..=240 min).
		update_settings: (a) => {
			const p = a.patch as Partial<typeof settings>;
			const whole = (n: unknown, lo: number, hi: number) =>
				Math.min(hi, Math.max(lo, Math.floor(Number(n))));
			if (p.minSegmentSecs !== undefined)
				settings.minSegmentSecs = whole(p.minSegmentSecs, 0, 3600);
			for (const key of [
				'nativeDecorations',
				'skipRecentAnimations',
				'wheelEffect',
				'dragAsText',
				'autoCheckUpdates',
				'whatsNewAfterUpdate'
			] as const)
				if (p[key] !== undefined) settings[key] = Boolean(p[key]);
			for (const key of ['lastSeenVersion', 'updatedFrom', 'skippedVersion'] as const)
				if (typeof p[key] === 'string') settings[key] = p[key];
			if (p.autoBreak !== undefined)
				settings.autoBreak = { ...p.autoBreak, idleMins: whole(p.autoBreak.idleMins, 1, 240) };
			if (p.hints) settings.hints = clone(p.hints);
			return clone(settings);
		},
		auto_show_popup: () => undefined,
		get_window_decorated: () => settings.nativeDecorations, // the window follows at once (not Wayland)
		log_message: (a) => void state.logs.push({ time: now(), ...a }),
		get_logs: () => clone(state.logs),
		clear_logs: () => void (state.logs = []),
		get_oops: () => [],
		dismiss_oops: () => null,
		resolve_interrupted_tracking: () => null,
		export_data: () => null,
		import_data: () => null,
		export_to_uri: () => null,
		import_from_uri: () => null,

		// Tauri plugins the app touches: the dialog plugin, and window / webview lookups.
		'plugin:dialog|open': () => state.dialog.open,
		'plugin:dialog|save': () => state.dialog.save,
		'plugin:window|get_all_windows': () => [label],
		'plugin:webview|get_all_webviews': () => [{ windowLabel: label, label }],
		'plugin:window|hide': () => null,
		'plugin:window|show': () => null,
		'plugin:window|unminimize': () => null,
		'plugin:window|set_focus': () => null,
		'plugin:window|is_maximized': () => false,
		'plugin:window|minimize': () => null,
		'plugin:window|toggle_maximize': () => null,
		'plugin:window|close': () => null,
		'plugin:window|start_dragging': () => null,
		'plugin:window|start_resize_dragging': () => null,
		'plugin:webview|set_webview_focus': () => null
	};

	I.invoke = async (cmd: string, args: any = {}) => {
		// The event plugin: listen / unlisten / emit / emit_to, as `shouldMockEvents` does.
		if (cmd === 'plugin:event|listen') {
			const list = listeners.get(args.event) ?? [];
			list.push(args.handler);
			listeners.set(args.event, list);
			return args.handler;
		}
		if (cmd === 'plugin:event|unlisten') {
			const list = listeners.get(args.event) ?? [];
			const i = list.indexOf(args.eventId);
			if (i >= 0) list.splice(i, 1);
			return null;
		}
		if (cmd === 'plugin:event|emit') return void emit(args.event, args.payload);
		if (cmd === 'plugin:event|emit_to') {
			// Only this window exists, so a message to its label (or to everyone) is delivered here.
			const to = args.target?.label;
			if (!to || to === label) emit(args.event, args.payload);
			return null;
		}
		state.calls.push({ cmd, args: clone(args) });
		const handler = handlers[cmd];
		if (!handler) throw `fake backend: no handler for command "${cmd}"`;
		// A real command reports errors as a rejected string.
		if (!DATA_COMMANDS.has(cmd)) return handler(args);
		const before = snap();
		const result = handler(args);
		// Recorded only when something changed, as `changes::apply` drops a no-op's snapshot.
		if (JSON.stringify(before) !== JSON.stringify(snap())) {
			undoStack.push(before);
			redoStack.length = 0;
		}
		return result;
	};

	if (options.tick) {
		setInterval(() => {
			if (!state.timer) return;
			state.timer.elapsedSecs += 1;
			announceTimer();
		}, 1000);
	}

	w.__fake = {
		get tasks() {
			return state.tasks;
		},
		get tags() {
			return state.tags;
		},
		get hiddenTitles() {
			return state.hiddenTitles;
		},
		get timer() {
			return state.timer;
		},
		get day() {
			return state.day;
		},
		get popupExpanded() {
			return state.popupExpanded;
		},
		get calls() {
			return state.calls;
		},
		get logs() {
			return state.logs;
		},
		dialog: state.dialog,
		emit
	} satisfies FakeHandle;
}
