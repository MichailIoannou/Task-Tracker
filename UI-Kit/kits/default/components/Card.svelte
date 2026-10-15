<script lang="ts">
	/** Kit card: the app's shadcn Card with header, content and an optional footer (settings cards, stats). */
	let {
		title = 'Appearance',
		description = 'Theme, colours and sizes',
		body = 'Card content goes here.',
		footer = false,
		size = 'default',
		radius = 14,
		spacing = 16
	}: {
		title?: string;
		description?: string;
		body?: string;
		footer?: boolean;
		size?: 'default' | 'sm';
		radius?: number;
		spacing?: number;
	} = $props();

	const pad = $derived(size === 'sm' ? Math.round(spacing * 0.75) : spacing);
</script>

<div
	data-slot="card"
	class="flex w-72 flex-col overflow-hidden bg-card text-sm text-card-foreground ring-1 ring-foreground/10"
	style="border-radius: {radius}px; gap: {pad}px; padding-top: {pad}px; padding-bottom: {footer
		? 0
		: pad}px"
>
	<div class="grid gap-1" style="padding-inline: {pad}px">
		<div class="text-base leading-snug font-medium">{title}</div>
		{#if description}<div class="text-sm text-muted-foreground">{description}</div>{/if}
	</div>
	<div style="padding-inline: {pad}px">{body}</div>
	{#if footer}
		<div class="flex items-center border-t bg-muted/50" style="padding: {pad}px">
			<span class="text-muted-foreground">Footer</span>
		</div>
	{/if}
</div>
