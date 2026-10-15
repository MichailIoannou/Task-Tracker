<script lang="ts">
	/**
	 * Kit phone drop bar: the app's DropBar (phone, while a task is dragged): four status targets above the
	 * bottom navigation; the one under the finger in primary. Reduced: drawn in place.
	 * `state`: normal, dragged (a target is hovered by the dragged task).
	 */
	let {
		over = 'done',
		state: visual = 'dragged',
		radius = 6,
		width = 360
	}: { over?: string; state?: string; radius?: number; width?: number } = $props();

	const statuses = [
		{ value: 'todo', label: 'Todo' },
		{ value: 'in-progress', label: 'In Progress' },
		{ value: 'done', label: 'Done' },
		{ value: 'no-status', label: 'No Status' }
	];
</script>

<div
	class="grid grid-cols-4 gap-1 border-t border-border bg-card p-2"
	style="width: {width}px; max-width: 100%"
>
	{#each statuses as { value, label } (value)}
		<div
			class="flex min-h-14 items-center justify-center text-center text-xs leading-tight font-medium transition-colors {visual ===
				'dragged' && over === value
				? 'bg-primary text-primary-foreground'
				: 'bg-muted text-muted-foreground'}"
			style="border-radius: {radius}px"
		>
			{label}
		</div>
	{/each}
</div>
