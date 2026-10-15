<script lang="ts">
	/**
	 * Kit status select: the app's StatusSelect (task panel, task cards): a borderless small select trigger
	 * showing the status chip, opening a list of the four status chips. Reduced: the list is drawn in place when
	 * `open`. `state`: normal, hovered, disabled.
	 */
	import { ChevronDown } from '@lucide/svelte';

	let {
		status = $bindable('in-progress'),
		open = false,
		state: visual = 'normal',
		chipRadius = 26,
		listRadius = 10
	}: {
		status?: string;
		open?: boolean;
		state?: string;
		chipRadius?: number;
		listRadius?: number;
	} = $props();

	// Copy of the app's STATUSES (src/lib/constants.ts).
	const statuses = [
		{ value: 'todo', label: 'Todo', class: 'bg-nord12 text-swatch-on' },
		{ value: 'in-progress', label: 'In Progress', class: 'bg-nord15 text-swatch-on-nord15' },
		{ value: 'done', label: 'Done', class: 'bg-nord14 text-swatch-on-nord14' },
		{
			value: 'no-status',
			label: 'No Status',
			class: 'bg-nord4 text-swatch-on dark:bg-nord3 dark:text-nord6'
		}
	];
	const current = $derived(statuses.find((s) => s.value === status) ?? statuses[3]);
</script>

{#snippet chip(s: (typeof statuses)[number])}
	<span
		class="inline-flex h-5 items-center px-2 text-xs font-medium {s.class}"
		style="border-radius: {chipRadius}px">{s.label}</span
	>
{/snippet}

<div class="inline-flex flex-col gap-1">
	<button
		type="button"
		aria-label="Status"
		disabled={visual === 'disabled'}
		onclick={() => (open = !open)}
		class="inline-flex h-8 items-center gap-1 rounded-md px-1 text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 {visual ===
		'hovered'
			? 'bg-muted'
			: ''}"
	>
		{@render chip(current)}
		<ChevronDown class="size-4 opacity-50" />
	</button>
	{#if open}
		<div
			role="listbox"
			class="flex w-40 flex-col gap-0.5 bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
			style="border-radius: {listRadius}px"
		>
			{#each statuses as s (s.value)}
				<button
					type="button"
					role="option"
					aria-selected={s.value === status}
					onclick={() => ((status = s.value), (open = false))}
					class="flex items-center rounded-md px-2 py-1.5 hover:bg-accent">{@render chip(s)}</button
				>
			{/each}
		</div>
	{/if}
</div>
