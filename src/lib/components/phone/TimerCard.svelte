<script lang="ts">
	import { taskHref } from '$lib/taskPanel';
	import { ChevronLeft, ChevronRight, Circle, Plus, Square } from '@lucide/svelte';
	import { startDay, stopDay } from '$lib/api';
	import { submitNewTask } from '$lib/newTask';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import DurationStep from '$lib/components/shared/DurationStep.svelte';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import { clock, formatDate } from '$lib/dates';
	import { day } from '$lib/stores/day.svelte';
	import { tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today.svelte';
	import { runningTaskId, timer } from '$lib/stores/timer.svelte';
	import {
		canAdjustDuration,
		DURATION_STEP,
		dayRunning,
		setRunningDuration,
		timerView
	} from '$lib/tracking';

	/** `date`: the day shown; any day but today hides every tracking control. `onshift` steps it. */
	let { date, onshift }: { date: string; onshift: (days: number) => void } = $props();
	const isToday = $derived(date === today.current);

	const running = $derived(dayRunning(day.current));
	const stopping = $derived(isToday && running);
	const current = $derived($tasks.find((t) => t.id === runningTaskId.current));
	const view = $derived(timerView(timer.current));

	let text = $state('');

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		await submitNewTask(text, () => {
			text = '';
			(document.activeElement as HTMLElement | null)?.blur(); // closes the on-screen keyboard
		});
	}
</script>

<section aria-label="Timer" class="flex flex-col gap-3 rounded-xl border border-border bg-card p-3">
	<div class="flex items-center gap-3">
		<!-- Start begins (or continues) the day with a timed break; Stop ends all tracking, with no break. -->
		<!-- On another day it is greyed out and disabled, but keeps its place so the row does not shift. -->
		<Button
			size="icon"
			class="size-12 shrink-0 rounded-full [&_svg:not([class*='size-'])]:size-6"
			variant={stopping ? 'outline' : 'default'}
			aria-label={stopping ? 'Stop day' : 'Start day'}
			disabled={!isToday}
			onclick={stopping ? stopDay : startDay}
		>
			{#if stopping}<Square />{:else}<Circle fill="currentColor" />{/if}
		</Button>
		<div class="flex shrink-0">
			<Button
				variant="ghost"
				size="icon"
				class="size-11"
				aria-label="Previous day"
				onclick={() => onshift(-1)}
			>
				<ChevronLeft />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				class="size-11"
				aria-label="Next day"
				onclick={() => onshift(1)}
			>
				<ChevronRight />
			</Button>
		</div>
		<div class="min-w-0 flex-1">
			<h1 class="text-xl leading-tight font-semibold">
				{isToday ? 'Daily' : formatDate(date, { weekday: 'long' })}
			</h1>
			<p class="text-sm text-muted-foreground">
				{formatDate(
					date,
					isToday
						? { weekday: 'long', month: 'long', day: 'numeric' }
						: { month: 'long', day: 'numeric' }
				)}
				{#if isToday && day.current && running}
					· since {clock(new Date(day.current.startedAt))}
				{/if}
			</p>
		</div>
	</div>

	{#if !isToday}
		<!-- Another day: view and edit only, no tracking. -->
	{:else if timer.current}
		<div class="flex flex-col gap-2">
			<div class="flex items-center gap-2">
				<TrackingDot tracking={view.tracking} />
				{#if current && canAdjustDuration(view)}
					<a
						href={taskHref(current.id)}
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
				<!-- Pauses a task as a break; during a break it goes back to the task. -->
				<TimerButton variant="outline" size="icon" class="size-11 shrink-0" />
				<TimerTime class="min-w-0 flex-1 text-base text-muted-foreground tabular-nums" />
				{#if current && canAdjustDuration(view)}
					{#each [-1, 1] as const as direction}
						<DurationStep
							{direction}
							value={current.duration}
							min={DURATION_STEP}
							onchange={(duration) => setRunningDuration(current, duration)}
							class="h-11 min-w-12"
						/>
					{/each}
				{/if}
			</div>
		</div>
	{:else if running}
		<p class="text-sm text-muted-foreground">The day is running, but nothing is being timed.</p>
	{:else}
		<p class="text-sm text-muted-foreground">The day is not running. Start it to track time.</p>
	{/if}

	{#if isToday}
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
	{/if}
</section>
