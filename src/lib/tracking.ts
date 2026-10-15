import { updateTask } from '$lib/api';
import { isBreakTagName } from '$lib/constants';
import { clock } from '$lib/dates';
import type { DayTracker, Tag, Task, Timer } from '$lib/types';
import { overrunHours, QUARTER_SECS } from '$lib/utils';

/** The step of the quick duration buttons (also the shortest duration), in hours. */
export const DURATION_STEP = QUARTER_SECS / 3600;

export type BreakBoxAction = 'resume' | 'start-day' | 'pause' | 'add-break' | 'none';

/** What a click on the break box does. During a break with a task to return to: resume it; with none: nothing (the box is disabled). Not started: Start day (begins with a break). Timing a task: pause it into a break. Else add a break now. */
export function breakBoxAction(timer: Timer | null, running: boolean): BreakBoxAction {
	if (canResume(timer)) return 'resume';
	if (timer?.isBreak) return 'none';
	if (!running) return 'start-day';
	if (timer) return 'pause';
	return 'add-break';
}

/** The duration steppers show for a running task, including one past its planned time (overtime); not on a break or without a timer. */
export function canAdjustDuration(view: TimerView): boolean {
	return view.tracking || view.overTime;
}

/** Saves a new duration (hours) for the running task; the running timer follows the task's duration. */
export function setRunningDuration(task: Task, duration: number): void {
	updateTask({ ...task, duration });
}

export type TimerAction = 'start' | 'pause' | 'resume';

/** Whether a break can be ended by Resume: only when it has a task to return to. */
export function canResume(timer: Timer | null): boolean {
	return !!timer?.isBreak && timer.resumeTaskId !== null;
}

/** Which button a task's timer control shows; null when there is nothing to offer. */
export function timerAction(
	task: Pick<Task, 'id' | 'status'>,
	timer: Timer | null
): TimerAction | null {
	if (timer?.taskId === task.id) return currentTimerAction(timer);
	return task.status !== 'done' ? 'start' : null;
}

/** Which button the current timer's control shows (pause it, or resume from a break); null when there is nothing to resume. */
export function currentTimerAction(timer: Timer | null): TimerAction | null {
	if (!timer) return null;
	if (!timer.isBreak) return 'pause';
	return canResume(timer) ? 'resume' : null;
}

/** `value` one step longer (direction 1) or shorter (-1), never below `min`. */
export function stepDuration(value: number, direction: -1 | 1, min: number): number {
	return Math.max(min, value + direction * DURATION_STEP);
}

/** Whether today's tracking is on: started and not stopped (or frozen by an interruption). */
export function dayRunning(day: DayTracker | null): boolean {
	return !!day && !day.frozenSince;
}

/** What the timer looks like, in the popup and in the main window alike. */
export interface TimerView {
	/** A break: it counts up on its break task and is never "tracking". */
	onBreak: boolean;
	/** Green: a task is being timed within its planned time. Otherwise red (break, over time). */
	tracking: boolean;
	/** The bar's fill: a break fills every 15 minutes, a task its planned time (past 1 it overflows). */
	value: number;
	/** A task is running past its planned time (never a break). */
	overTime: boolean;
}

export function timerView(timer: Timer | null): TimerView {
	const onBreak = !!timer?.isBreak;
	const tracking = !!timer && !onBreak && timer.elapsedSecs < timer.plannedSecs;
	const value = !timer
		? 0
		: onBreak
			? (timer.elapsedSecs % QUARTER_SECS) / QUARTER_SECS
			: timer.elapsedSecs / (timer.plannedSecs || 1);
	return { onBreak, tracking, value, overTime: !!timer && !onBreak && !tracking };
}

/** The time of `iso`, prefixed with its date when it is not the same day as `now`. */
export function stoppedAtLabel(iso: string, now: Date): string {
	const at = new Date(iso);
	const time = clock(at);
	return at.toDateString() === now.toDateString() ? time : `${at.toLocaleDateString()} ${time}`;
}

/** Hours between `iso` and `nowMs`. */
export function hoursSince(iso: string, nowMs: number): number {
	return (nowMs - new Date(iso).getTime()) / 3600000;
}

/** Whether the popup shows itself now: not tracking, or tracking a task it has not yet shown for. */
export function popupShouldShow(
	tracking: boolean,
	taskId: string | undefined,
	shownFor: string | undefined
): boolean {
	return !tracking || taskId !== shownFor;
}

/** Whether the popup's idle countdown to hide runs: only while tracking and nothing is being typed. */
export function popupIdleHides(tracking: boolean, typed: string): boolean {
	return tracking && typed === '';
}

/** What a new task started from the popup gets: it began when the previous one ran out, if it overran. */
export function newTaskTiming(timer: Timer | null): { overrunSecs: number; duration: number } {
	const overrunSecs =
		timer && !timer.isBreak && timer.elapsedSecs > timer.plannedSecs
			? timer.elapsedSecs - timer.plannedSecs
			: 0;
	return { overrunSecs, duration: overrunSecs ? overrunHours(overrunSecs) : DURATION_STEP };
}

/** The tags of the most recently used tasks (newest first, no duplicates, never the Break tag), at most `limit`: the popup's quick picks. */
export function recentTags(tasks: Task[], tags: Tag[], limit = 4): Tag[] {
	const stamp = (t: Task) => Date.parse(t.updatedAt) || 0;
	const out: Tag[] = [];
	for (const task of [...tasks].sort((a, b) => stamp(b) - stamp(a))) {
		for (const id of task.tagIds) {
			const tag = tags.find((t) => t.id === id);
			if (tag && !isBreakTagName(tag.name) && !out.includes(tag)) out.push(tag);
			if (out.length >= limit) return out;
		}
	}
	return out;
}
