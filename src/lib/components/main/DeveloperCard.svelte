<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { ChevronRight } from '@lucide/svelte';
	import { isPhone } from '$lib/platform';
	import { developerMode } from '$lib/stores/settings';
</script>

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
