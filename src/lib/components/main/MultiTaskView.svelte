<script lang="ts">
	// The right side of the Tasks page when two or more names are selected: only what applies to all of
	// them. Combined numbers, the union of their days on the usage strip, tags as common ("all 3") or
	// partial ("1 of 3") with add to all / remove from all, one days table with a Task column, and the
	// bulk actions Hide / Unhide and Merge into one. Every action is one undo step (`applyBatch`).
	// Rename, split and notes need one task and are left out.
	import { tick } from 'svelte';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import GitMerge from '@lucide/svelte/icons/git-merge';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Select from '$lib/components/ui/select';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import UsageStrip from './UsageStrip.svelte';
	import { applyBatch, type BatchOp } from '$lib/api';
	import { byUse, combine, commonTags, crossTagOps, hideOps, mergeOps } from '$lib/bulk';
	import { isBreakTagName } from '$lib/constants';
	import type { CrossDayTask } from '$lib/crossDay';
	import { formatDate } from '$lib/dates';
	import { tags } from '$lib/stores/tasks';
	import { tagColorClass } from '$lib/tagColors';
	import { formatSecsHM } from '$lib/utils';

	let {
		tasks,
		ondeselect,
		onclear,
		onmerged
	}: {
		/** The selected tasks, in the list's order. */
		tasks: CrossDayTask[];
		ondeselect: (key: string) => void;
		onclear: () => void;
		/** After a merge: the key of the task that is left. */
		onmerged: (key: string) => void;
	} = $props();

	const n = $derived(tasks.length);
	const together = $derived(combine(tasks));
	const tagRows = $derived(commonTags(tasks, $tags));
	const addable = $derived(
		$tags.filter((t) => !isBreakTagName(t.name) && !tagRows.some((r) => r.tag.id === t.id))
	);
	const hidden = $derived(tasks.filter((t) => t.hidden).length);

	const days = (count: number) => (count === 1 ? '1 day' : `${count} days`);
	const fmtDay = (d: string | undefined) =>
		d ? formatDate(d, { day: 'numeric', month: 'short' }) : '-';
	const shortDay = (d: string) =>
		formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
	const stats = $derived([
		{
			k: 'Days used',
			v: String(together.dates.length),
			s: together.shared ? `${together.shared} shared` : ''
		},
		{ k: 'Tracked', v: formatSecsHM(together.trackedSecs), s: 'all together' },
		{ k: 'First used', v: fmtDay(together.dates[0]), s: '' },
		{ k: 'Last used', v: fmtDay(together.dates.at(-1)), s: '' }
	]);

	const SHOWN_ROWS = 8;
	let showAll = $state(false);
	const rows = $derived(showAll ? together.days : together.days.slice(0, SHOWN_ROWS));

	const run = (ops: BatchOp[]) => (ops.length ? applyBatch(ops) : Promise.resolve(0));

	// The tag picker acts on a choice and goes back to empty, so the same tag can be picked again.
	let addTag = $state('');
	function tagAll(id: string) {
		void run(crossTagOps(tasks, id, true));
		void tick().then(() => (addTag = ''));
	}

	let mergeOpen = $state(false);
	let keepKey = $state('');
	const choices = $derived(byUse(tasks));
	const keep = $derived(choices.find((t) => t.key === keepKey) ?? choices[0]);
	function openMerge() {
		keepKey = choices[0]?.key ?? '';
		mergeOpen = true;
	}
	async function merge() {
		const kept = keep;
		mergeOpen = false;
		await run(mergeOps(kept, tasks));
		onmerged(kept.key);
	}
</script>

