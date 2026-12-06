<script lang="ts">
	import { onMount } from 'svelte';
	import { Plus, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import DurationStepper from './DurationStepper.svelte';
	import DateField from './DateField.svelte';
	import TagPicker from './TagPicker.svelte';
	import { createTask } from '$lib/api';
	import { hiddenTitles, tags, tasks } from '$lib/stores/tasks';
	import { existingTagIds } from '$lib/taskSuggest';
	import { createTaskSuggest } from '$lib/taskSuggest.svelte';
	import type { Task, TaskStatus } from '$lib/types';

	let {
		date,
		status,
		compact = false,
		opened = false,
		onfinish
	}: {
		date: string | null;
		status: TaskStatus;
		/** For narrow columns: no −15 / +15 buttons and no clear-date button. */
		compact?: boolean;
		/** Open the box at once (on mount). */
		opened?: boolean;
		/** Called when the box closes: with the saved task (`createTask`'s promise), or null when cancelled. */
		onfinish?: (created: Promise<Task> | null) => void;
	} = $props();

	let expanded = $state(false);
	let wrapper: HTMLElement | undefined = $state();
	let title = $state('');
	let taskDate = $state('');
	let duration = $state(0);
	let tagIds = $state<string[]>([]);

	// Past tasks with a similar name. Picking one, or typing its exact name, gives the new task its tags.
	let picked = $state(false);
	const suggest = createTaskSuggest({
		tasks: () => $tasks,
		tags: () => $tags,
		text: () => title,
		hidden: () => picked,
		hiddenTitles: () => $hiddenTitles
	});
	const suggestions = $derived(suggest.suggestions);
	const exact = $derived(suggest.exact);
	// Typing an exact past name copies that task's tags into the form. `copiedFrom` is the id already
	// copied (or picked), so the tags are copied once per match and the user's later tag edits survive
	// re-runs of this effect (it also re-runs when `$tags` changes); '' = no match yet.
	let copiedFrom = '';
	$effect(() => {
		const id = exact?.id ?? '';
		if (id === copiedFrom) return;
		copiedFrom = id;
		if (exact) tagIds = suggest.tagIdsFor();
	});

	const highlight = $derived(suggest.highlight);

	function pick(index: number) {
		const task = suggestions[index];
		if (!task) return;
		title = task.title;
		tagIds = existingTagIds(task, $tags);
		copiedFrom = task.id;
		picked = true;
		suggest.clearHighlight();
	}

	function open() {
		picked = false;
		suggest.clearHighlight();
		copiedFrom = '';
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
		const created =
			save && name
				? createTask({ title: name, date: taskDate || null, duration, status, tagIds })
				: null;
		// Without `onfinish` nobody awaits the task: a failure is logged, not left an unhandled rejection.
		if (onfinish) onfinish(created);
		else created?.catch((err) => console.error('Could not create the task', err));
	}

	onMount(() => {
		if (opened) open();
	});

	function onkeydown(e: KeyboardEvent) {
		if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && suggestions.length > 0) {
			e.preventDefault();
			suggest.move(e.key);
		} else if (e.key === 'Enter' && highlight >= 0 && suggestions[highlight]) {
			e.preventDefault();
			pick(highlight);
		} else if (e.key === 'Enter') {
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
			oninput={() => {
				picked = false;
				suggest.clearHighlight();
			}}
			{onkeydown}
			autofocus
			placeholder="Type a name..."
			aria-label="Title"
		/>
		{#if suggestions.length > 0}
			<ul class="flex flex-col rounded-md border border-border bg-popover p-1" role="listbox">
				{#each suggestions as s, i (s.id)}
					<li role="option" aria-selected={i === highlight}>
						<button
							type="button"
							class="w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-muted {i ===
							highlight
								? 'bg-muted'
								: ''}"
							onclick={() => pick(i)}
						>
							{s.title}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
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
		data-hint="new-task"
		onclick={open}
		class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		<Plus class="size-4" /> New Task
	</button>
{/if}
