<script lang="ts">
	import { Circle, Pause } from '@lucide/svelte';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { timer, runningTaskId } from '$lib/stores/timer';
	import { pauseTimer, resumeTimer, startTimer } from '$lib/api';
	import { currentTimerAction, timerAction } from '$lib/tracking';
	import TrackingDot from './TrackingDot.svelte';
	import type { Task } from '$lib/types';

	let {
		task,
		labelled = false,
		tinted = false,
		variant = 'ghost',
		size = 'icon-sm',
		class: className
	}: {
		/** Omitted: the button acts on the current timer (pause it, or resume from a break) and hides when there is nothing to resume. */
		task?: Task;
		labelled?: boolean;
		/** Task cards: the record icon is solid red while its task is recording, and red on hover of the button or its card. */
		tinted?: boolean;
		variant?: ButtonProps['variant'];
		size?: ButtonProps['size'];
		class?: string;
	} = $props();

	const action = $derived(task ? timerAction(task, $timer) : currentTimerAction($timer));
	// Record (start/resume) hovers red; the pause button hovers yellow.
	const recordHover = 'hover:bg-nord11 hover:text-swatch-on-nord11';
	const pauseHover = 'hover:bg-nord13 hover:text-swatch-on';
	// The running task's card shows a pulsing green recording dot instead of this button; a card hover turns an idle record button red.
	const recording = $derived(action === 'pause' && $runningTaskId === task?.id);
	const tint = $derived(tinted ? 'group-hover:text-nord11 text-muted-foreground' : '');

	// What the one button shows for the current action; null when there is nothing to offer.
	const spec = $derived.by(() => {
		switch (action) {
			case 'resume':
			case 'start': {
				const resuming = action === 'resume';
				return {
					ariaLabel: resuming ? 'Resume timer' : 'Start timer',
					text: resuming ? 'Resume' : 'Start timer',
					hover: recordHover,
					icon: Circle,
					iconProps: { fill: 'currentColor' },
					onclick: resuming || !task ? resumeTimer : () => startTimer(task)
				};
			}
			case 'pause':
				return {
					ariaLabel: 'Pause timer',
					text: 'Pause',
					hover: pauseHover,
					icon: Pause,
					iconProps: {},
					onclick: pauseTimer
				};
			default:
				return null;
		}
	});
</script>

{#if tinted && recording}
	<!-- Task cards: the running task shows a pulsing green dot (the now-recording icon) instead of a pause button. -->
	<span
		role="img"
		aria-label="Recording"
		class="flex shrink-0 items-center justify-center {size === 'icon-lg'
			? 'size-11'
			: 'size-8'} {className ?? ''}"
	>
		<TrackingDot tone="green" decorative />
	</span>
{:else if spec}
	{@const Icon = spec.icon}
	<Button
		{variant}
		{size}
		aria-label={spec.ariaLabel}
		class={`${spec.hover} ${tint} ${className ?? ''}`}
		onclick={spec.onclick}
	>
		<Icon {...spec.iconProps} />
		{#if labelled}{spec.text}{/if}
	</Button>
{/if}
