<script lang="ts">
	/**
	 * Kit task card: the app's TaskCard (desktop task lists). Record dot, title, spent time, tags; the running
	 * task has a primary border and a green dot. Reduced: no link, timer or delete dialog.
	 * `state`: hovered (muted background), selected (running), dragged (the dashed drag-source outline).
	 */
	let {
		title = 'Write the weekly report',
		spent = '1h 20m',
		tags = 'nord8,nord14',
		state = 'normal',
		radius = 10,
		padding = 12,
		gap = 6
	}: {
		title?: string;
		spent?: string;
		/** Comma-separated tag colours. */
		tags?: string;
		state?: string;
		radius?: number;
		padding?: number;
		gap?: number;
	} = $props();

	const running = $derived(state === 'selected');
	const colors = $derived(
		tags
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean)
	);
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

<div data-drag-source={state === 'dragged' ? '' : undefined}>
	<div
		class="group relative isolate flex w-64 flex-col border {running
			? 'border-primary'
			: 'border-border'} text-card-foreground transition-colors {state === 'hovered'
			? 'bg-muted'
			: 'bg-card hover:bg-muted'}"
		style="border-radius: {radius}px; padding: {padding}px; gap: {gap}px"
	>
		<div class="flex items-center gap-1">
			<span class="-my-1.5 -ml-1.5 flex size-7 shrink-0 items-center justify-center">
				<span
					class="size-2.5 rounded-full {running
						? 'bg-nord14'
						: `bg-current text-foreground/20 group-hover:text-nord11 dark:text-background ${state === 'hovered' ? 'text-nord11!' : ''}`}"
				></span>
			</span>
			<span class="min-w-0 flex-1 text-sm font-medium break-words">{title}</span>
		</div>
		<div class="text-xs text-muted-foreground">{spent}</div>
		{#if colors.length}
			<div class="flex flex-wrap gap-1">
				{#each colors as c, i (i)}
					<span
						class="inline-flex h-5 items-center rounded-4xl px-2 text-xs font-medium {tagClass[c] ??
							'bg-nord3 text-nord6'}">{c}</span
					>
				{/each}
			</div>
		{/if}
	</div>
</div>
