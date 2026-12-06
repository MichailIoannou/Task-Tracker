<script lang="ts">
	import type { Component } from 'svelte';

	/** The app's one empty-state pattern (Daily, Stats, Logs): an icon tile, a title and one useful hint. */
	let {
		icon: Icon,
		title,
		hint,
		class: className = ''
	}: {
		icon: Component<{ class?: string }>;
		title: string;
		hint: string;
		class?: string;
	} = $props();
</script>

<div
	class="flex items-center gap-4 rounded-lg border border-dashed border-border px-5 py-4 {className}"
	data-testid="empty-state"
>
	<div
		class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"
	>
		<Icon class="size-5" />
	</div>
	<div class="min-w-0">
		<div class="text-sm font-medium">{title}</div>
		<div class="text-sm text-muted-foreground">{hint}</div>
	</div>
</div>
