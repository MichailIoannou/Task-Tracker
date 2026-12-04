<script lang="ts">
	import { addMonths, formatDate, todayKey } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import Calendar from '$lib/components/shared/Calendar.svelte';
	import PagedTab from '$lib/components/main/PagedTab.svelte';
	import PeriodNav from '$lib/components/main/PeriodNav.svelte';
	import PeriodStats from '$lib/components/main/PeriodStats.svelte';
	import StatusColumn from '$lib/components/main/StatusColumn.svelte';
	import PhoneCalendar from '$lib/components/phone/PhoneCalendar.svelte';
	import { STATUSES } from '$lib/constants';
	import { applyBatch, updateTask } from '$lib/api';
	import { updateOps } from '$lib/bulk';
	import CardSelectionBar from '$lib/components/main/CardSelectionBar.svelte';
	import { dragGroup } from '$lib/stores/cardSelection';
	import { isPhone } from '$lib/platform';
	import { tags, tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { dayHours, tasksByDate } from '$lib/totals';
	import { splitBreaks } from '$lib/boardTasks';

	/** The first day of the month that `key` (a YYYY-MM-DD day) falls in. */
	const monthStart = (key: string) => key.slice(0, 8) + '01';

	let page = $state(0);
	let selected = $state(todayKey());
	let month = $state(monthStart(todayKey()));

	const marked = $derived(
		new Set($tasks.map((t) => t.date).filter((d): d is string => d !== null))
	);

	// Grouping depends only on the tasks; only the sums read the timer. Same sum as the Weekly day column.
	const byDate = $derived(tasksByDate($tasks));
	const totals = $derived(dayHours(byDate, $tags, timer.current));
	const monthTasks = $derived($tasks.filter((t) => t.date?.startsWith(month.slice(0, 7))));
	const dayTasks = $derived($tasks.filter((t) => t.date === selected));
	// The day's breaks are one card, in the group of the first taken; a running break stays its own.
	const split = $derived(splitBreaks(dayTasks, $tags, timer.current, true));

	function reschedule(id: string, date: string) {
		const group = dragGroup(id);
		if (group.length > 1) {
			// A dragged multi-selection moves as a whole, as one undo step.
			const ops = updateOps(
				group.flatMap((g) => $tasks.find((t) => t.id === g) ?? []),
				{ date }
			);
			if (ops.length) applyBatch(ops);
			return;
		}
		const task = $tasks.find((t) => t.id === id);
		if (task && task.date !== date) updateTask({ ...task, date });
	}
</script>

{#if isPhone}
	<PhoneCalendar />
{:else}
	<div class="flex h-full min-h-0 flex-col gap-4">
		<PeriodNav
			unit="month"
			title={formatDate(month, { month: 'long', year: 'numeric' })}
			currentDisabled={month.slice(0, 7) === today.current.slice(0, 7)}
			onprev={() => (month = addMonths(month, -1))}
			onnext={() => (month = addMonths(month, 1))}
			oncurrent={() => {
				selected = today.current;
				month = monthStart(today.current);
			}}
			bind:page
			backLabel="Show calendar"
		/>

		<!-- Two stacked full-height pages: the selected day beside a small calendar, then the month statistics. -->
		<div class="relative min-h-0 flex-1">
			<CardSelectionBar scope="{selected}:{page}" />
			<PagedTab bind:page>
				{#snippet first()}
					<div
						class="flex h-full min-h-0 flex-col gap-4 overflow-y-auto md:flex-row md:overflow-hidden"
					>
						<div class="flex w-full shrink-0 flex-col justify-start p-1 md:w-80">
							<Calendar bind:selected bind:month {marked} {totals} ondropday={reschedule} mini />
						</div>
						<div
							class="order-first flex min-h-0 flex-1 flex-col gap-3 md:order-none md:overflow-y-auto"
						>
							<h2 class="px-3 pt-1 text-lg font-semibold">
								{formatDate(selected, { weekday: 'long', month: 'long', day: 'numeric' })}
							</h2>
							{#each STATUSES as { value } (value)}
								<div>
									<StatusColumn
										status={value}
										tasks={split.listed.filter((t) => t.status === value)}
										breaks={split.taken[0]?.status === value ? split.taken : []}
										date={selected}
										compact
									/>
								</div>
							{/each}
						</div>
					</div>
				{/snippet}
				{#snippet second()}
					<!-- Mounted only while shown, so its count-up starts when the user opens it. -->
					{#if page === 1}
						<PeriodStats tasks={monthTasks} intro="month:{month.slice(0, 7)}" />
					{/if}
				{/snippet}
			</PagedTab>
		</div>
	</div>
{/if}
