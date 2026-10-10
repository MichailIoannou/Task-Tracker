import type { DayTracker, Task, Timer } from '$lib/types';
import { overrunHours } from '$lib/utils';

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
	if (timer?.taskId === task.id) {
		if (!timer.isBreak) return 'pause';
		return canResume(timer) ? 'resume' : null;
	}
	return task.status !== 'done' ? 'start' : null;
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
}

export function timerView(timer: Timer | null): TimerView {
	const onBreak = !!timer?.isBreak;
	const tracking = !!timer && !onBreak && timer.elapsedSecs < timer.plannedSecs;
	const value = !timer
		? 0
		: onBreak
			? (timer.elapsedSecs % 900) / 900
			: timer.elapsedSecs / (timer.plannedSecs || 1);
	return { onBreak, tracking, value };
}

/** 24-hour HH:MM clock label for a date. */
export function clock(d: Date): string {
	return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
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
	return { overrunSecs, duration: overrunSecs ? overrunHours(overrunSecs) : 0.25 };
}
