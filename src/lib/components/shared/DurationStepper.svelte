<script lang="ts">
	import DurationStep from './DurationStep.svelte';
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
		<DurationStep direction={-1} {value} {onchange} {min} {size} />
	{/if}
	<input
		value={formatHM(value)}
		onchange={commit}
		onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
		aria-label="Duration"
		class="w-14 rounded-md bg-transparent px-1 py-0.5 text-center text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
	/>
	{#if buttons}
		<DurationStep direction={1} {value} {onchange} {min} {size} />
	{/if}
</div>
