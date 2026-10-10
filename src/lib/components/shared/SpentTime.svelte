<script lang="ts">
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { spentSecs } from '$lib/totals';
	import { formatSpent } from '$lib/utils';
	import type { Task } from '$lib/types';

	/** "spent / scheduled" of a task. Only the task being timed reads the ticking timer, so the other cards do not re-render every second. */
	let { task }: { task: Task } = $props();

	const scheduledSecs = $derived(task.duration * 3600);
	const text = $derived(
		formatSpent(spentSecs(task, $runningTaskId === task.id ? $timer : null), scheduledSecs)
	);
</script>

{text}
