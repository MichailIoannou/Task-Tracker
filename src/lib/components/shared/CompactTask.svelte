<script lang="ts">
	import { taskHref } from '$lib/taskPanel';
	import { Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import { tags } from '$lib/stores/tasks';
	import SpentTime from './SpentTime.svelte';
	import { tagsOf } from '$lib/totals';
	import SelectedCheck from './SelectedCheck.svelte';
	import type { Task } from '$lib/types';

	/** `selected`: part of the board's multi-selection (primary border, tint and a check). */
	let { task, selected = false }: { task: Task; selected?: boolean } = $props();

	let confirmOpen = $state(false);

	const taskTags = $derived(tagsOf(task, $tags));
</script>

<div
	data-selected={selected || undefined}
	class="group relative flex min-w-0 flex-col gap-1 rounded-lg border {selected
		? 'border-primary bg-primary/10 ring-1 ring-primary'
		: 'border-border bg-card'} p-2 text-card-foreground transition-colors hover:bg-muted"
>
	{#if selected}<SelectedCheck />{/if}
	<a
		href={taskHref(task.id)}
		title={task.title}
		class="line-clamp-2 min-w-0 pr-7 text-sm font-medium break-words focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		{task.title}
	</a>
	<div class="flex flex-wrap items-center gap-1 text-xs">
		<span class="text-muted-foreground tabular-nums"><SpentTime {task} /></span>
		{#each taskTags as tag (tag.id)}
			<TagBadge {tag} />
		{/each}
	</div>
	{#if !selected}<Button
			variant="ghost"
			size="icon-sm"
			aria-label="Delete task"
			class="absolute top-1 right-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
			onclick={() => (confirmOpen = true)}
		>
			<Trash2 />
		</Button>{/if}
</div>

<DeleteTaskDialog {task} bind:open={confirmOpen} />
