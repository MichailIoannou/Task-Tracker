// A fake Tauri backend that lives inside the page, so the real frontend runs in a plain browser.
//
// `installFakeBackend` is serialised by Playwright (`page.addInitScript`) and runs in the page before
// any app code, so it must stay self-contained: no imports, no references to the outer scope.
// It fakes what `@tauri-apps/api` reads, the same way `@tauri-apps/api/mocks` does (`mockIPC` with
// `shouldMockEvents`, plus `mockWindows`), but inlined because the mocks module is not loadable
// before the page's own bundle: `window.__TAURI_INTERNALS__` (invoke, transformCallback,
// unregisterCallback, runCallback, metadata) and `window.__TAURI_EVENT_PLUGIN_INTERNALS__`.
//
// It is test support, not a second backend: no persistence, no rounding rules, no midnight logic.

import type { DayTracker, Tag, Task, Timer } from '../src/lib/types';
import type { EditResult, RuleBlock } from '../src/lib/timelineRules';

export interface Fixture {
	tasks: Task[];
	tags: Tag[];
	day?: DayTracker | null;
}

export interface FakeOptions {
	/** Local YYYY-MM-DD; what "today" means for new tasks, breaks and the day tracker. */
	today: string;
	/** Count the running timer up once a second. Off by default so screenshots are stable. */
	tick?: boolean;
	/** Window label this page claims to be. */
	label?: string;
}

/** What `window.__fake` gives a test. Everything is a live reference into the fake's state. */
export interface FakeHandle {
	tasks: Task[];
	tags: Tag[];
	timer: Timer | null;
	day: DayTracker | null;
	/** Every command the page invoked, in order (plugin:event traffic left out). */
	calls: { cmd: string; args: Record<string, unknown> }[];
	logs: unknown[];
	/** What the system file pickers return (null: cancelled); set it before clicking. */
	dialog: { open: string | null; save: string | null };
	/** Emit a backend event to the page's listeners. */
	emit(event: string, payload?: unknown): void;
}

export const BREAK_TAG_ID = 'tag-break';

