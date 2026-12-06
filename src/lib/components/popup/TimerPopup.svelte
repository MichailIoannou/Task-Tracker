<script lang="ts">
	import { onMount } from 'svelte';
	import { listen } from '@tauri-apps/api/event';
	import { crossfade } from 'svelte/transition';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import { autoShowPopup, dismissPopup, pauseTimer, resumeTimer, updateTask } from '$lib/api';
	import { popupKeyAction } from '$lib/popupKeys';
	import { searchTags, tagKeyAction } from '$lib/tagPicker';
	import { submitNewTask } from '$lib/newTask';
	import { hiddenTitles, tags, tasks } from '$lib/stores/tasks';
	import type { Tag } from '$lib/types';
	import { createTaskSuggest } from '$lib/taskSuggest.svelte';
	import { runningTaskId, timer } from '$lib/stores/timer.svelte';
	import { openTaskInMain } from '$lib/windows';
	import { hints } from '$lib/hints/hints.svelte';
	import DurationStep from '$lib/components/shared/DurationStep.svelte';
	import TimerBar from '$lib/components/shared/TimerBar.svelte';
	import TimerTime from '$lib/components/shared/TimerTime.svelte';
	import TrackingDot from '$lib/components/shared/TrackingDot.svelte';
	import {
		canAdjustDuration,
		canResume,
		currentTimerAction,
		DURATION_STEP,
		stepDuration,
		setRunningDuration,
		popupIdleHides,
		popupShouldShow,
		recentTags,
		timerView
	} from '$lib/tracking';
	import XIcon from '@lucide/svelte/icons/x';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import { tooltipProps } from '$lib/tooltip';
	import { tagColorClass } from '$lib/tagColors';
	import { Button } from '$lib/components/ui/button';

	const IDLE_MS = 3000;
	const [send, receive] = crossfade({ duration: 300 });

	// The timer store changes every second; effects must depend on this instead so a tick doesn't re-run them.
	const taskId = $derived(runningTaskId.current ?? undefined);
	const task = $derived($tasks.find((t) => t.id === taskId));
	const view = $derived(timerView(timer.current));
	// A boolean, so it changes only when tracking starts or stops. `view` is a new object every
	// tick, and effects that read `view.tracking` would re-run each second and restart the idle hide.
	const tracking = $derived(view.tracking);

	let text = $state('');
	// The submitted title, shown over the input until the new timer arrives.
	let pending = $state('');
	let activity = $state(0);
	// Create first, then tag: right after a task is created here its tags are offered (recent tags,
	// toggled onto that new task); the input is never shown with them. The step ends on its own
	// (auto-hide saves the task). The options are fixed when tagging starts so they don't shuffle.
	let taggingId = $state('');
	let options = $state<Tag[]>([]);
	const tagging = $derived(!view.onBreak && taggingId !== '' && taggingId === taskId);
	const taggedIds = $derived(task?.tagIds ?? []);
	function toggleTag(id: string) {
		if (!task) return;
		const tagIds = task.tagIds.includes(id)
			? task.tagIds.filter((t) => t !== id)
			: [...task.tagIds, id];
		updateTask({ ...task, tagIds });
	}
	function resetInput() {
		taggingId = '';
		text = '';
		tagQuery = '';
	}

	// The tag search shares the picker's key rules (`tagKeyAction`): Enter toggles the highlighted
	// match and stays in the field so several tags can follow; Enter on an empty field leaves it.
	let tagQuery = $state('');
	let tagInput = $state<HTMLInputElement>();
	let rawActive = $state(0);
	const matches = $derived(searchTags($tags, tagQuery));
	const active = $derived(Math.min(rawActive, Math.max(matches.length - 1, 0)));
	// While searching, the matches take the place of the recent tags.
	const shownTags = $derived(tagQuery.trim() === '' ? options : matches);
	function onTagKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			tagQuery = '';
			tagInput?.blur();
			return;
		}
		const action = tagKeyAction({
			key: e.key,
			query: tagQuery,
			matchCount: matches.length,
			active,
			canCreate: false,
			selectedCount: 0
		});
		if (action.type === 'move') {
			e.preventDefault();
			rawActive = action.index;
		} else if (action.type === 'enter') {
			e.preventDefault();
			if (action.then === 'select-active') toggleTag(matches[active].id);
			tagQuery = '';
		} else if (e.key === 'Enter') {
			tagInput?.blur();
		}
	}
	// The step accepts typing straight away.
	$effect(() => {
		if (tagging) tagInput?.focus();
	});

	// Being shown again from outside (header button, --show-popup) changes nothing the auto-hide
	// effect depends on, so count it as activity to restart its countdown. The popup is shown
	// without focus (only a click gives it focus), so there is no focus event to use.
	onMount(() => {
		const unlisten = listen('popup-shown', () => {
			activity++;
			resetInput();
		});
		return () => {
			unlisten.then((f) => f());
		};
	});
	let shownFor: string | undefined;

	const dimmed = $derived(text !== '' || pending !== '');
	// Past tasks with a similar name, offered in the row where the running task is hidden while typing.
	const suggest = createTaskSuggest({
		tasks: () => $tasks,
		tags: () => $tags,
		text: () => text,
		hidden: () => !!pending,
		hiddenTitles: () => $hiddenTitles,
		limit: Infinity
	});
	// Only the first two fit the row; a "+N" chip counts the rest.
	const SHOWN_SUGGESTIONS = 2;
	const suggestions = $derived(suggest.suggestions.slice(0, SHOWN_SUGGESTIONS));
	const moreSuggestions = $derived(suggest.suggestions.length - suggestions.length);

	// The new timer arrives as an event after the create/start round trip; swapping the overlay
	// for the title in the same update is what lets the crossfade pair them.
	// `void` reads only register the dependency; the values are not used.
	$effect(() => {
		void taskId;
		pending = '';
	});

	// Automatic shows come from two places: this effect (a new running task or break, see
	// `popupShouldShow`) and the route page's `timer-elapsed` listener (`routes/popup/+page.svelte`,
	// at the planned time). Both call `autoShowPopup`, which the backend's `popup::show` refuses
	// while the manual override is set. Re-running on `activity` restarts the idle countdown.
	$effect(() => {
		void activity;
		if (popupShouldShow(tracking, taskId, shownFor)) {
			shownFor = taskId;
			autoShowPopup();
		}
		// Not while its hints show: they would vanish mid-read.
		if (!popupIdleHides(tracking, text + tagQuery) || hints.active) return;
		const handle = setTimeout(() => getCurrentWindow().hide(), IDLE_MS);
		return () => clearTimeout(handle);
	});

	// Starts `title` with the tags of the past task of that name (when there is one).
	async function submit(title = text) {
		const offered = recentTags($tasks, $tags, 3);
		const tagIds = suggest.tagIdsFor(title);
		try {
			const created = await submitNewTask(
				title,
				(name) => {
					pending = name;
					text = '';
				},
				tagIds
			);
			if (created && offered.length > 0) {
				options = offered;
				taggingId = created.id;
			}
		} catch {
			pending = '';
		}
	}

	// Stop propagation so the root's handlers don't bump `activity` and re-show the window.
	function stopActivity(e: Event) {
		e.stopPropagation();
	}

	function dismiss(e: Event) {
		stopActivity(e);
		dismissPopup();
	}

	let input = $state<HTMLInputElement>();

	// Enter / Esc leave typing mode (the input loses focus), which turns the shortcuts back on.
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			submit();
			input?.blur();
		} else if (e.key === 'Escape') {
			text = '';
			input?.blur();
		}
	}

	// Shortcuts work only outside typing mode (no text field focused).
	function shortcut(e: KeyboardEvent) {
		const el = e.target;
		if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
		const action = popupKeyAction(e);
		if (!action) return;
		if (action === 'type' && tagging && tagInput) {
			e.preventDefault();
			tagQuery = e.key;
			rawActive = 0;
			tagInput.focus();
			return;
		}
		if (action === 'type') {
			if (!input) return;
			e.preventDefault();
			text = e.key;
			input.focus();
			return;
		}
		e.preventDefault();
		if (action === 'toggle-pause') {
			const timerAction = currentTimerAction(timer.current);
			if (timerAction === 'resume') resumeTimer();
			else if (timerAction === 'pause') pauseTimer();
		} else if (canAdjustDuration(view) && task) {
			setRunningDuration(
				task,
				stepDuration(task.duration, action === 'longer' ? 1 : -1, DURATION_STEP)
			);
		}
	}
