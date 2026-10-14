<script lang="ts">
	import DayColumn from '$lib/components/main/DayColumn.svelte';
	import PagedTab from '$lib/components/main/PagedTab.svelte';
	import PeriodNav from '$lib/components/main/PeriodNav.svelte';
	import PeriodStats from '$lib/components/main/PeriodStats.svelte';
	import PhoneWeekly from '$lib/components/phone/PhoneWeekly.svelte';
	import { tasksInWeek } from '$lib/boardTasks';
	import { tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
	import { addDays, formatDate, startOfWeek, todayKey } from '$lib/dates';
	import { isPhone } from '$lib/platform';

	let page = $state(0);
	let weekStart = $state(startOfWeek(todayKey()));

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)));
	const currentWeekStart = $derived(startOfWeek($today));
	const weekTasks = $derived(tasksInWeek($tasks, days));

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

		<!-- Two stacked full-height pages: the seven days, then the statistics. -->
		<div class="min-h-0 flex-1">
			<PagedTab bind:page>
				{#snippet first()}
					<div class="h-full overflow-y-auto rounded-lg border p-3 xl:overflow-hidden">
						<div
							class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:h-full xl:grid-cols-7 xl:grid-rows-[minmax(0,1fr)]"
						>
							{#each days as date (date)}
								<DayColumn {date} tasks={weekTasks.filter((t) => t.date === date)} />
							{/each}
						</div>
					</div>
				{/snippet}
				{#snippet second()}
					<!-- Mounted only while shown, so its count-up starts when the user opens it. -->
					{#if page === 1}
						<PeriodStats tasks={weekTasks} intro="week:{weekStart}" />
					{/if}
				{/snippet}
			</PagedTab>
		</div>
	</div>
{/if}
