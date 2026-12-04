<script lang="ts">
	import { Coffee, Play } from '@lucide/svelte';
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

	const label = $derived(canStart ? (resumable ? 'Resume task' : 'Start break') : undefined);

	function startBreak() {
		if (action === 'resume') void resumeTimer();
		else if (action === 'start-day') void startDay();
		else if (action === 'pause') void pauseTimer();
		else if (action === 'add-break') void addBreakAt(Date.now());
	}
</script>

<!-- Sits at the right end of Daily's bottom bar, so it never covers a card on the board. Dragged onto the
     timeline like a task card, it adds a break of up to a quarter hour there (`timelinePlace`). -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<svelte:element
	this={canStart ? 'button' : 'div'}
	type={canStart ? 'button' : undefined}
	class="flex h-12 shrink-0 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm shadow-sm {canStart
		? 'cursor-pointer hover:bg-muted disabled:cursor-default disabled:opacity-50 disabled:hover:bg-card'
		: ''}"
	data-testid="break-box"
	aria-label={label}
	title={label}
	disabled={canStart ? action === 'none' : undefined}
	onclick={canStart ? startBreak : undefined}
	use:draggableBreak
>
	<div class="flex flex-col leading-tight">
		<span class="font-medium">Breaks</span>
		<span class="text-xs text-muted-foreground">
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
		{#if resumable}
			<Play class="size-4" />
		{:else}
			<Coffee class="size-4" />
		{/if}
	{/if}
</svelte:element>
