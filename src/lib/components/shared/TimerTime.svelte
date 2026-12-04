<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { timer } from '$lib/stores/timer.svelte';
	import { timerView } from '$lib/tracking';
	import { formatMinSec, formatSecsHM } from '$lib/utils';

	/** "elapsed of planned" for the running task, just "elapsed" during a break. The look is the caller's. */
	let { planned = true, ...rest }: HTMLAttributes<HTMLSpanElement> & { planned?: boolean } =
		$props();

	const onBreak = $derived(timerView(timer.current).onBreak);
</script>

<span {...rest}>
	{formatMinSec(timer.current?.elapsedSecs ?? 0)}{onBreak || !planned
		? ''
		: ` of ${formatSecsHM(timer.current?.plannedSecs ?? 0)}`}
</span>
