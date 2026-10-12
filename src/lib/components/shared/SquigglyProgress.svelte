<script lang="ts">
	let {
		value,
		size = 'md',
		animated = true,
		slow = false,
		class: className = ''
	}: {
		value: number;
		size?: 'sm' | 'md';
		animated?: boolean;
		slow?: boolean;
		class?: string;
	} = $props();

	const id = $props.id();

	const { height, amplitude, stroke, wavelength, thumb } = $derived(
		size === 'sm'
			? { height: 10, amplitude: 2, stroke: 2, wavelength: 14, thumb: 3 }
			: { height: 16, amplitude: 3, stroke: 3, wavelength: 20, thumb: 4.5 }
	);

	let width = $state(0);

	const ratio = $derived(Math.min(Math.max(value, 0), 1));
	// Keep the thumb fully inside the box.
	const x = $derived(thumb + ratio * Math.max(width - 2 * thumb, 0));
	const mid = $derived(height / 2);

	// One quadratic per half wavelength, alternating crests and troughs; a quadratic with its
	// control point at 2 * amplitude peaks at exactly `amplitude`. Starts one wavelength left of
	// the box so the group can be shifted right by one wavelength without exposing a gap.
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
	style="height: {height}px"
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
			<g
				class="wave"
				class:paused={!animated}
				style="--wavelength: {wavelength}px; --flow: {slow ? 3 : 1}s"
			>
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

	@media (prefers-reduced-motion: reduce) {
		.wave {
			animation: none;
		}
	}
</style>
