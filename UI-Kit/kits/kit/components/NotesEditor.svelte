<script lang="ts">
	/**
	 * Kit notes editor surface: the app's BlockEditor frame (task notes): the `block-editor-wrap` field with
	 * focus ring and placeholder, headings / paragraphs / code in the editor fonts (font.editor-*), and the
	 * floating formatting toolbar. Reduced: static sample content, no editing engine. `state`: normal, active
	 * (focused, toolbar shown), empty.
	 */
	import { Bold, Code, Heading1, Heading2, Italic, List } from '@lucide/svelte';

	let {
		state: visual = 'normal',
		toolbar = true,
		radius = 6,
		width = 420
	}: { state?: string; toolbar?: boolean; radius?: number; width?: number } = $props();

	const tools = [Heading1, Heading2, Bold, Italic, Code, List];
	const active = $derived(visual === 'active');
</script>

<div class="relative pt-10" style="width: {width}px; max-width: 100%">
	{#if toolbar && active}
		<div
			class="absolute top-0 right-0 flex gap-0.5 rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md"
		>
			{#each tools as Icon, i (i)}
				<button
					type="button"
					aria-pressed={i === 2}
					class="inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
					><Icon class="size-4" /></button
				>
			{/each}
		</div>
	{/if}
	<div
		class="block-editor-wrap {active ? 'ring-[3px] ring-ring/50' : ''}"
		style="border-radius: {radius}px"
		data-empty={visual === 'empty'}
	>
		<div class="block-editor px-1 py-1">
			{#if visual === 'empty'}
				<p class="text-hint">Write notes…</p>
			{:else}
				<h1>Weekly report</h1>
				<p>Collect the numbers from the stats tab and send them before Friday.</p>
				<h2>Open points</h2>
				<p>Check the <code>export</code> of last week.</p>
			{/if}
		</div>
	</div>
</div>
