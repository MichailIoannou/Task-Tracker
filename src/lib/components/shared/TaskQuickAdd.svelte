<script lang="ts">
	import { Plus, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import DurationStepper from './DurationStepper.svelte';
	import DateField from './DateField.svelte';
	import TagPicker from './TagPicker.svelte';
	import { createTask } from '$lib/api';
	import type { TaskStatus } from '$lib/types';

	let {
		date,
		status,
		compact = false
	}: {
		date: string | null;
		status: TaskStatus;
		/** For narrow columns: no −15 / +15 buttons and no clear-date button. */
		compact?: boolean;
	} = $props();

	let expanded = $state(false);
	let wrapper: HTMLElement | undefined = $state();
	let title = $state('');
	let taskDate = $state('');
	let duration = $state(0);
	let tagIds = $state<string[]>([]);

	function open() {
		title = '';
		taskDate = date ?? '';
		duration = 0;
		tagIds = [];
		expanded = true;
	}

	// Ends editing. Saves the task when there is a title and save is true; otherwise it is cancelled.
	function finish(save: boolean) {
		if (!expanded) return;
		const name = title.trim();
		expanded = false;
		if (save && name) createTask({ title: name, date: taskDate || null, duration, status, tagIds });
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			finish(true);
		} else if (e.key === 'Escape') {
			finish(false);
		}
	}

	// Clicking outside the editor saves it, like leaving a new Notion page.
	$effect(() => {
		if (!expanded) return;
		function onpointerdown(e: PointerEvent) {
			const target = e.target as Element;
			// The tag and duration popovers render in a portal, but still belong to this editor.
			if (wrapper?.contains(target) || target.closest('[data-slot="popover-content"]')) return;
			finish(true);
		}
		document.addEventListener('pointerdown', onpointerdown, true);
		return () => document.removeEventListener('pointerdown', onpointerdown, true);
	});
</script>

{#if expanded}
	<div bind:this={wrapper} class="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
		<!-- svelte-ignore a11y_autofocus -->
		<Input
			bind:value={title}
			{onkeydown}
			autofocus
			placeholder="Type a name..."
			aria-label="Title"
		/>
		<div class="flex items-center gap-1">
			<DateField
				value={taskDate}
				onchange={(d) => (taskDate = d)}
				clearable={compact}
				class="h-9 flex-1 justify-start border border-input bg-transparent"
			/>
			{#if taskDate && !compact}
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label="Clear date"
					onclick={() => (taskDate = '')}
				>
					<X />
				</Button>
			{/if}
		</div>
		<DurationStepper value={duration} onchange={(hours) => (duration = hours)} buttons={!compact} />
		<TagPicker bind:value={tagIds} />
	</div>
{:else}
	<button
		type="button"
		data-quick-add
		onclick={open}
		class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		<Plus class="size-4" /> New Task
	</button>
{/if}
