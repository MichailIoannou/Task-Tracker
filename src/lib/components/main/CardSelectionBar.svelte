<script lang="ts">
	// The floating bar of a board's card selection (Daily, Weekly, the Calendar's day panel): the count,
	// Status, Move to day, Tag, Delete and Clear, each one step on every selected card (one undo step).
	// It also owns the board's selection keys: Ctrl/Cmd+A selects every card, Esc clears, Delete asks
	// to delete the selection. Mount one per board; `scope` names what the board shows (the day, the
	// week), and the selection is cleared when it changes and when the board goes away.
	import { tick } from 'svelte';
	import Check from '@lucide/svelte/icons/check';
	import Minus from '@lucide/svelte/icons/minus';
	import TagIcon from '@lucide/svelte/icons/tag';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Popover from '$lib/components/ui/popover';
	import * as Select from '$lib/components/ui/select';
	import { Button } from '$lib/components/ui/button';
	import DateField from '$lib/components/shared/DateField.svelte';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import { applyBatch, type BatchOp } from '$lib/api';
	import { deleteOps, statusOps, tagOps, tagState, updateOps } from '$lib/bulk';
	import { STATUSES, isBreakTagName, isBreakTask } from '$lib/constants';
	import { selectionKey } from '$lib/selection';
	import {
		boardOrder,
		cardSelection,
		clearCards,
		pruneCards,
		selectAllCards
	} from '$lib/stores/cardSelection';
	import { tags, tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { cn } from '$lib/utils';
	import type { TaskStatus } from '$lib/types';

	let { scope, class: className }: { scope: string; class?: string } = $props();

	// A new day, week or view starts with nothing selected.
	$effect(() => {
		void scope;
		clearCards();
		return clearCards;
	});
	// Cards deleted or moved off the board leave the selection once the board has re-rendered.
	$effect(() => {
		void $tasks;
		void tick().then(pruneCards);
	});

	const picked = $derived(
		$cardSelection.ids.flatMap((id) => $tasks.find((t) => t.id === id) ?? [])
	);
	const count = $derived(picked.length);
	const common = $derived(
		picked.length && picked.every((t) => t.status === picked[0].status) ? picked[0].status : null
	);
	const tagChoices = $derived($tags.filter((t) => !isBreakTagName(t.name)));
	const plural = (n: number) => (n === 1 ? '1 task' : `${n} tasks`);

	let confirmOpen = $state(false);
	let tagOpen = $state(false);
	const keepsTime = $derived(
		picked.some(
			(t) =>
				!isBreakTask(t, $tags) &&
				(t.trackedSecs > 0 || (timer.current?.taskId === t.id && !timer.current.isBreak))
		)
	);

	const run = (ops: BatchOp[]) => (ops.length ? applyBatch(ops) : Promise.resolve(0));

	async function confirmDelete() {
		confirmOpen = false;
		await run(deleteOps(picked.map((t) => t.id)));
		clearCards();
	}

	function onkeydown(e: KeyboardEvent) {
		// An open dialog, menu or picker keeps its own keys (Esc closes it first).
		if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return;
		const key = selectionKey(e);
		if (key === 'all' && boardOrder().length) selectAllCards();
		else if (key === 'clear' && count) clearCards();
		else if (key === 'delete' && count) confirmOpen = true;
		else return;
		// Handled here, in the capture phase: the card's own Delete and the app's Esc never see it.
		e.preventDefault();
		e.stopPropagation();
	}

	const barButton =
		'inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none';
	const kbd = 'rounded border border-border px-1 font-mono text-[10px] text-muted-foreground';
</script>

<svelte:window onkeydowncapture={onkeydown} />

{#if count}
	<div
		role="toolbar"
		aria-label="Selected cards"
		data-testid="card-selection-bar"
		class={cn(
			'absolute bottom-3 left-1/2 z-[3] flex -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover px-2 py-1.5 text-sm whitespace-nowrap shadow-lg',
			className
		)}
	>
		<span class="px-2 font-medium">{count} selected</span>
		<span class="mx-1 h-5 w-px bg-border"></span>
		<Select.Root
			type="single"
			value={common ?? ''}
			onValueChange={(status) => status && run(statusOps(picked, status as TaskStatus))}
		>
			<Select.Trigger size="sm" aria-label="Status of the selected cards" class="h-8 border-0">
				Status
				{#if common}<StatusBadge status={common} />{/if}
			</Select.Trigger>
			<Select.Content>
				{#each STATUSES as { value } (value)}
					<Select.Item {value}><StatusBadge status={value} /></Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
		<DateField
			value=""
			label="Move the selected cards to a day"
			placeholder="Move to day…"
			class="h-8 text-foreground"
			onchange={(date) => date && run(updateOps(picked, { date }))}
		/>
		<Popover.Root bind:open={tagOpen}>
			<Popover.Trigger class={barButton} aria-label="Tag the selected cards">
				<TagIcon class="size-4" />Tag…
			</Popover.Trigger>
			<Popover.Content align="center" class="flex w-56 flex-col gap-0.5 p-1">
				{#each tagChoices as tag (tag.id)}
					{@const state = tagState(picked, tag.id)}
					<!-- A tag on every card comes off them all; otherwise it goes on them all. -->
					<button
						type="button"
						class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
						aria-pressed={state === 'all' ? 'true' : state === 'some' ? 'mixed' : 'false'}
						onclick={() => run(tagOps(picked, tag.id, state !== 'all'))}
					>
						<span class="flex size-4 items-center justify-center rounded border border-border">
							{#if state === 'all'}<Check class="size-3" />{:else if state === 'some'}<Minus
									class="size-3"
								/>{/if}
						</span>
						<span class="flex-1 truncate">{tag.name}</span>
					</button>
				{:else}
					<p class="px-2 py-1.5 text-sm text-muted-foreground">No tags yet.</p>
				{/each}
			</Popover.Content>
		</Popover.Root>
		<button
			type="button"
			class="{barButton} text-destructive hover:bg-destructive/10"
			onclick={() => (confirmOpen = true)}
		>
			<Trash2 class="size-4" />Delete<kbd class="ml-1 {kbd}">Del</kbd>
		</button>
		<span class="mx-1 h-5 w-px bg-border"></span>
		<button
			type="button"
			aria-label="Clear the selection"
			class="{barButton} text-muted-foreground"
			onclick={clearCards}
		>
			<X class="size-4" /><kbd class={kbd}>Esc</kbd>
		</button>
	</div>
{/if}

<Dialog.Root bind:open={confirmOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Delete {plural(count)}?</Dialog.Title>
			<Dialog.Description>
				{#if keepsTime}
					The time tracked on them will be kept as breaks. You can undo this afterwards.
				{:else}
					You can undo this afterwards.
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (confirmOpen = false)}>Cancel</Button>
			<Button
				variant="destructive"
				class="bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive/90"
				onclick={confirmDelete}>Delete</Button
			>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
