<script lang="ts">
	import { updateTask } from '$lib/api';
	import DurationStepper from '$lib/components/shared/DurationStepper.svelte';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerPauseButton from '$lib/components/shared/TimerPauseButton.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import { day } from '$lib/stores/day';
	import { tasks } from '$lib/stores/tasks';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { timerView } from '$lib/tracking';

	const current = $derived($tasks.find((t) => t.id === $runningTaskId));
	const view = $derived(timerView($timer));

	function saveTitle(e: Event & { currentTarget: HTMLInputElement }) {
		if (!current) return;
		const title = e.currentTarget.value.trim();
		if (title === '') e.currentTarget.value = current.title;
		else updateTask({ ...current, title });
	}
</script>

<div class="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2">
	{#if $timer}
		<!-- Pauses a task as a break; during a break it goes back to the task, as in the popup. -->
		<TimerPauseButton variant="outline" />
		<div class="flex w-56 max-w-full min-w-0 flex-col gap-1">
			<TimerBar {view} />
			<TimerTime class="text-sm text-muted-foreground tabular-nums" />
		</div>
		{#if current}
			<!-- The running timer follows the task's duration, so updating the task is enough. -->
			{#if !view.onBreak}
				<DurationStepper
					size="sm"
					min={0.25}
					value={current.duration}
					onchange={(duration) => updateTask({ ...current, duration })}
				/>
			{/if}
			<div class="flex max-w-full min-w-0 items-center gap-2">
				<TrackingDot tracking={view.tracking} />
				<input
					value={current.title}
					onchange={saveTitle}
					aria-label="Current task title"
					placeholder="Untitled"
					class="w-72 max-w-full min-w-0 flex-1 rounded-md bg-transparent px-2 text-base outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
				/>
			</div>
		{/if}
	{/if}
	{#if $day}
		<span class="ml-auto text-xs text-muted-foreground/70">
			Started at {new Date($day.startedAt).toLocaleTimeString([], {
				hour: 'numeric',
				minute: '2-digit'
			})}
		</span>
	{/if}
</div>
