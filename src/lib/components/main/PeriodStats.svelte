<script lang="ts">
	import WeekStats from '$lib/components/main/WeekStats.svelte';
	import WeekDoneTasks from '$lib/components/main/WeekDoneTasks.svelte';
	import type { Task } from '$lib/types';

	let { tasks, intro }: { tasks: Task[]; intro: string } = $props();
</script>

<!-- The statistics page of the Weekly and Calendar tabs: the period's summary beside its done tasks. -->
<div class="grid h-full grid-cols-1 grid-rows-[minmax(0,1fr)] gap-4 overflow-y-auto lg:grid-cols-2">
	<div class="min-h-0"><WeekStats {tasks} {intro} /></div>
	<WeekDoneTasks {tasks} />
</div>
