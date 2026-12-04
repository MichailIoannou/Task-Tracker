<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { Input } from '$lib/components/ui/input';
	import { Switch } from '$lib/components/ui/switch';
	import CrossDayTaskView from '$lib/components/main/CrossDayTaskView.svelte';
	import TasksOverview from '$lib/components/main/TasksOverview.svelte';
	import MultiTaskView from '$lib/components/main/MultiTaskView.svelte';
	import {
		crossDayTasks,
		filterCrossDay,
		recencyGroups,
		similarTasks,
		sortCrossDay,
		type CrossDaySort,
		type CrossDayTask
	} from '$lib/crossDay';
	import { formatDate } from '$lib/dates';
	import {
		clickSelect,
		inOrder,
		isSelectClick,
		NO_SELECTION,
		pruneSelection,
		selectAll,
		selectionKey,
		type Selection
	} from '$lib/selection';
	import { notDuplicates } from '$lib/stores/notDuplicates';
	import { hiddenTitles, loaded, tags, tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today.svelte';
	import { tagBgClass } from '$lib/tagColors';
	import { formatSecsHM } from '$lib/utils';

	// The cross-day tasks: every task name, the days it was used on, and what can be done to all of them.
	const all = $derived(crossDayTasks($tasks, $tags, $hiddenTitles));
	let query = $state('');
	let showHidden = $state(false);
	let sort = $state<CrossDaySort>('last-used');
	const SORTS: Record<CrossDaySort, { label: string; next: CrossDaySort }> = {
		'last-used': { label: 'Last used', next: 'name' },
		name: { label: 'Name', next: 'tracked' },
		tracked: { label: 'Most tracked', next: 'last-used' }
	};
	const shown = $derived(sortCrossDay(filterCrossDay(all, query, showHidden), sort));

	// The selected task is in the URL (`?task=<title key>`), so it survives a reload.
	const selectedKey = $derived(page.url.searchParams.get('task'));
	const selected = $derived(all.find((t) => t.key === selectedKey) ?? null);

	function select(key: string | null) {
		const url = new URL(page.url);
		if (key) url.searchParams.set('task', key);
		else url.searchParams.delete('task');
		void goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	// Names that look like a typo of another one get a warning mark.
	const dupKeys = $derived(
		new Set(all.filter((t) => similarTasks(t, all, $notDuplicates).length).map((t) => t.key))
	);

	// Last used: grouped like a history. The other orders are one flat list.
	const groups = $derived(
		sort === 'last-used' ? recencyGroups(shown, today.current) : [{ label: '', items: shown }]
	);

	// Multi-select (`$lib/selection`): Ctrl/Cmd+click, Shift+click in the list's order, Ctrl/Cmd+A, Esc.
	// Two or more names show what applies to all of them; one left is simply the open task.
	let picks = $state<Selection>(NO_SELECTION);
	const order = $derived(groups.flatMap((g) => g.items.map((t) => t.key)));
	const multi = $derived(picks.ids.length > 1);
	const isPicked = (key: string) => (multi ? picks.ids.includes(key) : key === selectedKey);
	// List order, then any selected name the search hides now.
	const pickedTasks = $derived(
		inOrder(picks.ids, [...new Set([...order, ...all.map((t) => t.key)])]).flatMap(
			(key) => all.find((t) => t.key === key) ?? []
		)
	);

	/** Takes a new selection: with one name left that name is simply open, with none nothing is. */
	function pick(next: Selection) {
		if (next.ids.length > 1) {
			picks = next;
			return;
		}
		picks = { ids: [], anchor: next.anchor };
		select(next.ids[0] ?? null);
	}

	function clickRow(e: MouseEvent, key: string) {
		if (!isSelectClick(e)) {
			picks = { ids: [], anchor: key };
			select(key);
			return;
		}
		pick(clickSelect(picks, key, e, order, selectedKey));
	}
	const clearPicks = () => (picks = { ids: [], anchor: picks.anchor });

	// Names merged away (or gone) leave the selection.
	$effect(() => {
		if (!multi) return;
		const next = pruneSelection(
			picks,
			all.map((t) => t.key)
		);
		if (next !== picks) pick(next);
	});

	function onkeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || document.querySelector('[role="dialog"], [role="listbox"]')) return;
		const key = selectionKey(e);
		if (key === 'all' && order.length) pick(selectAll(picks, order));
		else if (key === 'clear' && multi) clearPicks();
		else return;
		e.preventDefault();
		e.stopPropagation();
	}

	const shortDate = (key: string) => formatDate(key, { day: 'numeric', month: 'short' });
	const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
	const meta = (t: CrossDayTask) =>
		[days(t.days.length), formatSecsHM(t.trackedSecs), t.lastDate && shortDate(t.lastDate)]
			.filter(Boolean)
			.join(' · ');
	const tagsOf = (t: CrossDayTask) =>
		Object.keys(t.tagCounts)
			.map((id) => $tags.find((g) => g.id === id))
			.filter((g) => !!g);
