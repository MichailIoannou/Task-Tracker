<script lang="ts">
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import ProgressBar from '$lib/components/shared/ProgressBar.svelte';
	import { tags } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { countedTasks, roundMinuteHours, secsByTag, sumHours } from '$lib/totals';
	import { tagBgClass } from '$lib/tagColors';
	import { formatDecimalHours } from '$lib/utils';
	import type { Task } from '$lib/types';
	import { createCountUp, scaled, scaledPercent } from '$lib/countUp.svelte';

	let { tasks, intro }: { tasks: Task[]; intro?: string } = $props();

	// Eased 0 → 1 on opening; bars and numbers both read it, so they always agree.
	const count = createCountUp(() => intro, { always: true });
	const progress = $derived(count.value);

	const done = $derived(tasks.filter((t) => t.status === 'done'));
	const running = $derived(timer.current);
	const totalHours = $derived(sumHours(tasks, $tags, running));
	const doneHours = $derived(sumHours(done, $tags, running));

	// Same exclusion as the header sums: Track-off tags (Break) are left out of the rows too.
	const counted = $derived(countedTasks(tasks, $tags));
	const tagSecs = $derived(secsByTag(tasks, $tags, running));
	const hasUntagged = $derived(counted.some((t) => t.tagIds.length === 0));
	// Tag rows by hours, then the untagged row (tag null) last.
	const tagRows = $derived([
		...$tags
			.filter((tag) => tagSecs.byTag.has(tag.id))
			.map((tag) => ({ tag, hours: roundMinuteHours(tagSecs.byTag.get(tag.id) ?? 0) }))
			.sort((a, b) => b.hours - a.hours),
		...(hasUntagged ? [{ tag: null, hours: roundMinuteHours(tagSecs.untagged) }] : [])
	]);
	const maxHours = $derived(Math.max(...tagRows.map((r) => r.hours)));

	const shownTasks = $derived(Math.round(scaled(done.length, progress)));
	const summaryRows = $derived([
		{
			label: 'Tasks Done',
			value: done.length,
			total: tasks.length,
			text: `${shownTasks} / ${tasks.length}`
		},
		{
			label: 'Hours done',
			value: doneHours,
			total: totalHours,
			text: `${formatDecimalHours(scaled(doneHours, progress))} / ${formatDecimalHours(totalHours)}`
		}
	]);
</script>

{#if tasks.length === 0}
	<p class="text-sm text-muted-foreground">No tasks this week</p>
{:else}
	<div class="flex h-full min-h-0 flex-col gap-3">
		<div class="flex shrink-0 flex-col gap-3 rounded-lg border p-3">
			{#each summaryRows as row (row.label)}
				<div class="flex flex-col gap-1">
					<div class="flex items-baseline justify-between gap-2 text-sm">
						<span>{row.label}</span>
						<span class="tabular-nums">{row.text}</span>
					</div>
					<ProgressBar
						percent={scaledPercent(row.value, row.total, progress)}
						colorClass="bg-nord14"
					/>
				</div>
			{/each}
		</div>

		<div class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-lg border p-3">
			<span class="text-sm">Hours by tag</span>
			{#each tagRows as row (row.tag?.id ?? 'untagged')}
				<div class="flex items-center gap-2 text-sm {row.tag ? '' : 'text-muted-foreground'}">
					{#if row.tag}
						<div class="w-28 shrink-0"><TagBadge tag={row.tag} /></div>
					{:else}
						<span class="w-28 shrink-0">Untagged</span>
					{/if}
					<ProgressBar
						class="flex-1"
						height="h-1.5"
						percent={scaledPercent(row.hours, maxHours, progress)}
						colorClass={tagBgClass(row.tag?.color)}
					/>
					<span class="w-14 text-right tabular-nums"
						>{formatDecimalHours(scaled(row.hours, progress))}</span
					>
				</div>
			{/each}
		</div>
	</div>
{/if}
