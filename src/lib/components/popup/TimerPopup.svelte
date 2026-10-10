<script lang="ts">
	import { onMount } from 'svelte';
	import { listen } from '@tauri-apps/api/event';
	import { crossfade } from 'svelte/transition';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import { createTask, showPopup, startTimer, updateTask } from '$lib/api';
	import { todayKey } from '$lib/dates';
	import { tasks } from '$lib/stores/tasks';
	import { runningTaskId, timer } from '$lib/stores/timer';
	import { openTaskInMain } from '$lib/windows';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerPauseButton from '$lib/components/shared/TimerPauseButton.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import { newTaskTiming, popupIdleHides, popupShouldShow, timerView } from '$lib/tracking';
	import XIcon from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';

	const IDLE_MS = 3000;
	const [send, receive] = crossfade({ duration: 300 });

	// The timer store changes every second; effects must depend on this instead so a tick doesn't re-run them.
	const taskId = $derived($runningTaskId ?? undefined);
	const task = $derived($tasks.find((t) => t.id === taskId));
	const view = $derived(timerView($timer));
	const onBreak = $derived(view.onBreak);
	const tracking = $derived(view.tracking);

	let text = $state('');
	// The submitted title, shown over the input until the new timer arrives.
	let pending = $state('');
	let activity = $state(0);

	// Being shown again from outside (header button, --show-popup) changes nothing the auto-hide
	// effect depends on, so count it as activity to restart its countdown. The popup is shown
	// without focus (only a click gives it focus), so there is no focus event to use.
	onMount(() => {
		const unlisten = listen('popup-shown', () => activity++);
		return () => {
			unlisten.then((f) => f());
		};
	});
	let shownFor: string | undefined;

	const dimmed = $derived(text !== '' || pending !== '');

	// The new timer arrives as an event after the create/start round trip; swapping the overlay
	// for the title in the same update is what lets the crossfade pair them.
	$effect(() => {
		taskId;
		pending = '';
	});

	$effect(() => {
		activity;
		if (popupShouldShow(tracking, taskId, shownFor)) {
			shownFor = taskId;
			showPopup();
		}
		if (!popupIdleHides(tracking, text)) return;
		const handle = setTimeout(() => getCurrentWindow().hide(), IDLE_MS);
		return () => clearTimeout(handle);
	});

	async function submit() {
		const title = text.trim();
		if (!title) return;
		const { overrunSecs, duration } = newTaskTiming($timer);
		pending = title;
		text = '';
		try {
			await startTimer(
				await createTask({ title, date: todayKey(), duration, status: 'in-progress', tagIds: [] }),
				overrunSecs
			);
		} catch {
			pending = '';
		}
	}

	// The timer follows the task's duration, so changing the task is enough.
	function changeDuration(delta: number) {
		if (task) updateTask({ ...task, duration: task.duration + delta });
	}

	// Stop propagation so the root's handlers don't bump `activity` and re-show the window.
	function dismiss(e: Event) {
		e.stopPropagation();
		getCurrentWindow().hide();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') submit();
		else if (e.key === 'Escape') text = '';
	}
</script>

<div
	role="presentation"
	data-tauri-drag-region
	class="relative flex h-full w-full flex-col justify-center gap-2 px-4"
	onpointermove={() => activity++}
	onpointerdown={() => activity++}
	onkeydown={() => activity++}
	onfocusin={() => activity++}
>
	<Button
		variant="ghost"
		size="icon"
		class="absolute top-1 right-1 size-6"
		aria-label="Dismiss"
		onpointerdown={(e) => e.stopPropagation()}
		onpointermove={(e) => e.stopPropagation()}
		onfocusin={(e) => e.stopPropagation()}
		onclick={dismiss}
	>
		<XIcon class="size-4" />
	</Button>
	<div
		data-tauri-drag-region
		class="flex flex-col gap-2 transition-opacity duration-150 {dimmed ? 'opacity-0' : ''}"
	>
		<div data-tauri-drag-region class="flex h-6 items-center gap-2 pr-6">
			<TrackingDot {tracking} />
			{#if $timer}
				{#key taskId}
					<button
						type="button"
						aria-label="Open task"
						disabled={!task}
						class="min-w-0 truncate text-left text-sm font-medium"
						in:receive={{ key: 'title' }}
						onclick={() => task && openTaskInMain(task.id)}
					>
						{task?.title ?? 'Deleted task'}
					</button>
				{/key}
			{:else}
				<span data-tauri-drag-region class="truncate text-sm text-muted-foreground"
					>Not tracking</span
				>
			{/if}
		</div>
		<div data-tauri-drag-region class="flex h-6 items-center gap-1 {$timer ? '' : 'invisible'}">
			<TimerPauseButton class="size-6 shrink-0" iconClass="size-4" />
			<div class="min-w-0 flex-1">
				<TimerBar size="sm" {view} />
			</div>
			<TimerTime
				data-tauri-drag-region
				class="text-xs whitespace-nowrap text-muted-foreground tabular-nums"
			/>
			{#if !onBreak}
				<Button
					variant="ghost"
					size="sm"
					class="h-6 px-1.5 text-xs"
					aria-label="Subtract 15 minutes"
					disabled={!task || task.duration <= 0.25}
					onclick={() => changeDuration(-0.25)}
				>
					−15
				</Button>
				<Button
					variant="ghost"
					size="sm"
					class="h-6 px-1.5 text-xs"
					aria-label="Add 15 minutes"
					onclick={() => changeDuration(0.25)}
				>
					+15
				</Button>
			{/if}
		</div>
	</div>
	<div class="relative">
		<input
			bind:value={text}
			{onkeydown}
			placeholder="Start new task"
			aria-label="Start new task"
			class="h-8 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
		/>
		{#if pending}
			<span
				class="pointer-events-none absolute inset-y-0 left-0 flex items-center px-2 text-sm font-medium"
				out:send={{ key: 'title' }}
			>
				{pending}
			</span>
		{/if}
	</div>
</div>
