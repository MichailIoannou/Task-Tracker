<script lang="ts">
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import { tags } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { today } from '$lib/stores/today.svelte';
	import { formatDate } from '$lib/dates';
	import { dayTagHours } from '$lib/totals';
	import { formatHM } from '$lib/utils';
	import { createCountUp, scaled } from '$lib/countUp.svelte';
	import { WEEK_GRID_CLASS, weekGridStyle } from '$lib/weekGrid';
	import type { Task } from '$lib/types';

	let {
		tasks,
		days,
		folded,
		intro
	}: { tasks: Task[]; days: string[]; folded: Set<string>; intro?: string } = $props();

	// Its own key beside WeekStats' (`intro`), so claiming one does not make the other skip; both
	// start together and run as long, so the numbers count up in step.
	const count = createCountUp(() => (intro ? `${intro}:days` : undefined), { always: true });
	const progress = $derived(count.value);

	const perDay = $derived(dayTagHours(tasks, days, $tags, timer.current));
</script>

<!-- The Weekly statistics' top row: hours by tag for each day. Its grid is the Weekly page's
     (`WEEK_GRID_CLASS`, the same columns), so each cell sits under its day; a folded day keeps its
     narrow strip, empty. -->
<div class="shrink-0" aria-label="Hours by tag per day" role="region">
	<div class={WEEK_GRID_CLASS} style={weekGridStyle(days, folded)}>
		{#each perDay as day (day.date)}
			{#if folded.has(day.date)}
				<div class="max-xl:hidden"></div>
			{:else}
				{@const isToday = day.date === today.current}
				<section
					data-testid="day-tag-stats"
					aria-label={formatDate(day.date, { weekday: 'long', month: 'long', day: 'numeric' })}
					class="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card/40 p-2"
				>
					<!-- DayColumn's card box and header inset, so the label and total sit at the same x. -->
					<header class="flex items-baseline justify-between gap-2 px-1">
						<h3 class="text-sm font-semibold {isToday ? 'text-primary' : ''}">
							{formatDate(day.date, { weekday: 'short' })}
							<span class="font-normal {isToday ? '' : 'text-muted-foreground'}">
								{formatDate(day.date, { month: 'short', day: 'numeric' })}
							</span>
						</h3>
						<span class="text-xs text-muted-foreground tabular-nums">
							{formatHM(scaled(day.total, progress))}
						</span>
					</header>
					<!-- Capped, scrolling inside the cell, so a day with many tags cannot push the summary
				     below out of view (the page does not scroll at `xl`) or change the column widths. -->
					<div class="flex max-h-36 flex-col gap-1 overflow-y-auto px-1">
						{#each day.rows as row (row.tag?.id ?? 'untagged')}
							<div
								data-testid="day-tag-row"
								class="flex items-center justify-between gap-2 text-xs {row.tag
									? ''
									: 'text-muted-foreground'}"
							>
								{#if row.tag}
									<div class="min-w-0 truncate"><TagBadge tag={row.tag} /></div>
								{:else}
									<span class="truncate">Untagged</span>
								{/if}
								<span class="shrink-0 text-right tabular-nums">
									{formatHM(scaled(row.hours, progress))}
								</span>
							</div>
						{:else}
							<span class="text-xs text-muted-foreground">No time</span>
						{/each}
					</div>
				</section>
			{/if}
		{/each}
	</div>
</div>
