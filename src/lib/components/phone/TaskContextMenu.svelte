<script lang="ts">
	import { openTask } from '$lib/taskPanel';
	import { Copy, ExternalLink, MoveRight, Pencil, Trash2 } from '@lucide/svelte';
	import { showToast } from '$lib/toasts';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import RenameTaskDialog from '$lib/components/shared/RenameTaskDialog.svelte';
	import type { Task } from '$lib/types';

	/** The long-press / right-click menu of a phone task card: Open, Rename, Copy title, Move to…, Delete. */
	let {
		task,
		open = $bindable(false),
		onmove,
		ondelete
	}: { task: Task; open: boolean; onmove: () => void; ondelete: () => void } = $props();

	let renameOpen = $state(false);
	function startRename() {
		open = false;
		renameOpen = true;
	}

	async function copyTitle() {
		open = false;
		try {
			await navigator.clipboard.writeText(task.title);
			showToast({ variant: 'success', title: 'Title copied' });
		} catch {
			showToast({ variant: 'error', title: 'Could not copy the title' });
		}
	}

	const row = 'h-11 justify-start';
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-xs gap-2">
		<Dialog.Header>
			<Dialog.Title class="pr-10 break-words">{task.title}</Dialog.Title>
			<Dialog.Description class="sr-only">Actions for this task.</Dialog.Description>
		</Dialog.Header>
		<Button
			variant="ghost"
			class={row}
			onclick={() => {
				open = false;
				openTask(task.id);
			}}><ExternalLink /> Open</Button
		>
		<Button variant="ghost" class={row} onclick={startRename}><Pencil /> Rename</Button>
		<Button variant="ghost" class={row} onclick={copyTitle}><Copy /> Copy title</Button>
		<Button
			variant="ghost"
			class={row}
			onclick={() => {
				open = false;
				onmove();
			}}><MoveRight /> Move to…</Button
		>
		<Button
			variant="ghost"
			class="{row} text-destructive"
			onclick={() => {
				open = false;
				ondelete();
			}}><Trash2 /> Delete</Button
		>
	</Dialog.Content>
</Dialog.Root>

<RenameTaskDialog {task} bind:open={renameOpen} />
