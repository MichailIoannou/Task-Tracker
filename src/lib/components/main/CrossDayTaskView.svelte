<script lang="ts">
	import { tick, untrack } from 'svelte';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import X from '@lucide/svelte/icons/x';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import GitMerge from '@lucide/svelte/icons/git-merge';
	import Scissors from '@lucide/svelte/icons/scissors';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import * as Select from '$lib/components/ui/select';
	import { Switch } from '$lib/components/ui/switch';
	import BlockEditor from '$lib/components/shared/BlockEditor.svelte';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import UsageStrip from './UsageStrip.svelte';
	import {
		applyBatch,
		mergeTasksEverywhere,
		renameTaskEverywhere,
		setTagEverywhere,
		setTaskHidden,
		splitTaskDays
	} from '$lib/api';
	import { deleteOps } from '$lib/bulk';
	import { isBreakTagName } from '$lib/constants';
	import { clickSelect, selectionKey } from '$lib/selection';
	import { renameImpact, sharedDates, similarTasks, type CrossDayTask } from '$lib/crossDay';
	import { formatDate } from '$lib/dates';
	import { markNotDuplicate, notDuplicates } from '$lib/stores/notDuplicates';
	import { saveDescription, tags } from '$lib/stores/tasks';
	import { tagBgClass, tagColorClass } from '$lib/tagColors';
	import { taskHref } from '$lib/taskPanel';
	import { normalizeTitle } from '$lib/taskSuggest';
	import { formatSecsHM } from '$lib/utils';

	/** One cross-day task on the Tasks view: rename, tags, hide, merge, split, and its days with their notes. */
	let {
		task,
		all,
		onselect
	}: { task: CrossDayTask; all: CrossDayTask[]; onselect: (key: string | null) => void } = $props();

	let name = $state('');
	let chosen = $state<string[]>([]);
	let notesOpen = $state<string | null>(null);
	// Another task picked: start from its title, with nothing chosen.
	$effect(() => {
		name = task.title;
		untrack(() => {
			chosen = [];
			anchor = null;
			notesOpen = null;
		});
	});
	// Chosen days that left the task (merged, split off elsewhere) are dropped.
	$effect(() => {
		const ids = new Set(task.days.map((d) => d.id));
		if (untrack(() => chosen).some((id) => !ids.has(id)))
			chosen = untrack(() => chosen).filter((id) => ids.has(id));
	});

	/** The open confirmation: what it asks, and what Yes does. */
	let confirm = $state<{
		title: string;
		text: string;
		yes: string;
		run: () => Promise<void>;
		from?: { title: string; days: number };
		to?: { title: string; days: number };
		shared?: string[];
	} | null>(null);
	// The two pickers act on a choice and go back to empty, so the same item can be picked again.
	let addTag = $state('');
	let mergeKey = $state('');
	const picked = (reset: () => void, run: () => unknown) => {
		run();
		void tick().then(reset);
	};
	let splitOpen = $state(false);
	let splitName = $state('');
	let moveOpen = $state(false);
	let moveKey = $state('');

	const others = $derived(all.filter((t) => t.key !== task.key));
	const total = $derived(task.days.length);
	const tagRows = $derived(
		Object.entries(task.tagCounts).flatMap(([id, count]) => {
			const tag = $tags.find((t) => t.id === id);
			return tag ? [{ tag, count }] : [];
		})
	);
	const addable = $derived(
		$tags.filter((t) => !isBreakTagName(t.name) && (task.tagCounts[t.id] ?? 0) < total)
	);

	const dayLabel = (date: string | null) =>
		date
			? formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
			: 'No date';
	/** "Used on 3 days (Mon 1 Dec – Wed 3 Dec) · 0:45 tracked · 1 undated" */
	const usage = $derived.by(() => {
		const dated = task.days.filter((d) => d.date).length;
		const undated = total - dated;
		const { firstDate: first, lastDate: last } = task;
		const span =
			first && last
				? first === last
					? dayLabel(first)
					: `${dayLabel(first)} – ${dayLabel(last)}`
				: '';
		return [
			`Used on ${days(dated)}${span ? ` (${span})` : ''}`,
			`${formatSecsHM(task.trackedSecs)} tracked`,
			undated && `${undated} undated`
		]
			.filter(Boolean)
			.join(' · ');
	});
	const dateList = (dates: string[]) => dates.map((d) => dayLabel(d)).join(', ');
	const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
	const both = (n: number) =>
		`${days(n)} ${n === 1 ? 'has' : 'have'} both and become${n === 1 ? 's' : ''} one task`;

	function rename(e: SubmitEvent) {
		e.preventDefault();
		const next = name.trim();
		if (!next || next === task.title) return;
		const go = async () => {
			await renameTaskEverywhere(task.title, next);
			onselect(normalizeTitle(next));
		};
		const { target, shared } = renameImpact(all, task.key, next);
		if (!target) return void go();
		confirm = {
			title: `Merge with “${target.title}”?`,
			text:
				`A task named “${target.title}” already exists. Renaming merges the two into one task on every day.` +
				(shared.length
					? ` ${both(shared.length)} (their segments, notes and tags are combined): ${dateList(shared)}.`
					: ''),
			yes: 'Rename and merge',
			run: go,
			from: { title: task.title, days: total },
			to: { title: target.title, days: target.days.length },
			shared
		};
	}

	function mergeInto(key: string) {
		const target = others.find((t) => t.key === key);
		if (!target) return;
		const shared = sharedDates(task, target);
		confirm = {
			title: `Merge “${task.title}” into “${target.title}”?`,
			text:
				`Every day of “${task.title}” (${days(total)}) takes the name “${target.title}”.` +
				(shared.length ? ` ${both(shared.length)}: ${dateList(shared)}.` : ''),
			yes: 'Merge',
			from: { title: task.title, days: total },
			to: { title: target.title, days: target.days.length },
			shared,
			run: async () => {
				await mergeTasksEverywhere(target.title, task.title);
				onselect(target.key);
			}
		};
	}

	function mergeHere(key: string) {
		const other = others.find((t) => t.key === key);
		if (!other) return;
		const shared = sharedDates(task, other);
		confirm = {
			title: `Merge “${other.title}” into “${task.title}”?`,
			text: '',
			yes: 'Merge',
			from: { title: other.title, days: other.days.length },
			to: { title: task.title, days: total },
			shared,
			run: async () => {
				await mergeTasksEverywhere(task.title, other.title);
			}
		};
	}

	// The days table: a checkbox click toggles its day (as Ctrl+click does in a list), Shift+click adds
	// the days from the one clicked last; Ctrl/Cmd+A chooses every day, Esc clears, Delete asks first.
	let anchor = $state<string | null>(null);
	function chooseDay(e: MouseEvent & { currentTarget: HTMLInputElement }, id: string) {
		const keys = { ctrlKey: true, metaKey: false, shiftKey: e.shiftKey };
		const order = task.days.map((d) => d.id);
		({ ids: chosen, anchor } = clickSelect({ ids: chosen, anchor }, id, keys, order));
		// A Shift+click on a chosen day keeps it chosen: undo the box's own toggle.
		e.currentTarget.checked = chosen.includes(id);
	}

	function onDaysKey(e: KeyboardEvent) {
		const key = selectionKey(e);
		if (key === 'all') chosen = task.days.map((d) => d.id);
		else if (key === 'clear' && chosen.length) chosen = [];
		else if (key === 'delete' && chosen.length) deleteOpen = true;
		else return;
		// Kept from the page's own keys (Ctrl/Cmd+A there selects names, Esc closes).
		e.preventDefault();
		e.stopPropagation();
	}

	let deleteOpen = $state(false);
	const chosenKeepTime = $derived(
		task.days.some((d) => chosen.includes(d.id) && d.trackedSecs > 0)
	);
	async function deleteChosen() {
		deleteOpen = false;
		const ids = chosen;
		chosen = [];
		await applyBatch(deleteOps(ids));
		if (ids.length === total) onselect(null);
	}

	function openSplit() {
		splitName = '';
		splitOpen = true;
	}

	async function split(e: SubmitEvent) {
		e.preventDefault();
		const next = splitName.trim();
		if (!next || normalizeTitle(next) === task.key) return;
		splitOpen = false;
		const ids = chosen;
		chosen = [];
		await splitTaskDays(ids, next);
		// Every day split off: this task is gone, so follow the days.
		if (ids.length === total) onselect(normalizeTitle(next));
	}

	function openMove() {
		moveKey = '';
		moveOpen = true;
	}

	const moveTarget = $derived(others.find((t) => t.key === moveKey) ?? null);
	/** The chosen days' dates the move target already has: each of those ends with one task. */
	const moveShared = $derived(
		moveTarget
			? task.days.flatMap((d) =>
					chosen.includes(d.id) && d.date && moveTarget.days.some((m) => m.date === d.date)
						? [d.date]
						: []
				)
			: []
	);

	async function move(e: SubmitEvent) {
		e.preventDefault();
		const target = moveTarget;
		if (!target) return;
		moveOpen = false;
		const ids = chosen;
		chosen = [];
		await splitTaskDays(ids, target.title);
		if (ids.length === total) onselect(target.key);
	}

	async function answer(yes: boolean) {
		const c = confirm;
		confirm = null;
		if (yes && c) await c.run();
	}

	const similar = $derived(similarTasks(task, all, $notDuplicates));
	const shortDay = (d: string) =>
		formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
	const fmtDay = (d: string | null) =>
		d ? formatDate(d, { day: 'numeric', month: 'short' }) : '-';
	const tagsOfDay = (ids: string[]) =>
		ids.map((id) => $tags.find((t) => t.id === id)).filter((t) => !!t);
