<script lang="ts">
	import { STATUSES } from '$lib/constants';
	import { dragging } from './holdDrag';
	import type { Task, TaskStatus } from '$lib/types';

	/** Segmented control over the four statuses: label and task count each. View state, not navigation. */
	let { value = $bindable(), tasks }: { value: TaskStatus; tasks: Task[] } = $props();
</script>

<div role="tablist" aria-label="Status" class="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
	{#each STATUSES as { value: status, label } (status)}
		{@const selected = status === value}
		<button
			type="button"
			role="tab"
			aria-selected={selected}
			onclick={() => (value = status)}
			data-drop-target={status}
			class="flex min-h-12 flex-col items-center justify-center rounded-md px-0.5 text-xs leading-tight transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring {$dragging?.over ===
			status
				? 'bg-primary text-primary-foreground'
				: selected
					? 'bg-card font-semibold text-foreground shadow-sm'
					: 'text-muted-foreground'}"
		>
			<span>{label}</span>
			<span class="text-base tabular-nums">{tasks.filter((t) => t.status === status).length}</span>
		</button>
	{/each}
</div>