export function emptyFixture(): Fixture {
	return {
		tasks: [],
		tags: [{ id: BREAK_TAG_ID, name: 'Break', color: 'nord3', track: false }]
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
			{ id: BREAK_TAG_ID, name: 'Break', color: 'nord3', track: false },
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
				title: 'Break',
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

	let minSegmentSecs = 60;
	let nativeDecorations = true;
	const state = {
		tasks: clone(fixture.tasks) as Task[],
		tags: clone(fixture.tags) as Tag[],
		timer: null as Timer | null,
		day: clone(fixture.day ?? null) as DayTracker | null,
		calls: [] as { cmd: string; args: Record<string, unknown> }[],
		logs: [] as unknown[],
		dialog: { open: null, save: null } as { open: string | null; save: string | null }
	};
	if (!state.tags.some((t) => t.name === 'Break'))
		state.tags.unshift({ id: 'tag-break', name: 'Break', color: 'nord3', track: false });
	const breakTag = () => state.tags.find((t) => t.name === 'Break')!;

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
	// Rust: `round_quarter_secs` (timer.rs), durations are kept to the quarter hour.
	const QUARTER_SECS = 900;
	// Rust: `START_SLACK_SECS` (day.rs), the day's start moves only when a block is further off than this.
	const DAY_START_SLACK_MS = 1000;
	const NORD_COLORS = [
		'nord7',
		'nord8',
		'nord9',
		'nord10',
		'nord11',
		'nord12',
		'nord13',
		'nord14',
		'nord15'
	];
	const find = (id: string) => state.tasks.find((t) => t.id === id);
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
			frozenSecs: 0,
			frozenSince: null
		};
		announceDay();
	}

	// `carried`: seconds of a session under the minimum that the break starts with (`begin_break`).
	function beginBreak(resumeTaskId: string | null, carried = 0) {
		const brk = createTask({
			title: 'Break',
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
	// `window.__timelineRules` by `e2e/fake/timelineRules.ts`); every saved stretch is a block and
	// the last stretch of the timed task stands for the running block.
	// Differs from Rust's `blocks()`: there the open block is derived from the timer (it starts at
	// now - (elapsed - tracked)) and a stretch is written only when the timer stops. Here nothing is
	// written when a timer starts, so the timed task's last saved stretch stands in for the open
	// block. Enough for the specs: they edit saved stretches, and `applyChanges` moves the timer's
	// elapsed with them, as `settle` does. No spec drags the running block.
	const rules = () => w.__timelineRules as typeof import('../src/lib/timelineRules');
	const blocksOf = (onDayOf?: string): (RuleBlock & { task: Task; i: number })[] =>
		state.tasks
			.flatMap((task) =>
				task.stretches.map((st, i) => ({
					task,
					i,
					taskId: task.id,
					start: Date.parse(st.start),
					end: Date.parse(st.end),
					running: state.timer?.taskId === task.id && i === task.stretches.length - 1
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
			const b = all.find((k) => k.taskId === c.taskId && k.start === c.from)!;
			if (c.removed) {
				// Consumed: the stretch goes (below, once every index is used), its length is lost.
				delta.set(b.task, (delta.get(b.task) ?? 0) - (b.end - b.start) / 1000);
				gone.push(b);
				continue;
			}
			delta.set(b.task, (delta.get(b.task) ?? 0) + (c.end - c.start - (b.end - b.start)) / 1000);
			b.task.stretches[b.i] = {
				start: new Date(c.start).toISOString(),
				end: new Date(c.end).toISOString()
			};
		}
		for (const b of gone.sort((m, n) => n.i - m.i)) b.task.stretches.splice(b.i, 1);
		for (const [task, secs] of delta) {
			task.stretches.sort((m, n) => Date.parse(m.start) - Date.parse(n.start));
			if (secs) adjustTracked(task, secs);
			settleTask(task);
		}
		// The day starts where its first block starts, earlier or later (as Store::trim_day_start does;
		// the late-start lead-in `late_secs` is not modelled).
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
	const settleTask = (task: Task) => {
		task.updatedAt = now();
		emit('task-updated', task);
	};
	const adjustTracked = (task: Task, deltaSecs: number) => {
		task.trackedSecs = Math.max(0, task.trackedSecs + deltaSecs);
		// `settle`: a timed task keeps its plan, and its elapsed time follows the change.
		if (state.timer?.taskId === task.id) {
			state.timer.elapsedSecs = Math.max(0, state.timer.elapsedSecs + deltaSecs);
			announceTimer();
		} else task.duration = Math.round(task.trackedSecs / QUARTER_SECS) * 0.25;
	};

	const handlers: Record<string, (a: any) => unknown> = {
		get_tasks: () => clone(state.tasks),
		create_task: ({ task }) => createTask({ ...task }),
		update_task: ({ task }) => {
			const i = state.tasks.findIndex((t) => t.id === task.id);
			if (i < 0) throw `task ${task.id} not found`;
			const done = task.status === 'done' && !task.completedAt;
			state.tasks[i] = { ...task, updatedAt: now(), completedAt: done ? now() : task.completedAt };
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
				color: NORD_COLORS[state.tags.length % NORD_COLORS.length],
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
				state.tags[i].name === 'Break' ? { ...tag, name: 'Break', track: false } : tag;
			emit('tags-changed');
			return clone(state.tags[i]);
		},
		delete_tag: ({ id }) => {
			if (state.tags.find((t) => t.id === id)?.name === 'Break')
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
			const micro =
				session !== null && session < minSegmentSecs && !task.tagIds.includes(breakTag().id);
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
			if (task.tagIds.includes(breakTag().id)) {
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
				plannedSecs: Math.round((task.duration || 25 / 60) * 3600) + extra,
				elapsedSecs: (task.tracked ? task.trackedSecs : (elapsedSecs ?? 0)) + extra,
				isBreak: false,
				resumeTaskId: null
			};
			announceTimer();
		},
		pause_timer: () => {
			const running = state.timer;
			if (!running || running.isBreak) return;
			// A session under the minimum is not credited: its seconds start the break (`pause_timer_with`).
			const session = sessionSecs(running);
			beginBreak(running.taskId, session < minSegmentSecs ? session : 0);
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

		resize_stretch: ({ taskId, stretchStart, edge, to, steal }) =>
			applyChanges(
				rules().resizeStretches(
					blocksOf(stretchStart),
					{ taskId, start: Date.parse(stretchStart) },
					edge,
					Date.parse(to),
					Date.now(),
					steal ?? true
				)
			),
		move_stretch: ({ taskId, stretchStart, toStart }) =>
			applyChanges(
				rules().moveStretch(
					blocksOf(stretchStart),
					{ taskId, start: Date.parse(stretchStart) },
					Date.parse(toStart),
					Date.now()
				)
			),
		swap_stretches: ({ a, b }) =>
			applyChanges(
				rules().swapStretches(
					blocksOf(a.stretchStart),
					{ taskId: a.taskId, start: Date.parse(a.stretchStart) },
					{ taskId: b.taskId, start: Date.parse(b.stretchStart) }
				)
			),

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

		// Harmless stubs.
		show_popup: () => null,
		get_popup_monitors: () => [
			{ name: 'Fake monitor', width: 1920, height: 1080, primary: true, chosen: true }
		],
		set_popup_monitor: () => null,
		// Applied on start and pause (`micro_session`). Rust clamps the stored value to 3600 s (settings.rs); this does not.
		get_min_segment_secs: () => minSegmentSecs,
		set_min_segment_secs: (a) => void (minSegmentSecs = Number(a.secs)),
		get_native_decorations: () => nativeDecorations,
		get_window_decorated: () => nativeDecorations, // the window follows at once (not Wayland)
		set_native_decorations: (a) => void (nativeDecorations = Boolean(a.on)),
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
		return handler(args);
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
		get timer() {
			return state.timer;
		},
		get day() {
			return state.day;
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