</script>

<svelte:window {onkeydown} />

<div class="mx-auto flex h-full max-w-6xl flex-col gap-6 md:flex-row">
	<section aria-label="Task names" class="flex min-h-0 shrink-0 flex-col gap-3 md:w-72">
		<div class="flex items-baseline justify-between">
			<h1 class="text-2xl font-semibold">Tasks</h1>
			{#if multi}
				<span class="text-sm text-primary"
					>{picks.ids.length} of {shown.length} selected
					<button
						type="button"
						class="ml-1 text-muted-foreground hover:text-foreground"
						onclick={clearPicks}>Clear</button
					></span
				>
			{:else}
				<span class="text-sm text-muted-foreground">{all.length} names</span>
			{/if}
		</div>
		<Input type="search" placeholder="Search tasks…" aria-label="Search tasks" bind:value={query} />
		<div class="flex items-center justify-between gap-2 px-1 text-sm text-muted-foreground">
			<button
				type="button"
				class="inline-flex items-center gap-1 hover:text-foreground"
				aria-label="Sort: {SORTS[sort].label}"
				title="Change the order"
				onclick={() => (sort = SORTS[sort].next)}
			>
				<ArrowUpDown class="size-3.5" />{SORTS[sort].label}
			</button>
			<span class="inline-flex items-center gap-2">
				<span id="show-hidden-label">Show hidden</span>
				<Switch
					checked={showHidden}
					labelledby="show-hidden-label"
					onchange={(on) => (showHidden = on)}
				/>
			</span>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
			{#each groups as g (g.label)}
				{#if g.label}<h2
						class="px-3 pt-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
					>
						{g.label}
					</h2>{/if}
				<ul class="flex flex-col">
					{#each g.items as t (t.key)}
						<li>
							<button
								type="button"
								class="relative flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left select-none hover:bg-muted/60 aria-[current=true]:bg-muted {multi &&
								isPicked(t.key)
									? 'bg-primary/15! hover:bg-primary/20!'
									: ''}"
								aria-current={isPicked(t.key)}
								data-selected={(multi && isPicked(t.key)) || undefined}
								onclick={(e) => clickRow(e, t.key)}
							>
								{#if isPicked(t.key)}
									<span class="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-primary"
									></span>
								{/if}
								<span class="flex min-w-0 flex-1 flex-col">
									<span class="flex items-center gap-1.5">
										<span
											class="truncate text-sm font-medium"
											class:text-muted-foreground={t.hidden}>{t.title}</span
										>
										{#if t.hidden}<EyeOff class="size-3.5 shrink-0 text-muted-foreground" />{/if}
										{#if dupKeys.has(t.key)}<TriangleAlert
												class="size-3.5 shrink-0 text-nord13"
												aria-label="Possible duplicate"
											/>{/if}
									</span>
									<span class="text-xs text-muted-foreground tabular-nums">{meta(t)}</span>
								</span>
								<span class="flex shrink-0 gap-1">
									{#each tagsOf(t) as tag (tag.id)}
										<span class="size-2 rounded-full {tagBgClass(tag.color)}" title={tag.name}
										></span>
									{/each}
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				{#if $loaded}<p class="px-2 py-1.5 text-sm text-muted-foreground">No tasks match.</p>{/if}
			{/each}
		</div>
	</section>

	<section aria-label="Selected task" class="min-h-0 min-w-0 flex-1 overflow-y-auto pr-1">
		{#if pickedTasks.length > 1}
			<MultiTaskView
				tasks={pickedTasks}
				ondeselect={(key) => pick({ ...picks, ids: picks.ids.filter((k) => k !== key) })}
				onclear={clearPicks}
				onmerged={(key) => {
					picks = NO_SELECTION;
					select(key);
				}}
			/>
		{:else if selected}
			<CrossDayTaskView task={selected} {all} onselect={select} />
		{:else}
			<TasksOverview {all} onselect={select} />
		{/if}
	</section>
</div>
