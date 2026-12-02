<script lang="ts">
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import { tags } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { mergeByTitle, sumHours, tagsOf } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import type { Task } from '$lib/types';

	let { tasks }: { tasks: Task[] } = $props();

	const done = $derived(tasks.filter((t) => t.status === 'done'));
	const rows = $derived(
		mergeByTitle(done, timer.current).map((row) => ({
			...row,
			tags: tagsOf(row, $tags)
		}))
	);
</script>

<div class="flex h-full min-h-0 flex-col gap-2 rounded-lg border p-3">
	<span class="text-sm">Tasks Done</span>
	{#if rows.length === 0}
		<p class="text-sm text-muted-foreground">Nothing done yet this week.</p>
	{:else}
		<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
			{#each rows as row (row.title.toLowerCase())}
				<li class="flex items-center gap-2 text-sm">
					<span class="min-w-0 flex-1 truncate" title={row.title}>{row.title}</span>
					<span class="flex flex-wrap justify-end gap-1">
						{#each row.tags as tag (tag.id)}
							<TagBadge {tag} />
						{/each}
					</span>
					<span class="w-14 text-right tabular-nums">{formatDecimalHours(row.hours)}</span>
				</li>
			{/each}
		</ul>
		<div class="flex items-baseline justify-between gap-2 border-t pt-2 text-sm font-medium">
			<span>Total</span>
			<span class="tabular-nums">{formatDecimalHours(sumHours(done, $tags, timer.current))}</span>
		</div>
	{/if}
</div>
