<script lang="ts">
	/**
	 * Kit menu / popover panel: the floating surface of the app's menus and popovers (timeline menu, task menu,
	 * tag picker, status select, date field calendar). Reduced: drawn in place (no trigger, no portal), with
	 * sample menu items. `state`: normal, hovered (second item highlighted).
	 */
	let {
		items = 'Open, Rename, Delete',
		destructiveLast = true,
		state: visual = 'normal',
		radius = 10,
		padding = 4,
		minWidth = 144
	}: {
		/** Comma-separated item labels. */
		items?: string;
		/** The last item in the destructive colour (Delete). */
		destructiveLast?: boolean;
		state?: string;
		radius?: number;
		padding?: number;
		minWidth?: number;
	} = $props();

	const labels = $derived(
		items
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
	);
	const item =
		'flex cursor-default items-center rounded-md px-2 py-1.5 outline-hidden select-none hover:bg-accent hover:text-accent-foreground';
</script>

<div
	role="menu"
	class="inline-flex flex-col bg-popover text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
	style="border-radius: {radius}px; padding: {padding}px; min-width: {minWidth}px"
>
	{#each labels as label, i (i)}
		<div
			role="menuitem"
			tabindex="-1"
			class="{item} {destructiveLast && i === labels.length - 1 && labels.length > 1
				? 'text-destructive'
				: ''} {visual === 'hovered' && i === 1 ? 'bg-accent text-accent-foreground' : ''}"
		>
			{label}
		</div>
	{/each}
</div>
