<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { ChevronRight } from '@lucide/svelte';
	import DataCard from '$lib/components/main/DataCard.svelte';
	import TagManager from '$lib/components/main/TagManager.svelte';
	import * as Select from '$lib/components/ui/select';
	import {
		getMinSegmentSecs,
		getPopupMonitors,
		setMinSegmentSecs,
		setPopupMonitor
	} from '$lib/api';
	import type { PopupMonitor } from '$lib/types';
	import { onMount } from 'svelte';
	import { isPhone } from '$lib/platform';
	import NumberField from '$lib/components/shared/NumberField.svelte';
	import { clamp } from '$lib/utils';
	import {
		CONTRAST_DEFAULT,
		contrast,
		developerMode,
		scheme,
		snapContrast,
		snapVibrancy,
		chooseNativeDecorations,
		chooseSkipRecentAnimations,
		chooseWheelEffect,
		chooseDragAsText,
		dragAsText,
		wheelEffect,
		skipRecentAnimations,
		loadNativeDecorations,
		nativeDecorations,
		windowDecorated,
		theme,
		VIBRANCY_DEFAULT,
		vibrancy
	} from '$lib/stores/settings';

	let monitors = $state<PopupMonitor[]>([]);
	// Monitors can share a name, so the select works on list positions.
	const chosenIndex = $derived(
		Math.max(
			0,
			monitors.findIndex((m) => m.chosen)
		)
	);

	const monitorLabel = (m: PopupMonitor) =>
		`${m.name} (${m.width}×${m.height})${m.primary ? ' – primary' : ''}`;

	async function loadMonitors() {
		try {
			monitors = await getPopupMonitors();
		} catch (e) {
			console.error('Could not list the monitors:', e);
			monitors = [];
		}
	}

	async function chooseMonitor(value: string) {
		const m = monitors[Number(value)];
		if (!m) return;
		try {
			await setPopupMonitor(m.primary ? null : m.name);
		} finally {
			await loadMonitors();
		}
	}

	// The native range thumb is this many px wide; its centre runs from half a thumb in from each end.
	const THUMB_PX = 16;

	let minSegment = $state(60);

	async function saveMinSegment(raw: number) {
		minSegment = clamp(Math.round(raw), 0, 3600);
		try {
			await setMinSegmentSecs(minSegment);
		} catch {}
	}

	// There is no popup window on the phone.
	onMount(() => {
		if (!isPhone) {
			loadMonitors();
			loadNativeDecorations();
		}
		getMinSegmentSecs()
			.then((n) => (minSegment = n))
			.catch((e) => console.error('Could not read the minimum segment:', e));
	});
</script>

{#snippet defaultMark(name: string, value: number, min: number, max: number)}
	<!-- The mark sits on the slider's track: the input is `block`, so this box is the track's height and
	     the track is centred in it; horizontally the thumb's centre is at THUMB_PX / 2 + t × (width − THUMB_PX). -->
	<span
		aria-hidden="true"
		data-testid="{name}-default-mark"
		class="pointer-events-none absolute top-1/2 z-10 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/60"
		style:left="calc({THUMB_PX / 2}px + {(value - min) / (max - min)} * (100% - {THUMB_PX}px))"
	></span>
{/snippet}

{#snippet switchRow(
	labelId: string,
	title: string,
	description: string,
	checked: boolean,
	onchange: (on: boolean) => unknown
)}
	<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
		<div class="flex flex-col">
			<span id={labelId} class="text-sm">{title}</span>
			<span class="text-xs text-muted-foreground">{description}</span>
		</div>
		<Switch {checked} labelledby={labelId} {onchange} />
	</div>
{/snippet}

