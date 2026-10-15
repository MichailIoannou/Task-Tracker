<script lang="ts">
	/**
	 * Kit dialog: the app's shadcn Dialog content as used by DeleteTaskDialog / RenameTaskDialog: title,
	 * description, footer with Cancel and a confirm button. Reduced: drawn in place (no overlay, portal or
	 * open / close animation).
	 */
	import { X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		title = 'Delete “Write the weekly report”?',
		description = 'You can undo this afterwards.',
		confirm = 'Delete',
		destructive = true,
		closeButton = false,
		radius = 14,
		width = 384
	}: {
		title?: string;
		description?: string;
		confirm?: string;
		destructive?: boolean;
		closeButton?: boolean;
		radius?: number;
		width?: number;
	} = $props();
</script>

<div
	role="dialog"
	aria-label={title}
	class="relative grid w-full gap-4 overflow-hidden bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10"
	style="border-radius: {radius}px; max-width: {width}px"
>
	<div class="flex flex-col gap-2">
		<h2 class="text-base leading-none font-medium">{title}</h2>
		<p class="text-sm text-muted-foreground">{description}</p>
	</div>
	<div class="-mx-4 -mb-4 flex flex-row justify-end gap-2 border-t bg-muted/50 p-4">
		<Button variant="outline">Cancel</Button>
		<Button variant={destructive ? 'destructive' : 'default'}>{confirm}</Button>
	</div>
	{#if closeButton}
		<Button variant="ghost" class="absolute top-2 right-2" size="icon-sm" aria-label="Close"
			><X /></Button
		>
	{/if}
</div>
