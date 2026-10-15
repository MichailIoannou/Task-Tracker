<script lang="ts">
	/**
	 * Kit phone bottom navigation: the app's BottomNav (Android): five tabs with icon and label on the card
	 * surface, the active one in primary. Reduced: drawn in place (not fixed), clicking selects.
	 */
	import { CalendarDays, CalendarRange, ChartColumn, Settings, SquareKanban } from '@lucide/svelte';

	let {
		active = $bindable('Daily'),
		height = 56,
		width = 360
	}: { active?: string; height?: number; width?: number } = $props();

	// Copy of the app's PHONE_TABS (src/lib/constants.ts).
	const tabs = [
		{ label: 'Daily', icon: SquareKanban },
		{ label: 'Weekly', icon: CalendarRange },
		{ label: 'Stats', icon: ChartColumn },
		{ label: 'Calendar', icon: CalendarDays },
		{ label: 'Settings', icon: Settings }
	];
</script>

<nav
	aria-label="Main"
	class="flex border-t border-border bg-card"
	style="width: {width}px; max-width: 100%"
>
	{#each tabs as { label, icon: Icon } (label)}
		<button
			type="button"
			aria-current={active === label ? 'page' : undefined}
			onclick={() => (active = label)}
			class="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring {active ===
			label
				? 'text-primary'
				: 'text-muted-foreground'}"
			style="min-height: {height}px"
		>
			<Icon class="size-5" />
			{label}
		</button>
	{/each}
</nav>
