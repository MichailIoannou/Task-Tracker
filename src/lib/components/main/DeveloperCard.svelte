<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import * as Select from '$lib/components/ui/select';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import SettingRow from '$lib/components/shared/SettingRow.svelte';
	import { ChevronRight } from '@lucide/svelte';
	import { isPhone } from '$lib/platform';
	import { developerMode } from '$lib/stores/settings';
	import {
		SIMULATED_OUTCOMES,
		updateSimulation,
		type SimulatedOutcome
	} from '$lib/updates/simulatedSource';

	// The app's own update source (until GitHub is wired: always up to date).
	const REAL = 'real';
	const REAL_LABEL = 'Real (no updates yet)';
	const simulatedLabel = (label: string) => `Simulated: ${label}`;
	const sourceLabel = $derived.by(() => {
		const outcome = SIMULATED_OUTCOMES.find((o) => o.value === $updateSimulation);
		return outcome ? simulatedLabel(outcome.label) : REAL_LABEL;
	});
	function chooseSource(value: string) {
		updateSimulation.set(value === REAL ? null : (value as SimulatedOutcome));
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Developer</Card.Title>
	</Card.Header>
	<Card.Content class="flex flex-col gap-2">
		<SettingRow title="Developer mode" description="Shows the Logs tab." labelId="dev-mode-label">
			<Switch
				checked={$developerMode}
				labelledby="dev-mode-label"
				onchange={(on: boolean) => developerMode.set(on)}
			/>
		</SettingRow>
		{#if isPhone && $developerMode}
			<!-- The phone's bottom bar has no Logs item. -->
			<Button variant="outline" href="/logs" class="justify-between">
				Logs <ChevronRight />
			</Button>
		{/if}
		{#if !isPhone && $developerMode}
			<!-- A pretend update source for trying the update flow (Settings › Updates › Check for updates). -->
			<SettingRow
				title="Update source"
				description="Simulate an update to try the flow; nothing is downloaded or installed."
				labelId="update-source-label"
			>
				<Select.Root type="single" value={$updateSimulation ?? REAL} onValueChange={chooseSource}>
					<Select.Trigger aria-label="Update source">{sourceLabel}</Select.Trigger>
					<Select.Content>
						<Select.Item value={REAL}>{REAL_LABEL}</Select.Item>
						{#each SIMULATED_OUTCOMES as o (o.value)}
							<Select.Item value={o.value}>{simulatedLabel(o.label)}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</SettingRow>
		{/if}
	</Card.Content>
</Card.Root>
