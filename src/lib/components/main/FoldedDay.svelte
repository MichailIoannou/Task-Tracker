<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import { updateTask } from '$lib/api';
	import { formatDate } from '$lib/dates';
	import { taskDropZone } from '$lib/dnd';
	import { tasks } from '$lib/stores/tasks';
	import { tooltipProps } from '$lib/tooltip';

	/** An empty weekend day on Weekly: a narrow dashed strip with the day and a "+" that opens it to
	 * add a task. A card dropped on it moves to that day. */
	let { date, onadd }: { date: string; onadd: () => void } = $props();

	function drop(id: string) {
		const task = $tasks.find((t) => t.id === id);
		if (task && task.date !== date) updateTask({ ...task, date });
	}
</script>

<section
	aria-label={formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
	use:taskDropZone={{ ondrop: drop }}
	class="flex min-w-0 flex-col items-center gap-2 rounded-lg border border-dashed border-border py-2 transition-colors data-[drag-over]:bg-muted/50 data-[drag-over]:ring-2 data-[drag-over]:ring-ring max-xl:hidden"
	data-testid="folded-day"
>
	<span class="text-xs font-semibold">{formatDate(date, { weekday: 'short' })}</span>
	<span class="text-xs text-muted-foreground">{formatDate(date, { day: 'numeric' })}</span>
	<button
		type="button"
		aria-label="Add a task on {formatDate(date, { weekday: 'long' })}"
		{...tooltipProps('Add a task')}
		class="mt-1 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
		onclick={onadd}><Plus class="size-4" /></button
	>
</section>
