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

<!-- Sits in Daily's bottom bar after Start day, so it never covers a card on the board. Fixed width, so the
     bar does not shift as its text or state changes. Dragged onto the
     timeline like a task card, it adds a break of up to a quarter hour there (`timelinePlace`). -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<svelte:element
	this={canStart ? 'button' : 'div'}
	type={canStart ? 'button' : undefined}
	class="flex h-12 w-[10.5rem] shrink-0 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm shadow-sm {canStart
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
	<div class="flex min-w-0 flex-1 flex-col leading-tight tabular-nums">
		<span class="font-medium">Breaks</span>
		<span class="truncate text-xs text-muted-foreground">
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
	</div>
	{#if canStart}
		<!-- Lucide's coffee cup without its steam strokes; on a break two wisps rise from it. The cup path is
		     the same in both states, so it never moves. The viewBox is centred on the cup (not on Lucide's
		     24-unit grid, where the steamless cup sits low) and zoomed 1.12x so the cup's area matches the
		     day pill's Square / Circle; the stroke is thinned by the same factor to keep Lucide's 2px weight.
		     The wisps rise above the viewBox (overflow-visible) without moving anything. -->
		<svg
			viewBox="1.79 3.79 21.43 21.43"
			aria-hidden="true"
			data-testid="break-cup"
			class="size-4 shrink-0 overflow-visible {onBreak ? 'text-primary' : ''}"
			fill="none"
			stroke="currentColor"
			stroke-width="1.79"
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
	{/if}
</svelte:element>

<style>
	/* Steam: each wisp is one long S-curve (1.5 waves, 9 units tall) of which only a short dash shows. The
	   dash slides up the curve, so the visible piece sways as it rises, and fades out. A 2 s loop; the
	   second wisp runs half a loop behind. Reduced motion: still, on the middle bend. */
	.wisp {
		stroke-dasharray: 0.38 1;
		stroke-dashoffset: 0.38;
		animation:
			wisp-rise 2s linear infinite,
			wisp-fade 2s ease-in infinite;
	}
	.wisp:nth-of-type(2) {
		animation-delay: -1s;
	}
	@keyframes wisp-rise {
		to {
			stroke-dashoffset: -0.62;
		}
	}
	@keyframes wisp-fade {
		from {
			opacity: 1;
		}
		to {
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
