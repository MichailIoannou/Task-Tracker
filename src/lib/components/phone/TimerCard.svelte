<script lang="ts">
	import { Play, Plus, Square } from '@lucide/svelte';
	import { createTask, startDay, startTimer, stopDay, updateTask } from '$lib/api';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerPauseButton from '$lib/components/shared/TimerPauseButton.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import { todayKey, formatDate } from '$lib/dates';
	import { day } from '$lib/stores/day';
	import { tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { dayRunning, newTaskTiming, timerView } from '$lib/tracking';

	const running = $derived(dayRunning($day));
	const current = $derived($tasks.find((t) => t.id === $runningTaskId));
	const view = $derived(timerView($timer));

	let text = $state('');

	// The popup's job: a typed title becomes a task for today, In Progress, with its timer started at once.
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		const title = text.trim();
		if (!title) return;
		const { overrunSecs, duration } = newTaskTiming($timer);
		text = '';
		(document.activeElement as HTMLElement | null)?.blur(); // closes the on-screen keyboard
		await startTimer(
			await createTask({ title, date: todayKey(), duration, status: 'in-progress', tagIds: [] }),
			overrunSecs
		);
	}

	// The running timer follows the task's duration, so updating the task is enough.
	function changeDuration(delta: number) {
		if (current) updateTask({ ...current, duration: Math.max(0.25, current.duration + delta) });
	}
</script>

<section aria-label="Timer" class="flex flex-col gap-3 rounded-xl border border-border bg-card p-3">
	<div class="flex items-center gap-3">
		<!-- Start begins (or continues) the day with a timed break; Stop ends all tracking, with no break. -->
		<Button
			size="icon"
			class="size-12 shrink-0 rounded-full [&_svg:not([class*='size-'])]:size-6"
			variant={running ? 'outline' : 'default'}
			aria-label={running ? 'Stop day' : 'Start day'}
			onclick={running ? stopDay : startDay}
		>
			{#if running}<Square />{:else}<Play />{/if}
		</Button>
		<div class="min-w-0 flex-1">
			<h1 class="text-xl leading-tight font-semibold">Today</h1>
			<p class="text-sm text-muted-foreground">
				{formatDate($today, { weekday: 'long', month: 'long', day: 'numeric' })}
				{#if $day && running}
					· since {new Date($day.startedAt).toLocaleTimeString([], {
						hour: 'numeric',
						minute: '2-digit'
					})}
				{/if}
			</p>
		</div>
	</div>

	{#if $timer}
		<div class="flex flex-col gap-2">
			<div class="flex items-center gap-2">
				<TrackingDot tracking={view.tracking} />
				{#if current && !view.onBreak}
					<a
						href="/task/{current.id}"
						class="flex min-h-11 min-w-0 flex-1 items-center text-base font-medium break-words"
						>{current.title}</a
					>
				{:else}
					<span class="min-w-0 flex-1 py-2 text-base font-medium break-words">
						{current?.title ?? 'Break'}
					</span>
				{/if}
			</div>
			<TimerBar {view} />
			<div class="flex items-center gap-2">
				<!-- Pauses a task as a break; during a break it goes back to the task, as in the popup. -->
				<TimerPauseButton variant="outline" class="size-11 shrink-0" />
				<TimerTime class="min-w-0 flex-1 text-base text-muted-foreground tabular-nums" />
				{#if current && !view.onBreak}
					<Button
						variant="outline"
						class="h-11 min-w-12"
						aria-label="Subtract 15 minutes"
						disabled={current.duration <= 0.25}
						onclick={() => changeDuration(-0.25)}>−15</Button
					>
					<Button
						variant="outline"
						class="h-11 min-w-12"
						aria-label="Add 15 minutes"
						onclick={() => changeDuration(0.25)}>+15</Button
					>
				{/if}
			</div>
		</div>
	{:else if running}
		<p class="text-sm text-muted-foreground">The day is running, but nothing is being timed.</p>
	{:else}
		<p class="text-sm text-muted-foreground">The day is not running. Start it to track time.</p>
	{/if}

	<form onsubmit={submit} class="flex gap-2">
		<Input
			bind:value={text}
			enterkeyhint="send"
			placeholder="Start new task"
			aria-label="Start new task"
			class="h-11"
		/>
		<Button
			type="submit"
			size="icon"
			class="size-11 shrink-0"
			aria-label="Start task"
			disabled={!text.trim()}
		>
			<Plus />
		</Button>
	</form>
</section>
