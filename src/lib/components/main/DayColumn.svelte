<script lang="ts">
	import CompactTask from '$lib/components/shared/CompactTask.svelte';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import BreaksCard from '$lib/components/shared/BreaksCard.svelte';
	import TaskQuickAdd from '$lib/components/shared/TaskQuickAdd.svelte';
	import { applyBatch, updateTask } from '$lib/api';
	import { updateOps } from '$lib/bulk';
	import {
		cardSelection,
		dragGroup,
		droppedGroup,
		selectableCard
	} from '$lib/stores/cardSelection';
	import { tasks as allTasks, tags } from '$lib/stores/tasks';
	import { formatDate } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import { draggableTask, taskDropZone } from '$lib/dnd';
	import { formatTasks } from '$lib/taskText';
	import { createTasksFromText } from '$lib/textDrop';
	import { STATUSES } from '$lib/constants';
	import { splitBreaks } from '$lib/boardTasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { chronological } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatTotal } from '$lib/utils';
	import type { Task, TaskStatus } from '$lib/types';

	let {
		date,
		tasks,
		adding = false,
		onaddfinish
	}: {
		date: string;
		tasks: Task[];
		/** Open the New Task box at once (a folded weekend day's "+"). */
		adding?: boolean;
		/** Called when that box closes, with `TaskQuickAdd`'s `onfinish` argument. */
		onaddfinish?: (created: Promise<Task> | null) => void;
	} = $props();

	const total = $derived(sumHours(tasks, $tags, timer.current));
	const isToday = $derived(date === today.current);

	// The dragged card usually comes from another column, so look it up in the full list.
	// `status` is set when dropped on a status group, left alone when dropped beside the groups.
	function drop(id: string, status?: TaskStatus) {
		// A dragged multi-selection moves as a whole, as one undo step.
		const group = droppedGroup(id, $allTasks);
		if (group) return void applyBatch(updateOps(group, status ? { date, status } : { date }));
		const task = $allTasks.find((t) => t.id === id);
		if (!task) return;
		if (task.date !== date || (status && task.status !== status))
			updateTask({ ...task, date, status: status ?? task.status });
	}

	// A past day's breaks are one card, in the group of the first with tracked time (`splitBreaks`).
	// Today's and later days' stay separate cards while breaks are taken.
	const split = $derived(splitBreaks(tasks, $tags, timer.current, date < today.current));
	const taken = $derived(split.taken);
	const listed = $derived(split.listed);

	const selected = $derived(new Set($cardSelection.ids));

	// Every status group shows, so a card can be dropped on any of them.
	const groups = $derived(
		STATUSES.map(({ value }) => ({
			status: value,
			tasks: chronological(
				listed.filter((t) => t.status === value),
				timer.current
			)
		}))
	);
</script>

<section
	aria-label={formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
	use:taskDropZone={{ ondrop: (id) => drop(id) }}
	class="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card/40 p-2 transition-colors data-[drag-over]:bg-muted/50 data-[drag-over]:ring-2 data-[drag-over]:ring-ring xl:h-full xl:min-h-0"
>
	<header class="flex items-baseline justify-between gap-2 px-1">
		<h2 class="text-sm font-semibold {isToday ? 'text-primary' : ''}">
			{formatDate(date, { weekday: 'short' })}
			<span class="font-normal {isToday ? '' : 'text-muted-foreground'}">
				{formatDate(date, { month: 'short', day: 'numeric' })}
			</span>
		</h2>
		<span class="text-xs text-muted-foreground">{formatTotal(total)}</span>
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
				class="flex flex-col gap-1.5 rounded-md p-1 transition-colors data-[drag-over]:bg-muted data-[drag-over]:ring-2 data-[drag-over]:ring-ring"
			>
				<div class="flex items-center gap-2 text-xs">
					<StatusBadge status={group.status} />
					<span class="text-muted-foreground">
						{formatTotal(sumHours(group.tasks, $tags, timer.current))}
					</span>
				</div>
				<!-- An empty group shrinks to its chip. -->
				{#if group.tasks.length > 0 || taken[0]?.status === group.status}
					<ul class="flex flex-col gap-2">
						{#each group.tasks as task (task.id)}
							<li
								use:draggableTask={{
									id: task.id,
									text: formatTasks([task], $tags),
									count: () => dragGroup(task.id).length
								}}
								use:selectableCard={task.id}
							>
								<CompactTask {task} selected={selected.has(task.id)} />
							</li>
						{/each}
						{#if taken[0]?.status === group.status}
							<li><BreaksCard {taken} secs={split.secs} /></li>
						{/if}
					</ul>
				{/if}
			</div>
		{/each}

		<TaskQuickAdd {date} status="todo" compact opened={adding} onfinish={onaddfinish} />
	</div>
</section>
