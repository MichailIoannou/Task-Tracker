<script lang="ts">
	import CardSelectionBar from '$lib/components/main/CardSelectionBar.svelte';
	import DayColumn from '$lib/components/main/DayColumn.svelte';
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
	import { shownWeekDays, WEEK_GRID_CLASS, weekGridStyle } from '$lib/weekGrid';

	let page = $state(0);
	let weekStart = $state(startOfWeek(todayKey()));

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)));
	const currentWeekStart = $derived(startOfWeek(today.current));
	const weekTasks = $derived(tasksInWeek($tasks, days));
	// Days with nothing on them (usually the weekend) give their width to the others. Breaks with no
	// time are left out, as DayColumn does not show them, so they cannot keep an empty column.
	const shownDays = $derived(
		shownWeekDays(
			days,
			weekTasks.filter(
				(t) => !(t.trackedSecs === 0 && timer.current?.taskId !== t.id && isBreakTask(t, $tags))
			),
			today.current
		)
	);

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
					<!-- The gutter is kept below `xl` so the statistics' per-day row lines up with the days. -->
					<div
						class="h-full overflow-y-auto rounded-lg border p-3 max-xl:[scrollbar-gutter:stable] xl:overflow-hidden"
					>
						<div
							class="{WEEK_GRID_CLASS} xl:h-full xl:grid-rows-[minmax(0,1fr)]"
							style={weekGridStyle(shownDays.length)}
						>
							{#each shownDays as date (date)}
								<DayColumn {date} tasks={weekTasks.filter((t) => t.date === date)} />
							{/each}
						</div>
					</div>
				{/snippet}
				{#snippet second()}
					<!-- Mounted only while shown, so its count-up starts when the user opens it. -->
					{#if page === 1}
						<PeriodStats tasks={weekTasks} days={shownDays} intro="week:{weekStart}" />
					{/if}
				{/snippet}
			</PagedTab>
		</div>
	</div>
{/if}
