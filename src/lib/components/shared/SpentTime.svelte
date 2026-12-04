<script lang="ts">
	import { runningTaskId, timer } from '$lib/stores/timer.svelte';
	import { spentSecs } from '$lib/totals';
	import { tooltipProps } from '$lib/tooltip';
	import { formatSecsHM, formatSpent } from '$lib/utils';
	import type { Task } from '$lib/types';

	/** "spent of scheduled" of a task, with a tooltip that names the two numbers ("0:15 tracked of 1:00
	 * planned"), since "0:15 of 1:00" alone does not say which is which. Only the task being timed reads the
	 * ticking timer, so the other cards do not re-render every second. */
	let { task }: { task: Task } = $props();

	const spent = $derived(spentSecs(task, runningTaskId.current === task.id ? timer.current : null));
	const planned = $derived(task.duration * 3600);
	const tip = $derived(`${formatSecsHM(spent)} tracked of ${formatSecsHM(planned)} planned`);
</script>

<!-- Lifted over the card's stretched link so the pointer reaches it and the tooltip shows; a click on the
     time itself therefore doesn't open the card. -->
<span class="relative z-10" {...tooltipProps(tip)}>{formatSpent(spent, planned)}</span>
