<script lang="ts" module>
	export const inputClass =
		'rounded-md bg-transparent px-2 py-1 text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50';
</script>

<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { isPhone } from '$lib/platform';

	let {
		icon: Icon,
		label,
		children
	}: { icon: Component; label: string; children: Snippet } = $props();
</script>

<!-- On the phone the label sits above the control. -->
<div class={isPhone ? 'flex flex-col gap-1' : 'flex min-h-8 items-center gap-2'}>
	<div
		class={isPhone
			? 'flex items-center gap-2 text-sm text-muted-foreground'
			: 'flex w-32 shrink-0 items-center gap-2 text-sm text-muted-foreground'}
	>
		<Icon class="size-4" />
		{label}
	</div>
	<div class="min-w-0 flex-1">{@render children()}</div>
</div>
