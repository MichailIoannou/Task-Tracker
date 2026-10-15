<script lang="ts">
	/**
	 * Kit mini calendar: the app's Calendar (Calendar tab, and `mini` inside the DateField popover): weekday
	 * header, 6 weeks of day buttons, selected day in primary, today ringed, a dot on days with tasks.
	 * Reduced: a fixed sample month, clicking selects. `state`: normal, hovered (one day hovered).
	 */
	let {
		mini = true,
		popover = true,
		selected = $bindable(12),
		state: visual = 'normal',
		radius = 8,
		gap = 2
	}: {
		/** The DateField size (small cells, no hours line). */
		mini?: boolean;
		/** Drawn on the popover surface, as in the DateField. */
		popover?: boolean;
		selected?: number;
		state?: string;
		radius?: number;
		gap?: number;
	} = $props();

	const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
	// A sample month starting on a Wednesday: 2 days of the previous month, 31 days, the rest of the next.
	const days = Array.from({ length: 42 }, (_, i) => {
		const d = i - 1;
		return d < 1
			? { n: 30 + d, out: true }
			: d > 31
				? { n: d - 31, out: true }
				: { n: d, out: false };
	});
	const today = 14;
	const marked = new Set([3, 7, 12, 14, 20, 21]);
	const hours: Record<number, string> = {
		3: '2.5',
		7: '6',
		12: '4.3',
		14: '1.2',
		20: '7',
		21: '3'
	};
</script>

<div
	class="flex w-64 flex-col gap-1 {popover
		? 'bg-popover p-2.5 text-popover-foreground shadow-md ring-1 ring-foreground/10'
		: ''}"
	style={popover ? `border-radius: ${radius + 2}px` : ''}
>
	<div class="flex items-center justify-between px-1 pb-1 text-sm font-semibold">October 2026</div>
	<div class="grid grid-cols-7 text-center text-sm text-muted-foreground" style="gap: {gap}px">
		{#each weekdays as w (w)}<div>{w}</div>{/each}
	</div>
	<div class="grid grid-cols-7" style="gap: {gap}px">
		{#each days as day, i (i)}
			{@const sel = !day.out && day.n === selected}
			<button
				type="button"
				aria-pressed={sel}
				onclick={() => !day.out && (selected = day.n)}
				class="flex flex-col items-center justify-center gap-1 text-sm transition-colors {mini
					? 'h-8 text-xs'
					: 'min-h-10'} {sel ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'} {day.out &&
				!sel
					? 'text-muted-foreground/50'
					: ''} {!day.out && day.n === today ? 'ring-2 ring-ring' : ''} {visual === 'hovered' &&
				!day.out &&
				day.n === 22
					? 'bg-muted'
					: ''}"
				style="border-radius: {radius}px"
			>
				{day.n}
				<span
					class="{mini ? 'size-1' : 'size-1.5'} rounded-full {!day.out && marked.has(day.n)
						? sel
							? 'bg-primary-foreground'
							: 'bg-primary'
						: 'invisible'}"
				></span>
				{#if !mini}
					<span class="text-[10px] leading-none tabular-nums opacity-75"
						>{day.out ? '' : (hours[day.n] ?? '')}</span
					>
				{/if}
			</button>
		{/each}
	</div>
</div>
