<script lang="ts">
	// The layered app icon whose top glow follows the cursor (the logic is in $lib/glowIcon). With reduced
	// motion it stays the static icon.
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from '$lib/motion';
	import { RESTING, settled, spotColor, step, target, type Glow } from '$lib/glowIcon';

	let { size = 52, class: className = '' }: { size?: number; class?: string } = $props();
	let el: SVGSVGElement | undefined = $state();
	let glow = $state<Glow>({ ...RESTING });
	const id = $props.id();

	onMount(() => {
		if (!el || prefersReducedMotion()) return;
		const icon = el;
		let cursor: { x: number; y: number } | null = null;
		let raf = 0;
		let last = 0;
		const tick = (now: number) => {
			const to = target(cursor, icon.getBoundingClientRect());
			glow = step(glow, to, now - last);
			last = now;
			if (settled(glow, to)) {
				glow = to;
				raf = 0;
			} else raf = requestAnimationFrame(tick);
		};
		const kick = () => {
			if (raf) return;
			last = performance.now();
			raf = requestAnimationFrame(tick);
		};
		const move = (e: PointerEvent) => {
			cursor = { x: e.clientX, y: e.clientY };
			kick();
		};
		const leave = () => {
			cursor = null;
			kick();
		};
		window.addEventListener('pointermove', move, { passive: true });
		document.documentElement.addEventListener('pointerleave', leave);
		window.addEventListener('blur', leave);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener('pointermove', move);
			document.documentElement.removeEventListener('pointerleave', leave);
			window.removeEventListener('blur', leave);
		};
	});
</script>

<svg
	bind:this={el}
	viewBox="0 0 1024 1024"
	width={size}
	height={size}
	class="shrink-0 {className}"
	aria-hidden="true"
>
	<defs>
		<linearGradient id="{id}-rest" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#434c5e" stop-opacity="1" />
			<stop offset="1" stop-color="#434c5e" stop-opacity="0" />
		</linearGradient>
		<radialGradient id="{id}-spot" gradientUnits="userSpaceOnUse" cx={glow.x} cy={glow.y} r="640">
			<stop offset="0" stop-color={spotColor(glow.heat)} stop-opacity="1" />
			<stop offset="1" stop-color="#434c5e" stop-opacity="0" />
		</radialGradient>
		<!-- Panel and glow (rest + spot) as unclipped squares in a pattern that fills the rounded tile once, so
		     its edge is antialiased once, as in the original icon (stacked rounded layers darken the edge). -->
		<pattern id="{id}-tile" patternUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
			<rect width="1024" height="1024" fill="#2e3440" />
			{#if glow.rest > 0.001}
				<rect width="1024" height="1024" fill="url(#{id}-rest)" opacity={glow.rest} />
			{/if}
			{#if glow.spot > 0.001}
				<rect width="1024" height="1024" fill="url(#{id}-spot)" opacity={glow.spot} />
			{/if}
		</pattern>
	</defs>
	<!-- tile · rim · stopwatch -->
	<rect x="0" y="0" width="1024" height="1024" rx="230" fill="url(#{id}-tile)" />
	<rect
		x="1"
		y="1"
		width="1022"
		height="1022"
		rx="229"
		fill="none"
		stroke="#4c566a"
		stroke-opacity=".6"
		stroke-width="2"
	/>
	<g transform="translate(512 525) scale(1.14) translate(-512 -525)">
		<rect x="442" y="138" width="140" height="80" rx="24" fill="#d8dee9" />
		<rect x="484" y="208" width="56" height="42" fill="#d8dee9" />
		<rect
			x="719.1"
			y="296.9"
			width="92"
			height="60"
			rx="20"
			fill="#d8dee9"
			transform="rotate(45 765.1 326.9)"
		/>
		<circle cx="512" cy="580" r="300" fill="#3b4252" stroke="#d8dee9" stroke-width="64" />
		<circle cx="512" cy="580" r="200" fill="none" stroke="#4c566a" stroke-width="84" />
		<circle
			cx="512"
			cy="580"
			r="200"
			fill="none"
			stroke="#5e81ac"
			stroke-width="84"
			stroke-dasharray="433.79 1256.64"
			stroke-dashoffset="-10.00"
			transform="rotate(-90 512 580)"
		/>
		<circle
			cx="512"
			cy="580"
			r="200"
			fill="none"
			stroke="#a3be8c"
			stroke-width="84"
			stroke-dasharray="294.16 1256.64"
			stroke-dashoffset="-463.79"
			transform="rotate(-90 512 580)"
		/>
		<circle
			cx="512"
			cy="580"
			r="200"
			fill="none"
			stroke="#ebcb8b"
			stroke-width="84"
			stroke-dasharray="224.35 1256.64"
			stroke-dashoffset="-777.94"
			transform="rotate(-90 512 580)"
		/>
		<line
			x1="512"
			y1="580"
			x2="371.0"
			y2="528.7"
			stroke="#eceff4"
			stroke-width="52"
			stroke-linecap="round"
		/>
		<circle cx="512" cy="580" r="48" fill="#eceff4" />
	</g>
</svg>
