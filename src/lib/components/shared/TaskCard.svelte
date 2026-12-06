<script lang="ts">
	import { taskHref } from '$lib/taskPanel';
	import TagBadge from './TagBadge.svelte';
	import TimerButton from './TimerButton.svelte';
	import DeleteTaskDialog from './DeleteTaskDialog.svelte';
	import { tags } from '$lib/stores/tasks';
	import SpentTime from './SpentTime.svelte';
	import { runningTaskId } from '$lib/stores/timer.svelte';
	import { tagsOf } from '$lib/totals';
	import SelectedCheck from './SelectedCheck.svelte';
	import type { Task } from '$lib/types';

	/** `selected`: part of the board's multi-selection (primary border, tint and a check). */
	let { task, selected = false }: { task: Task; selected?: boolean } = $props();

	let confirmOpen = $state(false);

	const running = $derived(runningTaskId.current === task.id);

	const taskTags = $derived(tagsOf(task, $tags));
</script>

<!-- Delete on the focused card (its link) asks first; the right-click menu offers Delete too. -->
<div
	role="presentation"
	onkeydown={(e) => {
		if (e.key !== 'Delete' || e.ctrlKey || e.metaKey || e.altKey) return;
		e.preventDefault();
		confirmOpen = true;
	}}
	data-selected={selected || undefined}
	class="group relative isolate flex flex-col gap-1.5 rounded-lg border {selected
		? 'border-primary bg-primary/10 ring-1 ring-primary'
		: running
			? 'border-primary bg-card'
			: 'border-border bg-card'} p-3 text-card-foreground transition-colors hover:bg-muted has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50"
>
	<!-- Stretched link: the ::after covers the whole card, so the timer button can live outside the anchor.
	     The card is its own stacking context (`isolate`), so the button's z-index stays inside it and the drag ball covers the whole card. -->
	{#if selected}<SelectedCheck />{/if}
	<!-- One meta row (time, then tags) under the title and aligned with it, as on Weekly and Calendar. -->
	<div class="flex items-start gap-1">
		<TimerButton
			{task}
			size="icon-sm"
			tinted
			hint="task-dot"
			class="relative z-10 -my-1.5 -ml-1.5"
		/>
		<div class="flex min-w-0 flex-1 flex-col gap-1.5">
			<a
				href={taskHref(task.id)}
				class="min-w-0 text-sm font-medium break-words outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']"
				>{task.title}</a
			>
			<div class="flex flex-wrap items-center gap-1 text-xs">
				<span class="mr-1 text-muted-foreground tabular-nums"><SpentTime {task} /></span>
				{#each taskTags as tag (tag.id)}
					<TagBadge {tag} />
				{/each}
			</div>
		</div>
	</div>
</div>

<DeleteTaskDialog {task} bind:open={confirmOpen} />
