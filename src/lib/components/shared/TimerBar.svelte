<script lang="ts">
	import SquigglyProgress from '$lib/components/shared/SquigglyProgress.svelte';
	import type { TimerView } from '$lib/tracking';

	/** The current timer's progress bar, coloured by `timerView`: the popup and the main window share it. */
	let { view, size = 'md' }: { view: TimerView; size?: 'sm' | 'md' } = $props();
</script>

<SquigglyProgress
	{size}
	value={view.value}
	animated={view.tracking || view.onBreak}
	slow={view.onBreak}
	class={view.tracking ? 'text-nord14' : 'text-nord11'}
/>
