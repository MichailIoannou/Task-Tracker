<script lang="ts">
	import { closeTask } from '$lib/taskPanel';
	import { ArrowLeft, Trash2 } from '@lucide/svelte';
	import { commitTitle } from '$lib/rename';
	import { Button } from '$lib/components/ui/button';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import TaskFields from '$lib/components/main/TaskFields.svelte';
	import type { Task } from '$lib/types';

	let { task }: { task: Task } = $props();

	let deleteOpen = $state(false);
</script>

<div class="flex flex-col gap-4">
	<div class="flex items-center justify-between gap-2">
		<!-- Back goes through the WebView's history (the hardware back button does the same); with no history (opened from a notification) it goes to Today. -->
		<Button variant="ghost" class="h-11" onclick={closeTask}><ArrowLeft /> Back</Button>
		<Button variant="outline" class="h-11" onclick={() => (deleteOpen = true)}>
			<Trash2 /> Delete
		</Button>
	</div>

	<input
		value={task.title}
		onchange={(e) => commitTitle(task, e.currentTarget)}
		aria-label="Title"
		placeholder="Untitled"
		class="w-full rounded-md bg-transparent px-2 py-1 text-2xl font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
	/>

	<TimerButton {task} labelled variant="default" size="lg" class="h-12 w-full text-base" />

	<TaskFields {task} phone />
</div>
<DeleteTaskDialog {task} bind:open={deleteOpen} />
