<script lang="ts">
	import { redo, undo } from '$lib/api';
	import { Button } from '$lib/components/ui/button';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import RedoIcon from '@lucide/svelte/icons/redo-2';
</script>

<div class="mb-1 flex justify-end gap-1">
	<Button variant="ghost" size="icon" aria-label="Undo" onclick={() => undo()}>
		<UndoIcon />
	</Button>
	<Button variant="ghost" size="icon" aria-label="Redo" onclick={() => redo()}>
		<RedoIcon />
	</Button>
</div>
