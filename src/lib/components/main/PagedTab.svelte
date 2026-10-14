<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ChevronDown } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { prefersReducedMotion } from '$lib/motion';

	// Two full-height pages stacked in one clipped box: no free scrolling, the buttons move exactly one screen.
	let {
		first,
		second,
		page = $bindable(0),
		firstLabel = 'Show Statistics'
	}: { first: Snippet; second: Snippet; page?: number; firstLabel?: string } = $props();

	let box: HTMLDivElement | undefined = $state();

	// The way back up is a button in the page header (PeriodNav); it sets `page`.
	$effect(() => {
		box?.scrollTo({
			top: page * box.clientHeight,
			behavior: prefersReducedMotion() ? 'auto' : 'smooth'
		});
	});

	// Keep the shown page aligned when the window is resized.
	function realign() {
		if (box) box.scrollTop = page * box.clientHeight;
	}
</script>

<svelte:window onresize={realign} />

<div bind:this={box} class="h-full min-h-0 overflow-y-hidden">
	{#each [first, second] as content, i (i)}
		<div class="flex h-full min-h-0 flex-col" inert={page !== i}>
			<div class="min-h-0 flex-1">{@render content()}</div>
			{#if i === 0}
				<div class="flex shrink-0 justify-center pt-2">
					<Button variant="ghost" size="sm" aria-label={firstLabel} onclick={() => (page = 1)}>
						<ChevronDown />
						{firstLabel}
					</Button>
				</div>
			{/if}
		</div>
	{/each}
</div>
