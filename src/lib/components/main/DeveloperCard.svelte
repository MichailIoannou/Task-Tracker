<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import * as Select from '$lib/components/ui/select';
	import { Button } from '$lib/components/ui/button';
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
		<Card.Description>Shows the Logs tab.</Card.Description>
	</Card.Header>
	<Card.Content class={isPhone ? 'flex flex-col gap-2' : 'flex flex-col items-start gap-4'}>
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
		{#if !isPhone && $developerMode}
			<!-- A pretend update source for trying the update flow (Settings › Updates › Check for updates). -->
			<div class="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="flex flex-col">
					<span class="text-sm">Update source</span>
					<span class="text-xs text-muted-foreground">
						Simulate an update to try the flow; nothing is downloaded or installed.
					</span>
				</div>
				<Select.Root type="single" value={$updateSimulation ?? REAL} onValueChange={chooseSource}>
					<Select.Trigger aria-label="Update source">{sourceLabel}</Select.Trigger>
					<Select.Content>
						<Select.Item value={REAL}>{REAL_LABEL}</Select.Item>
						{#each SIMULATED_OUTCOMES as o (o.value)}
							<Select.Item value={o.value}>{simulatedLabel(o.label)}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>
		{/if}
	</Card.Content>
</Card.Root>
