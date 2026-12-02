export type TaskStatus = 'todo' | 'in-progress' | 'done' | 'no-status';

export interface Tag {
	id: string;
	name: string;
	/** Nord swatch name, e.g. "nord11" */
	color: string;
	/** Tasks carrying a tag with this off are left out of time totals (always off for Break). */
	track: boolean;
}

export type PropertyType = 'text' | 'number' | 'date' | 'checkbox';

export interface CustomProperty {
	id: string;
	name: string;
	type: PropertyType;
	/** string for text and date, number or null for number, boolean for checkbox */
	value: string | number | boolean | null;
}

export interface Task {
	id: string;
	title: string;
	/** YYYY-MM-DD; null = undated, shown on Today until given a date */
	date: string | null;
	/** Decimal hours */
	duration: number;
	status: TaskStatus;
	tagIds: string[];
	description: string;
	customProperties: CustomProperty[];
	/** RFC 3339 */
	completedAt: string | null;
	createdAt: string;
	updatedAt: string;
	/** Its duration is time actually tracked; starting it again continues from there */
	tracked: boolean;
	/** The exact seconds tracked on it; `duration` is this rounded to the minute */
	trackedSecs: number;
	/** The stretches of time it was tracked in, oldest first (older tracked time has none); their sum is at most `trackedSecs` */
	stretches: Stretch[];
}

/** One stretch of tracked time; RFC 3339 local times */
export interface Stretch {
	start: string;
	end: string;
	/** End of the planned range `start..planEnd`, only when it reaches past `end` (equal start and end = fully planned); missing in older files */
	planEnd?: string;
}

export interface NewTask {
	title: string;
	date: string | null;
	duration: number;
	status: TaskStatus;
	tagIds: string[];
}

export interface Timer {
	taskId: string;
	plannedSecs: number;
	elapsedSecs: number;
	/** A break: `taskId` is then the break task. */
	isBreak: boolean;
	/** The task that resumes when the break ends; null if nothing was tracked before it. */
	resumeTaskId: string | null;
	/**
	 * The open block continues a saved stretch of the task (`Timer::continues`, decided once by
	 * `blocks::continues` when the timer starts or its open start moves); absent counts as false.
	 */
	continues?: boolean;
}

export interface DayTracker {
	/** Local YYYY-MM-DD */
	date: string;
	/** RFC 3339, rounded down to the minute */
	startedAt: string;
	/** RFC 3339 while the day is stopped (day button) or frozen (interrupted tracking); null while it runs */
	frozenSince: string | null;
}

export interface PopupMonitor {
	name: string;
	width: number;
	height: number;
	primary: boolean;
	chosen: boolean;
}

export interface LogEntry {
	/** RFC 3339 */
	time: string;
	level: string;
	source: 'main' | 'popup' | 'backend' | 'system';
	message: string;
}

/** A problem the backend wants the user to see; extend the union for new kinds. */
export type Oops =
	| { kind: 'corruptData'; path: string; reason: string }
	| {
			kind: 'interruptedTracking';
			taskId: string;
			title: string;
			stoppedAt: string;
			elapsedSecs: number;
	  };

/** One day of a cross-day task (every task with the same title key), as `get_task_days` lists it. */
export interface TaskDay {
	id: string;
	date: string | null;
	status: TaskStatus;
	trackedSecs: number;
	duration: number;
	description: string;
	tagIds: string[];
}
