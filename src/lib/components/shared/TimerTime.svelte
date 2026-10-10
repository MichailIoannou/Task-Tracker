<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { timer } from '$lib/stores/timer';
	import { timerView } from '$lib/tracking';
	import { formatMS } from '$lib/utils';

	/** "elapsed / planned" for the running task, just "elapsed" during a break. The look is the caller's. */
	let { ...rest }: HTMLAttributes<HTMLSpanElement> = $props();

	const onBreak = $derived(timerView($timer).onBreak);
</script>

<span {...rest}>
	{formatMS($timer?.elapsedSecs ?? 0)}{onBreak ? '' : ` / ${formatMS($timer?.plannedSecs ?? 0)}`}
</span>