<div class="flex flex-col gap-5 pb-6" data-testid="multi-task-view">
	<!-- The count, the names (each can be taken out), Clear; the bulk actions on the right. -->
	<div class="flex items-start gap-3">
		<div class="flex min-w-0 flex-1 flex-col gap-2">
			<div class="flex items-baseline gap-3">
				<h2 class="text-2xl font-semibold">{n} tasks selected</h2>
				<button
					type="button"
					class="text-sm text-muted-foreground hover:text-foreground"
					onclick={onclear}
					>Clear <kbd class="ml-1 rounded border border-border bg-muted px-1 font-mono text-[11px]"
						>Esc</kbd
					></button
				>
			</div>
			<div class="flex flex-wrap gap-1.5">
				{#each tasks as t (t.key)}
					<span
						class="inline-flex h-6 items-center gap-1 rounded-full border border-border bg-muted pr-0.5 pl-2.5 text-xs"
					>
						{#if t.hidden}<EyeOff class="size-3 text-muted-foreground" />{/if}{t.title}
						<button
							type="button"
							class="rounded-full p-0.5 hover:bg-foreground/10"
							aria-label="Deselect {t.title}"
							onclick={() => ondeselect(t.key)}><X class="size-3" /></button
						>
					</span>
				{/each}
			</div>
		</div>
		<div class="flex shrink-0 items-center gap-1 pt-1">
			{#if hidden < n}
				<Button variant="ghost" size="sm" onclick={() => run(hideOps(tasks, true))}
					><EyeOff />{hidden ? `Hide the other ${n - hidden}` : `Hide all ${n}`}</Button
				>
			{/if}
			{#if hidden > 0}
				<Button variant="ghost" size="sm" onclick={() => run(hideOps(tasks, false))}
					><Eye />{hidden === n ? `Unhide all ${n}` : `Unhide ${hidden}`}</Button
				>
			{/if}
			<Button variant="outline" size="sm" onclick={openMerge}><GitMerge />Merge into one…</Button>
		</div>
	</div>

	<div class="grid grid-cols-4 gap-3" data-testid="task-usage">
		{#each stats as stat (stat.k)}
			<div class="rounded-lg border border-border bg-card px-3 py-2">
				<div class="text-xs text-muted-foreground">{stat.k}</div>
				<div class="flex items-baseline gap-2">
					<span class="text-lg font-semibold tabular-nums">{stat.v}</span>
					{#if stat.s}<span class="text-xs text-muted-foreground">{stat.s}</span>{/if}
				</div>
			</div>
		{/each}
	</div>

	<UsageStrip days={together.days.map((r) => r.day)} title="When they were used" note="combined" />

	<!-- Tags: on every day of all of them ("all N"), or on some ("k of N"). -->
	<div class="flex flex-wrap items-center gap-2" aria-label="Tags of the selected tasks">
		<span class="mr-1 text-sm font-medium">Tags</span>
		{#each tagRows as { tag, full, any } (tag.id)}
			<span
				class="inline-flex items-center gap-1 rounded-md py-0.5 pr-0.5 pl-2 text-xs font-medium {full ===
				n
					? tagColorClass(tag.color)
					: 'border border-dashed border-border text-foreground'}"
			>
				{tag.name}
				<span class="opacity-75">{full === n ? `all ${n}` : `${any} of ${n}`}</span>
				<button
					type="button"
					class="rounded p-0.5 hover:bg-black/10"
					aria-label="Remove {tag.name} from all"
					onclick={() => run(crossTagOps(tasks, tag.id, false))}><X class="size-3" /></button
				>
			</span>
			{#if full < n && !isBreakTagName(tag.name)}
				<button
					type="button"
					class="text-xs text-muted-foreground underline-offset-2 hover:underline"
					aria-label="Add {tag.name} to all"
					onclick={() => run(crossTagOps(tasks, tag.id, true))}>add to all</button
				>
			{/if}
		{/each}
		{#if addable.length}
			<Select.Root type="single" bind:value={addTag} onValueChange={(id) => id && tagAll(id)}>
				<Select.Trigger
					size="sm"
					aria-label="Tag all the selected tasks"
					class="h-6 border-dashed px-2 text-xs"><Plus class="size-3" />Tag all</Select.Trigger
				>
				<Select.Content>
					{#each addable as tag (tag.id)}<Select.Item value={tag.id}>{tag.name}</Select.Item>{/each}
				</Select.Content>
			</Select.Root>
		{/if}
	</div>

	<!-- Their days in one table; the Task column says whose day it is. -->
	<div class="overflow-hidden rounded-lg border border-border bg-card">
		<div
			class="grid grid-cols-[9rem_minmax(0,11rem)_6.5rem_3.5rem_minmax(0,1fr)] items-center gap-3 border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground"
		>
			<span>Day</span><span>Task</span><span>Status</span><span class="text-right">Tracked</span
			><span>Notes</span>
		</div>
		<ul class="flex flex-col divide-y divide-border" aria-label="Days of the selected tasks">
			{#each rows as { day, task } (day.id)}
				<li
					class="grid grid-cols-[9rem_minmax(0,11rem)_6.5rem_3.5rem_minmax(0,1fr)] items-center gap-3 px-3 py-2 text-sm"
				>
					<span>{day.date ? shortDay(day.date) : 'No date'}</span>
					<span class="truncate text-muted-foreground">{task.title}</span>
					<span><StatusBadge status={day.status} /></span>
					<span class="text-right tabular-nums">{formatSecsHM(day.trackedSecs)}</span>
					<span class="truncate text-muted-foreground">{day.description.trim().split('\n')[0]}</span
					>
				</li>
			{/each}
		</ul>
		{#if together.days.length > SHOWN_ROWS}
			<button
				type="button"
				class="w-full border-t border-border px-3 py-2 text-left text-xs text-muted-foreground hover:text-foreground"
				onclick={() => (showAll = !showAll)}
				>{showAll ? 'Show fewer' : `Show all ${together.days.length} days`}</button
			>
		{/if}
	</div>
	<p class="text-xs text-muted-foreground">
		Rename, split days off and editing notes need a single task: pick one name to get them back.
	</p>
</div>

<!-- Merge the selection: which name to keep, and what happens to the days. -->
<Dialog.Root bind:open={mergeOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Merge {n} tasks into one</Dialog.Title>
			<Dialog.Description>
				All {days(together.days.length)} get one name.
				{#if together.shared}
					{together.shared === 1 ? '1 date has' : `${together.shared} dates have`} more than one of them;
					their time, notes and tags are combined into one task on that day.
				{/if}
				You can undo this.
			</Dialog.Description>
		</Dialog.Header>
		<div class="flex flex-col gap-1" role="radiogroup" aria-label="Keep the name">
			<span class="text-sm font-medium">Keep the name</span>
			{#each choices as t (t.key)}
				{@const on = keep?.key === t.key}
				<button
					type="button"
					role="radio"
					aria-checked={on}
					class="flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm {on
						? 'border-primary bg-primary/10'
						: 'border-border hover:bg-muted'}"
					onclick={() => (keepKey = t.key)}
				>
					<span
						class="flex size-4 items-center justify-center rounded-full border {on
							? 'border-primary'
							: 'border-border'}"
						>{#if on}<span class="size-2 rounded-full bg-primary"></span>{/if}</span
					>
					<span class="flex-1">{t.title}</span>
					<span class="text-xs text-muted-foreground tabular-nums"
						>{days(t.days.length)} · {formatSecsHM(t.trackedSecs)}</span
					>
				</button>
			{/each}
		</div>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (mergeOpen = false)}>Cancel</Button>
			<Button onclick={merge}>Merge into “{keep?.title}”</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
