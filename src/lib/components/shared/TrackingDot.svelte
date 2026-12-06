<script lang="ts">
	import { pauseTimer, resumeTimer } from '$lib/api';
	import { tooltipProps } from '$lib/tooltip';

	/**
	 * The recording icon: a light that fades almost out and back, green while tracking, red otherwise.
	 * `pausable` makes it the one pause button of the running task, in the task list, the header and the popup alike:
	 * the inverse of an idle task's record button (a 28 px box; the button turns yellow and the dot dark on hover,
	 * where the record button turns red), and pressing it pauses. A break is never pausable (red dot); `resumable`
	 * (a break with a task to return to) makes it a 28 px Resume button instead (green on hover, dark dot).
	 */
	let {
		tracking = false,
		tone = tracking ? 'green' : 'red',
		decorative = false,
		pausable = false,
		resumable = false,
		hint,
		class: className
	}: {
		tracking?: boolean;
		tone?: 'green' | 'red' | 'muted';
		decorative?: boolean;
		pausable?: boolean;
		resumable?: boolean;
		/** Marks the pause button as an onboarding hint's target (`data-hint`). */
		hint?: string;
		class?: string;
	} = $props();

	// `muted`: nothing on the clock (the idle popup), where red read as an error.
	const color = $derived(
		tone === 'green' ? 'bg-nord14' : tone === 'muted' ? 'bg-muted-foreground/50' : 'bg-nord11'
	);
</script>

{#if pausable}
	<button
		type="button"
		aria-label="Pause timer"
		{...tooltipProps('Pause timer')}
		data-hint={hint}
		class="group/dot flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-nord13 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none dark:hover:bg-nord13 {className ??
			''}"
		onclick={pauseTimer}
	>
		<span
			aria-hidden="true"
			class="tracking-dot size-2.5 shrink-0 rounded-full {color} group-hover/dot:bg-swatch-on"
		></span>
	</button>
{:else if resumable}
	<button
		type="button"
		aria-label="Resume timer"
		{...tooltipProps('Resume timer')}
		class="group/dot flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-nord14 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none dark:hover:bg-nord14 {className ??
			''}"
		onclick={resumeTimer}
	>
		<span
			aria-hidden="true"
			class="tracking-dot size-2.5 shrink-0 rounded-full {color} group-hover/dot:bg-swatch-on"
		></span>
	</button>
{:else}
	<span
		role={decorative ? undefined : 'img'}
		aria-label={decorative ? undefined : tracking ? 'Tracking' : 'Not tracking'}
		aria-hidden={decorative ? 'true' : undefined}
		class="tracking-dot size-2.5 shrink-0 rounded-full {color} {className ?? ''}"
	></span>
{/if}

<style>
	/* Slow pulse marking the live state (not a loading spinner). Opacity only: scaling a 10px dot rasterises it at
	   fractional sizes, which showed as a flicker/jump each cycle. The element never changes size or layout. */
	@keyframes tracking-dot-pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.12;
		}
	}

	.tracking-dot {
		animation: tracking-dot-pulse 2.4s ease-in-out infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.tracking-dot {
			animation: none;
		}
	}
</style>
