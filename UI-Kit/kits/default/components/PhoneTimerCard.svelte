<script lang="ts">
	/**
	 * Kit phone timer card: the app's TimerCard (phone Daily, top): the big round start/stop-day button, the
	 * running task with its record button and time, or a hint when nothing is timed. Reduced: static sample
	 * content. `state`: normal (tracking), idle (day running, nothing timed), stopped (day not running).
	 */
	import { Pause, Play, Square } from '@lucide/svelte';

	let {
		title = 'Write the weekly report',
		time = '1:24:10',
		state: visual = 'normal',
		radius = 12,
		width = 360
	}: { title?: string; time?: string; state?: string; radius?: number; width?: number } = $props();

	const running = $derived(visual !== 'stopped');
</script>

<section
	aria-label="Timer"
	class="flex flex-col gap-3 border border-border bg-card p-3 text-card-foreground"
	style="border-radius: {radius}px; width: {width}px; max-width: 100%"
>
	<div class="flex items-center gap-3">
		<button
			type="button"
			aria-label={running ? 'Stop day' : 'Start day'}
			class="inline-flex size-12 shrink-0 items-center justify-center rounded-full {running
				? 'bg-destructive text-swatch-on-nord11'
				: 'bg-primary text-primary-foreground'}"
		>
			{#if running}<Square class="size-6" />{:else}<Play class="size-6" />{/if}
		</button>
		<div class="min-w-0 flex-1">
			<h1 class="text-xl leading-tight font-semibold">{running ? '6:12' : 'Day not started'}</h1>
			<p class="text-sm text-muted-foreground">{running ? 'since 08:30' : 'Today'}</p>
		</div>
	</div>
	{#if visual === 'normal'}
		<div class="flex flex-col gap-2">
			<span class="py-2 text-base font-medium break-words">{title}</span>
			<div class="flex items-center gap-2">
				<button
					type="button"
					aria-label="Pause timer"
					class="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-input hover:bg-nord13"
					><Pause class="size-4" /></button
				>
				<span class="min-w-0 flex-1 text-base text-muted-foreground tabular-nums">{time}</span>
			</div>
		</div>
	{:else if visual === 'idle'}
		<p class="text-sm text-muted-foreground">The day is running, but nothing is being timed.</p>
	{:else}
		<p class="text-sm text-muted-foreground">The day is not running. Start it to track time.</p>
	{/if}
</section>
