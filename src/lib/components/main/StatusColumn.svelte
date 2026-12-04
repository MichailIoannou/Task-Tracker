<script lang="ts">
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import CompactTask from '$lib/components/shared/CompactTask.svelte';
	import TaskCard from '$lib/components/shared/TaskCard.svelte';
	import TimelineMenu from './TimelineMenu.svelte';
	import BreaksCard from '$lib/components/shared/BreaksCard.svelte';
	import TaskQuickAdd from '$lib/components/shared/TaskQuickAdd.svelte';
	import { applyBatch, moveTask, updateTask } from '$lib/api';
	import { moveOps, statusOps } from '$lib/bulk';
	import { cardSelection, dragGroup, selectableCard } from '$lib/stores/cardSelection';
	import { STATUSES } from '$lib/constants';
	import { tasks as allTasks, tags } from '$lib/stores/tasks';
	import { draggableTask, taskDropZone } from '$lib/dnd';
	import { formatTasks } from '$lib/taskText';
	import { createTasksFromText } from '$lib/textDrop';
	import { wheel } from '$lib/wheel';
	import { wheelEffect } from '$lib/stores/settings';
	import { timer } from '$lib/stores/timer.svelte';
	import { chronological, firstStart, timedCount } from '$lib/order';
	import { sumHours } from '$lib/totals';
	import { formatTotal } from '$lib/utils';
	import { createCountUp, scaled } from '$lib/countUp.svelte';
	import type { Task, TaskStatus } from '$lib/types';

	let {
		status,
		tasks,
		date,
		compact = false,
		reorder = false,
		intro,
		breaks = []
	}: {
		status: TaskStatus;
		tasks: Task[];
		date: string | null;
		compact?: boolean;
		/** Dropping between cards places the task there (the Today board); off keeps plain status drops. */
		reorder?: boolean;
		/** Opening animation key (the Today tab): cards fade in oldest first, the hours count up. */
		intro?: string;
		/** The day's breaks shown as one card at the end (`splitBreaks`'s `taken`), or none. */
		breaks?: Task[];
	} = $props();
	const breakSecs = $derived(breaks.reduce((sum, t) => sum + t.trackedSecs, 0));

	const count = createCountUp(() => intro);
	const progress = $derived(count.value);
	// Card i starts at i/n of the first 60 % of the run and fades over the last 40 %.
	function fade(i: number, n: number) {
		if (progress >= 1) return undefined;
		return Math.min(1, Math.max(0, (progress - (i / n) * 0.6) / 0.4));
	}

	const label = $derived(STATUSES.find((s) => s.value === status)?.label ?? status);
	const total = $derived(sumHours(tasks, $tags, timer.current));
	// Timed tasks first, by when they were first timed; the rest in their manual order.
	const ordered = $derived(chronological(tasks, timer.current));
	const timed = $derived(timedCount(ordered, timer.current));

	// Timed tasks stand where the clock puts them, so only the untimed tail takes a dropped position.
	function pinned(id: string) {
		const task = $allTasks.find((t) => t.id === id);
		return task && firstStart(task, timer.current, Date.now()) !== null ? null : timed;
	}

	// The dragged card usually comes from another column, so look it up in the full list.
	async function drop(id: string, beforeId: string | null) {
		const group = dragGroup(id);
		if (group.length > 1) return dropGroup(group, beforeId);
		const task = $allTasks.find((t) => t.id === id);
		if (!task) return;
		if (task.status !== status) await updateTask({ ...task, status });
		if (reorder && pinned(id) !== null) await moveTask(id, beforeId);
	}

	/** A dragged multi-selection: every card takes this status (and the drop position), as one undo step. */
	async function dropGroup(ids: string[], beforeId: string | null) {
		const moved = ids.flatMap((id) => $allTasks.find((t) => t.id === id) ?? []);
		const placed = reorder ? ids.filter((id) => pinned(id) !== null) : [];
		const ops = [...statusOps(moved, status), ...moveOps(placed, beforeId)];
		if (ops.length) await applyBatch(ops);
	}
	const selected = $derived(new Set($cardSelection.ids));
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
		<span class="text-sm text-muted-foreground">{formatTotal(scaled(total, progress))}</span>
	</header>
	<TimelineMenu tasks={ordered}>
		{#snippet children(props)}
			<div {...props} role="list" class="flex flex-col gap-2" use:wheel={$wheelEffect}>
				{#each ordered as task, i (task.id)}
					<div
						role="listitem"
						data-task-id={task.id}
						use:draggableTask={{
							id: task.id,
							text: formatTasks([task], $tags),
							count: () => dragGroup(task.id).length
						}}
						use:selectableCard={task.id}
						class="rounded-lg"
						style:opacity={fade(i, ordered.length)}
					>
						{#if compact}
							<CompactTask {task} selected={selected.has(task.id)} />
						{:else}
							<TaskCard {task} selected={selected.has(task.id)} />
						{/if}
					</div>
				{/each}
				{#if breaks.length}
					<div role="listitem"><BreaksCard taken={breaks} secs={breakSecs} /></div>
				{/if}
			</div>
		{/snippet}
	</TimelineMenu>
	<TaskQuickAdd {date} {status} />
</section>
