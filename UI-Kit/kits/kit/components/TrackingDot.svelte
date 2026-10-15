<script lang="ts">
	/**
	 * Kit tracking dot: the app's TrackingDot, a light that fades almost out and back; green while tracking, red
	 * otherwise. `pausable` makes it the running task's pause button (turns yellow, the dot dark, on hover).
	 * `state`: normal, hovered (pausable only). `replay` restarts the pulse, `speed` scales its duration.
	 */
	let {
		tracking = true,
		pausable = false,
		state: visual = 'normal',
		replay = 0,
		speed = 1,
		size = 10,
		pulseMs = 2400,
		minOpacity = 0.12
	}: {
		tracking?: boolean;
		pausable?: boolean;
		state?: string;
		/** Bump to restart the pulse. */
		replay?: number;
		/** Animation speed factor (0.5 = half speed). */
		speed?: number;
		size?: number;
		pulseMs?: number;
		minOpacity?: number;
	} = $props();

	const color = $derived(tracking ? 'bg-nord14' : 'bg-nord11');
	const hovered = $derived(visual === 'hovered');
	const dotStyle = $derived(
		`width: ${size}px; height: ${size}px; --pulse-ms: ${pulseMs / Math.max(speed, 0.01)}ms; --pulse-min: ${minOpacity}`
	);
</script>

{#key replay}
	{#if pausable || hovered}
		<button
			type="button"
			aria-label="Pause timer"
			class="group/dot flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-nord13 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none dark:hover:bg-nord13 {hovered
				? 'bg-nord13'
				: ''}"
		>
			<span
				aria-hidden="true"
				class="tracking-dot shrink-0 rounded-full {hovered
					? 'bg-swatch-on'
					: color} group-hover/dot:bg-swatch-on"
				style={dotStyle}
			></span>
		</button>
	{:else}
		<span
			role="img"
			aria-label={tracking ? 'Tracking' : 'Not tracking'}
			class="tracking-dot inline-block shrink-0 rounded-full {color}"
			style={dotStyle}
		></span>
	{/if}
{/key}

<style>
	@keyframes tracking-dot-pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: var(--pulse-min);
		}
	}

	.tracking-dot {
		animation: tracking-dot-pulse var(--pulse-ms) ease-in-out infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.tracking-dot {
			animation: none;
		}
	}
</style>
