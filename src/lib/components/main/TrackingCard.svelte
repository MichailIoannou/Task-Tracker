<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { getMinSegmentSecs, setMinSegmentSecs } from '$lib/api';
	import { onMount } from 'svelte';
	import NumberField from '$lib/components/shared/NumberField.svelte';
	import { clamp } from '$lib/utils';

	let minSegment = $state(60);

	async function saveMinSegment(raw: number) {
		minSegment = clamp(Math.round(raw), 0, 3600);
		try {
			await setMinSegmentSecs(minSegment);
		} catch {}
	}

	onMount(() => {
		getMinSegmentSecs()
			.then((n) => (minSegment = n))
			.catch((e) => console.error('Could not read the minimum segment:', e));
	});
</script>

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
