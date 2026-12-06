<script lang="ts">
	// A title whose letters fill with the accent colour from the bottom up like water, the level following
	// `fill` (0-1, the download's progress), with a wavy surface that drifts and bobs gently. A second copy
	// of the text in the accent colour sits over the first and is masked to the water, so only the glyphs
	// change. Reduced motion: a flat surface, no wave. Full: the whole title in the accent colour.
	import { prefersReducedMotion } from '$lib/motion';

	let { text, fill }: { text: string; fill: number } = $props();
	const still = prefersReducedMotion();
	const level = $derived(Math.min(1, Math.max(0, fill)));
</script>

<h1
	class="water relative truncate text-[1.75rem] leading-tight font-bold tracking-tight"
	style="--level: {level}"
	data-fill={Math.round(level * 100)}
>
	{text}
	{#if level > 0}
		<span
			class="wet absolute inset-0 truncate text-primary"
			class:full={level >= 1}
			class:still
			aria-hidden="true">{text}</span
		>
	{/if}
</h1>

<style>
	/* The glyphs' ink runs from about cap height (0.3em below the line box's top at leading-tight) to the
	   baseline (1.03em); the surface sits `--level` of the way up that span. */
	.water {
		--ink-top: 0.3em;
		--ink-height: 0.73em;
		--surface: calc(var(--ink-top) + (1 - var(--level)) * var(--ink-height));
	}
	.wet {
		/* One wave period: a crest line 6 px tall on top of water that runs to the bottom of the tile. */
		--wave: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='26' height='400'%3E%3Cpath d='M0 3 Q6.5 0 13 3 T26 3 V400 H0 Z'/%3E%3C/svg%3E");
		mask-image: var(--wave);
		mask-repeat: repeat-x;
		mask-size: 26px 400px;
		mask-position: 0 calc(var(--surface) - 3px);
		animation: slosh 2.6s ease-in-out infinite;
	}
	.wet.still {
		mask-image: linear-gradient(to bottom, transparent var(--surface), #000 var(--surface));
		mask-size: 100% 100%;
		mask-position: 0 0;
		animation: none;
	}
	.wet.full {
		mask-image: none;
		animation: none;
	}
	@keyframes slosh {
		0% {
			mask-position: 0 calc(var(--surface) - 3px);
		}
		50% {
			mask-position: 13px calc(var(--surface) - 4.5px);
		}
		100% {
			mask-position: 26px calc(var(--surface) - 3px);
		}
	}
</style>
