<script lang="ts">
	import type { Snippet } from 'svelte';
	import BottomNav from './BottomNav.svelte';
	import UndoRedoBar from './UndoRedoBar.svelte';
	import DropBar from './DropBar.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<!-- The document scrolls; the bottom bar is fixed and the page leaves room for it. -->
<div class="min-h-dvh bg-background pt-[env(safe-area-inset-top)] text-foreground">
	<main class="p-3 pb-[calc(5rem+env(safe-area-inset-bottom))]">
		<UndoRedoBar />
		{@render children()}
	</main>
</div>
<DropBar />
<BottomNav />
