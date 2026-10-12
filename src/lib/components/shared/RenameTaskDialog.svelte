<script lang="ts">
	import { renameTask, titleEdit } from '$lib/rename';
	import { untrack } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import type { Task } from '$lib/types';

	/** The "Rename task" dialog; saving goes through `renameTask` (merge prompt). Closes itself when `task` is gone. */
	let { task, open = $bindable(false) }: { task: Task | undefined; open: boolean } = $props();

	let title = $state('');
	let titleInput: HTMLInputElement | null = $state(null);

	// The field starts from the current title each time the dialog opens.
	$effect(() => {
		if (open) title = untrack(() => task?.title) ?? '';
	});
	$effect(() => {
		if (!task) open = false;
	});

	function save(e: SubmitEvent) {
		e.preventDefault();
		if (!task) return;
		if (title.trim() === '') return;
		const next = titleEdit(task.title, title);
		open = false;
		if (next !== null) void renameTask(task, next);
	}

	function selectTitle(e: Event) {
		e.preventDefault();
		titleInput?.focus();
		titleInput?.select();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content onOpenAutoFocus={selectTitle}>
		<form onsubmit={save} class="flex flex-col gap-3">
			<Dialog.Header>
				<Dialog.Title>Rename task</Dialog.Title>
				<Dialog.Description class="sr-only">Change the title of this task.</Dialog.Description>
			</Dialog.Header>
			<Input bind:ref={titleInput} bind:value={title} aria-label="Title" placeholder="Untitled" />
			<Dialog.Footer>
				<Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit" disabled={title.trim() === ''}>Save</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
