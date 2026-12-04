<script lang="ts">
	import { addBreakAt, pauseTimer, resumeTimer, startDay } from '$lib/api';
	import { isBreakTask } from '$lib/constants';
	import { draggableBreak } from '$lib/dnd';
	import { day } from '$lib/stores/day.svelte';
	import { tags, tasks as allTasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { breakBoxAction, dayRunning } from '$lib/tracking';
	import { formatSecsHM } from '$lib/utils';

	let { date, canStart = true }: { date: string; canStart?: boolean } = $props();

	const breaks = $derived($allTasks.filter((t) => t.date === date && isBreakTask(t, $tags)));
	// A break being timed counts its live seconds, as a task does. Not `spentSecs`: that takes the
	// live count only for a task being timed (not a break), the opposite condition.
	const secs = (t: (typeof breaks)[number]) =>
		timer.current?.isBreak && timer.current.taskId === t.id
			? timer.current.elapsedSecs
			: t.trackedSecs;
	const counted = $derived(breaks.filter((t) => secs(t) > 0));
	const total = $derived(counted.reduce((sum, t) => sum + secs(t), 0));

	const action = $derived(breakBoxAction(timer.current, dayRunning(day.current)));
	const resumable = $derived(action === 'resume');
	// On a break the cup keeps its place, takes the accent colour and steams (see the style block).
	const onBreak = $derived(!!timer.current?.isBreak);

	const label = $derived.by(() => {
		if (!canStart) return undefined;
		if (resumable) return 'Resume task';
		return onBreak ? 'On a break' : 'Start break';
	});

	function startBreak() {
		if (action === 'resume') void resumeTimer();
		else if (action === 'start-day') void startDay();
		else if (action === 'pause') void pauseTimer();
		else if (action === 'add-break') void addBreakAt(Date.now());
	}
</script>

<!-- Sits in Daily's bottom bar after Start day, so it never covers a card on the board. Dragged onto the
     timeline like a task card, it adds a break of up to a quarter hour there (`timelinePlace`).
     It is the Start / Stop day button's twin (see the today page): 148 x 48, rounded-xl, 1 px border + 13 px
     padding (14 px insets), a 14 px icon slot, gap-2.5, then a title over a detail line. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<svelte:element
	this={canStart ? 'button' : 'div'}
	type={canStart ? 'button' : undefined}
	class="flex h-12 w-[9.25rem] shrink-0 items-center gap-2.5 rounded-xl border border-border bg-card px-[13px] text-left text-sm shadow-sm {canStart
		? 'cursor-pointer hover:bg-muted disabled:cursor-default disabled:opacity-50 disabled:hover:bg-card'
		: ''}"
	data-testid="break-box"
	aria-label={label}
	title={label}
	disabled={canStart ? action === 'none' && !onBreak : undefined}
	aria-disabled={(onBreak && !resumable) || undefined}
	onclick={canStart ? startBreak : undefined}
	use:draggableBreak
>
	<!-- Lucide's coffee cup without its steam strokes, in the same 14 px slot as the day button's icon: its
	     body fills the slot like the Square / Circle and its handle reaches into the gap (ml-[0.111px] puts
	     the ink, not the box, on the slot edge). The viewBox is the cup's own box, so it sits on the centre
	     line; stroke 1.5 renders at the pill icons' 1.33 px. On a break two wisps rise above it
	     (overflow-visible); the cup path never changes, so it never moves. -->
	<span class="flex w-3.5 shrink-0 items-center overflow-visible">
		<svg
			viewBox="2.375 5.5 20.25 18"
			aria-hidden="true"
			data-testid="break-cup"
			class="ml-[0.111px] h-4 w-[1.125rem] shrink-0 overflow-visible {onBreak
				? 'text-primary'
				: ''}"
			fill="none"
			stroke="currentColor"
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			{#if onBreak}
				<path class="wisp" pathLength="1" d="M8 6c.9-1 .9-2 0-3s-.9-2 0-3 .9-2 0-3" />
				<path class="wisp" pathLength="1" d="M12 6c.9-1 .9-2 0-3s-.9-2 0-3 .9-2 0-3" />
			{/if}
			<path
				d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"
			/>
		</svg>
	</span>
	<span class="flex min-w-0 flex-1 flex-col tabular-nums">
		<span class="text-sm leading-5 font-semibold">{onBreak ? 'On a break' : 'Breaks'}</span>
		<span class="truncate text-xs leading-4 text-muted-foreground">
			{#if counted.length}
				<span data-testid="break-total">{formatSecsHM(total)}</span>
				·
				<span data-testid="break-count"
					>{counted.length} {counted.length === 1 ? 'break' : 'breaks'}</span
				>
			{:else}
				None yet
			{/if}
		</span>
	</span>
</svelte:element>

<style>
	/* Steam: each wisp is one long S-curve (1.5 waves, 9 units tall) of which only a short dash shows. The
	   dash slides up the curve, so the visible piece sways as it rises, fading in and out. A 2 s loop; the
	   second wisp runs half a loop behind. Reduced motion: still, on the middle bend. */
	.wisp {
		stroke-dasharray: 0.38 1;
		stroke-dashoffset: 0.38;
		animation:
			wisp-rise 2s linear infinite,
			wisp-fade 2s linear infinite;
	}
	.wisp:nth-of-type(2) {
		animation-delay: -1s;
	}
	@keyframes wisp-rise {
		to {
			stroke-dashoffset: -0.62;
		}
	}
	/* Fades in as the dash comes out of the cup and out as it leaves the top, so the loop's restart (the dash
	   jumping back to the bottom) happens while it is invisible: no round cap popping into view. */
	@keyframes wisp-fade {
		0% {
			opacity: 0;
			animation-timing-function: ease-out;
		}
		20% {
			opacity: 1;
			animation-timing-function: ease-in;
		}
		100% {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.wisp {
			animation: none;
			stroke-dashoffset: -0.14;
		}
	}
</style>
