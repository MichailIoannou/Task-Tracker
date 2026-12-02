<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { addDays, addMonths, formatDate, monthGrid } from '$lib/dates';
	import { taskDropZone } from '$lib/dnd';
	import { today } from '$lib/stores/today.svelte';
	import { cn, formatDecimalHours } from '$lib/utils';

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
		class={cn('grid min-h-0 grid-cols-7', compact || mini ? 'gap-0.5' : 'flex-1 grid-rows-6 gap-1')}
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
						{totals.has(day) ? formatDecimalHours(totals.get(day) ?? 0) : ''}
					</span>
				{/if}
			</button>
		{/each}
	</div>
</div>
