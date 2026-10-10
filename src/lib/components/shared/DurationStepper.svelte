<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { formatHM, parseDuration } from '$lib/utils';

	let {
		value,
		onchange,
		size = 'default',
		min = 0,
		buttons = true
	}: {
		value: number;
		onchange: (hours: number) => void;
		size?: 'sm' | 'default';
		/** Lowest duration allowed; a task being timed needs time to count against. */
		min?: number;
		/** False leaves only the typed value, for narrow columns. */
		buttons?: boolean;
	} = $props();

	const step = 0.25;

	function commit(e: Event & { currentTarget: HTMLInputElement }) {
		const typed = parseDuration(e.currentTarget.value);
		const hours = typed === null ? null : Math.max(min, typed);
		if (hours !== null && hours !== value) onchange(hours);
		// Also when unchanged, so "1.5" typed over 1:30 doesn't stay as stale text.
		else e.currentTarget.value = formatHM(value);
	}
</script>

<div class="flex items-center gap-2">
	{#if buttons}
		<Button
			variant="outline"
			{size}
			aria-label="Subtract 15 minutes"
			disabled={value <= min}
			onclick={() => onchange(Math.max(min, value - step))}
		>
			−15
		</Button>
	{/if}
	<input
		value={formatHM(value)}
		onchange={commit}
		onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
		aria-label="Duration"
		class="w-14 rounded-md bg-transparent px-1 py-0.5 text-center text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
	/>
	{#if buttons}
		<Button
			variant="outline"
			{size}
			aria-label="Add 15 minutes"
			onclick={() => onchange(value + step)}
		>
			+15
		</Button>
	{/if}
</div>
