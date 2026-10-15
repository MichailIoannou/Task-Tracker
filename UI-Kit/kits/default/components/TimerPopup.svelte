<script lang="ts">
	/**
	 * Kit timer popup: the layout of the app's small always-on-top timer window (TimerPopup): record / pause
	 * dot, task title, timer bar, time, close button. Reduced: a static bar (the timer bar is
	 * special.SquigglyProgress), no window, no tag row. `state`: normal, break, stopped.
	 */
	import { X } from '@lucide/svelte';

	let {
		title = 'Write the weekly report',
		time = '1:24 / 2:00',
		percent = 70,
		state: visual = 'normal',
		width = 360,
		height = 64,
		radius = 10
	}: {
		title?: string;
		time?: string;
		percent?: number;
		state?: string;
		width?: number;
		height?: number;
		radius?: number;
	} = $props();

	const color = $derived(visual === 'normal' ? 'bg-nord14' : 'bg-nord11');
</script>

<div
	class="relative flex flex-col justify-center gap-2 border border-border bg-background px-3 text-foreground shadow-lg"
	style="width: {width}px; height: {height}px; border-radius: {radius}px"
>
	<div class="flex h-6 items-center gap-2">
		<span class="size-2.5 shrink-0 rounded-full {color}"></span>
		<span class="max-w-32 min-w-0 truncate text-left text-sm font-medium">
			{visual === 'break' ? 'Break' : title}
		</span>
		<div class="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-muted">
			<div
				class="h-full rounded-full {visual === 'normal' ? 'bg-nord14' : 'bg-nord11'}"
				style="width: {visual === 'stopped' ? 0 : percent}%"
			></div>
		</div>
		<span class="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{time}</span>
		<button
			type="button"
			aria-label="Close"
			class="ml-2 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
			><X class="size-4" /></button
		>
	</div>
</div>
