<script lang="ts">
	/**
	 * Kit window buttons: the minimize / maximize / close buttons at the right of the app's custom title bar
	 * (TitleBar). Close hovers in the destructive colour. Reduced: no window actions.
	 * `state`: normal, hovered (close hovered).
	 */
	import { Copy, Minus, Square, X } from '@lucide/svelte';

	let {
		maximized = false,
		state: visual = 'normal',
		height = 56,
		buttonWidth = 44
	}: { maximized?: boolean; state?: string; height?: number; buttonWidth?: number } = $props();

	const button =
		'inline-flex h-full items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset [&_svg]:size-4 [&_svg]:stroke-[1.5]';
</script>

<div class="flex border-b border-border bg-card" style="height: {height}px">
	<button type="button" class={button} style="width: {buttonWidth}px" aria-label="Minimize"
		><Minus /></button
	>
	<button
		type="button"
		class={button}
		style="width: {buttonWidth}px"
		aria-label={maximized ? 'Restore' : 'Maximize'}
	>
		{#if maximized}<Copy />{:else}<Square />{/if}
	</button>
	<button
		type="button"
		class="{button} hover:bg-destructive hover:text-swatch-on-nord11 {visual === 'hovered'
			? 'bg-destructive text-swatch-on-nord11'
			: ''}"
		style="width: {buttonWidth}px"
		aria-label="Close"><X /></button
	>
</div>
