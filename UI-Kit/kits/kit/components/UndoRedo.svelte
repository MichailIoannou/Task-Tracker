<script lang="ts">
	/** Kit undo / redo bar: the app's UndoRedoBar (phone): two ghost icon buttons, right-aligned. */
	import { Redo2, Undo2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		canUndo = true,
		canRedo = false,
		gap = 4
	}: { canUndo?: boolean; canRedo?: boolean; gap?: number } = $props();
</script>

<div class="flex justify-end" style="gap: {gap}px">
	<Button variant="ghost" size="icon" aria-label="Undo" disabled={!canUndo}><Undo2 /></Button>
	<Button variant="ghost" size="icon" aria-label="Redo" disabled={!canRedo}><Redo2 /></Button>
</div>
