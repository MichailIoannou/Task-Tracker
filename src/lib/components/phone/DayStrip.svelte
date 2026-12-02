<script lang="ts">
	import { formatDate } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import { cn, formatDecimalHours } from '$lib/utils';

	/** Seven day buttons (weekday letter, day number, total) to pick from. */
	let {
		days,
		selected = $bindable(),
		totals
	}: { days: string[]; selected: string; totals: Map<string, number> } = $props();
</script>

<div role="group" aria-label="Day of the week" class="grid grid-cols-7 gap-1">
	{#each days as day (day)}
		{@const isSelected = day === selected}
		<button
			type="button"
			aria-label={formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}
			aria-pressed={isSelected}
			onclick={() => (selected = day)}
			class={cn(
				'flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-transparent py-1 text-sm transition-colors',
				isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted/50',
				day === today.current && 'border-ring ring-1 ring-ring'
			)}
		>
			<span class="text-xs opacity-75">{formatDate(day, { weekday: 'narrow' })}</span>
			<span class="text-base font-semibold">{Number(day.slice(8))}</span>
			<span class="text-[10px] leading-none tabular-nums opacity-75">
				{formatDecimalHours(totals.get(day) ?? 0)}
			</span>
		</button>
	{/each}
</div>
