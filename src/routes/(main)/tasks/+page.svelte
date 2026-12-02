<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { Input } from '$lib/components/ui/input';
	import { Switch } from '$lib/components/ui/switch';
	import CrossDayTaskView from '$lib/components/main/CrossDayTaskView.svelte';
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
	import { notDuplicates } from '$lib/stores/notDuplicates';
	import { hiddenTitles, loaded, tags, tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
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
		sort === 'last-used' ? recencyGroups(shown, $today) : [{ label: '', items: shown }]
	);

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

<div class="mx-auto flex h-full max-w-6xl flex-col gap-6 md:flex-row">
	<section aria-label="Task names" class="flex min-h-0 shrink-0 flex-col gap-3 md:w-72">
		<div class="flex items-baseline justify-between">
			<h1 class="text-2xl font-semibold">Tasks</h1>
			<span class="text-sm text-muted-foreground">{all.length} names</span>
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
								class="relative flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-muted/60 aria-[current=true]:bg-muted"
								aria-current={t.key === selectedKey}
								onclick={() => select(t.key)}
							>
								{#if t.key === selectedKey}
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
		{#if selected}
			<CrossDayTaskView task={selected} {all} onselect={select} />
		{:else}
			<div class="mt-24 flex flex-col items-center gap-2 text-center">
				<p class="text-lg font-medium">Pick a task</p>
				<p class="max-w-sm text-sm text-muted-foreground">
					See every day it was used, rename it everywhere, change its tags on all days, merge a
					duplicate or split days off.
				</p>
			</div>
		{/if}
	</section>
</div>
