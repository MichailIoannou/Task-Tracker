<script lang="ts">
	import DayTagStats from '$lib/components/main/DayTagStats.svelte';
	import WeekStats from '$lib/components/main/WeekStats.svelte';
	import WeekDoneTasks from '$lib/components/main/WeekDoneTasks.svelte';
	import type { Task } from '$lib/types';

	// `days`: the Weekly page's week, for the per-day row on top (`folded`: its folded empty weekend
	// days); the Calendar passes none.
	let {
		tasks,
		intro,
		days,
		folded = new Set()
	}: { tasks: Task[]; intro: string; days?: string[]; folded?: Set<string> } = $props();
</script>

<!-- The statistics page of the Weekly and Calendar tabs: the period's summary beside its done tasks. -->
{#snippet summary(cls: string)}
	<div
		class="grid grid-cols-1 grid-rows-[minmax(0,1fr)] gap-4 overflow-y-auto lg:grid-cols-2 {cls}"
	>
		<div class="min-h-0"><WeekStats {tasks} {intro} /></div>
		<WeekDoneTasks {tasks} />
	</div>
{/snippet}

{#if days && tasks.length > 0}
	<!-- Scrolls only below `xl`, like the Weekly page's days. There both reserve the scrollbar's
	     gutter, so the day row stays as wide as those days whichever of the two overflows. -->
	<div
		class="flex h-full min-h-0 flex-col gap-4 overflow-y-auto max-xl:[scrollbar-gutter:stable] xl:overflow-hidden"
	>
		<DayTagStats {tasks} {days} {folded} {intro} />
		{@render summary('min-h-96 flex-1 xl:min-h-0')}
	</div>
{:else}
	{@render summary('h-full')}
{/if}
