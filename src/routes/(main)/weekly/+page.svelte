<script lang="ts">
	import CardSelectionBar from '$lib/components/main/CardSelectionBar.svelte';
	import DayColumn from '$lib/components/main/DayColumn.svelte';
	import FoldedDay from '$lib/components/main/FoldedDay.svelte';
	import PagedTab from '$lib/components/main/PagedTab.svelte';
	import PeriodNav from '$lib/components/main/PeriodNav.svelte';
	import PeriodStats from '$lib/components/main/PeriodStats.svelte';
	import PhoneWeekly from '$lib/components/phone/PhoneWeekly.svelte';
	import { tasksInWeek } from '$lib/boardTasks';
	import { tags, tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { isBreakTask } from '$lib/constants';
	import { today } from '$lib/stores/today.svelte';
	import { addDays, formatDate, startOfWeek, todayKey } from '$lib/dates';
	import { isPhone } from '$lib/platform';
	import type { Task } from '$lib/types';
	import { foldedWeekDays, WEEK_GRID_CLASS, weekGridStyle } from '$lib/weekGrid';

	let page = $state(0);
	let weekStart = $state(startOfWeek(todayKey()));

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)));
	const currentWeekStart = $derived(startOfWeek(today.current));
	const weekTasks = $derived(tasksInWeek($tasks, days));
	// Monday to Friday always get a full column; an empty Saturday or Sunday folds into a narrow strip.
	// Breaks with no time are left out, as DayColumn does not show them, so they cannot keep a day open.
	// `adding`: the folded day whose "+" was pressed, shown full with its New Task box open.
	let adding = $state<string | null>(null);
	const folded = $derived.by(() => {
		const set = foldedWeekDays(
			days,
			weekTasks.filter(
				(t) => !(t.trackedSecs === 0 && timer.current?.taskId !== t.id && isBreakTask(t, $tags))
			),
			today.current
		);
		if (adding) set.delete(adding);
		return set;
	});
	// Keeps the day open until its new task is in the list, so it does not fold and open again.
	function finishAdding(created: Promise<Task> | null) {
		if (!created) adding = null;
		else
			created
				.finally(() => (adding = null))
				.catch((err) => console.error('Could not create the task', err));
	}

	const range = $derived(
		`${formatDate(weekStart, { month: 'short', day: 'numeric' })} – ${formatDate(addDays(weekStart, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`
	);
</script>

{#if isPhone}
	<PhoneWeekly />
{:else}
	<div class="flex h-full min-h-0 flex-col gap-4">
		<PeriodNav
			unit="week"
			title={range}
			currentDisabled={weekStart === currentWeekStart}
			onprev={() => (weekStart = addDays(weekStart, -7))}
			onnext={() => (weekStart = addDays(weekStart, 7))}
			oncurrent={() => (weekStart = currentWeekStart)}
			bind:page
			backLabel="Show days"
		/>

		<!-- Two stacked full-height pages: the week's days, then the statistics. -->
		<div class="relative min-h-0 flex-1">
			<CardSelectionBar scope="{weekStart}:{page}" />
			<PagedTab bind:page>
				{#snippet first()}
					<!-- No frame of its own: the day columns are already cards. The gutter is kept below `xl`
					     so the statistics' per-day row lines up with the days. -->
					<div class="h-full overflow-y-auto max-xl:[scrollbar-gutter:stable] xl:overflow-hidden">
						<div
							class="{WEEK_GRID_CLASS} xl:h-full xl:grid-rows-[minmax(0,1fr)]"
							style={weekGridStyle(days, folded)}
						>
							{#each days as date (date)}
								{#if folded.has(date)}
									<FoldedDay {date} onadd={() => (adding = date)} />
								{:else}
									<DayColumn
										{date}
										tasks={weekTasks.filter((t) => t.date === date)}
										adding={adding === date}
										onaddfinish={finishAdding}
									/>
								{/if}
							{/each}
						</div>
					</div>
				{/snippet}
				{#snippet second()}
					<!-- Mounted only while shown, so its count-up starts when the user opens it. -->
					{#if page === 1}
						<PeriodStats tasks={weekTasks} {days} {folded} intro="week:{weekStart}" />
					{/if}
				{/snippet}
			</PagedTab>
		</div>
	</div>
{/if}
