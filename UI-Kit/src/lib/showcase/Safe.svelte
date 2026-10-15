<script lang="ts">
	/**
	 * Draws `children` with the given kit controls; if one of them throws while rendering, draws it again with the
	 * default kit's controls and says so, so a broken kit control never hides the showcase (or the way to fix it).
	 */
	import type { Snippet } from 'svelte';
	import { getKitContext } from './context';
	import { controlsOf, type Ui } from './ui';

	let { ui, fallback, children }: { ui: Ui; fallback?: Ui; children: Snippet<[Ui]> } = $props();
	const ctx = getKitContext();
	// The default kit's controls are the last resort: if they throw too, the error goes up to the next boundary.
	const defaults = $derived(fallback ?? (ctx?.kit ? controlsOf(ctx.kit, true) : ui));
</script>

<!-- Keyed by the controls: switching them (safety switch, another kit) retries a failed render. -->
{#key ui}
	<svelte:boundary>
		{@render children(ui)}
		{#snippet failed(error)}
			<span class="text-xs text-destructive" data-control-error>
				A kit control failed ({error instanceof Error ? error.message : 'error'}), default kit shown
			</span>
			{@render children(defaults)}
		{/snippet}
	</svelte:boundary>
{/key}
