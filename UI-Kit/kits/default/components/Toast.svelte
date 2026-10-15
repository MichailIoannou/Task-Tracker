<script lang="ts">
	/**
	 * Kit toast: the app's sonner Toaster notification (undo hints, errors, saved messages) in the popover
	 * colours. Reduced: one toast drawn in place, no stacking or timeout.
	 */
	import { CircleCheck, Info, OctagonX, TriangleAlert } from '@lucide/svelte';

	let {
		message = 'Task deleted',
		description = '',
		type = 'normal',
		action = 'Undo',
		radius = 8,
		width = 356
	}: {
		message?: string;
		description?: string;
		/** normal, success, info, warning, error. */
		type?: string;
		/** Action button label; empty for none. */
		action?: string;
		radius?: number;
		width?: number;
	} = $props();

	const icons = { success: CircleCheck, info: Info, warning: TriangleAlert, error: OctagonX };
	const Icon = $derived(icons[type as keyof typeof icons]);
</script>

<div
	role="status"
	class="flex items-center gap-2 border border-border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
	style="border-radius: {radius}px; width: {width}px; max-width: 100%"
>
	{#if Icon}<Icon class="size-4 shrink-0" />{/if}
	<div class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="font-medium">{message}</span>
		{#if description}<span class="text-muted-foreground">{description}</span>{/if}
	</div>
	{#if action}
		<button
			type="button"
			class="h-6 shrink-0 rounded bg-primary px-2 text-xs font-medium text-primary-foreground"
			>{action}</button
		>
	{/if}
</div>
