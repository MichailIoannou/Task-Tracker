<script lang="ts">
	import { STATUSES } from '$lib/constants';
	import { tags, tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { chronological } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import Timeline from '$lib/components/main/Timeline.svelte';
	import PhoneQuickAdd from './PhoneQuickAdd.svelte';
	import PhoneTaskCard from './PhoneTaskCard.svelte';
	import StatusTabs from './StatusTabs.svelte';
	import TimerCard from './TimerCard.svelte';
	import { todayStatus } from './viewState';

	// Same set as the desktop board: today's tasks plus the undated ones.
	const todays = $derived($tasks.filter((t) => t.date === $today || t.date === null));
	const shown = $derived(
		chronological(
			todays.filter((t) => t.status === $todayStatus),
			$timer
		)
	);
	const label = $derived(STATUSES.find((s) => s.value === $todayStatus)?.label);
</script>

<div class="flex flex-col gap-4">
	<TimerCard />
	<!-- Read-only strip of today's tracked time; empty (nothing drawn) until something is tracked. -->
	<Timeline tasks={todays} readonly />
	<StatusTabs bind:value={$todayStatus} tasks={todays} />
	<section aria-label={label} class="flex flex-col gap-2">
		<div class="flex items-baseline justify-between px-1">
			<h2 class="text-sm font-semibold">{label}</h2>
			<span class="text-sm text-muted-foreground">
				{formatDecimalHours(sumHours(shown, $tags, $runningTaskId))}
			</span>
		</div>
		{#each shown as task (task.id)}
			<PhoneTaskCard {task} />
		{:else}
			<p class="px-1 text-sm text-muted-foreground">Nothing here.</p>
		{/each}
		<PhoneQuickAdd date={$todayStatus === 'todo' ? null : $today} status={$todayStatus} />
	</section>
</div>
