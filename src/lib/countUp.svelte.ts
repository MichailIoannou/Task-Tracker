/** Shared count-up animation: bars and numbers read the same eased progress (0..1). */

import { get } from 'svelte/store';
import { prefersReducedMotion } from '$lib/motion';
import { skipRecentAnimations } from '$lib/stores/settings';

const COUNT_UP_MS = 900;
/** Within this window after a key animated, the setting makes it show the end state instead. */
const RECENT_ANIMATION_MS = 30 * 60 * 1000;
/** When each opening animation (a key like `day:2026-10-11:timeline`, `week:…`, `month:…`) last ran. */
const lastAnimated = new Map<string, number>();
/** Bumped by `replayCountUps` so every `createCountUp` effect runs again. */
export const countUpReplay = $state({ version: 0 });

/** Development aid: forgets the recent-animation records and re-runs the count-ups on screen. */
export function replayCountUps(): void {
	lastAnimated.clear();
	countUpReplay.version += 1;
}

/** Ease in / ease out (cubic); input clamped to 0..1. */
export function easeInOut(t: number): number {
	const x = Math.min(1, Math.max(0, t));
	return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Eased progress after `elapsedMs`; a zero duration is already done. */
export function progressAt(elapsedMs: number, durationMs: number): number {
	return durationMs <= 0 ? 1 : easeInOut(elapsedMs / durationMs);
}

/** A value scaled by the progress; exactly `value` at progress 1. */
export function scaled(value: number, progress: number): number {
	return progress >= 1 ? value : value * progress;
}

/** Scaled `value` as a percent of `total`; zero totals give 0 instead of NaN. */
export function scaledPercent(value: number, total: number, progress: number): number {
	return total > 0 ? (scaled(value, progress) / total) * 100 : 0;
}

/**
 * True unless skipping is on and `key` was animated less than 30 minutes before `now`; when it animates,
 * records `now` for the key (a skip keeps the old time, so it does not extend the window).
 */
export function claimAnimation(
	key: string,
	now: number,
	last: Map<string, number>,
	skipRecent: boolean
): boolean {
	const at = last.get(key);
	const animate = !(skipRecent && at !== undefined && now - at < RECENT_ANIMATION_MS);
	if (animate) last.set(key, now);
	return animate;
}

/**
 * Runs `onProgress` with eased progress 0 → 1 on animation frames (one call with 1 when motion is
 * reduced). Returns a cancel function.
 */
export function runCountUp(onProgress: (p: number) => void, durationMs = COUNT_UP_MS): () => void {
	if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
		onProgress(1);
		return () => {};
	}
	let start: number | null = null;
	let id = 0;
	const frame = (now: number) => {
		start ??= now;
		const p = progressAt(now - start, durationMs);
		onProgress(p);
		if (p < 1) id = requestAnimationFrame(frame);
	};
	onProgress(0);
	id = requestAnimationFrame(frame);
	return () => cancelAnimationFrame(id);
}

/**
 * An opening animation tracked under `key`: runs the count-up, or just shows the end state (one call with 1)
 * when the key was animated within the last 30 minutes and the setting is on. Returns a cancel function.
 */
export function runIntro(key: string, onProgress: (p: number) => void): () => void {
	if (!claimAnimation(key, Date.now(), lastAnimated, get(skipRecentAnimations))) {
		onProgress(1);
		return () => {};
	}
	return runCountUp(onProgress);
}

/**
 * Reactive eased progress for a component's opening animation, started on mount and again whenever the key changes (a new day): `intro` returns the key for
 * `runIntro`; without one it stays at 1 (end state), or with `always` it runs a plain count-up (from 0).
 * Call during component init; read `.value`.
 */
export function createCountUp(
	intro: () => string | undefined,
	options: { always?: boolean } = {}
): { readonly value: number } {
	const always = options.always ?? false;
	let progress = $state(always ? 0 : 1);
	$effect(() => {
		void countUpReplay.version;
		const key = intro();
		if (key) return runIntro(key, (p) => (progress = p));
		return always ? runCountUp((p) => (progress = p)) : undefined;
	});
	return {
		get value() {
			return progress;
		}
	};
}
