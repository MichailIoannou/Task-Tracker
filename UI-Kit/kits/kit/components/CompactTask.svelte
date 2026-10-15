<script lang="ts">
	/**
	 * Kit compact task: the app's CompactTask (week columns, timeline side lists). One-line title, spent time
	 * and tags; a delete button shows on hover. Reduced: no link or delete dialog.
	 */
	import { Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		title = 'Plan the sprint review',
		spent = '45m',
		tags = 'nord12',
		state = 'normal',
		radius = 10,
		padding = 8
	}: {
		title?: string;
		spent?: string;
		/** Comma-separated tag colours. */
		tags?: string;
		state?: string;
		radius?: number;
		padding?: number;
	} = $props();

	const colors = $derived(
		tags
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean)
	);
	const hovered = $derived(state === 'hovered');
	const tagClass: Record<string, string> = {
		nord7: 'bg-nord7 text-swatch-on',
		nord8: 'bg-nord8 text-swatch-on',
		nord9: 'bg-nord9 text-swatch-on-nord9',
		nord10: 'bg-nord10 text-swatch-on-10',
		nord11: 'bg-nord11 text-swatch-on-nord11',
		nord12: 'bg-nord12 text-swatch-on',
		nord13: 'bg-nord13 text-swatch-on',
		nord14: 'bg-nord14 text-swatch-on-nord14',
		nord15: 'bg-nord15 text-swatch-on-nord15'
	};
</script>

<div data-drag-source={state === 'dragged' ? '' : undefined} class="w-56">
	<div
		class="group relative flex min-w-0 flex-col gap-1 border border-border text-card-foreground transition-colors {hovered
			? 'bg-muted'
			: 'bg-card hover:bg-muted'}"
		style="border-radius: {radius}px; padding: {padding}px"
	>
		<span {title} class="block min-w-0 truncate pr-7 text-sm font-medium">{title}</span>
		<div class="flex flex-wrap items-center gap-1 text-xs">
			<span class="text-muted-foreground tabular-nums">{spent}</span>
			{#each colors as c, i (i)}
				<span
					class="inline-flex h-5 items-center rounded-4xl px-2 text-xs font-medium {tagClass[c] ??
						'bg-nord3 text-nord6'}">{c}</span
				>
			{/each}
		</div>
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label="Delete task"
			class="absolute top-1 right-1 {hovered ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}"
		>
			<Trash2 />
		</Button>
	</div>
</div>
