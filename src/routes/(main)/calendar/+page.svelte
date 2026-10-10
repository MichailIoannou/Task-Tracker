<script lang="ts">
	import Calendar from '$lib/components/shared/Calendar.svelte';
	import StatusColumn from '$lib/components/main/StatusColumn.svelte';
	import { STATUSES } from '$lib/constants';
	import { formatDate, todayKey } from '$lib/dates';
	import { updateTask } from '$lib/api';
	import { tags, tasks } from '$lib/stores/tasks';
	import { runningTaskId } from '$lib/stores/timer';
	import { sumHours } from '$lib/totals';
	import type { Task } from '$lib/types';

	let selected = $state(todayKey());

	const marked = $derived(
		new Set($tasks.map((t) => t.date).filter((d): d is string => d !== null))
	);

	// Same sum as the Weekly view's day column.
	const totals = $derived.by(() => {
		const byDate = new Map<string, Task[]>();
		for (const t of $tasks) {
			if (t.date) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);
		}
		return new Map(
			[...byDate].map(([date, list]) => [date, sumHours(list, $tags, $runningTaskId)])
		);
	});
	const dayTasks = $derived($tasks.filter((t) => t.date === selected));

	function reschedule(id: string, date: string) {
		const task = $tasks.find((t) => t.id === id);
		if (task && task.date !== date) updateTask({ ...task, date });
	}
	import PhoneCalendar from '$lib/components/phone/PhoneCalendar.svelte';
	import { isPhone } from '$lib/platform';
</script>

{#if isPhone}
	<PhoneCalendar />
{:else}
	<div class="-m-4 flex min-h-0 flex-col md:-m-6 md:h-[calc(100%+3rem)] md:flex-row">
		<div class="h-[32rem] shrink-0 p-4 md:h-auto md:min-w-0 md:flex-1 md:shrink md:p-6">
			<Calendar bind:selected {marked} {totals} ondropday={reschedule} />
		</div>
		<aside
			class="flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-t p-4 md:w-80 md:border-t-0 md:border-l"
		>
			<h2 class="px-2 text-lg font-semibold">
				{formatDate(selected, { weekday: 'long', month: 'long', day: 'numeric' })}
			</h2>
			{#each STATUSES as { value } (value)}
				<div>
					<StatusColumn
						status={value}
						tasks={dayTasks.filter((t) => t.status === value)}
						date={selected}
						compact
					/>
				</div>
			{/each}
		</aside>
	</div>
{/if}
