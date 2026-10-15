<script lang="ts">
	/**
	 * Kit phone task card: the app's PhoneTaskCard: record button, title, spent time and tags, a menu button;
	 * primary border while running, held to drag. Reduced: no hold-drag or menu.
	 * `state`: normal, selected (running), dragged.
	 */
	import { Circle, Ellipsis } from '@lucide/svelte';

	let {
		title = 'Write the weekly report',
		spent = '1h 20m',
		tags = 'nord8,nord14',
		state: visual = 'normal',
		radius = 8,
		width = 340
	}: {
		title?: string;
		spent?: string;
		tags?: string;
		state?: string;
		radius?: number;
		width?: number;
	} = $props();

	const colors = $derived(
		tags
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean)
	);
	const running = $derived(visual === 'selected');
</script>

<div
	class="flex items-center border bg-card text-card-foreground select-none {running
		? 'border-primary'
		: 'border-border'} {visual === 'dragged' ? 'opacity-60 shadow-lg' : ''}"
	style="border-radius: {radius}px; width: {width}px; max-width: 100%"
>
	<button
		type="button"
		aria-label="Start timer"
		class="ml-1 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-nord11/60 hover:bg-muted"
	>
		{#if running}
			<span class="size-2.5 rounded-full bg-nord14"></span>
		{:else}
			<Circle class="size-4 fill-current" />
		{/if}
	</button>
	<div class="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1 px-2 py-2">
		<span class="text-sm font-medium break-words">{title}</span>
		<span class="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
			<span class="tabular-nums">{spent}</span>
			{#each colors as c, i (i)}<span
					class="size-2 rounded-full"
					style="background-color: var(--color-{c})"
				></span>{/each}
		</span>
	</div>
	<button
		type="button"
		aria-label="Task menu"
		class="mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
		><Ellipsis class="size-5" /></button
	>
</div>
