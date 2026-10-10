<script lang="ts">
	import { ContextMenu } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { updateTask } from '$lib/api';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import type { Task } from '$lib/types';

	/**
	 * The right-click menu (Open / Rename / Delete) of the Today timeline's blocks, one for the whole strip around
	 * its list `children` (which spreads the given props on its element). The menu opens for the block under the
	 * pointer (its link has `data-task-id`); a right-click elsewhere in the strip opens nothing. With `enabled`
	 * false (the phone, the task page's strips) the list is shown as it is.
	 */
	let {
		tasks,
		enabled = true,
		children
	}: { tasks: Task[]; enabled?: boolean; children: Snippet<[Record<string, unknown>]> } = $props();

	// The task the menu is for, by id, so it always reads the current task.
	let menuId: string | null = $state(null);
	// The block's link that was right-clicked: focus goes back to it when the menu closes.
	let menuLink: HTMLElement | null = null;
	const task = $derived(menuId === null ? undefined : tasks.find((t) => t.id === menuId));
	let menuOpen = $state(false);
	let renameOpen = $state(false);
	let deleteOpen = $state(false);
	let title = $state('');
	let titleInput: HTMLInputElement | null = $state(null);

	// A task deleted elsewhere takes its dialogs with it (they unmount), so they must not stay open for the next one.
	$effect(() => {
		if (!task) {
			renameOpen = false;
			deleteOpen = false;
		}
	});
	// A menu opened with no block (a long press on the strip skips the capture handler) closes at once.
	$effect(() => {
		if (menuOpen && !task) menuOpen = false;
	});

	const item =
		'flex cursor-default items-center rounded-md px-2 py-1.5 outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground';

	// Runs before the trigger (capture): picks the block under the pointer, or stops the right-click there so the
	// trigger never opens (the browser's own menu is left alone).
	function onContextCapture(e: MouseEvent) {
		const link = (e.target as Element).closest<HTMLElement>('[data-task-id]');
		const id = link?.dataset.taskId;
		if (link && id !== undefined && tasks.some((t) => t.id === id)) {
			menuId = id;
			menuLink = link;
			return;
		}
		e.stopPropagation();
	}

	function startRename() {
		if (!task) return;
		title = task.title;
		renameOpen = true;
	}

	function saveRename(e: SubmitEvent) {
		e.preventDefault();
		const next = title.trim();
		if (next === '' || !task) return;
		renameOpen = false;
		if (next !== task.title) void updateTask({ ...task, title: next });
	}

	// Focus goes back to the block's link, unless a dialog is taking it.
	function closeFocus(e: Event) {
		e.preventDefault();
		if (!renameOpen && !deleteOpen) menuLink?.focus();
	}

	function selectTitle(e: Event) {
		e.preventDefault();
		titleInput?.focus();
		titleInput?.select();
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
					<ContextMenu.Item class={item} onSelect={() => goto(`/task/${task.id}`)}
						>Open</ContextMenu.Item
					>
					<ContextMenu.Item class={item} onSelect={startRename}>Rename</ContextMenu.Item>
					<ContextMenu.Item class="{item} text-destructive" onSelect={() => (deleteOpen = true)}>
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
	<Dialog.Root bind:open={renameOpen}>
		<Dialog.Content onOpenAutoFocus={selectTitle}>
			<form onsubmit={saveRename} class="flex flex-col gap-3">
				<Dialog.Header>
					<Dialog.Title>Rename task</Dialog.Title>
					<Dialog.Description class="sr-only">Change the title of this task.</Dialog.Description>
				</Dialog.Header>
				<Input bind:ref={titleInput} bind:value={title} aria-label="Title" placeholder="Untitled" />
				<Dialog.Footer>
					<Button type="button" variant="outline" onclick={() => (renameOpen = false)}
						>Cancel</Button
					>
					<Button type="submit" disabled={title.trim() === ''}>Save</Button>
				</Dialog.Footer>
			</form>
		</Dialog.Content>
	</Dialog.Root>
	<DeleteTaskDialog {task} bind:open={deleteOpen} />
{/if}
