<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import DayColumn from '$lib/components/main/DayColumn.svelte';
	import WeekDoneTasks from '$lib/components/main/WeekDoneTasks.svelte';
	import WeekStats from '$lib/components/main/WeekStats.svelte';
	import { tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
	import { addDays, formatDate, startOfWeek, todayKey } from '$lib/dates';

	let weekStart = $state(startOfWeek(todayKey()));

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)));
	const currentWeekStart = $derived(startOfWeek($today));
	const weekTasks = $derived($tasks.filter((t) => days.includes(t.date ?? '')));

	const range = $derived(
		`${formatDate(weekStart, { month: 'short', day: 'numeric' })} – ${formatDate(addDays(weekStart, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`
	);
	import PhoneWeekly from '$lib/components/phone/PhoneWeekly.svelte';
	import { isPhone } from '$lib/platform';
</script>

{#if isPhone}
	<PhoneWeekly />
{:else}
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				aria-label="Previous week"
				onclick={() => (weekStart = addDays(weekStart, -7))}
			>
				<ChevronLeft />
			</Button>
			<Button
				variant="outline"
				size="icon"
				aria-label="Next week"
				onclick={() => (weekStart = addDays(weekStart, 7))}
			>
				<ChevronRight />
			</Button>
			<Button
				variant="outline"
				disabled={weekStart === currentWeekStart}
				onclick={() => (weekStart = currentWeekStart)}>Go To Current</Button
			>
			<h1 class="ml-2 text-2xl font-semibold">{range}</h1>
		</div>

		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
			{#each days as date (date)}
				<DayColumn {date} tasks={weekTasks.filter((t) => t.date === date)} />
			{/each}
		</div>

		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
			<section class="flex flex-col gap-2">
				<h2 class="text-sm font-medium text-muted-foreground">This week</h2>
				<WeekStats tasks={weekTasks} />
			</section>
			<WeekDoneTasks tasks={weekTasks} />
		</div>
	</div>
{/if}
