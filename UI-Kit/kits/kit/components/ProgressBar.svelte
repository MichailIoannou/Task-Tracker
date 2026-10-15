<script lang="ts">
	/**
	 * Kit progress bar: the app's ProgressBar (a rounded fill on a muted track), with the count-up the stats
	 * panels run on opening (fill from 0, eased). `replay` restarts the count-up, `speed` scales its duration.
	 * `state`: normal, empty (0 %), full (100 %).
	 */
	import { onDestroy, untrack } from 'svelte';

	let {
		percent = 60,
		color = 'nord14',
		state: visual = 'normal',
		replay = 0,
		speed = 1,
		height = 8,
		radius = 4,
		fillMs = 900,
		easing = 'in-out'
	}: {
		percent?: number;
		/** A swatch (nord7..15) or primary. */
		color?: string;
		state?: string;
		/** Bump to run the fill animation again. */
		replay?: number;
		/** Animation speed factor (0.5 = half speed). */
		speed?: number;
		height?: number;
		radius?: number;
		fillMs?: number;
		easing?: string;
	} = $props();

	// Cubic easings; in-out is the app's count-up easing.
	const ease: Record<string, (t: number) => number> = {
		linear: (t) => t,
		in: (t) => t * t * t,
		out: (t) => 1 - (1 - t) ** 3,
		'in-out': (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
	};

	let progress = $state(1);
	let frame = 0;
	$effect(() => {
		void replay;
		untrack(() => {
			const ms = fillMs / Math.max(speed, 0.01);
			const f = ease[easing] ?? ease['in-out'];
			let start: number | null = null;
			cancelAnimationFrame(frame);
			const step = (now: number) => {
				start ??= now;
				const t = ms <= 0 ? 1 : Math.min((now - start) / ms, 1);
				progress = f(t);
				if (t < 1) frame = requestAnimationFrame(step);
			};
			progress = 0;
			frame = requestAnimationFrame(step);
		});
	});
	onDestroy(() => cancelAnimationFrame(frame));

	const shown = $derived(visual === 'empty' ? 0 : visual === 'full' ? 100 : percent);
	const fill = $derived(color === 'primary' ? 'var(--primary)' : `var(--color-${color})`);
</script>

<div
	class="w-full overflow-hidden bg-muted"
	style="height: {height}px; border-radius: {radius}px"
	role="progressbar"
	aria-valuemin="0"
	aria-valuemax="100"
	aria-valuenow={Math.round(shown)}
>
	<div
		class="h-full"
		style="width: {Math.min(Math.max(shown, 0), 100) *
			progress}%; border-radius: {radius}px; background-color: {fill}"
	></div>
</div>
