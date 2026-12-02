<script lang="ts">
	import Calendar from '@lucide/svelte/icons/calendar';
	import Clock from '@lucide/svelte/icons/clock';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import Tags from '@lucide/svelte/icons/tags';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import CustomProperties from '$lib/components/main/CustomProperties.svelte';
	import PropertyRow, { inputClass } from '$lib/components/main/PropertyRow.svelte';
	import BlockEditor from '$lib/components/shared/BlockEditor.svelte';
	import DateField from '$lib/components/shared/DateField.svelte';
	import DurationStepper from '$lib/components/shared/DurationStepper.svelte';
	import StatusSelect from '$lib/components/shared/StatusSelect.svelte';
	import TagPicker from '$lib/components/shared/TagPicker.svelte';
	import TrackedTimes from '$lib/components/shared/TrackedTimes.svelte';
	import { patchTask, saveDescription } from '$lib/stores/tasks';
	import type { Task } from '$lib/types';

	/** The task's property rows, tracked times and description, shared by the desktop page and the phone page. */
	let {
		task,
		phone = false,
		notesLabel = ''
	}: { task: Task; phone?: boolean; notesLabel?: string } = $props();

	const patch = (changes: Partial<Task>) => patchTask(task, changes);
</script>

{#snippet clear()}
	{#if task.date}
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label="Clear date"
			onclick={() => patch({ date: null })}
		>
			<X />
		</Button>
	{/if}
{/snippet}

<div class="flex flex-col {phone ? 'gap-3' : 'gap-1'}">
	<PropertyRow icon={Calendar} label="Date">
		<div class="flex items-center gap-1">
			{#if phone}
				<input
					type="date"
					value={task.date ?? ''}
					onchange={(e) => patch({ date: e.currentTarget.value || null })}
					aria-label="Date"
					class={inputClass}
				/>
			{:else}
				<DateField value={task.date ?? ''} onchange={(date) => patch({ date: date || null })} />
			{/if}
			{@render clear()}
		</div>
	</PropertyRow>
	<PropertyRow icon={Clock} label="Duration">
		<DurationStepper value={task.duration} onchange={(duration) => patch({ duration })} />
	</PropertyRow>
	<PropertyRow icon={CircleDot} label="Status">
		<StatusSelect status={task.status} onchange={(status) => patch({ status })} />
	</PropertyRow>
	<PropertyRow icon={Tags} label="Tags">
		<TagPicker bind:value={() => task.tagIds, (tagIds) => patch({ tagIds })} />
	</PropertyRow>
	<CustomProperties {task} />
</div>

<TrackedTimes {task} />

<Separator />
{#if notesLabel}<span
		class="-mb-2 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
		>{notesLabel}</span
	>{/if}

<!-- One editor per task: opening another task from here must not carry unsaved text over. -->
{#key task.id}
	<BlockEditor
		value={task.description}
		onchange={(d) => saveDescription(task.id, d)}
		aria-label="Description"
	/>
{/key}
