<script lang="ts">
	// A release's notes, block by block.
	import type { Release } from '$lib/updates/releases';
	import ReleaseMedia from './ReleaseMedia.svelte';

	let { release }: { release: Release } = $props();
</script>

<article class="flex max-w-3xl flex-col gap-3">
	{#each release.blocks as block, i (`${release.version}-${i}`)}
		{#if block.kind === 'heading'}
			<h2 class="mt-3 text-xl font-semibold first:mt-0">{block.text}</h2>
		{:else if block.kind === 'text'}
			<p class="text-[0.95rem] leading-relaxed text-foreground/85">{block.text}</p>
		{:else if block.kind === 'list'}
			<ul class="ml-5 list-disc space-y-1.5 text-[0.95rem] text-foreground/85">
				{#each block.items as item (item)}<li>{item}</li>{/each}
			</ul>
		{:else}
			<ReleaseMedia {block} />
		{/if}
	{/each}
</article>
