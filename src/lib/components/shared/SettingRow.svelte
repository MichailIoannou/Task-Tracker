<script lang="ts">
	import type { Snippet } from 'svelte';

	/** One Settings row: the label and a line of help on the left, the control on the right. It never
	 * wraps: the text column shrinks instead. Give `labelFor` for a control with its own id (a <label>
	 * names it), or `labelId` for one that points at its label (`aria-labelledby`). */
	let {
		title,
		description,
		note,
		labelId,
		labelFor,
		children
	}: {
		title: string;
		description?: string;
		/** A warning line under the help (e.g. "Applies after restarting the app."). */
		note?: string;
		labelId?: string;
		labelFor?: string;
		children: Snippet;
	} = $props();
</script>

<div class="flex items-center justify-between gap-x-6">
	<div class="flex min-w-0 flex-col">
		{#if labelFor}
			<label for={labelFor} class="text-sm">{title}</label>
		{:else}
			<span id={labelId} class="text-sm">{title}</span>
		{/if}
		{#if description}
			<span class="text-xs text-muted-foreground">{description}</span>
		{/if}
		{#if note}
			<span class="text-xs font-medium text-nord12">{note}</span>
		{/if}
	</div>
	{@render children()}
</div>
