<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { deleteTask } from '$lib/api';
	import { BREAK_TAG } from '$lib/constants';
	import { tags } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer';
	import type { Task } from '$lib/types';

	let { task, open = $bindable(false) }: { task: Task; open: boolean } = $props();

	// Tracked time stays behind as a break (a task carrying the Break tag is a break and leaves nothing).
	const isBreak = $derived(
		$tags.some(
			(t) => t.name.toLowerCase() === BREAK_TAG.toLowerCase() && task.tagIds.includes(t.id)
		)
	);
	const keepsTime = $derived(
		!isBreak && (task.trackedSecs > 0 || ($timer?.taskId === task.id && !$timer.isBreak))
	);

	async function confirm() {
		await deleteTask(task.id);
		open = false;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Delete “{task.title}”?</Dialog.Title>
			<Dialog.Description>
				{#if keepsTime}
					The time tracked on it will be kept as a break. This cannot be undone.
				{:else}
					This cannot be undone.
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button variant="destructive" onclick={confirm}>Delete</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
