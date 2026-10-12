<script lang="ts">
	import { ChevronLeft, ChevronRight, ChevronUp } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		unit,
		title,
		currentDisabled,
		onprev,
		onnext,
		oncurrent,
		page = $bindable(0),
		backLabel
	}: {
		/** What the arrows step over; names their aria-labels ("Previous week"). */
		unit: 'week' | 'month';
		title: string;
		/** Go To Current is disabled while the shown period is the current one. */
		currentDisabled: boolean;
		onprev: () => void;
		onnext: () => void;
		oncurrent: () => void;
		/** The PagedTab page; while it is 1 a "back to page 1" button shows in the centre column. */
		page?: number;
		/** Label of that back button ("Show days"). */
		backLabel?: string;
	} = $props();
</script>

<div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
	<div class="flex flex-wrap items-center gap-2">
		<Button variant="outline" size="icon" aria-label="Previous {unit}" onclick={onprev}>
			<ChevronLeft />
		</Button>
		<Button variant="outline" size="icon" aria-label="Next {unit}" onclick={onnext}>
			<ChevronRight />
		</Button>
		<Button variant="outline" disabled={currentDisabled} onclick={oncurrent}>Go To Current</Button>
		<h1 class="ml-2 text-2xl font-semibold">{title}</h1>
	</div>
	<div class="col-start-2">
		{#if page === 1 && backLabel}
			<Button variant="ghost" size="sm" aria-label={backLabel} onclick={() => (page = 0)}>
				<ChevronUp />
				{backLabel}
			</Button>
		{/if}
	</div>
</div>
