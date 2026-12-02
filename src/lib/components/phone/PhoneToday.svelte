<script lang="ts">
	import { STATUSES } from '$lib/constants';
	import { tags, tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today.svelte';
	import { timer } from '$lib/stores/timer.svelte';
	import { boardTasks } from '$lib/boardTasks';
	import { addDays } from '$lib/dates';
	import { chronological } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import Timeline from '$lib/components/main/Timeline.svelte';
	import PhoneQuickAdd from './PhoneQuickAdd.svelte';
	import PhoneTaskCard from './PhoneTaskCard.svelte';
	import StatusTabs from './StatusTabs.svelte';
	import TimerCard from './TimerCard.svelte';
	import { todayDay, todayStatus } from './viewState';

	// Same set as the desktop board: the day's tasks plus the unfinished undated ones.
	const date = $derived($todayDay && $todayDay !== today.current ? $todayDay : today.current);
	const isToday = $derived(date === today.current);
	const todays = $derived(boardTasks($tasks, date));
	const shown = $derived(
		chronological(
			todays.filter((t) => t.status === $todayStatus),
			timer.current
		)
	);
	const label = $derived(STATUSES.find((s) => s.value === $todayStatus)?.label);
</script>

<div class="flex flex-col gap-4">
	<TimerCard {date} onshift={(n) => ($todayDay = addDays(date, n))} />
	<!-- Read-only strip of today's tracked time; empty (nothing drawn) until something is tracked. -->
	<Timeline tasks={isToday ? todays : $tasks} day={isToday ? undefined : date} readonly />
	<StatusTabs bind:value={$todayStatus} tasks={todays} />
	<section aria-label={label} class="flex flex-col gap-2">
		<div class="flex items-baseline justify-between px-1">
			<h2 class="text-sm font-semibold">{label}</h2>
			<span class="text-sm text-muted-foreground">
				{formatDecimalHours(sumHours(shown, $tags, timer.current))}
			</span>
		</div>
		{#each shown as task (task.id)}
			<PhoneTaskCard {task} tracking={isToday} />
		{:else}
			<p class="px-1 text-sm text-muted-foreground">Nothing here.</p>
		{/each}
		<PhoneQuickAdd date={$todayStatus === 'todo' && isToday ? null : date} status={$todayStatus} />
	</section>
</div>
