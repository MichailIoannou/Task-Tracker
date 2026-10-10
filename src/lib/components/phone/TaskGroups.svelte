<script lang="ts">
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import { STATUSES } from '$lib/constants';
	import { tags } from '$lib/stores/tasks';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { chronological } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import type { Task } from '$lib/types';
	import PhoneQuickAdd from './PhoneQuickAdd.svelte';
	import PhoneTaskCard from './PhoneTaskCard.svelte';

	/** One day's tasks grouped by status (as the desktop day column), with a quick add at the end. */
	let { date, tasks }: { date: string; tasks: Task[] } = $props();

	const groups = $derived(
		STATUSES.map(({ value }) => ({
			status: value,
			tasks: chronological(
				tasks.filter((t) => t.status === value),
				$timer
			)
		})).filter((g) => g.tasks.length > 0)
	);
</script>

<div class="flex flex-col gap-4">
	{#each groups as group (group.status)}
		<section
			aria-label={STATUSES.find((s) => s.value === group.status)?.label}
			class="flex flex-col gap-2"
		>
			<div class="flex items-center gap-2 px-1 text-xs">
				<StatusBadge status={group.status} />
				<span class="text-muted-foreground">
					{formatDecimalHours(sumHours(group.tasks, $tags, $runningTaskId))}
				</span>
			</div>
			{#each group.tasks as task (task.id)}
				<PhoneTaskCard {task} />
			{/each}
		</section>
	{:else}
		<p class="px-1 text-sm text-muted-foreground">No tasks on this day.</p>
	{/each}
	<PhoneQuickAdd {date} status="todo" />
</div>
