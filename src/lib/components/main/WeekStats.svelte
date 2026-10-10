<script lang="ts">
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import { TAG_COLOR_CLASS } from '$lib/constants';
	import { tags } from '$lib/stores/tasks';
	import { runningTaskId } from '$lib/stores/timer';
	import { roundQuarterHours, sumHours, taskSecs } from '$lib/totals';
	import { formatDecimalHours } from '$lib/utils';
	import type { Task } from '$lib/types';

	let { tasks }: { tasks: Task[] } = $props();

	const done = $derived(tasks.filter((t) => t.status === 'done'));
	const running = $derived($runningTaskId);
	const totalHours = $derived(sumHours(tasks, $tags, running));
	const doneHours = $derived(sumHours(done, $tags, running));

	const tagRows = $derived.by(() => {
		const secs = new Map<string, number>();
		for (const task of tasks) {
			for (const id of task.tagIds) secs.set(id, (secs.get(id) ?? 0) + taskSecs(task, running));
		}
		return $tags
			.filter((tag) => secs.has(tag.id))
			.map((tag) => ({ tag, hours: roundQuarterHours(secs.get(tag.id) ?? 0) }))
			.sort((a, b) => b.hours - a.hours);
	});
	const untaggedHours = $derived(
		roundQuarterHours(
			tasks.filter((t) => t.tagIds.length === 0).reduce((sum, t) => sum + taskSecs(t, running), 0)
		)
	);
	const hasUntagged = $derived(tasks.some((t) => t.tagIds.length === 0));
	const maxHours = $derived(Math.max(untaggedHours, ...tagRows.map((r) => r.hours)));

	// Zero totals give an empty bar instead of NaN.
	const percent = (value: number, total: number) => (total > 0 ? (value / total) * 100 : 0);
</script>

{#if tasks.length === 0}
	<p class="text-sm text-muted-foreground">No tasks this week</p>
{:else}
	<div class="flex flex-col gap-3">
		<div class="flex flex-col gap-3 rounded-lg border p-3">
			{#each [{ label: 'Tasks Done', value: done.length, total: tasks.length, text: `${done.length} / ${tasks.length}` }, { label: 'Hours done', value: doneHours, total: totalHours, text: `${formatDecimalHours(doneHours)} / ${formatDecimalHours(totalHours)}` }] as row (row.label)}
				<div class="flex flex-col gap-1">
					<div class="flex items-baseline justify-between gap-2 text-sm">
						<span>{row.label}</span>
						<span class="tabular-nums">{row.text}</span>
					</div>
					<div class="h-2 overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full bg-nord14"
							style="width: {percent(row.value, row.total)}%"
						></div>
					</div>
				</div>
			{/each}
		</div>

		<div class="flex flex-col gap-2 rounded-lg border p-3">
			<span class="text-sm">Hours by tag</span>
			{#each tagRows as row (row.tag.id)}
				<div class="flex items-center gap-2 text-sm">
					<div class="w-28 shrink-0"><TagBadge tag={row.tag} /></div>
					<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full {TAG_COLOR_CLASS[row.tag.color] ?? 'bg-nord3'}"
							style="width: {percent(row.hours, maxHours)}%"
						></div>
					</div>
					<span class="w-14 text-right tabular-nums">{formatDecimalHours(row.hours)}</span>
				</div>
			{/each}
			{#if hasUntagged}
				<div class="flex items-center gap-2 text-sm text-muted-foreground">
					<span class="w-28 shrink-0">Untagged</span>
					<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full bg-nord3"
							style="width: {percent(untaggedHours, maxHours)}%"
						></div>
					</div>
					<span class="w-14 text-right tabular-nums">{formatDecimalHours(untaggedHours)}</span>
				</div>
			{/if}
		</div>
	</div>
{/if}
