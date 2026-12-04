<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import SettingRow from '$lib/components/shared/SettingRow.svelte';
	import { ChevronRight } from '@lucide/svelte';
	import { isPhone } from '$lib/platform';
	import { developerMode } from '$lib/stores/settings';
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
	</Card.Content>
</Card.Root>
