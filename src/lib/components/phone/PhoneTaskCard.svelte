<script lang="ts">
	import { taskHref } from '$lib/taskPanel';
	import { Ellipsis } from '@lucide/svelte';
	import { showToast } from '$lib/toasts';
	import { updateTask } from '$lib/api';
	import { STATUSES } from '$lib/constants';
	import { Button } from '$lib/components/ui/button';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import SpentTime from '$lib/components/shared/SpentTime.svelte';
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import { tags } from '$lib/stores/tasks';
	import { runningTaskId } from '$lib/stores/timer.svelte';
	import { tagsOf } from '$lib/totals';
	import type { Task } from '$lib/types';
	import { holdDrag } from './holdDrag';
	import TaskContextMenu from './TaskContextMenu.svelte';
	import TaskMenu from './TaskMenu.svelte';

	/** A full-width task card: timer (`tracking` false hides it, for days other than today), title (opens the task), and an always visible "Move to…" button. */
	let { task, tracking = true }: { task: Task; tracking?: boolean } = $props();

	let menuOpen = $state(false);
	let contextOpen = $state(false);
	let confirmOpen = $state(false);

	// Hold and drag onto a status (the tabs on Today, the drop bar everywhere) moves the task, like
	// the sheet's status buttons. The toast is the screen-reader announcement.
	function drop(target: string) {
		const status = STATUSES.find((s) => s.value === target);
		if (!status || status.value === task.status) return;
		updateTask({ ...task, status: status.value });
		showToast({ variant: 'success', title: `Moved “${task.title}” to ${status.label}` });
	}

	const running = $derived(runningTaskId.current === task.id);
	const taskTags = $derived(tagsOf(task, $tags));
</script>

<div
	data-task-id={task.id}
	use:holdDrag={{ ondrop: drop, onmenu: () => (contextOpen = true) }}
	class="group flex items-center rounded-lg border select-none [-webkit-touch-callout:none] {running
		? 'border-primary'
		: 'border-border'} bg-card text-card-foreground"
>
	{#if tracking}
		<TimerButton {task} size="icon-lg" tinted class="ml-1 size-11 shrink-0" />
	{/if}
	<a
		href={taskHref(task.id)}
		draggable="false"
		class="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1 px-2 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
	>
		<span class="text-sm font-medium break-words">{task.title}</span>
		<span class="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
			<span class="tabular-nums"><SpentTime {task} /></span>
			{#each taskTags as tag (tag.id)}
				<TagBadge {tag} />
			{/each}
		</span>
	</a>
	<Button
		variant="ghost"
		class="mr-1 size-11 shrink-0"
		aria-label="Move or delete “{task.title}”"
		aria-haspopup="dialog"
		onclick={() => (menuOpen = true)}
	>
		<Ellipsis class="size-5" />
	</Button>
</div>

<TaskContextMenu
	{task}
	bind:open={contextOpen}
	onmove={() => (menuOpen = true)}
	ondelete={() => (confirmOpen = true)}
/>
<TaskMenu {task} bind:open={menuOpen} ondelete={() => (confirmOpen = true)} />
<DeleteTaskDialog {task} bind:open={confirmOpen} />
