<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { Switch } from '$lib/components/ui/switch';
	import {
		getAutoBreak,
		getMinSegmentSecs,
		setAutoBreak,
		setMinSegmentSecs,
		type AutoBreak
	} from '$lib/api';
	import { onMount } from 'svelte';
	import NumberField from '$lib/components/shared/NumberField.svelte';
	import { isPhone } from '$lib/platform';
	import { clamp } from '$lib/utils';

	let minSegment = $state(60);
	let autoBreak = $state<AutoBreak>({ onLock: true, onIdle: true, idleMins: 10 });

	async function saveMinSegment(raw: number) {
		minSegment = clamp(Math.round(raw), 0, 3600);
		try {
			await setMinSegmentSecs(minSegment);
		} catch {}
	}

	async function saveAutoBreak(change: Partial<AutoBreak>) {
		autoBreak = { ...autoBreak, ...change };
		autoBreak.idleMins = clamp(Math.round(autoBreak.idleMins), 1, 240);
		try {
			await setAutoBreak(autoBreak);
		} catch (e) {
			console.error('Could not save the automatic breaks:', e);
		}
	}

	onMount(() => {
		getMinSegmentSecs()
			.then((n) => (minSegment = n))
			.catch((e) => console.error('Could not read the minimum segment:', e));
		// Automatic breaks watch the desktop session; the phone has none.
		if (!isPhone) {
			getAutoBreak()
				.then((a) => (autoBreak = a))
				.catch((e) => console.error('Could not read the automatic breaks:', e));
		}
	});
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Tracking</Card.Title>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		<div>
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<label for="min-segment" class="text-sm">Minimum segment (seconds)</label>
				<NumberField
					id="min-segment"
					label="Minimum segment (seconds)"
					min={0}
					max={3600}
					value={minSegment}
					onchange={(n) => saveMinSegment(n ?? 0)}
				/>
			</div>
			<p class="mt-2 text-sm text-muted-foreground">
				A stretch shorter than this is given to the task you switch to. 0 turns it off.
			</p>
		</div>
		{#if !isPhone}
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="flex flex-col">
					<span id="break-on-lock-label" class="text-sm">Break while the screen is locked</span>
					<span class="text-xs text-muted-foreground"
						>Locking pauses the task into a break; unlocking continues it.</span
					>
				</div>
				<Switch
					checked={autoBreak.onLock}
					labelledby="break-on-lock-label"
					onchange={(on: boolean) => saveAutoBreak({ onLock: on })}
				/>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="flex flex-col">
					<span id="break-on-idle-label" class="text-sm">Break when idle</span>
					<span class="text-xs text-muted-foreground"
						>No keyboard or mouse input for this long starts a break from when the input stopped.
						You continue the task yourself.</span
					>
				</div>
				<Switch
					checked={autoBreak.onIdle}
					labelledby="break-on-idle-label"
					onchange={(on: boolean) => saveAutoBreak({ onIdle: on })}
				/>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<label for="idle-mins" class="text-sm">Idle time (minutes)</label>
				<NumberField
					id="idle-mins"
					label="Idle time (minutes)"
					min={1}
					max={240}
					value={autoBreak.idleMins}
					onchange={(n) => saveAutoBreak({ idleMins: n ?? 10 })}
				/>
			</div>
		{/if}
	</Card.Content>
</Card.Root>
