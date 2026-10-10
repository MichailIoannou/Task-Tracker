<script lang="ts">
	import { Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import TagBadge from './TagBadge.svelte';
	import TimerButton from './TimerButton.svelte';
	import DeleteTaskDialog from './DeleteTaskDialog.svelte';
	import { tags } from '$lib/stores/tasks';
	import SpentTime from './SpentTime.svelte';
	import { runningTaskId } from '$lib/stores/timer';
	import { tagsOf } from '$lib/totals';
	import type { Task } from '$lib/types';

	let { task }: { task: Task } = $props();

	let confirmOpen = $state(false);

	const running = $derived($runningTaskId === task.id);
	const hoverOnly = 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100';

	const taskTags = $derived(tagsOf(task, $tags));
</script>

<div
	class="group relative flex flex-col gap-1.5 rounded-lg border {running
		? 'border-primary'
		: 'border-border'} bg-card p-3 text-card-foreground transition-colors hover:bg-muted has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/50"
>
	<!-- Stretched link: the ::after covers the whole card, so the timer button can live outside the anchor. -->
	<a
		href="/task/{task.id}"
		class="pr-7 text-sm font-medium break-words outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']"
		>{task.title}</a
	>
	<div class="flex items-center gap-1 text-xs text-muted-foreground">
		<TimerButton
			{task}
			size="icon-sm"
			class="relative z-10 -my-1.5 -ml-1.5 {running ? 'text-primary' : 'text-muted-foreground'}"
		/>
		<span><SpentTime {task} /></span>
	</div>
	{#if taskTags.length > 0}
		<div class="flex flex-wrap gap-1">
			{#each taskTags as tag (tag.id)}
				<TagBadge {tag} />
			{/each}
		</div>
	{/if}
	<div class="absolute top-1.5 right-1.5 z-10">
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label="Delete task"
			class={hoverOnly}
			onclick={() => (confirmOpen = true)}
		>
			<Trash2 />
		</Button>
	</div>
</div>

<DeleteTaskDialog {task} bind:open={confirmOpen} />
