<script lang="ts">
	import Calendar from '$lib/components/shared/Calendar.svelte';
	import { formatDate } from '$lib/dates';
	import { tags, tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import TaskGroups from './TaskGroups.svelte';
	import { dayHours, tasksByDate } from '$lib/totals';
	import { calendarMonth, calendarSelected } from './viewState';

	const marked = $derived(
		new Set($tasks.map((t) => t.date).filter((d): d is string => d !== null))
	);
	// Grouping depends only on the tasks; only the sums read the timer.
	const byDate = $derived(tasksByDate($tasks));
	const totals = $derived(dayHours(byDate, $tags, timer.current));
	const dayTasks = $derived($tasks.filter((t) => t.date === $calendarSelected));
</script>

<div class="flex flex-col gap-4">
	<Calendar
		bind:selected={$calendarSelected}
		bind:month={$calendarMonth}
		{marked}
		{totals}
		compact
	/>
	<section
		aria-label={formatDate($calendarSelected, { weekday: 'long', month: 'long', day: 'numeric' })}
		class="flex flex-col gap-2"
	>
		<h2 class="px-1 text-lg font-semibold">
			{formatDate($calendarSelected, { weekday: 'long', month: 'long', day: 'numeric' })}
		</h2>
		<TaskGroups date={$calendarSelected} tasks={dayTasks} />
	</section>
</div>
