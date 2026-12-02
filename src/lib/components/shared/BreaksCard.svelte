<script lang="ts">
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import { tags } from '$lib/stores/tasks';
	import { taskHref } from '$lib/taskPanel';
	import { tagsOf } from '$lib/totals';
	import { formatSecsHM } from '$lib/utils';
	import type { Task } from '$lib/types';

	/** A day's breaks as one card: their total time and count; it opens the first (see `splitBreaks`). */
	let { taken, secs }: { taken: Task[]; secs: number } = $props();
</script>

<div
	data-testid="day-breaks"
	class="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card p-2 text-card-foreground transition-colors hover:bg-muted"
>
	<a
		href={taskHref(taken[0].id)}
		class="block min-w-0 truncate text-sm font-medium focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		Breaks
	</a>
	<div class="flex flex-wrap items-center gap-1 text-xs">
		<span class="text-muted-foreground tabular-nums">{formatSecsHM(secs)} · {taken.length}</span>
		{#each tagsOf(taken[0], $tags) as tag (tag.id)}
			<TagBadge {tag} />
		{/each}
	</div>
</div>
