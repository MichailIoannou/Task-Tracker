<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import WeekDoneTasks from '$lib/components/main/WeekDoneTasks.svelte';
	import WeekStats from '$lib/components/main/WeekStats.svelte';
	import { tasksInWeek } from '$lib/boardTasks';
	import { addDays, formatDate, startOfWeek } from '$lib/dates';
	import { tags, tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { today } from '$lib/stores/today.svelte';
	import DayStrip from './DayStrip.svelte';
	import TaskGroups from './TaskGroups.svelte';
	import { dayHours, tasksByDate } from '$lib/totals';
	import { weekPicked, weekStart } from './viewState';

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays($weekStart, i)));
	const currentWeekStart = $derived(startOfWeek(today.current));
	const weekTasks = $derived(tasksInWeek($tasks, days));
	// Grouping depends only on the tasks; only the sums read the timer.
	const byDate = $derived(tasksByDate(weekTasks));
	const totals = $derived(dayHours(byDate, $tags, timer.current));

	// The day the user picked if it is in the shown week, else today (current week) or the first day.
	const selected = $derived(
		$weekPicked && days.includes($weekPicked)
			? $weekPicked
			: days.includes(today.current)
				? today.current
				: days[0]
	);

	const range = $derived(
		`${formatDate($weekStart, { month: 'short', day: 'numeric' })} – ${formatDate(addDays($weekStart, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`
	);
	const selectedLabel = $derived(
		formatDate(selected, { weekday: 'long', month: 'long', day: 'numeric' })
	);

	function shift(delta: number) {
		$weekStart = addDays($weekStart, delta);
		$weekPicked = null;
	}
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-col gap-2">
		<h1 class="text-xl font-semibold">{range}</h1>
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				class="size-11"
				aria-label="Previous week"
				onclick={() => shift(-7)}
			>
				<ChevronLeft />
			</Button>
			<Button
				variant="outline"
				size="icon"
				class="size-11"
				aria-label="Next week"
				onclick={() => shift(7)}
			>
				<ChevronRight />
			</Button>
			<Button
				variant="outline"
				class="ml-auto h-11"
				disabled={$weekStart === currentWeekStart}
				onclick={() => {
					$weekStart = currentWeekStart;
					$weekPicked = null;
				}}>Go To Current</Button
			>
		</div>
	</div>

	<section class="flex flex-col gap-2">
		<h2 class="px-1 text-sm font-medium text-muted-foreground">This Week</h2>
		<WeekStats tasks={weekTasks} intro="week:{$weekStart}" />
	</section>

	<DayStrip {days} {totals} bind:selected={() => selected, (d) => ($weekPicked = d)} />

	<section aria-label={selectedLabel} class="flex flex-col gap-2">
		<h2 class="px-1 text-sm font-semibold">
			{selectedLabel}
		</h2>
		<TaskGroups date={selected} tasks={weekTasks.filter((t) => t.date === selected)} />
	</section>

	<WeekDoneTasks tasks={weekTasks} />
</div>
