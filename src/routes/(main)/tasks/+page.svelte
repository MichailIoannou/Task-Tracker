<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Input } from '$lib/components/ui/input';
	import { Switch } from '$lib/components/ui/switch';
	import CrossDayTaskView from '$lib/components/main/CrossDayTaskView.svelte';
	import { crossDayTasks, filterCrossDay, type CrossDayTask } from '$lib/crossDay';
	import { formatDate } from '$lib/dates';
	import { hiddenTitles, loaded, tags, tasks } from '$lib/stores/tasks';
	import { formatSecsHM } from '$lib/utils';

	// The cross-day tasks: every task name, the days it was used on, and what can be done to all of them.
	const all = $derived(crossDayTasks($tasks, $tags, $hiddenTitles));
	let query = $state('');
	let showHidden = $state(false);
	const shown = $derived(filterCrossDay(all, query, showHidden));

	// The selected task is in the URL (`?task=<title key>`), so it survives a reload.
	const selectedKey = $derived(page.url.searchParams.get('task'));
	const selected = $derived(all.find((t) => t.key === selectedKey) ?? null);

	function select(key: string | null) {
		const url = new URL(page.url);
		if (key) url.searchParams.set('task', key);
		else url.searchParams.delete('task');
		void goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	const shortDate = (key: string) => formatDate(key, { day: 'numeric', month: 'short' });
	const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
	const meta = (t: CrossDayTask) =>
		[
			days(t.days.length),
			formatSecsHM(t.trackedSecs),
			t.lastDate && shortDate(t.lastDate),
			t.hidden && 'hidden'
		]
			.filter(Boolean)
			.join(' · ');
</script>

<div class="mx-auto flex h-full max-w-6xl flex-col gap-4 md:flex-row">
	<section aria-label="Task names" class="flex min-h-0 shrink-0 flex-col gap-2 md:w-72">
		<h1 class="text-2xl font-semibold">Tasks</h1>
		<Input type="search" placeholder="Search tasks…" aria-label="Search tasks" bind:value={query} />
		<div class="flex items-center justify-between gap-2 px-1">
			<span id="show-hidden-label" class="text-sm text-muted-foreground">Show hidden</span>
			<Switch
				checked={showHidden}
				labelledby="show-hidden-label"
				onchange={(on) => (showHidden = on)}
			/>
		</div>
		<ul class="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border bg-card p-1">
			{#each shown as t (t.key)}
				<li>
					<button
						type="button"
						class="flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-muted aria-[current=true]:bg-accent aria-[current=true]:text-accent-foreground"
						aria-current={t.key === selectedKey}
						onclick={() => select(t.key)}
					>
						<span class="w-full truncate text-sm font-medium" class:opacity-60={t.hidden}
							>{t.title}</span
						>
						<span class="text-xs text-muted-foreground">{meta(t)}</span>
					</button>
				</li>
			{:else}
				{#if $loaded}
					<li class="px-2 py-1.5 text-sm text-muted-foreground">No tasks match.</li>
				{/if}
			{/each}
		</ul>
	</section>

	<section aria-label="Selected task" class="min-w-0 flex-1">
		{#if selected}
			<CrossDayTaskView task={selected} {all} onselect={select} />
		{:else}
			<p class="mt-12 text-center text-sm text-muted-foreground">
				Pick a task to see the days it was used on, rename it everywhere, change its tags on every
				day, merge it with a duplicate or split days off.
			</p>
		{/if}
	</section>
</div>
