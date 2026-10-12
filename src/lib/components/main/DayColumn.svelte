<script lang="ts">
	import CompactTask from '$lib/components/shared/CompactTask.svelte';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import TaskQuickAdd from '$lib/components/shared/TaskQuickAdd.svelte';
	import { updateTask } from '$lib/api';
	import { tasks as allTasks, tags } from '$lib/stores/tasks';
	import { formatDate } from '$lib/dates';
	import { today } from '$lib/stores/today';
	import { draggableTask, taskDropZone } from '$lib/dnd';
	import { formatTasks } from '$lib/taskText';
	import { createTasksFromText } from '$lib/textDrop';
	import { STATUSES } from '$lib/constants';
	import { timer } from '$lib/stores/timer';
	import { chronological } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import type { Task, TaskStatus } from '$lib/types';

	let { date, tasks }: { date: string; tasks: Task[] } = $props();

	const total = $derived(sumHours(tasks, $tags, $timer));
	const isToday = $derived(date === $today);

	// The dragged card usually comes from another column, so look it up in the full list.
	// `status` is set when dropped on a status group, left alone when dropped beside the groups.
	function drop(id: string, status?: TaskStatus) {
		const task = $allTasks.find((t) => t.id === id);
		if (!task) return;
		if (task.date !== date || (status && task.status !== status))
			updateTask({ ...task, date, status: status ?? task.status });
	}

	// Every status group shows, so a card can be dropped on any of them.
	const groups = $derived(
		STATUSES.map(({ value }) => ({
			status: value,
			tasks: chronological(
				tasks.filter((t) => t.status === value),
				$timer
			)
		}))
	);
</script>

<section
	aria-label={formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
	use:taskDropZone={{ ondrop: (id) => drop(id) }}
	class="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-muted/30 p-2 transition-colors data-[drag-over]:bg-muted/50 data-[drag-over]:ring-2 data-[drag-over]:ring-ring xl:h-full xl:min-h-0"
>
	<header class="flex items-baseline justify-between gap-2 px-1">
		<h2 class="text-sm font-semibold {isToday ? 'text-primary' : ''}">
			{formatDate(date, { weekday: 'short' })}
			<span class="font-normal {isToday ? '' : 'text-muted-foreground'}">
				{formatDate(date, { month: 'short', day: 'numeric' })}
			</span>
		</h2>
		<span class="text-xs text-muted-foreground">{formatDecimalHours(total)}</span>
	</header>

	<div class="flex flex-col gap-2 xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
		{#each groups as group (group.status)}
			<div
				role="group"
				aria-label={STATUSES.find((s) => s.value === group.status)?.label}
				use:taskDropZone={{
					ondrop: (id) => drop(id, group.status),
					ontext: (text) => createTasksFromText(text, group.status, date)
				}}
				class="flex flex-col gap-2 rounded-md p-1 transition-colors data-[drag-over]:bg-muted data-[drag-over]:ring-2 data-[drag-over]:ring-ring"
			>
				<div class="flex items-center gap-2 text-xs">
					<StatusBadge status={group.status} />
					<span class="text-muted-foreground">
						{formatDecimalHours(sumHours(group.tasks, $tags, $timer))}
					</span>
				</div>
				<ul class="flex flex-col gap-2">
					{#each group.tasks as task (task.id)}
						<li use:draggableTask={{ id: task.id, text: formatTasks([task], $tags) }}>
							<CompactTask {task} />
						</li>
					{/each}
				</ul>
			</div>
		{/each}

		<TaskQuickAdd {date} status="todo" compact />
	</div>
</section>
