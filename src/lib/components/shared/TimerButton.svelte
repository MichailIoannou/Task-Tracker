<script lang="ts">
	import { Circle, Pause } from '@lucide/svelte';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { timer, runningTaskId } from '$lib/stores/timer.svelte';
	import { pauseTimer, resumeTimer, startTimer } from '$lib/api';
	import { isPhone } from '$lib/platform';
	import { currentTimerAction, timerAction } from '$lib/tracking';
	import TrackingDot from './TrackingDot.svelte';
	import { tooltipProps } from '$lib/tooltip';
	import type { Task } from '$lib/types';

	let {
		task,
		labelled = false,
		tinted = false,
		variant = 'ghost',
		size = 'icon-sm',
		hint,
		class: className
	}: {
		/** Omitted: the button acts on the current timer (pause it, or resume from a break) and hides when there is nothing to resume. */
		task?: Task;
		labelled?: boolean;
		/** Task cards: the running task shows the pulsing recording dot (pressing it pauses); the others a record dot of the same size, red on hover of the button or its card. */
		tinted?: boolean;
		variant?: ButtonProps['variant'];
		size?: ButtonProps['size'];
		/** Marks the button as an onboarding hint's target (`data-hint`). */
		hint?: string;
		class?: string;
	} = $props();

	const action = $derived(
		task ? timerAction(task, timer.current) : currentTimerAction(timer.current)
	);
	// Record (start/resume) hovers red; the pause button hovers yellow.
	// The `dark:` copies replace the dark-theme hover background of the ghost / outline variants, which
	// would otherwise win and leave the dark icon on a dark button.
	const recordHover = 'hover:bg-nord11 dark:hover:bg-nord11 hover:text-swatch-on-nord11';
	const pauseHover = 'hover:bg-nord13 dark:hover:bg-nord13 hover:text-swatch-on';
	// The running task's card shows a pulsing green recording dot instead of this button; a card hover turns an idle record button red.
	const recording = $derived(action === 'pause' && runningTaskId.current === task?.id);
	// Desktop cards: the idle record dot is a quiet grey (a page-coloured one was nearly invisible) and turns red
	// when its card is hovered. The phone has no hover, so its icon stays fully visible.
	const tint = $derived(
		tinted
			? `group-hover:text-nord11 ${isPhone ? 'text-muted-foreground' : 'text-muted-foreground/40'}`
			: ''
	);
	// Desktop cards draw the record icon as a dot of the recording dot's size, so every card looks alike.
	const dot = $derived(tinted && !isPhone);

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
	<!-- Task cards: the running task shows the shared pause dot (as the header and popup do), in the box of the
	     record button of the other cards, so every title starts at the same place. -->
	<TrackingDot
		tone="green"
		pausable
		{hint}
		class="{size === 'icon-lg' ? 'size-11!' : ''} {className ?? ''}"
	/>
{:else if spec}
	{@const Icon = spec.icon}
	<Button
		{variant}
		{size}
		aria-label={spec.ariaLabel}
		{...labelled ? {} : tooltipProps(spec.ariaLabel)}
		data-hint={hint}
		class={`${spec.hover} ${tint} ${className ?? ''}`}
		onclick={spec.onclick}
	>
		{#if dot}
			<span aria-hidden="true" class="size-2.5 rounded-full bg-current"></span>
		{:else}
			<Icon {...spec.iconProps} />
		{/if}
		{#if labelled}{spec.text}{/if}
	</Button>
{:else if tinted && !isPhone}
	<!-- A Done card has nothing to start: keep the button's room so its title lines up with the other cards'. -->
	<span aria-hidden="true" class="size-7 shrink-0 {className ?? ''}"></span>
{/if}
