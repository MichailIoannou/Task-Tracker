<script lang="ts">
	import { ChartColumn, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import EmptyState from '$lib/components/shared/EmptyState.svelte';
	import { Button } from '$lib/components/ui/button';
	import { getStats, type PeriodKind, type Stats } from '$lib/api';
	import { addDays, addMonths, formatDate, startOfWeek } from '$lib/dates';
	import { tags, tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today.svelte';
	import SegmentedControl from '$lib/components/shared/SegmentedControl.svelte';
	import ProgressBar from '$lib/components/shared/ProgressBar.svelte';
	import { createCountUp, scaled, scaledPercent } from '$lib/countUp.svelte';
	import { tagBgClass } from '$lib/tagColors';
	import { formatSecsHM } from '$lib/utils';

	let kind = $state<PeriodKind>('week');
	let anchor = $state(today.current);
	let stats = $state<Stats | null>(null);
	let failed = $state(false);

	const snap = (key: string, k: PeriodKind) =>
		k === 'week' ? startOfWeek(key) : key.slice(0, 8) + '01';
	const start = $derived(snap(anchor, kind));
	const currentStart = $derived(snap(today.current, kind));

	// Cards and bars count up when a period opens (once per 30 minutes per period, see countUp.svelte.ts).
	const count = createCountUp(() => `stats:${kind}:${start}`);
	const progress = $derived(count.value);

	// Ignore a slow answer for a period the user has already left.
	$effect(() => {
		const wanted = start;
		const wantedKind = kind;
		void $tasks; // refetch when tasks change
		getStats(wanted, wantedKind)
			.then((s) => {
				if (wanted === start && wantedKind === kind) {
					stats = s;
					failed = false;
				}
			})
			.catch(() => {
				if (wanted === start && wantedKind === kind) failed = true;
			});
	});

	function shift(delta: number) {
		anchor = kind === 'week' ? addDays(start, 7 * delta) : addMonths(start, delta);
	}

	const range = $derived(
		kind === 'month'
			? formatDate(start, { month: 'long', year: 'numeric' })
			: `${formatDate(start, { month: 'short', day: 'numeric' })} – ${formatDate(addDays(start, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`
	);
	// Stats of a period the user has already left are not shown.
	const shown = $derived(stats?.start === start ? stats : null);
	const empty = $derived(
		!!shown && shown.trackedSecs === 0 && shown.plannedSecs === 0 && shown.completed === 0
	);
	const maxDay = $derived(Math.max(1, ...(shown?.byDay.map((d) => d.trackedSecs) ?? [])));
	const maxTag = $derived(Math.max(1, ...(shown?.byTag.map((t) => t.trackedSecs) ?? [])));
	const summaryCards = $derived(
		shown
			? [
					['Tracked', formatSecsHM(Math.round(scaled(shown.trackedSecs, progress)))],
					['Planned', formatSecsHM(Math.round(scaled(shown.plannedSecs, progress)))],
					['Completed', String(Math.round(scaled(shown.completed, progress)))]
				]
			: []
	);
	const dayLabel = (date: string) =>
		kind === 'week' ? formatDate(date, { weekday: 'short' }) : String(Number(date.slice(8)));
	const tagInfo = (id: string | null) => {
		const tag = $tags.find((g) => g.id === id);
		return {
			name: tag?.name ?? 'No tag',
			color: tag ? tagBgClass(tag.color) : 'bg-muted-foreground'
		};
	};
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-center gap-2">
		<Button
			variant="outline"
			size="icon"
			class="size-11 md:size-9"
			aria-label="Previous {kind}"
			onclick={() => shift(-1)}
		>
			<ChevronLeft />
		</Button>
		<Button
			variant="outline"
			size="icon"
			class="size-11 md:size-9"
			aria-label="Next {kind}"
			onclick={() => shift(1)}
		>
			<ChevronRight />
		</Button>
		<Button
			variant="outline"
			class="h-11 md:h-9"
			disabled={start === currentStart}
			onclick={() => (anchor = today.current)}>Today</Button
		>
		<h1 class="ml-2 text-xl font-semibold md:text-2xl">{range}</h1>
		<!-- A quiet segmented control at the right, as Settings' Theme and Colour scheme. -->
		<SegmentedControl
			class="ml-auto"
			label="Period"
			options={[
				['week', 'week'],
				['month', 'month']
			]}
			bind:value={kind}
		/>
	</div>

	{#if failed}
		<p class="py-8 text-center text-muted-foreground">Could not load stats.</p>
	{:else if shown}
		<div class="grid grid-cols-3 gap-3" data-testid="stats-summary">
			{#each summaryCards as [label, value] (label)}
				<div class="rounded-lg border border-border bg-card px-3 py-2">
					<div class="text-xs text-muted-foreground">{label}</div>
					<div class="text-lg font-semibold tabular-nums">{value}</div>
				</div>
			{/each}
		</div>

		{#if empty}
			<EmptyState
				icon={ChartColumn}
				title="Nothing tracked this {kind}"
				hint="Start a timer on Daily and the hours show up here, per day and per tag."
			/>
		{:else}
			<section class="flex flex-col gap-2 rounded-lg border border-border bg-card px-4 py-3">
				<h2 class="text-sm font-medium">Tracked per day</h2>
				<div class="flex h-40 items-end gap-2" data-testid="stats-days">
					{#each shown.byDay as day (day.date)}
						<div
							class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
							title="{day.date}: {formatSecsHM(
								day.trackedSecs
							)} tracked, {day.completed} {day.completed === 1 ? 'task' : 'tasks'} completed"
							data-testid="stats-day"
						>
							<div
								class="w-full max-w-12 rounded-t-[3px] bg-primary"
								style="height: {scaled(
									(day.trackedSecs / maxDay) * 100,
									progress
								)}%; min-height: {day.trackedSecs > 0 ? 2 : 0}px"
							></div>
							<span class="text-[10px] leading-none text-muted-foreground"
								>{dayLabel(day.date)}</span
							>
						</div>
					{/each}
				</div>
			</section>

			<section class="flex flex-col gap-2 rounded-lg border border-border bg-card px-4 py-3">
				<h2 class="text-sm font-medium">By tag</h2>
				<ul class="flex flex-col gap-3">
					{#each shown.byTag as row (row.tagId ?? 'none')}
						{@const info = tagInfo(row.tagId)}
						<li
							class="flex flex-col gap-1"
							title="{info.name}: {formatSecsHM(row.trackedSecs)} tracked"
							data-testid="stats-tag"
						>
							<div class="flex justify-between text-sm">
								<span>{info.name}</span>
								<span class="tabular-nums">{formatSecsHM(row.trackedSecs)}</span>
							</div>
							<ProgressBar
								percent={scaledPercent(row.trackedSecs, maxTag, progress)}
								colorClass={info.color}
							/>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>
