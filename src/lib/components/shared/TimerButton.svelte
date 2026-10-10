<script lang="ts">
	import { Pause, Play } from '@lucide/svelte';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { timer } from '$lib/stores/timer';
	import { pauseTimer, resumeTimer, startTimer } from '$lib/api';
	import { timerAction } from '$lib/tracking';
	import type { Task } from '$lib/types';

	let {
		task,
		labelled = false,
		variant = 'ghost',
		size = 'icon-sm',
		class: className
	}: {
		task: Task;
		labelled?: boolean;
		variant?: ButtonProps['variant'];
		size?: ButtonProps['size'];
		class?: string;
	} = $props();

	const action = $derived(timerAction(task, $timer));
</script>

{#if action === 'resume'}
	<Button {variant} {size} aria-label="Resume timer" class={className} onclick={resumeTimer}>
		<Play />
		{#if labelled}Resume{/if}
	</Button>
{:else if action === 'pause'}
	<Button {variant} {size} aria-label="Pause timer" class={className} onclick={pauseTimer}>
		<Pause />
		{#if labelled}Pause{/if}
	</Button>
{:else if action === 'start'}
	<Button
		{variant}
		{size}
		aria-label="Start timer"
		class={className}
		onclick={() => startTimer(task)}
	>
		<Play />
		{#if labelled}Start timer{/if}
	</Button>
{/if}
