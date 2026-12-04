<script lang="ts">
	import SettingRow from '$lib/components/shared/SettingRow.svelte';
	import * as Card from '$lib/components/ui/card';
	import { Switch } from '$lib/components/ui/switch';
	import { getSettings, updateSettings, type AutoBreak } from '$lib/api';
	import { onMount } from 'svelte';
	import NumberField from '$lib/components/shared/NumberField.svelte';
	import { isPhone } from '$lib/platform';
	import { clamp } from '$lib/utils';

	let minSegment = $state(60);
	let autoBreak = $state<AutoBreak>({ onLock: true, onIdle: true, idleMins: 10 });

	async function saveMinSegment(raw: number) {
		minSegment = clamp(Math.round(raw), 0, 3600);
		try {
			await updateSettings({ minSegmentSecs: minSegment });
		} catch {}
	}

	async function saveAutoBreak(change: Partial<AutoBreak>) {
		autoBreak = { ...autoBreak, ...change };
		autoBreak.idleMins = clamp(Math.round(autoBreak.idleMins), 1, 240);
		try {
			await updateSettings({ autoBreak });
		} catch (e) {
			console.error('Could not save the automatic breaks:', e);
		}
	}

	onMount(() => {
		getSettings()
			.then((s) => {
				minSegment = s.minSegmentSecs;
				// Automatic breaks watch the desktop session; the phone has none.
				if (!isPhone) autoBreak = s.autoBreak;
			})
			.catch((e) => console.error('Could not read the tracking settings:', e));
	});
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Tracking</Card.Title>
		<Card.Description>How time is counted and when breaks start on their own.</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		<SettingRow
			title="Minimum segment (seconds)"
			description="A stretch shorter than this is given to the task you switch to. 0 turns it off."
			labelFor="min-segment"
		>
			<NumberField
				id="min-segment"
				label="Minimum segment (seconds)"
				min={0}
				max={3600}
				value={minSegment}
				onchange={(n) => saveMinSegment(n ?? 0)}
			/>
		</SettingRow>
		{#if !isPhone}
			<SettingRow
				title="Break while the screen is locked"
				description="Locking pauses the task into a break; unlocking continues it."
				labelId="break-on-lock-label"
			>
				<Switch
					checked={autoBreak.onLock}
					labelledby="break-on-lock-label"
					onchange={(on: boolean) => saveAutoBreak({ onLock: on })}
				/>
			</SettingRow>
			<SettingRow
				title="Break when idle"
				description="No keyboard or mouse input for this long starts a break from when the input stopped. You continue the task yourself."
				labelId="break-on-idle-label"
			>
				<Switch
					checked={autoBreak.onIdle}
					labelledby="break-on-idle-label"
					onchange={(on: boolean) => saveAutoBreak({ onIdle: on })}
				/>
			</SettingRow>
			<SettingRow title="Idle time (minutes)" labelFor="idle-mins">
				<NumberField
					id="idle-mins"
					label="Idle time (minutes)"
					min={1}
					max={240}
					value={autoBreak.idleMins}
					onchange={(n) => saveAutoBreak({ idleMins: n ?? 10 })}
				/>
			</SettingRow>
		{/if}
	</Card.Content>
</Card.Root>
