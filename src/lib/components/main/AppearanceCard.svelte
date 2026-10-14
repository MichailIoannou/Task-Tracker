<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import * as Select from '$lib/components/ui/select';
	import { getPopupMonitors, setPopupMonitor } from '$lib/api';
	import type { PopupMonitor } from '$lib/types';
	import { onMount } from 'svelte';
	import { isPhone } from '$lib/platform';
	import {
		CONTRAST_DEFAULT,
		contrast,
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

	// There is no popup window on the phone.
	onMount(() => {
		if (!isPhone) {
			loadMonitors();
			loadNativeDecorations();
		}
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
	onchange: (on: boolean) => unknown,
	note?: string
)}
	<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
		<div class="flex flex-col">
			<span id={labelId} class="text-sm">{title}</span>
			<span class="text-xs text-muted-foreground">{description}</span>
			{#if note}
				<span class="text-xs font-medium text-nord12">{note}</span>
			{/if}
		</div>
		<Switch {checked} labelledby={labelId} {onchange} />
	</div>
{/snippet}

{#snippet choiceRow(
	title: string,
	current: string,
	choose: (value: any) => unknown,
	options: [value: string, label: string][]
)}
	<div class="flex flex-wrap items-center justify-between gap-2">
		<span class="text-sm">{title}</span>
		<div class="flex gap-2">
			{#each options as [value, label] (value)}
				<Button variant={current === value ? 'default' : 'outline'} onclick={() => choose(value)}>
					{label}
				</Button>
			{/each}
		</div>
	</div>
{/snippet}

{#snippet sliderRow(
	title: string,
	description: string,
	value: number,
	dflt: number,
	snap: (v: number) => number,
	set: (v: number) => unknown
)}
	<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
		<div class="flex flex-col">
			<span class="text-sm">{title}</span>
			<span class="text-xs text-muted-foreground">{description}</span>
		</div>
		<div class="flex items-center gap-2">
			<div class="relative w-40">
				{@render defaultMark(title.toLowerCase(), dflt, 0, 100)}
				<input
					type="range"
					min="0"
					max="100"
					step="1"
					aria-label={title}
					class="relative block w-full accent-primary"
					{value}
					oninput={(e) => {
						const v = snap(Number(e.currentTarget.value));
						e.currentTarget.value = String(v);
						set(v);
					}}
					ondblclick={() => set(dflt)}
				/>
			</div>
			<Button variant="ghost" disabled={value === dflt} onclick={() => set(dflt)}>Reset</Button>
		</div>
	</div>
{/snippet}

<Card.Root>
	<Card.Header>
		<Card.Title>Appearance</Card.Title>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{@render choiceRow('Theme', $theme, theme.set, [
			['dark', 'Dark'],
			['light', 'Light']
		])}
		{@render choiceRow('Colour scheme', $scheme, scheme.set, [
			['nord', 'Nord'],
			['catppuccin', 'Catppuccin'],
			['islands', 'Islands']
		])}
		{@render sliderRow(
			'Contrast',
			'How far surfaces and text are pulled apart.',
			$contrast,
			CONTRAST_DEFAULT,
			snapContrast,
			contrast.set
		)}
		{@render sliderRow(
			'Vibrancy',
			'How saturated colours are.',
			$vibrancy,
			VIBRANCY_DEFAULT,
			snapVibrancy,
			vibrancy.set
		)}
		{#if !isPhone}
			<!-- The stored setting and the real frame differ until restart: on Wayland the frame is fixed when the window is created. -->
			{@render switchRow(
				'native-decorations-label',
				'Native window decorations',
				'Off: the window has no system title bar and the app draws its own.',
				$nativeDecorations,
				chooseNativeDecorations,
				$nativeDecorations !== $windowDecorated ? 'Applies after restarting the app.' : undefined
			)}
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
