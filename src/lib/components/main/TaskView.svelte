<script lang="ts">
	import { closeTask } from '$lib/taskPanel';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { Button } from '$lib/components/ui/button';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import TaskFields from '$lib/components/main/TaskFields.svelte';
	import PhoneTask from '$lib/components/phone/PhoneTask.svelte';
	import { isPhone } from '$lib/platform';
	import { commitTitle } from '$lib/rename';
	import { loaded, tags, tasks } from '$lib/stores/tasks';
	import { isBreakTask } from '$lib/constants';
	import { normalizeTitle } from '$lib/taskSuggest';

	let { id, ongone }: { id: string; ongone: () => void } = $props();

	const task = $derived($tasks.find((t) => t.id === id));

	// The cross-day task it belongs to: every task with its name (see crossDay.ts).
	const key = $derived(task ? normalizeTitle(task.title) : '');
	const usedOn = $derived(
		task && !isBreakTask(task, $tags)
			? $tasks.filter((t) => normalizeTitle(t.title) === key && !isBreakTask(t, $tags)).length
			: 0
	);

	let deleteOpen = $state(false);
	let shown = false;

	// A task that was on screen and then vanished was deleted (here or in another window).
	$effect(() => {
		if (task) shown = true;
		else if (shown) ongone();
	});
</script>

{#if task}
	{#if isPhone}
		<PhoneTask {task} />
	{:else}
		<div class="mx-auto flex max-w-3xl flex-col gap-6">
			<div class="flex items-center justify-between">
				<Button variant="ghost" size="sm" onclick={() => closeTask()}>
					<ArrowLeft /> Back
				</Button>
				<div class="flex gap-2">
					<TimerButton {task} labelled variant="default" size="sm" />
					<Button variant="outline" size="sm" onclick={() => (deleteOpen = true)}>
						<Trash2 /> Delete
					</Button>
				</div>
			</div>

			<input
				value={task.title}
				onchange={(e) => commitTitle(task, e.currentTarget)}
				aria-label="Title"
				placeholder="Untitled"
				class="w-full rounded-md bg-transparent px-2 text-4xl font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
			/>

			{#if usedOn > 1}
				<a
					href="/tasks?task={encodeURIComponent(key)}"
					class="-mt-4 px-2 text-sm text-muted-foreground underline-offset-4 hover:underline"
					>Used on {usedOn} days · manage across days</a
				>
			{/if}

			<TaskFields {task} />
		</div>
		<DeleteTaskDialog {task} bind:open={deleteOpen} />
	{/if}
{:else if $loaded}
	<p class="text-center text-sm text-muted-foreground">
		Task not found. <a href="/today" class="underline">Back to Daily</a>
	</p>
{/if}
