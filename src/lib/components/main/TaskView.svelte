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
	import { loaded, tasks } from '$lib/stores/tasks';

	let { id, ongone }: { id: string; ongone: () => void } = $props();

	const task = $derived($tasks.find((t) => t.id === id));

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

			<TaskFields {task} />
		</div>
		<DeleteTaskDialog {task} bind:open={deleteOpen} />
	{/if}
{:else if $loaded}
	<p class="text-center text-sm text-muted-foreground">
		Task not found. <a href="/today" class="underline">Back to Daily</a>
	</p>
{/if}
