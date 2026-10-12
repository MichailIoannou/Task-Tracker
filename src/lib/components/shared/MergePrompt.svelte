<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { mergePrompt } from '$lib/rename';

	// Closing the dialog any other way (Escape, outside click) counts as "no".
	function onOpenChange(open: boolean) {
		if (!open) $mergePrompt?.answer(false);
	}
</script>

<Dialog.Root open={$mergePrompt !== null} {onOpenChange}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Merge with “{$mergePrompt?.twin.title}”?</Dialog.Title>
			<Dialog.Description>
				A task of this day is already named that. Renaming merges the two into one task: their
				segments, descriptions and tags are combined.
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => $mergePrompt?.answer(false)}>No</Button>
			<Button onclick={() => $mergePrompt?.answer(true)}>Yes, merge</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
