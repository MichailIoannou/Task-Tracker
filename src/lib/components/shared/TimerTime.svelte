<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { timer } from '$lib/stores/timer.svelte';
	import { timerView } from '$lib/tracking';
	import { formatMinSec } from '$lib/utils';

	/** "elapsed / planned" for the running task, just "elapsed" during a break. The look is the caller's. */
	let { ...rest }: HTMLAttributes<HTMLSpanElement> = $props();

	const onBreak = $derived(timerView(timer.current).onBreak);
</script>

<span {...rest}>
	{formatMinSec(timer.current?.elapsedSecs ?? 0)}{onBreak
		? ''
		: ` / ${formatMinSec(timer.current?.plannedSecs ?? 0)}`}
</span>
