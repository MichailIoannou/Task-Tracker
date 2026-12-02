<script lang="ts">
	import { Check, Trash2 } from '@lucide/svelte';
	import { updateTask } from '$lib/api';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { STATUSES } from '$lib/constants';
	import { addDays } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import type { Task, TaskStatus } from '$lib/types';

	/** The "Move to…" sheet of a task card: status, date, delete. Replaces drag and drop on the phone. */
	let {
		task,
		open = $bindable(false),
		ondelete
	}: { task: Task; open: boolean; ondelete: () => void } = $props();

	// An undated task is stamped when it becomes In Progress or Done, so "No date" is for Todo / No Status.
	const canClearDate = $derived(task.status === 'todo' || task.status === 'no-status');
	const tomorrow = $derived(addDays(today.current, 1));

	function setStatus(status: TaskStatus) {
		open = false;
		if (status !== task.status) updateTask({ ...task, status });
	}

	function setDate(date: string | null) {
		open = false;
		if (date !== task.date) updateTask({ ...task, date });
	}

	const choice = 'h-11 justify-start';
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="top-auto bottom-0 left-0 max-h-[85dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[calc(1rem+env(safe-area-inset-bottom))] sm:max-w-none"
	>
		<Dialog.Header>
			<Dialog.Title class="pr-10 break-words">{task.title}</Dialog.Title>
			<Dialog.Description class="sr-only">Move this task or delete it.</Dialog.Description>
		</Dialog.Header>

		<section class="flex flex-col gap-1" aria-label="Status">
			<h3 class="text-xs font-medium text-muted-foreground">Status</h3>
			<div class="grid grid-cols-2 gap-2">
				{#each STATUSES as { value, label } (value)}
					<Button
						variant={value === task.status ? 'default' : 'outline'}
						class={choice}
						aria-pressed={value === task.status}
						onclick={() => setStatus(value)}
					>
						{#if value === task.status}<Check />{/if}
						{label}
					</Button>
				{/each}
			</div>
		</section>

		<section class="flex flex-col gap-1" aria-label="Move to date">
			<h3 class="text-xs font-medium text-muted-foreground">Move to date</h3>
			<div class="grid grid-cols-2 gap-2">
				<Button variant="outline" class={choice} onclick={() => setDate(today.current)}
					>Today</Button
				>
				<Button variant="outline" class={choice} onclick={() => setDate(tomorrow)}>Tomorrow</Button>
				{#if canClearDate}
					<Button variant="outline" class={choice} onclick={() => setDate(null)}>No date</Button>
				{/if}
			</div>
			<input
				type="date"
				value={task.date ?? ''}
				onchange={(e) => e.currentTarget.value && setDate(e.currentTarget.value)}
				aria-label="Pick a date"
				class="mt-1 h-11 w-full rounded-lg border border-input bg-transparent px-3"
			/>
		</section>

		<Button
			variant="destructive"
			class="h-11"
			onclick={() => {
				open = false;
				ondelete();
			}}
		>
			<Trash2 /> Delete
		</Button>
	</Dialog.Content>
</Dialog.Root>
