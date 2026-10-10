<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import { createTask } from '$lib/api';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import type { TaskStatus } from '$lib/types';

	/** Add a task with a title only (duration, tags and the rest are set on its page). */
	let { date, status }: { date: string | null; status: TaskStatus } = $props();

	let expanded = $state(false);
	let title = $state('');

	function open() {
		title = '';
		expanded = true;
	}

	function submit(e: SubmitEvent) {
		e.preventDefault();
		const name = title.trim();
		expanded = false;
		if (name) createTask({ title: name, date, duration: 0, status, tagIds: [] });
	}
</script>

{#if expanded}
	<form onsubmit={submit} class="flex gap-2">
		<!-- svelte-ignore a11y_autofocus -->
		<Input
			bind:value={title}
			autofocus
			enterkeyhint="done"
			placeholder="Type a name..."
			aria-label="Title"
			class="h-11"
		/>
		<Button type="submit" class="h-11">Add</Button>
		<Button type="button" variant="ghost" class="h-11" onclick={() => (expanded = false)}>
			Cancel
		</Button>
	</form>
{:else}
	<Button variant="ghost" class="h-11 w-full justify-start text-muted-foreground" onclick={open}>
		<Plus /> New Task
	</Button>
{/if}
