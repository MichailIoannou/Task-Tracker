<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Calendar from '@lucide/svelte/icons/calendar';
	import Clock from '@lucide/svelte/icons/clock';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import Tags from '@lucide/svelte/icons/tags';
	import X from '@lucide/svelte/icons/x';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import CustomProperties from '$lib/components/main/CustomProperties.svelte';
	import PropertyRow from '$lib/components/main/PropertyRow.svelte';
	import BlockEditor from '$lib/components/shared/BlockEditor.svelte';
	import DateField from '$lib/components/shared/DateField.svelte';
	import DurationStepper from '$lib/components/shared/DurationStepper.svelte';
	import StatusSelect from '$lib/components/shared/StatusSelect.svelte';
	import TagPicker from '$lib/components/shared/TagPicker.svelte';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import TrackedTimes from '$lib/components/shared/TrackedTimes.svelte';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import PhoneTask from '$lib/components/phone/PhoneTask.svelte';
	import { isPhone } from '$lib/platform';
	import { updateTask } from '$lib/api';
	import { loaded, tasks } from '$lib/stores/tasks';

	const task = $derived($tasks.find((t) => t.id === page.params.id));

	let deleteOpen = $state(false);
	let shown = false;

	// A task that was on screen and then vanished was deleted (here or in another window).
	$effect(() => {
		if (task) shown = true;
		else if (shown) goto('/today');
	});

	// Bound to the id, not to `task`: an editor saves once more as it closes, when `task` is already the next one.
	function descriptionSaver(id: string) {
		return (description: string) => {
			const t = $tasks.find((t) => t.id === id);
			if (t) updateTask({ ...t, description });
		};
	}

	function saveTitle(e: Event & { currentTarget: HTMLInputElement }) {
		if (!task) return;
		const title = e.currentTarget.value.trim();
		if (title === '') e.currentTarget.value = task.title;
		else updateTask({ ...task, title });
	}
</script>

{#if task}
	{#if isPhone}
		<PhoneTask {task} />
	{:else}
		<div class="mx-auto flex max-w-3xl flex-col gap-6">
			<div class="flex items-center justify-between">
				<Button variant="ghost" size="sm" onclick={() => history.back()}>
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
				onchange={saveTitle}
				aria-label="Title"
				placeholder="Untitled"
				class="w-full rounded-md bg-transparent px-2 text-4xl font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
			/>

			<div class="flex flex-col gap-1">
				<PropertyRow icon={Calendar} label="Date">
					<DateField
						value={task.date ?? ''}
						onchange={(date) => updateTask({ ...task, date: date || null })}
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
				</PropertyRow>
				<PropertyRow icon={Clock} label="Duration">
					<DurationStepper
						value={task.duration}
						onchange={(duration) => updateTask({ ...task, duration })}
					/>
				</PropertyRow>
				<PropertyRow icon={CircleDot} label="Status">
					<StatusSelect
						status={task.status}
						onchange={(status) => updateTask({ ...task, status })}
					/>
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
	{/if}
{:else if $loaded}
	<p class="text-center text-sm text-muted-foreground">
		Task not found. <a href="/today" class="underline">Back to Today</a>
	</p>
{/if}
