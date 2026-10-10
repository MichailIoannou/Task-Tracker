<script lang="ts">
	import { Pause, Play } from '@lucide/svelte';
	import { pauseTimer, resumeTimer } from '$lib/api';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { timer } from '$lib/stores/timer';
	import { canResume, timerView } from '$lib/tracking';

	/** Pauses the running task as a break; during a break it goes back to the task. The look is the caller's. */
	let {
		variant = 'ghost',
		size = 'icon',
		class: className,
		iconClass
	}: {
		variant?: ButtonProps['variant'];
		size?: ButtonProps['size'];
		class?: string;
		iconClass?: string;
	} = $props();

	const onBreak = $derived(timerView($timer).onBreak);
	// A break with no task to return to has nothing to resume.
	const hidden = $derived(onBreak && !canResume($timer));
</script>

{#if !hidden}
	<Button
		{variant}
		{size}
		class={className}
		aria-label={onBreak ? 'Resume task' : 'Pause'}
		onclick={onBreak ? resumeTimer : pauseTimer}
	>
		{#if onBreak}<Play class={iconClass} />{:else}<Pause class={iconClass} />{/if}
	</Button>
{/if}
