<script lang="ts">
	import { goto } from '$app/navigation';
	import * as Card from '$lib/components/ui/card';
	import { Switch } from '$lib/components/ui/switch';
	import { Button } from '$lib/components/ui/button';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { hints } from '$lib/hints/hints.svelte';

	// The host has read the saved state; nothing saved yet (a fresh install before its welcome) reads as on.
	const on = $derived(hints.saved?.on ?? true);

	/** The welcome and every view's hints again, starting on the Daily page. */
	async function replay() {
		await hints.replay();
		await goto('/today');
	}
</script>

<Card.Root data-testid="hints-card">
	<Card.Header>
		<Card.Title>Hints</Card.Title>
	</Card.Header>
	<Card.Content class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
		<div class="flex items-center gap-3">
			<Switch checked={on} labelledby="hints-on-label" onchange={(v: boolean) => hints.setOn(v)} />
			<span id="hints-on-label" class="text-sm">Show hints</span>
		</div>
		<Button variant="outline" onclick={replay}><RotateCcw /> Replay hints</Button>
	</Card.Content>
</Card.Root>
