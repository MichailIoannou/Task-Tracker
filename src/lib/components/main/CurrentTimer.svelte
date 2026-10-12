<script lang="ts">
	import DurationStepper from '$lib/components/shared/DurationStepper.svelte';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import { clock } from '$lib/dates';
	import { commitTitle } from '$lib/rename';
	import { day } from '$lib/stores/day';
	import { tasks } from '$lib/stores/tasks';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { canAdjustDuration, DURATION_STEP, setRunningDuration, timerView } from '$lib/tracking';

	const current = $derived($tasks.find((t) => t.id === $runningTaskId));
	const view = $derived(timerView($timer));

	function saveTitle(e: Event & { currentTarget: HTMLInputElement }) {
		if (!current) return;
		commitTitle(current, e.currentTarget);
	}
</script>

<div class="flex min-w-0 flex-1 items-center gap-x-4">
	{#if $timer && current}
		<!-- The title is as wide as its text (up to 24rem); the progress bar takes the rest of the row. -->
		<div class="flex max-w-96 min-w-0 shrink items-center gap-2">
			<TrackingDot tracking={view.tracking} />
			<!-- The hidden copy of the title sizes the grid cell, so the input grows with its text. -->
			<div
				data-value={current.title}
				class="grid max-w-full min-w-0 after:invisible after:col-start-1 after:row-start-1 after:px-2 after:text-base after:whitespace-pre after:content-[attr(data-value)]"
			>
				<input
					value={current.title}
					size="1"
					onchange={saveTitle}
					aria-label="Current task title"
					placeholder="Untitled"
					class="col-start-1 row-start-1 w-full min-w-0 rounded-md bg-transparent px-2 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
				/>
			</div>
		</div>
		<div class="min-w-8 flex-1"><TimerBar {view} /></div>
		<TimerTime class="text-sm whitespace-nowrap text-muted-foreground tabular-nums" />
		<!-- The running timer follows the task's duration, so updating the task is enough. -->
		{#if canAdjustDuration(view)}
			<DurationStepper
				size="sm"
				min={DURATION_STEP}
				buttons={false}
				value={current.duration}
				onchange={(duration) => setRunningDuration(current, duration)}
			/>
		{/if}
	{/if}
	{#if $day}
		<span class="ml-auto text-xs text-muted-foreground/70">
			Started at {clock(new Date($day.startedAt))}
		</span>
	{/if}
</div>