</script>

<svelte:window onkeydown={shortcut} />

<div
	role="presentation"
	data-tauri-drag-region
	class="relative flex h-full w-full flex-col justify-center gap-2 px-3"
	onpointermove={() => activity++}
	onpointerdown={() => activity++}
	onkeydown={() => activity++}
	onfocusin={() => activity++}
>
	<div
		data-tauri-drag-region
		class="flex h-6 items-center gap-2 transition-opacity duration-150 {dimmed ? 'opacity-0' : ''}"
	>
		<!-- The recording dot pauses the running task (also over time); a break's dot resumes the paused task (plain with none). The negative
		     margin leaves the 28 px button the dot's own room in the row, so the title stays where it is. -->
		<TrackingDot
			tracking={view.tracking}
			tone={timer.current ? undefined : 'muted'}
			pausable={!!timer.current && !view.onBreak}
			resumable={canResume(timer.current)}
			hint="popup-dot"
			class={timer.current && (!view.onBreak || canResume(timer.current)) ? '-m-[9px]' : ''}
		/>
		{#if timer.current}
			{#key taskId}
				<button
					type="button"
					aria-label="Open task"
					disabled={!task}
					class="max-w-32 min-w-0 truncate text-left text-sm font-medium"
					in:receive={{ key: 'title' }}
					onclick={() => task && openTaskInMain(task.id)}
				>
					{task?.title ?? 'Deleted task'}
				</button>
			{/key}
			<div data-tauri-drag-region class="min-w-8 flex-1"><TimerBar size="sm" {view} /></div>
			<TimerTime
				data-tauri-drag-region
				class="text-xs whitespace-nowrap text-muted-foreground tabular-nums"
			/>
			{#if !view.onBreak}
				<!-- A labelled Pause button, so pausing does not depend on knowing the dot is one. -->
				<Button
					variant="outline"
					size="icon-xs"
					class="shrink-0"
					aria-label="Pause"
					{...tooltipProps('Pause (starts a break)')}
					onclick={pauseTimer}
				>
					<PauseIcon class="size-3.5" />
				</Button>
			{/if}
		{:else}
			<span data-tauri-drag-region class="min-w-0 flex-1 truncate text-sm text-muted-foreground"
				>Not tracking</span
			>
		{/if}
		<!-- Twice the gap before the close button. -->
		<Button
			variant="ghost"
			size="icon"
			class="ml-2 size-6 shrink-0"
			aria-label="Dismiss"
			data-hint="popup-hide"
			onpointerdown={stopActivity}
			onpointermove={stopActivity}
			onfocusin={stopActivity}
			onclick={dismiss}
		>
			<XIcon class="size-4" />
		</Button>
	</div>
	{#if suggestions.length > 0}
		<div class="absolute inset-x-3 top-[13px] flex h-6 min-w-0 items-center gap-1">
			{#each suggestions as s (s.id)}
				<button
					type="button"
					class="h-6 min-w-0 truncate rounded-full border border-input bg-muted px-2 text-xs text-foreground hover:bg-accent"
					onclick={() => submit(s.title)}
				>
					{s.title}
				</button>
			{/each}
			{#if moreSuggestions > 0}
				<span
					class="flex h-6 shrink-0 items-center rounded-full px-1.5 text-xs text-muted-foreground"
					title="{moreSuggestions} more matching task{moreSuggestions === 1 ? '' : 's'}"
				>
					+{moreSuggestions}
				</span>
			{/if}
		</div>
	{/if}
	{#if tagging}
		<div class="flex min-w-0 flex-wrap items-center gap-1">
			{#each shownTags as tag, i (tag.id)}
				<button
					type="button"
					data-active={tagQuery.trim() !== '' && i === active ? '' : undefined}
					aria-pressed={taggedIds.includes(tag.id)}
					class="h-6 rounded-full border px-2 text-xs whitespace-nowrap {taggedIds.includes(tag.id)
						? `border-transparent ${tagColorClass(tag.color)}`
						: 'border-input bg-muted text-muted-foreground hover:text-foreground'} data-active:ring-2 data-active:ring-ring"
					onclick={() => toggleTag(tag.id)}
				>
					{tag.name}
				</button>
			{/each}
			<input
				bind:this={tagInput}
				bind:value={tagQuery}
				onkeydown={onTagKeydown}
				oninput={() => (rawActive = 0)}
				placeholder="Search tags"
				aria-label="Search tags"
				autocomplete="off"
				class="h-6 min-w-16 flex-1 rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none placeholder:text-hint focus-visible:ring-2 focus-visible:ring-ring dark:bg-background"
			/>
		</div>
	{:else}
		<div class="flex min-w-0 items-center gap-1">
			{#if canAdjustDuration(view) && task}
				{#each [-1, 1] as const as direction}
					<DurationStep
						{direction}
						value={task.duration}
						min={DURATION_STEP}
						onchange={(duration) => setRunningDuration(task, duration)}
						size="sm"
						class="h-8 shrink-0 px-2 text-xs"
						suffix="m"
						minus="-"
					/>
				{/each}
			{/if}
			<div class="relative min-w-0 flex-1">
				<input
					bind:this={input}
					bind:value={text}
					{onkeydown}
					placeholder="Start new task"
					aria-label="Start new task"
					class="h-8 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground outline-none placeholder:text-hint focus-visible:ring-2 focus-visible:ring-ring dark:bg-background"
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
	{/if}
</div>
