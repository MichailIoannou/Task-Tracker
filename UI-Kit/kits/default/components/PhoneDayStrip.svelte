<script lang="ts">
	/**
	 * Kit phone day strip: the app's DayStrip (phone Weekly): seven day buttons with weekday letter, date and
	 * hours; the selected day in primary, today ringed. Reduced: a fixed sample week, clicking selects.
	 */
	let {
		selected = $bindable(2),
		today = 3,
		radius = 8,
		width = 360
	}: { selected?: number; today?: number; radius?: number; width?: number } = $props();

	const days = [
		['M', 12, '6.5'],
		['T', 13, '4'],
		['W', 14, '7.2'],
		['T', 15, '3'],
		['F', 16, '0'],
		['S', 17, '0'],
		['S', 18, '0']
	] as const;
</script>

<div
	role="group"
	aria-label="Day of the week"
	class="grid grid-cols-7 gap-1"
	style="width: {width}px; max-width: 100%"
>
	{#each days as [letter, date, hours], i (i)}
		<button
			type="button"
			aria-pressed={i === selected}
			onclick={() => (selected = i)}
			class="flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 border border-transparent py-1 text-sm transition-colors {i ===
			selected
				? 'bg-primary text-primary-foreground'
				: 'bg-muted/50'} {i === today ? 'border-ring ring-1 ring-ring' : ''}"
			style="border-radius: {radius}px"
		>
			<span class="text-xs opacity-75">{letter}</span>
			<span class="text-base font-semibold">{date}</span>
			<span class="text-[10px] leading-none tabular-nums opacity-75">{hours}</span>
		</button>
	{/each}
</div>
