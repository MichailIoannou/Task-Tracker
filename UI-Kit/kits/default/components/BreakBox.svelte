<script lang="ts">
	/**
	 * Kit break box: the app's BreakBox (bottom left of the timeline): total break time and count, a coffee
	 * (start break) or play (resume task) icon. Dragged onto the timeline in the app it adds a break.
	 * Reduced: not positioned over a timeline, no timer behind it; `action` picks the icon.
	 */
	import { Coffee, Play } from '@lucide/svelte';

	let {
		total = '0:25',
		count = 2,
		action = 'break',
		canStart = true,
		state = 'normal',
		radius = 10,
		shadow = true
	}: {
		total?: string;
		count?: number;
		action?: 'break' | 'resume';
		canStart?: boolean;
		state?: string;
		radius?: number;
		shadow?: boolean;
	} = $props();

	const disabled = $derived(state === 'disabled');
</script>

<svelte:element
	this={canStart ? 'button' : 'div'}
	type={canStart ? 'button' : undefined}
	{disabled}
	data-drag-source={state === 'dragged' ? '' : undefined}
	class="flex items-center gap-3 border border-border px-3 py-2 text-left text-sm {shadow
		? 'shadow-md'
		: ''} {canStart
		? 'cursor-pointer disabled:cursor-default disabled:opacity-50'
		: ''} {canStart && (state === 'hovered' || state === 'active')
		? 'bg-muted'
		: canStart && !disabled
			? 'bg-card hover:bg-muted'
			: 'bg-card'}"
	style="border-radius: {radius}px"
	aria-label={canStart ? (action === 'resume' ? 'Resume task' : 'Start break') : undefined}
>
	<div class="flex flex-col leading-tight">
		<span class="font-medium">Breaks</span>
		<span class="text-xs text-muted-foreground">{total} · {count}</span>
	</div>
	{#if canStart}
		{#if action === 'resume'}<Play class="size-4" />{:else}<Coffee class="size-4" />{/if}
	{/if}
</svelte:element>
