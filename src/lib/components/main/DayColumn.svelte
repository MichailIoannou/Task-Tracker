<script lang="ts">
	import CompactTask from '$lib/components/shared/CompactTask.svelte';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import TaskQuickAdd from '$lib/components/shared/TaskQuickAdd.svelte';
	import { updateTask } from '$lib/api';
	import { tasks as allTasks, tags } from '$lib/stores/tasks';
	import { formatDate } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import { draggableTask, taskDropZone } from '$lib/dnd';
	import { formatTasks } from '$lib/taskText';
	import { createTasksFromText } from '$lib/textDrop';
	import { isBreakTask, STATUSES } from '$lib/constants';
	import { taskHref } from '$lib/taskPanel';
	import { timer } from '$lib/stores/timer.svelte';
	import { chronological } from '$lib/order';
	import { sumHours, tagsOf } from '$lib/totals';
	import { formatDecimalHours, formatSecsHM } from '$lib/utils';
	import type { Task, TaskStatus } from '$lib/types';

	let { date, tasks }: { date: string; tasks: Task[] } = $props();

	const total = $derived(sumHours(tasks, $tags, timer.current));
	const isToday = $derived(date === today.current);

	// The dragged card usually comes from another column, so look it up in the full list.
	// `status` is set when dropped on a status group, left alone when dropped beside the groups.
	function drop(id: string, status?: TaskStatus) {
		const task = $allTasks.find((t) => t.id === id);
		if (!task) return;
		if (task.date !== date || (status && task.status !== status))
			updateTask({ ...task, date, status: status ?? task.status });
	}

	// A past day's breaks are one card, in the group of the first with tracked time; it opens that one,
	// whose view shows all the day's breaks (`shownTogether`). Breaks with no time count for nothing, as
	// in the break box, and with none taken there is no card. Today's and later days' stay separate cards
	// while breaks are taken, but those with no time (only planned, or cut at once) are not shown.
	const breaks = $derived(
		date < today.current
			? chronological(
					tasks.filter((t) => isBreakTask(t, $tags)),
					timer.current
				)
			: []
	);
	const taken = $derived(breaks.filter((t) => t.trackedSecs > 0));
	const breakSecs = $derived(taken.reduce((sum, t) => sum + t.trackedSecs, 0));
	const listed = $derived(
		tasks.filter(
			(t) =>
				!breaks.includes(t) &&
				!(t.trackedSecs === 0 && timer.current?.taskId !== t.id && isBreakTask(t, $tags))
		)
	);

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
						{formatDecimalHours(sumHours(group.tasks, $tags, timer.current))}
					</span>
				</div>
				<ul class="flex flex-col gap-2">
					{#each group.tasks as task (task.id)}
						<li use:draggableTask={{ id: task.id, text: formatTasks([task], $tags) }}>
							<CompactTask {task} />
						</li>
					{/each}
					{#if taken[0]?.status === group.status}
						<li
							data-testid="day-breaks"
							class="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card p-2 text-card-foreground transition-colors hover:bg-muted"
						>
							<a
								href={taskHref(taken[0].id)}
								class="block min-w-0 truncate text-sm font-medium focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
							>
								Breaks
							</a>
							<div class="flex flex-wrap items-center gap-1 text-xs">
								<span class="text-muted-foreground tabular-nums">
									{formatSecsHM(breakSecs)} · {taken.length}
								</span>
								{#each tagsOf(taken[0], $tags) as tag (tag.id)}
									<TagBadge {tag} />
								{/each}
							</div>
						</li>
					{/if}
				</ul>
			</div>
		{/each}

		<TaskQuickAdd {date} status="todo" compact />
	</div>
</section>