</script>

<div class="flex flex-col gap-5 pb-6">
	<!-- Header: the name is the heading; Rename appears once it is edited. -->
	<div class="flex items-start gap-3">
		<form class="flex min-w-0 flex-1 items-center gap-2" onsubmit={rename}>
			<Input
				bind:value={name}
				aria-label="Task name"
				class="h-11 border-transparent bg-transparent px-2 text-2xl font-semibold shadow-none hover:border-border focus-visible:border-border md:text-2xl dark:bg-transparent"
				placeholder="Task name"
			/>
			{#if name.trim() && name.trim() !== task.title}
				<Button type="submit">Rename everywhere</Button>
			{/if}
		</form>
		<div class="flex shrink-0 items-center gap-1 pt-1">
			<Button
				variant={task.hidden ? 'secondary' : 'ghost'}
				size="sm"
				aria-pressed={task.hidden}
				onclick={() => setTaskHidden(task.title, !task.hidden)}
			>
				<EyeOff />{task.hidden ? 'Hidden from suggestions' : 'Hide from suggestions'}
			</Button>
			{#if others.length}
				<Select.Root
					type="single"
					bind:value={mergeKey}
					onValueChange={(key) =>
						key &&
						picked(
							() => (mergeKey = ''),
							() => mergeInto(key)
						)}
				>
					<Select.Trigger size="sm" aria-label="Merge into another task"
						><GitMerge class="size-4" />Merge into…</Select.Trigger
					>
					<Select.Content>
						{#each others as t (t.key)}<Select.Item value={t.key}>{t.title}</Select.Item>{/each}
					</Select.Content>
				</Select.Root>
			{/if}
		</div>
	</div>

	{#if similar.length}
		{@const s = similar[0]}
		{@const smaller = total <= s.days.length}
		<div class="flex items-center gap-3 rounded-lg border border-nord13/40 bg-nord13/10 px-4 py-3">
			<TriangleAlert class="size-4 shrink-0 text-nord13" />
			<p class="flex-1 text-sm">
				{#if smaller}
					Looks like a duplicate of <span class="font-medium">“{s.title}”</span>
					<span class="text-muted-foreground"
						>({days(s.days.length)}, last used {fmtDay(s.lastDate)})</span
					>
				{:else}
					<span class="font-medium">“{s.title}”</span> looks like a duplicate of this task
					<span class="text-muted-foreground"
						>({days(s.days.length)}, last used {fmtDay(s.lastDate)})</span
					>
				{/if}
			</p>
			{#if smaller}
				<Button size="sm" variant="outline" onclick={() => mergeInto(s.key)}
					><GitMerge />Merge into “{s.title}”</Button
				>
			{:else}
				<Button size="sm" variant="outline" onclick={() => mergeHere(s.key)}
					><GitMerge />Merge it here</Button
				>
			{/if}
			<Button
				size="sm"
				variant="ghost"
				aria-label="Not a duplicate"
				title="Not a duplicate"
				onclick={() => markNotDuplicate(task.key, s.key)}><X /></Button
			>
		</div>
	{/if}

	<!-- Numbers, then the usage strip: when it was used, at a glance. -->
	<div class="grid grid-cols-4 gap-3" data-testid="task-usage">
		{#each [{ k: 'Days used', v: String(task.days.length) }, { k: 'Tracked', v: formatSecsHM(task.trackedSecs) }, { k: 'First used', v: fmtDay(task.firstDate) }, { k: 'Last used', v: fmtDay(task.lastDate) }] as stat (stat.k)}
			<div class="rounded-lg border border-border bg-card px-3 py-2">
				<div class="text-xs text-muted-foreground">{stat.k}</div>
				<div class="text-lg font-semibold tabular-nums">{stat.v}</div>
			</div>
		{/each}
	</div>
	<UsageStrip days={task.days} title="When it was used" />

	<!-- Tags across its days: the count shows how many days carry each tag. -->
	<div class="flex flex-wrap items-center gap-2">
		<span class="mr-1 text-sm font-medium">Tags</span>
		{#each tagRows as { tag, count } (tag.id)}
			<span
				class="inline-flex items-center gap-1 rounded-md py-0.5 pr-0.5 pl-2 text-xs font-medium {tagColorClass(
					tag.color
				)}"
			>
				{tag.name}
				<span class="opacity-75">{count === total ? 'all days' : `${count} of ${total}`}</span>
				<button
					type="button"
					class="rounded p-0.5 hover:bg-black/10"
					aria-label="Remove tag {tag.name} from every day"
					onclick={() => setTagEverywhere(task.title, tag.id, false)}><X class="size-3" /></button
				>
			</span>
			{#if count < total}
				<button
					type="button"
					class="text-xs text-muted-foreground underline-offset-2 hover:underline"
					onclick={() => setTagEverywhere(task.title, tag.id, true)}>add to all</button
				>
			{/if}
		{/each}
		{#if addable.length}
			<Select.Root
				type="single"
				bind:value={addTag}
				onValueChange={(id) =>
					id &&
					picked(
						() => (addTag = ''),
						() => setTagEverywhere(task.title, id, true)
					)}
			>
				<Select.Trigger
					size="sm"
					aria-label="Add a tag to every day"
					class="h-6 border-dashed px-2 text-xs"
					><Plus class="size-3" />Tag every day</Select.Trigger
				>
				<Select.Content>
					{#each addable as tag (tag.id)}<Select.Item value={tag.id}>{tag.name}</Select.Item>{/each}
				</Select.Content>
			</Select.Root>
		{/if}
	</div>

	<!-- Days as a table; choosing days brings up the action bar. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		class="overflow-hidden rounded-lg border border-border bg-card outline-none"
		role="group"
		aria-label="Days"
		tabindex="-1"
		onkeydown={onDaysKey}
	>
		<div
			class="grid grid-cols-[1.5rem_9.5rem_6.5rem_3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground"
		>
			<span></span><span>Day</span><span>Status</span><span class="text-right">Tracked</span><span
				>Notes</span
			><span></span>
		</div>
		<ul class="flex flex-col divide-y divide-border">
			{#each task.days as day (day.id)}
				{@const on = chosen.includes(day.id)}
				<li class="flex flex-col {on ? 'bg-primary/10' : ''}" aria-label={dayLabel(day.date)}>
					<div
						class="grid grid-cols-[1.5rem_9.5rem_6.5rem_3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 px-3 py-2"
					>
						<input
							type="checkbox"
							class="size-4 accent-primary"
							aria-label="Choose {dayLabel(day.date)}"
							checked={on}
							onclick={(e) => chooseDay(e, day.id)}
						/>
						<span class="flex flex-col">
							<span class="text-sm">{day.date ? shortDay(day.date) : 'No date'}</span>
							{#if day.title !== task.title}<span class="text-xs text-muted-foreground"
									>as “{day.title}”</span
								>{/if}
						</span>
						<span><StatusBadge status={day.status} /></span>
						<span class="text-right text-sm tabular-nums">{formatSecsHM(day.trackedSecs)}</span>
						<button
							type="button"
							class="flex min-w-0 items-center gap-2 text-left text-sm"
							aria-expanded={notesOpen === day.id}
							aria-label="Notes of {dayLabel(day.date)}"
							onclick={() => (notesOpen = notesOpen === day.id ? null : day.id)}
						>
							{#if day.description.trim()}
								<span class="truncate text-muted-foreground"
									>{day.description.trim().split('\n')[0]}</span
								>
							{:else}
								<span class="inline-flex items-center gap-1 text-muted-foreground/70"
									><NotebookPen class="size-3.5" />Add a note</span
								>
							{/if}
						</button>
						<span class="flex items-center justify-end gap-1">
							{#each tagsOfDay(day.tagIds) as tag (tag.id)}<span
									class="size-2 rounded-full {tagBgClass(tag.color)}"
									title={tag.name}
								></span>{/each}
							<Button
								variant="ghost"
								size="icon-sm"
								href={taskHref(day.id)}
								aria-label="Open {dayLabel(day.date)}"><ExternalLink /></Button
							>
						</span>
					</div>
					{#if notesOpen === day.id}
						<div
							class="mx-3 mb-3 ml-[2.25rem] rounded-md border border-border bg-background/60 px-1 py-1 [&_.block-editor]:min-h-20!"
						>
							<BlockEditor
								value={day.description}
								onchange={(d) => saveDescription(day.id, d)}
								aria-label="Notes of {dayLabel(day.date)}"
							/>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
	{#if chosen.length}
		<div
			class="sticky bottom-3 z-10 flex items-center gap-3 rounded-lg border border-border bg-popover px-3 py-2 shadow-lg"
		>
			<span class="text-sm font-medium">{days(chosen.length)} chosen</span>
			<Button size="sm" onclick={openSplit}><Scissors />Split off as a new task…</Button>
			{#if others.length}<Button size="sm" variant="outline" onclick={openMove}
					><ArrowRight />Move to another task…</Button
				>{/if}
			<Button
				size="sm"
				variant="ghost"
				class="text-destructive hover:bg-destructive/10 hover:text-destructive"
				onclick={() => (deleteOpen = true)}><Trash2 />Delete…</Button
			>
			<Button size="sm" variant="ghost" class="ml-auto" onclick={() => (chosen = [])}>Clear</Button>
		</div>
	{/if}
</div>

<Dialog.Root open={confirm !== null} onOpenChange={(open) => !open && answer(false)}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{confirm?.title}</Dialog.Title>
		</Dialog.Header>
		{#if confirm?.from && confirm?.to}
			<div class="flex items-center gap-3">
				<div class="min-w-0 flex-1 rounded-md border border-border px-3 py-2">
					<div class="truncate text-sm font-medium">{confirm.from.title}</div>
					<div class="text-xs text-muted-foreground">{days(confirm.from.days)}</div>
				</div>
				<ArrowRight class="size-4 shrink-0 text-muted-foreground" />
				<div class="min-w-0 flex-1 rounded-md border border-primary/60 bg-primary/10 px-3 py-2">
					<div class="truncate text-sm font-medium">{confirm.to.title}</div>
					<div class="text-xs text-muted-foreground">
						{days(confirm.to.days)} → {days(
							confirm.from.days + confirm.to.days - (confirm.shared?.length ?? 0)
						)}
					</div>
				</div>
			</div>
			{#if confirm.shared?.length}
				<div class="rounded-md bg-muted px-3 py-2 text-sm">
					<div class="font-medium">
						{confirm.shared.length === 1
							? 'One day has both'
							: `${confirm.shared.length} days have both`}
					</div>
					<div class="text-muted-foreground">
						{confirm.shared.map((d) => shortDay(d)).join(', ')}: their time, notes and tags are
						combined into one task.
					</div>
				</div>
			{/if}
			<p class="text-xs text-muted-foreground">Undo takes it all back in one step.</p>
		{:else}
			<Dialog.Description>{confirm?.text} Undo takes it back.</Dialog.Description>
		{/if}
		<Dialog.Footer>
			<Button variant="outline" onclick={() => answer(false)}>Cancel</Button>
			<Button onclick={() => answer(true)}>{confirm?.yes}</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={splitOpen}>
	<Dialog.Content>
		<form class="flex flex-col gap-4" onsubmit={split}>
			<Dialog.Header>
				<Dialog.Title>Split off {days(chosen.length)}</Dialog.Title>
				<Dialog.Description
					>These days stop being “{task.title}”. Give them a new name, or the name of an existing
					task to move them there.</Dialog.Description
				>
			</Dialog.Header>
			<div class="flex flex-wrap gap-1">
				{#each task.days.filter((d) => chosen.includes(d.id)) as d (d.id)}
					<span class="rounded-md bg-muted px-2 py-0.5 text-xs"
						>{d.date ? shortDay(d.date) : 'No date'} · {formatSecsHM(d.trackedSecs)}</span
					>
				{/each}
			</div>
			<Input bind:value={splitName} aria-label="New name" placeholder="New name" />
			<p class="text-xs text-muted-foreground">
				“{task.title}” keeps {days(total - chosen.length)}.
			</p>
			<Dialog.Footer>
				<Button variant="outline" type="button" onclick={() => (splitOpen = false)}>Cancel</Button>
				<Button type="submit" disabled={!splitName.trim() || normalizeTitle(splitName) === task.key}
					><Scissors />Split off</Button
				>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={moveOpen}>
	<Dialog.Content>
		<form class="flex flex-col gap-4" onsubmit={move}>
			<Dialog.Header>
				<Dialog.Title>Move {days(chosen.length)} to another task</Dialog.Title>
				<Dialog.Description
					>These days stop being “{task.title}” and take the name of the task you pick.</Dialog.Description
				>
			</Dialog.Header>
			<div class="flex flex-wrap gap-1">
				{#each task.days.filter((d) => chosen.includes(d.id)) as d (d.id)}
					<span class="rounded-md bg-muted px-2 py-0.5 text-xs"
						>{d.date ? shortDay(d.date) : 'No date'} · {formatSecsHM(d.trackedSecs)}</span
					>
				{/each}
			</div>
			<Select.Root type="single" bind:value={moveKey}>
				<Select.Trigger aria-label="Move to" class="w-full"
					>{moveTarget?.title ?? 'Pick a task'}</Select.Trigger
				>
				<Select.Content>
					{#each others as t (t.key)}<Select.Item value={t.key}>{t.title}</Select.Item>{/each}
				</Select.Content>
			</Select.Root>
			{#if moveShared.length}
				<div class="rounded-md bg-muted px-3 py-2 text-sm">
					<div class="font-medium">
						{moveShared.length === 1 ? 'One day has both' : `${moveShared.length} days have both`}
					</div>
					<div class="text-muted-foreground">
						{moveShared.map((d) => shortDay(d)).join(', ')}: their time, notes and tags are combined
						into one task.
					</div>
				</div>
			{/if}
			<p class="text-xs text-muted-foreground">
				“{task.title}” keeps {days(total - chosen.length)}. Undo takes it back.
			</p>
			<Dialog.Footer>
				<Button variant="outline" type="button" onclick={() => (moveOpen = false)}>Cancel</Button>
				<Button type="submit" disabled={!moveTarget}><ArrowRight />Move</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={deleteOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Delete {days(chosen.length)} of “{task.title}”?</Dialog.Title>
			<Dialog.Description>
				{#if chosenKeepTime}
					The time tracked on them will be kept as breaks. You can undo this afterwards.
				{:else}
					You can undo this afterwards.
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (deleteOpen = false)}>Cancel</Button>
			<Button
				variant="destructive"
				class="bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive/90"
				onclick={deleteChosen}>Delete</Button
			>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
