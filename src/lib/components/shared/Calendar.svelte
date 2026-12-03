<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { addDays, addMonths, formatDate, monthGrid } from '$lib/dates';
	import { taskDropZone } from '$lib/dnd';
	import { today } from '$lib/stores/today.svelte';
	import { cn, formatTotal, formatHM } from '$lib/utils';

	let {
		selected = $bindable(),
		month = $bindable(selected.slice(0, 8) + '01'),
		marked,
		totals,
		ondropday,
		compact = false,
		mini = false
	}: {
		selected: string;
		/** First of the shown month, as a date key. Bind it to keep the month across screens. */
		month?: string;
		marked: Set<string>;
		/** Summed hours per date key, shown in each day cell. */
		totals: Map<string, number>;
		ondropday?: (taskId: string, date: string) => void;
		/** Phone sizing: 44px buttons and cells, and one header row with a short month name. */
		compact?: boolean;
		/** Small desktop calendar: no header (the page owns the month controls), tight cells without hours. */
		mini?: boolean;
	} = $props();

	const weekdays = Array.from({ length: 7 }, (_, i) =>
		formatDate(addDays('2024-01-01', i), { weekday: 'short' })
	);

	const days = $derived(monthGrid(month));

	// The month grid in the usage strip's look. A day's shade is its tracked time, in the
	// strip's four steps (none, a little, some, a full day), scaled to whole days (1 h / 3 h).
	const narrow = Array.from({ length: 7 }, (_, i) =>
		formatDate(addDays('2024-01-01', i), { weekday: 'narrow' })
	);
	const dayLevel = (h: number) =>
		h <= 0 ? 'bg-foreground/8' : h >= 3 ? 'bg-primary' : h >= 1 ? 'bg-primary/70' : 'bg-primary/40';
	const strong = (h: number) => h >= 1;
	const inMonth = (d: string) => d.startsWith(month.slice(0, 7));
	const monthHours = $derived(
		days.filter(inMonth).reduce((sum, d) => sum + (totals.get(d) ?? 0), 0)
	);
	const usedDays = $derived(days.filter((d) => inMonth(d) && (totals.get(d) ?? 0) > 0).length);

	function shiftMonth(delta: number) {
		month = addMonths(month, delta);
	}

	function select(day: string) {
		selected = day;
		month = day.slice(0, 8) + '01';
	}

	// Only a calendar given `ondropday` takes drops; elsewhere a day cell has no drag listeners at all.
	function dropZone(node: HTMLElement, day: string) {
		return ondropday ? taskDropZone(node, { ondrop: (id) => ondropday?.(id, day) }) : undefined;
	}
</script>

