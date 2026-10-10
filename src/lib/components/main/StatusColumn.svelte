<script lang="ts">
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import CompactTask from '$lib/components/shared/CompactTask.svelte';
	import TaskCard from '$lib/components/shared/TaskCard.svelte';
	import TaskQuickAdd from '$lib/components/shared/TaskQuickAdd.svelte';
	import { moveTask, updateTask } from '$lib/api';
	import { STATUSES } from '$lib/constants';
	import { tasks as allTasks, tags } from '$lib/stores/tasks';
	import { draggableTask, taskDropZone } from '$lib/dnd';
	import { formatTasks } from '$lib/taskText';
	import { createTasksFromText } from '$lib/textDrop';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { chronological, firstStart, timedCount } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import type { Task, TaskStatus } from '$lib/types';

	let {
		status,
		tasks,
		date,
		compact = false,
		reorder = false
	}: {
		status: TaskStatus;
		tasks: Task[];
		date: string | null;
		compact?: boolean;
		/** Dropping between cards places the task there (the Today board); off keeps plain status drops. */
		reorder?: boolean;
	} = $props();

	const label = $derived(STATUSES.find((s) => s.value === status)?.label ?? status);
	const total = $derived(sumHours(tasks, $tags, $runningTaskId));
	// Timed tasks first, by when they were first timed; the rest in their manual order.
	const ordered = $derived(chronological(tasks, $timer));
	const timed = $derived(timedCount(ordered, $timer));

	// Timed tasks stand where the clock puts them, so only the untimed tail takes a dropped position.
	function pinned(id: string) {
		const task = $allTasks.find((t) => t.id === id);
		return task && firstStart(task, $timer, Date.now()) !== null ? null : timed;
	}

	// The dragged card usually comes from another column, so look it up in the full list.
	async function drop(id: string, beforeId: string | null) {
		const task = $allTasks.find((t) => t.id === id);
		if (!task) return;
		if (task.status !== status) await updateTask({ ...task, status });
		if (reorder && pinned(id) !== null) await moveTask(id, beforeId);
	}
</script>

<section
	aria-label={label}
	use:taskDropZone={{
		ondrop: drop,
		reorder,
		pinned,
		ontext: (text) => createTasksFromText(text, status, date)
	}}
	class="flex h-full flex-col gap-3 rounded-lg p-2 transition-colors data-[drag-over]:bg-muted/50 data-[drag-over]:ring-2 data-[drag-over]:ring-ring"
>
	<header class="flex items-center gap-2 px-1">
		<StatusBadge {status} />
		<span class="text-sm text-muted-foreground">{formatDecimalHours(total)}</span>
	</header>
	<div role="list" class="flex flex-col gap-2">
		{#each ordered as task (task.id)}
			<div
				role="listitem"
				data-task-id={task.id}
				use:draggableTask={{ id: task.id, text: formatTasks([task], $tags) }}
				class="rounded-lg"
			>
				{#if compact}
					<CompactTask {task} />
				{:else}
					<TaskCard {task} />
				{/if}
			</div>
		{/each}
	</div>
	<TaskQuickAdd {date} {status} />
</section>
