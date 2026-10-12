<script lang="ts">
	import { openTask } from '$lib/taskPanel';
	import { ContextMenu } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import { deleteStretch } from '$lib/api';
	import RenameTaskDialog from '$lib/components/shared/RenameTaskDialog.svelte';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import type { Task } from '$lib/types';

	/**
	 * The right-click menu (Open / Rename / Delete) of the timeline's blocks and
	 * the status columns' tasks, around the list `children` (which spreads the given props on its element).
	 * It opens for the element under the pointer (`data-task-id`); elsewhere nothing opens. Delete on a block
	 * (`data-block-start`) removes only that stretch; on a column task it deletes the task. `enabled` false
	 * (the phone, the task page's strips) shows the list as is.
	 */
	let {
		tasks,
		enabled = true,
		children
	}: {
		tasks: Task[];
		enabled?: boolean;
		children: Snippet<[Record<string, unknown>]>;
	} = $props();

	// The task the menu is for, by id, so it always reads the current task.
	let menuId: string | null = $state(null);
	// The block's link that was right-clicked: focus goes back to it when the menu closes.
	let menuLink: HTMLElement | null = null;
	// The start (RFC 3339) of the right-clicked block's stretch; null for a task of a column.
	let menuBlock: string | null = $state(null);
	const task = $derived(menuId === null ? undefined : tasks.find((t) => t.id === menuId));
	let menuOpen = $state(false);
	let renameOpen = $state(false);
	let deleteOpen = $state(false);

	// Without a task (deleted elsewhere, which unmounts its dialogs; or a menu opened by a long press on the strip,
	// which skips the capture handler) nothing stays open for the next one.
	$effect(() => {
		if (!task) {
			renameOpen = false;
			deleteOpen = false;
			menuOpen = false;
		}
	});

	const item =
		'flex cursor-default items-center rounded-md px-2 py-1.5 outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground';

	// Runs before the trigger (capture): picks the block under the pointer, or stops the right-click there so the
	// trigger never opens (the browser's own menu is left alone).
	function onContextCapture(e: MouseEvent) {
		const link = (e.target as Element).closest<HTMLElement>('[data-task-id]');
		const id = link?.dataset.taskId;
		if (link && id !== undefined) {
			menuId = id;
			menuLink = link;
			menuBlock = link.dataset.blockStart ?? null;
			return;
		}
		e.stopPropagation();
	}

	function removeSelected() {
		if (!task) return;
		if (menuBlock === null) deleteOpen = true;
		else void deleteStretch({ taskId: task.id, start: Date.parse(menuBlock) });
	}

	function startRename() {
		if (task) renameOpen = true;
	}

	// Focus goes back to the block's link, unless a dialog is taking it.
	function closeFocus(e: Event) {
		e.preventDefault();
		if (!renameOpen && !deleteOpen) menuLink?.focus();
	}
</script>

{#if enabled}
	<ContextMenu.Root bind:open={menuOpen}>
		<ContextMenu.Trigger oncontextmenucapture={onContextCapture}>
			{#snippet child({ props })}
				{@render children(props)}
			{/snippet}
		</ContextMenu.Trigger>
		<ContextMenu.Portal>
			{#if task}
				<ContextMenu.Content
					onCloseAutoFocus={closeFocus}
					class="z-50 min-w-36 rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden"
				>
					<ContextMenu.Item class={item} onSelect={() => openTask(task.id)}>Open</ContextMenu.Item>
					<ContextMenu.Item class={item} onSelect={startRename}>Rename</ContextMenu.Item>
					<ContextMenu.Item class="{item} text-destructive" onSelect={removeSelected}>
						Delete
					</ContextMenu.Item>
				</ContextMenu.Content>
			{/if}
		</ContextMenu.Portal>
	</ContextMenu.Root>
{:else}
	{@render children({})}
{/if}

{#if task}
	<RenameTaskDialog {task} bind:open={renameOpen} />
	<DeleteTaskDialog {task} bind:open={deleteOpen} />
{/if}
