<script lang="ts">
	import { ArrowLeft, Calendar, CircleDot, Clock, Tags, Trash2, X } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { updateTask } from '$lib/api';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import CustomProperties from '$lib/components/main/CustomProperties.svelte';
	import PropertyRow, { inputClass } from '$lib/components/main/PropertyRow.svelte';
	import BlockEditor from '$lib/components/shared/BlockEditor.svelte';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import DurationStepper from '$lib/components/shared/DurationStepper.svelte';
	import StatusSelect from '$lib/components/shared/StatusSelect.svelte';
	import TagPicker from '$lib/components/shared/TagPicker.svelte';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import TrackedTimes from '$lib/components/shared/TrackedTimes.svelte';
	import { tasks } from '$lib/stores/tasks';
	import type { Task } from '$lib/types';

	let { task }: { task: Task } = $props();

	let deleteOpen = $state(false);

	// Back goes through the WebView's history (the hardware back button does the same); with no history
	// (opened from a notification) it goes to Today.
	function back() {
		if (history.length > 1) history.back();
		else goto('/today');
	}

	// Bound to the id, not to `task`: an editor saves once more as it closes, when `task` is already the next one.
	function descriptionSaver(id: string) {
		return (description: string) => {
			const t = $tasks.find((t) => t.id === id);
			if (t) updateTask({ ...t, description });
		};
	}

	function saveTitle(e: Event & { currentTarget: HTMLTextAreaElement | HTMLInputElement }) {
		const title = e.currentTarget.value.trim();
		if (title === '') e.currentTarget.value = task.title;
		else updateTask({ ...task, title });
	}
</script>

<div class="flex flex-col gap-4">
	<div class="flex items-center justify-between gap-2">
		<Button variant="ghost" class="h-11" onclick={back}><ArrowLeft /> Back</Button>
		<Button variant="outline" class="h-11" onclick={() => (deleteOpen = true)}>
			<Trash2 /> Delete
		</Button>
	</div>

	<input
		value={task.title}
		onchange={saveTitle}
		aria-label="Title"
		placeholder="Untitled"
		class="w-full rounded-md bg-transparent px-2 py-1 text-2xl font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
	/>

	<TimerButton {task} labelled variant="default" size="lg" class="h-12 w-full text-base" />

	<div class="flex flex-col gap-3">
		<PropertyRow icon={Calendar} label="Date">
			<div class="flex items-center gap-1">
				<input
					type="date"
					value={task.date ?? ''}
					onchange={(e) => updateTask({ ...task, date: e.currentTarget.value || null })}
					aria-label="Date"
					class={inputClass}
				/>
				{#if task.date}
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Clear date"
						onclick={() => updateTask({ ...task, date: null })}
					>
						<X />
					</Button>
				{/if}
			</div>
		</PropertyRow>
		<PropertyRow icon={Clock} label="Duration">
			<DurationStepper
				value={task.duration}
				onchange={(duration) => updateTask({ ...task, duration })}
			/>
		</PropertyRow>
		<PropertyRow icon={CircleDot} label="Status">
			<StatusSelect status={task.status} onchange={(status) => updateTask({ ...task, status })} />
		</PropertyRow>
		<PropertyRow icon={Tags} label="Tags">
			<TagPicker bind:value={() => task.tagIds, (tagIds) => updateTask({ ...task, tagIds })} />
		</PropertyRow>
		<CustomProperties {task} />
	</div>

	<TrackedTimes {task} />

	<Separator />

	<!-- One editor per task: opening another task from here must not carry unsaved text over. -->
	{#key task.id}
		<BlockEditor
			value={task.description}
			onchange={descriptionSaver(task.id)}
			aria-label="Description"
		/>
	{/key}
</div>
<DeleteTaskDialog {task} bind:open={deleteOpen} />
