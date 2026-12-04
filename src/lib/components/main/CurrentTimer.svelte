<script lang="ts">
	import DurationStepper from '$lib/components/shared/DurationStepper.svelte';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import { commitTitle } from '$lib/rename';
	import { tasks } from '$lib/stores/tasks';
	import { runningTaskId, timer } from '$lib/stores/timer.svelte';
	import {
		canAdjustDuration,
		canResume,
		DURATION_STEP,
		setRunningDuration,
		timerView
	} from '$lib/tracking';

	const current = $derived($tasks.find((t) => t.id === runningTaskId.current));
	const view = $derived(timerView(timer.current));

	function saveTitle(e: Event & { currentTarget: HTMLInputElement }) {
		if (!current) return;
		commitTitle(current, e.currentTarget);
	}
</script>

<div class="flex min-w-0 flex-1 items-center gap-x-4">
	{#if timer.current && current}
		<!-- The title is as wide as its text (up to 24rem); the progress bar takes the rest of the row. -->
		<div class="flex max-w-96 min-w-0 shrink items-center gap-2">
			<!-- The recording dot pauses the running task (also over time); a break's dot resumes the paused task (plain with none). The negative
			     margin leaves the 28 px button the dot's own room in the row, so the title stays where it is. -->
			<TrackingDot
				tracking={view.tracking}
				pausable={!view.onBreak}
				resumable={canResume(timer.current)}
				class="-m-[9px]"
			/>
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
		<TimerTime
			planned={!canAdjustDuration(view)}
			class="text-sm whitespace-nowrap text-foreground tabular-nums"
		/>
		<!-- The running timer follows the task's duration, so updating the task is enough. -->
		{#if canAdjustDuration(view)}
			<span class="-mr-2 text-sm text-muted-foreground">of</span>
			<DurationStepper
				size="sm"
				min={DURATION_STEP}
				buttons={false}
				value={current.duration}
				onchange={(duration) => setRunningDuration(current, duration)}
			/>
		{/if}
	{/if}
</div>
