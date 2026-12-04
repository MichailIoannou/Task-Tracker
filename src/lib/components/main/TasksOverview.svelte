<script lang="ts">
	import Layers from '@lucide/svelte/icons/layers';
	import GitMerge from '@lucide/svelte/icons/git-merge';
	import PencilLine from '@lucide/svelte/icons/pencil-line';
	import Tags from '@lucide/svelte/icons/tags';
	import Split from '@lucide/svelte/icons/split';
	import History from '@lucide/svelte/icons/history';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { Button } from '$lib/components/ui/button';
	import { mergeTasksEverywhere } from '$lib/api';
	import { duplicatePairs, mostUsed, type CrossDayTask } from '$lib/crossDay';
	import { markNotDuplicate, notDuplicates } from '$lib/stores/notDuplicates';
	import { tags } from '$lib/stores/tasks';
	import { tagBgClass } from '$lib/tagColors';
	import { formatSecsHM } from '$lib/utils';

	/** The Tasks view with no task picked: totals, duplicates to review, the most used names. */
	let { all, onselect }: { all: CrossDayTask[]; onselect: (key: string) => void } = $props();

	const stats = $derived([
		{ k: 'Task names', v: String(all.length) },
		{ k: 'Used on more than one day', v: String(all.filter((t) => t.days.length > 1).length) },
		{ k: 'Tracked in all', v: formatSecsHM(all.reduce((s, t) => s + t.trackedSecs, 0)) },
		{ k: 'Hidden from suggestions', v: String(all.filter((t) => t.hidden).length) }
	]);
	const duplicates = $derived(duplicatePairs(all, $notDuplicates));
	const top = $derived(mostUsed(all));
	const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
	const tagsOf = (t: CrossDayTask) =>
		Object.keys(t.tagCounts)
			.map((id) => $tags.find((g) => g.id === id))
			.filter((g) => !!g);
	const actions = [
		{ icon: PencilLine, t: 'Rename everywhere', d: 'Fix a name on every day at once.' },
		{ icon: Tags, t: 'Tag every day', d: 'Add or remove a tag on all its days.' },
		{ icon: GitMerge, t: 'Merge duplicates', d: 'Join a task that was typed two ways.' },
		{ icon: Split, t: 'Split days off', d: 'Give some days their own name.' }
	];
</script>

<div class="flex flex-col gap-5 pt-2" data-testid="tasks-overview">
	<div class="flex items-center gap-4">
		<div class="flex size-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
			<Layers class="size-6" />
		</div>
		<div>
			<h2 class="text-xl font-semibold">Your tasks across days</h2>
			<p class="text-sm text-muted-foreground">
				Pick a name on the left, or start with something below.
			</p>
		</div>
	</div>

	<div class="grid grid-cols-4 gap-3">
		{#each stats as stat (stat.k)}
			<div class="rounded-lg border border-border bg-card px-3 py-2">
				<div class="text-xs text-muted-foreground">{stat.k}</div>
				<div class="text-lg font-semibold tabular-nums">{stat.v}</div>
			</div>
		{/each}
	</div>

	{#if duplicates.length}
		<div
			class="flex flex-col gap-2 rounded-lg border border-nord13/40 bg-nord13/10 p-4"
			aria-label="Possible duplicates"
			role="region"
		>
			<div class="flex items-center gap-2 text-sm font-medium">
				<TriangleAlert class="size-4 text-nord13" />Possible duplicates to review
			</div>
			{#each duplicates as { small, big } (small.key + '\n' + big.key)}
				<div class="flex items-center gap-3 rounded-md bg-background/40 px-3 py-2 text-sm">
					<button
						type="button"
						class="font-medium hover:underline"
						onclick={() => onselect(small.key)}>{small.title}</button
					>
					<span class="text-xs text-muted-foreground">{days(small.days.length)}</span>
					<span class="text-muted-foreground">looks like</span>
					<button
						type="button"
						class="font-medium hover:underline"
						onclick={() => onselect(big.key)}>{big.title}</button
					>
					<span class="text-xs text-muted-foreground">{days(big.days.length)}</span>
					<Button
						size="sm"
						variant="outline"
						class="ml-auto"
						onclick={() => mergeTasksEverywhere(big.title, small.title)}
						><GitMerge />Merge into “{big.title}”</Button
					>
					<Button size="sm" variant="ghost" onclick={() => markNotDuplicate(small.key, big.key)}
						>Not the same</Button
					>
				</div>
			{/each}
		</div>
	{/if}

	<div class="grid grid-cols-2 gap-3">
		<div class="flex flex-col rounded-lg border border-border bg-card">
			<div class="flex items-center gap-2 px-4 pt-3 pb-1 text-sm font-medium">
				<History class="size-4 text-muted-foreground" />Used most often
			</div>
			<ul class="flex flex-col pb-2" aria-label="Used most often">
				{#each top as t (t.key)}
					<li>
						<button
							type="button"
							class="flex w-full items-center gap-2 px-4 py-1.5 text-left hover:bg-muted/60"
							onclick={() => onselect(t.key)}
						>
							<span class="flex-1 truncate text-sm">{t.title}</span>
							{#each tagsOf(t) as tag (tag.id)}
								<span class="size-2 rounded-full {tagBgClass(tag.color)}" title={tag.name}></span>
							{/each}
							<span class="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums"
								>{days(t.days.length)} · {formatSecsHM(t.trackedSecs)}</span
							>
						</button>
					</li>
				{:else}
					<li class="px-4 py-1.5 text-sm text-muted-foreground">
						The names you use most show up here once you have tracked a few.
					</li>
				{/each}
			</ul>
		</div>
		<div class="flex flex-col gap-3 rounded-lg border border-border bg-card px-4 py-3">
			<div class="text-sm font-medium">What you can do here</div>
			{#each actions as item (item.t)}
				<div class="flex items-start gap-3">
					<div
						class="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
					>
						<item.icon class="size-4" />
					</div>
					<div class="flex flex-col">
						<span class="text-sm">{item.t}</span>
						<span class="text-xs text-muted-foreground">{item.d}</span>
					</div>
				</div>
			{/each}
		</div>
	</div>
</div>
