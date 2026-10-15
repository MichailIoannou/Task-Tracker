<script lang="ts">
	/**
	 * Kit squiggly progress: the app's SquigglyProgress (the current timer's bar in TimerBar): a wave that flows
	 * up to a thumb, a flat muted line after it. Green while tracking, red otherwise; the wave flows slower on a
	 * break and stands still when stopped. Added for the showcase: the fill grows from 0 on `replay`, and
	 * `speed` scales both the fill and the flow.
	 * `state`: normal (the props as set), break (red, slow flow), stopped (red, still).
	 */
	import { onDestroy, untrack } from 'svelte';

	let {
		value = 60,
		size = 'md',
		color = 'nord14',
		animated = true,
		slow = false,
		state: shown = 'normal',
		replay = 0,
		speed = 1,
		flowMs = 1000,
		slowFactor = 3,
		fillMs = 900,
		easing = 'in-out',
		class: className = ''
	}: {
		/** Percent filled (0..100). */
		value?: number;
		size?: 'sm' | 'md';
		/** A swatch (nord7..15). */
		color?: string;
		animated?: boolean;
		slow?: boolean;
		state?: string;
		/** Bump to run the fill animation again. */
		replay?: number;
		/** Animation speed factor (0.5 = half speed). */
		speed?: number;
		/** One wavelength of flow, in ms. */
		flowMs?: number;
		/** How many times slower the wave flows on a break. */
		slowFactor?: number;
		fillMs?: number;
		easing?: string;
		class?: string;
	} = $props();

	const id = $props.id();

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

	const isBreak = $derived(shown === 'break' || (shown === 'normal' && slow));
	const moving = $derived(shown === 'break' || (shown === 'normal' && animated));
	const tone = $derived(shown === 'normal' ? color : 'nord11');
	const flow = $derived(((isBreak ? slowFactor : 1) * flowMs) / Math.max(speed, 0.01));

	const { height, amplitude, stroke, wavelength, thumb } = $derived(
		size === 'sm'
			? { height: 10, amplitude: 2, stroke: 2, wavelength: 14, thumb: 3 }
			: { height: 16, amplitude: 3, stroke: 3, wavelength: 20, thumb: 4.5 }
	);

	let width = $state(0);

	const ratio = $derived(Math.min(Math.max(value / 100, 0), 1) * progress);
	// Keep the thumb fully inside the box.
	const x = $derived(thumb + ratio * Math.max(width - 2 * thumb, 0));
	const mid = $derived(height / 2);

	// One quadratic per half wavelength, alternating crests and troughs, starting one wavelength left of
	// the box so the group can shift right by one wavelength without a gap.
	const path = $derived.by(() => {
		const half = wavelength / 2;
		let d = `M ${-wavelength} ${mid}`;
		for (let i = 0, px = -wavelength; px < width; i++, px += half) {
			const sign = i % 2 === 0 ? -1 : 1;
			d += ` Q ${px + half / 2} ${mid + sign * 2 * amplitude} ${px + half} ${mid}`;
		}
		return d;
	});
</script>

<div
	class="w-full {className}"
	style="height: {height}px; color: var(--color-{tone})"
	role="progressbar"
	aria-valuemin="0"
	aria-valuemax="100"
	aria-valuenow={Math.round(ratio * 100)}
	bind:clientWidth={width}
>
	<svg {width} {height} class="block overflow-visible">
		<clipPath id="{id}-clip">
			<rect x="0" y="0" width={x} {height} />
		</clipPath>
		<line
			x1={x}
			y1={mid}
			x2={width - thumb}
			y2={mid}
			class="stroke-muted"
			stroke-width={stroke}
			stroke-linecap="round"
		/>
		<g clip-path="url(#{id}-clip)">
			<g class="wave" class:paused={!moving} style="--wavelength: {wavelength}px; --flow: {flow}ms">
				<path
					d={path}
					fill="none"
					stroke="currentColor"
					stroke-width={stroke}
					stroke-linecap="round"
				/>
			</g>
		</g>
		<circle cx={x} cy={mid} r={thumb} fill="currentColor" />
	</svg>
</div>

<style>
	/* Shifting by exactly one wavelength lands on an identical frame, so the loop is seamless. */
	@keyframes flow {
		to {
			transform: translateX(var(--wavelength));
		}
	}

	.wave {
		animation: flow var(--flow, 1s) linear infinite;
	}

	.wave.paused {
		animation-play-state: paused;
	}
</style>