{#if mini}
	<!-- The usage strip's card, legend and cells, one cell per day of the month. -->
	<div
		class="flex flex-col gap-3 rounded-lg border border-border bg-card px-4 py-3"
		data-testid="month-grid"
	>
		<div class="flex items-center justify-between text-xs text-muted-foreground">
			<span class="text-sm font-medium text-foreground">Tracked per day</span>
			<span class="inline-flex items-center gap-1"
				>less
				<span class="size-2.5 rounded-[2px] bg-foreground/8"></span><span
					class="size-2.5 rounded-[2px] bg-primary/40"
				></span><span class="size-2.5 rounded-[2px] bg-primary/70"></span><span
					class="size-2.5 rounded-[2px] bg-primary"
				></span>
				more</span
			>
		</div>
		<div class="grid grid-cols-7 gap-1 text-center text-[10px] leading-none text-muted-foreground">
			{#each narrow as w, i (i)}<span>{w}</span>{/each}
		</div>
		<div class="grid grid-cols-7 gap-1">
			{#each days as day (day)}
				{@const h = totals.get(day) ?? 0}
				{@const own = inMonth(day)}
				<button
					type="button"
					aria-label={formatDate(day, {
						weekday: 'long',
						year: 'numeric',
						month: 'long',
						day: 'numeric'
					})}
					aria-pressed={day === selected}
					onclick={() => select(day)}
					use:dropZone={day}
					title={h > 0
						? `${formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatHM(h)}`
						: undefined}
					class={cn(
						'relative aspect-square rounded-[4px] p-1 text-left text-[10px] leading-none tabular-nums transition-colors',
						own ? dayLevel(h) : 'bg-transparent text-muted-foreground/40',
						own && (strong(h) ? 'text-primary-foreground' : 'text-muted-foreground'),
						day === today.current && 'font-bold',
						day === today.current && !strong(h) && 'text-primary',
						day === selected
							? 'outline-2 outline-offset-1 outline-primary'
							: 'hover:ring-1 hover:ring-foreground/60',
						'data-[drag-over]:ring-2 data-[drag-over]:ring-ring'
					)}
				>
					{Number(day.slice(8))}
					{#if marked.has(day) && h <= 0}
						<span class="absolute right-1 bottom-1 size-1 rounded-full bg-muted-foreground"></span>
					{/if}
				</button>
			{/each}
		</div>
		<div class="flex justify-between border-t border-border pt-2 text-xs text-muted-foreground">
			<span>{usedDays} {usedDays === 1 ? 'day' : 'days'} tracked</span>
			<span class="font-medium text-foreground tabular-nums">{formatHM(monthHours)}</span>
		</div>
	</div>
{:else}
	<div class={cn('flex h-full min-h-0 flex-col', mini ? 'gap-1' : 'gap-4')}>
		{#if !mini}
			<div class={cn('flex items-center gap-2', !compact && 'flex-wrap')}>
				<Button
					variant="outline"
					size="icon"
					class={cn(compact && 'size-11')}
					aria-label="Previous month"
					onclick={() => shiftMonth(-1)}
				>
					<ChevronLeft />
				</Button>
				<Button
					variant="outline"
					size="icon"
					class={cn(compact && 'size-11')}
					aria-label="Next month"
					onclick={() => shiftMonth(1)}
				>
					<ChevronRight />
				</Button>
				<Button
					variant="outline"
					class={cn(compact && 'h-11')}
					disabled={month.slice(0, 7) === today.current.slice(0, 7)}
					onclick={() => select(today.current)}>Go To Current</Button
				>
				<h1 class={cn('ml-2 font-semibold', compact ? 'min-w-0 truncate text-lg' : 'text-2xl')}>
					{formatDate(month, { month: compact ? 'short' : 'long', year: 'numeric' })}
				</h1>
			</div>
		{/if}

		<div
			class={cn(
				'grid grid-cols-7 text-center text-sm text-muted-foreground',
				compact || mini ? 'gap-0.5' : 'gap-1'
			)}
		>
			{#each weekdays as weekday (weekday)}
				<div>{weekday}</div>
			{/each}
		</div>

		<div
			class={cn(
				'grid min-h-0 grid-cols-7',
				compact || mini ? 'gap-0.5' : 'flex-1 grid-rows-6 gap-1'
			)}
		>
			{#each days as day (day)}
				<button
					type="button"
					aria-label={formatDate(day, {
						weekday: 'long',
						year: 'numeric',
						month: 'long',
						day: 'numeric'
					})}
					aria-pressed={day === selected}
					onclick={() => select(day)}
					use:dropZone={day}
					class={cn(
						'flex flex-col items-center justify-center gap-1 rounded-lg text-sm transition-colors',
						mini ? 'h-8 text-xs' : compact ? 'min-h-11' : 'min-h-10',
						day === selected ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
						day !== selected && !day.startsWith(month.slice(0, 7)) && 'text-muted-foreground/50',
						day === today.current && 'ring-2 ring-ring',
						'data-[drag-over]:bg-muted data-[drag-over]:ring-2 data-[drag-over]:ring-ring'
					)}
				>
					{Number(day.slice(8))}
					<span
						class={cn(
							mini ? 'size-1' : 'size-1.5',
							' rounded-full',
							marked.has(day)
								? day === selected
									? 'bg-primary-foreground'
									: 'bg-primary'
								: 'invisible'
						)}
					></span>
					{#if !mini}
						<span class="text-[10px] leading-none tabular-nums opacity-75">
							{totals.has(day) ? formatTotal(totals.get(day) ?? 0) : ''}
						</span>
					{/if}
				</button>
			{/each}
		</div>
	</div>
{/if}
