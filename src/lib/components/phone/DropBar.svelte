<script lang="ts">
	import { STATUSES } from '$lib/constants';
	import { dragging } from './holdDrag';
</script>

<!-- Shown only while a card is held: the four statuses as drop targets right above the bottom bar,
	within reach of the thumb on every phone screen. -->
{#if $dragging}
	<div
		aria-hidden="true"
		class="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 gap-1 border-t border-border bg-card p-2"
	>
		{#each STATUSES as { value, label } (value)}
			<div
				data-drop-target={value}
				class="flex min-h-14 items-center justify-center rounded-md text-center text-xs leading-tight font-medium transition-colors {$dragging.over ===
				value
					? 'bg-primary text-primary-foreground'
					: 'bg-muted text-muted-foreground'}"
			>
				{label}
			</div>
		{/each}
	</div>
{/if}