<div class="mx-auto flex max-w-2xl flex-col gap-4">
	<h1 class="text-2xl font-semibold">Settings</h1>

	<DataCard />

	<Card.Root>
		<Card.Header>
			<Card.Title>Tags</Card.Title>
			<Card.Description>Rename, recolour or delete your tags.</Card.Description>
		</Card.Header>
		<Card.Content>
			<TagManager />
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Appearance</Card.Title>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<span class="text-sm">Theme</span>
				<div class="flex gap-2">
					<Button
						variant={$theme === 'dark' ? 'default' : 'outline'}
						onclick={() => theme.set('dark')}
					>
						Dark
					</Button>
					<Button
						variant={$theme === 'light' ? 'default' : 'outline'}
						onclick={() => theme.set('light')}
					>
						Light
					</Button>
				</div>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<span class="text-sm">Colour scheme</span>
				<div class="flex gap-2">
					<Button
						variant={$scheme === 'nord' ? 'default' : 'outline'}
						onclick={() => scheme.set('nord')}
					>
						Nord
					</Button>
					<Button
						variant={$scheme === 'catppuccin' ? 'default' : 'outline'}
						onclick={() => scheme.set('catppuccin')}
					>
						Catppuccin
					</Button>
					<Button
						variant={$scheme === 'islands' ? 'default' : 'outline'}
						onclick={() => scheme.set('islands')}
					>
						Islands
					</Button>
				</div>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="flex flex-col">
					<span class="text-sm">Contrast</span>
					<span class="text-xs text-muted-foreground">
						How far surfaces and text are pulled apart.
					</span>
				</div>
				<div class="flex items-center gap-2">
					<div class="relative w-40">
						{@render defaultMark('contrast', CONTRAST_DEFAULT, 0, 100)}
						<input
							type="range"
							min="0"
							max="100"
							step="1"
							aria-label="Contrast"
							class="relative block w-full accent-primary"
							value={$contrast}
							oninput={(e) => {
								const v = snapContrast(Number(e.currentTarget.value));
								e.currentTarget.value = String(v);
								contrast.set(v);
							}}
							ondblclick={() => contrast.set(CONTRAST_DEFAULT)}
						/>
					</div>
					<Button
						variant="ghost"
						disabled={$contrast === CONTRAST_DEFAULT}
						onclick={() => contrast.set(CONTRAST_DEFAULT)}
					>
						Reset
					</Button>
				</div>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="flex flex-col">
					<span class="text-sm">Vibrancy</span>
					<span class="text-xs text-muted-foreground"> How saturated colours are. </span>
				</div>
				<div class="flex items-center gap-2">
					<div class="relative w-40">
						{@render defaultMark('vibrancy', VIBRANCY_DEFAULT, 0, 100)}
						<input
							type="range"
							min="0"
							max="100"
							step="1"
							aria-label="Vibrancy"
							class="relative block w-full accent-primary"
							value={$vibrancy}
							oninput={(e) => {
								const v = snapVibrancy(Number(e.currentTarget.value));
								e.currentTarget.value = String(v);
								vibrancy.set(v);
							}}
							ondblclick={() => vibrancy.set(VIBRANCY_DEFAULT)}
						/>
					</div>
					<Button
						variant="ghost"
						disabled={$vibrancy === VIBRANCY_DEFAULT}
						onclick={() => vibrancy.set(VIBRANCY_DEFAULT)}
					>
						Reset
					</Button>
				</div>
			</div>
			{#if !isPhone}
				<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
					<div class="flex flex-col">
						<span id="native-decorations-label" class="text-sm">Native window decorations</span>
						<span class="text-xs text-muted-foreground">
							Off: the window has no system title bar and the app draws its own.
						</span>
						<!-- The stored setting and the real frame differ until restart: on Wayland the frame is fixed when the window is created. -->
						{#if $nativeDecorations !== $windowDecorated}
							<span class="text-xs font-medium text-nord12">Applies after restarting the app.</span>
						{/if}
					</div>
					<Switch
						checked={$nativeDecorations}
						labelledby="native-decorations-label"
						onchange={chooseNativeDecorations}
					/>
				</div>
			{/if}
			{@render switchRow(
				'skip-animations-label',
				'Skip recent opening animations',
				'On: a day, week or month that was animated in the last 30 minutes opens without animation.',
				$skipRecentAnimations,
				chooseSkipRecentAnimations
			)}
			{@render switchRow(
				'wheel-effect-label',
				'Wheel effect on long lists',
				'On: cards in a long list scale and fade toward the top and bottom edges while you scroll.',
				$wheelEffect,
				chooseWheelEffect
			)}
			{@render switchRow(
				'drag-as-text-label',
				'Drag tasks out as text',
				'On: dragging a task into another program (a text editor, a chat box) inserts it as a line of text.',
				$dragAsText,
				chooseDragAsText
			)}
			{#if monitors.length > 1}
				<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
					<span class="text-sm">Timer popup monitor</span>
					<Select.Root type="single" value={String(chosenIndex)} onValueChange={chooseMonitor}>
						<Select.Trigger class="max-w-full" aria-label="Timer popup monitor">
							{monitorLabel(monitors[chosenIndex])}
						</Select.Trigger>
						<Select.Content>
							{#each monitors as m, i (i)}
								<Select.Item value={String(i)}>{monitorLabel(m)}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Tracking</Card.Title>
		</Card.Header>
		<Card.Content>
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<label for="min-segment" class="text-sm">Minimum segment (seconds)</label>
				<NumberField
					id="min-segment"
					min={0}
					max={3600}
					value={minSegment}
					onchange={(n) => saveMinSegment(n ?? 0)}
				/>
			</div>
			<p class="mt-2 text-sm text-muted-foreground">
				A stretch shorter than this is given to the task you switch to. 0 turns it off.
			</p>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Developer</Card.Title>
			<Card.Description>Shows the Logs tab.</Card.Description>
		</Card.Header>
		<Card.Content class={isPhone ? 'flex flex-col gap-2' : ''}>
			<Button
				variant={$developerMode ? 'default' : 'outline'}
				onclick={() => developerMode.update((v) => !v)}
			>
				Developer mode: {$developerMode ? 'On' : 'Off'}
			</Button>
			{#if isPhone && $developerMode}
				<!-- The phone's bottom bar has no Logs item. -->
				<Button variant="outline" href="/logs" class="justify-between">
					Logs <ChevronRight />
				</Button>
			{/if}
		</Card.Content>
	</Card.Root>

	{#if !isPhone}
		<Card.Root>
			<Card.Header>
				<Card.Title>Shortcuts</Card.Title>
			</Card.Header>
			<Card.Content class="space-y-2 text-sm">
				<p>
					To show or hide the timer popup with a global key, bind a custom shortcut in your
					desktop's keyboard-shortcut settings to this command:
				</p>
				<code class="block rounded bg-muted px-2 py-1 break-all select-all"
					>busctl --user call com.mike.task-tracker.SingleInstance
					/com/mike/task_tracker/SingleInstance org.SingleInstance.DBus ExecuteCallback ass -- 2
					task-tracker --show-popup &quot;&quot;</code
				>
				<p>
					It messages whichever Task Tracker is already running, so it does not depend on where the
					app file is. (Running the app itself again with <code>--show-popup</code> does the same.)
				</p>
			</Card.Content>
		</Card.Root>
	{/if}
</div>
