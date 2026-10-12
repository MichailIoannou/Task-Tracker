<script lang="ts">
	import { onMount } from 'svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { dismissOops, getOops, resolveInterruptedTracking } from '$lib/api';
	import { clock } from '$lib/dates';
	import { hoursSince, stoppedAtLabel } from '$lib/tracking';
	import { formatHM } from '$lib/utils';
	import type { Oops } from '$lib/types';

	let queue = $state<Oops[]>([]);
	const oops = $derived(queue[0]);

	onMount(async () => {
		queue = await getOops();
	});

	async function resolve(extend: boolean) {
		if (!oops) return;
		const kind = oops.kind;
		await resolveInterruptedTracking(extend);
		queue = queue.filter((o) => o.kind !== kind);
	}

	async function dismiss() {
		if (!oops) return;
		const kind = oops.kind;
		await dismissOops(kind);
		queue = queue.filter((o) => o.kind !== kind);
	}
</script>

<Dialog.Root open={!!oops}>
	<Dialog.Content
		showCloseButton={false}
		interactOutsideBehavior="ignore"
		escapeKeydownBehavior="ignore"
	>
		<svg
			class="mx-auto size-[72px] text-primary"
			viewBox="0 0 72 72"
			fill="none"
			stroke="currentColor"
			stroke-width="3"
			stroke-linecap="round"
			aria-hidden="true"
		>
			<circle cx="36" cy="36" r="30" />
			<circle cx="26" cy="30" r="2.5" fill="currentColor" stroke="none" />
			<circle cx="46" cy="30" r="2.5" fill="currentColor" stroke="none" />
			<path d="M26 50 Q36 41 46 50" />
			<path d="M26 36 Q23 41 26 43 Q29 41 26 36 Z" fill="currentColor" stroke-width="1.5" />
		</svg>
		{#if oops?.kind === 'corruptData'}
			<Dialog.Header>
				<Dialog.Title>Oops — your data file could not be read</Dialog.Title>
				<Dialog.Description>
					The app started with an empty list. Nothing was deleted.
				</Dialog.Description>
			</Dialog.Header>
			<div class="grid gap-2 text-sm">
				<p>The damaged file was kept here:</p>
				<code class="block rounded bg-muted px-2 py-1 break-all select-all">{oops.path}</code>
				<p>Reason:</p>
				<code class="block rounded bg-muted px-2 py-1 break-all select-all">{oops.reason}</code>
			</div>
		{:else if oops?.kind === 'interruptedTracking'}
			<Dialog.Header>
				<Dialog.Title>Oops — tracking was interrupted</Dialog.Title>
				<Dialog.Description>
					“{oops.title}” was being tracked when the app stopped at {stoppedAtLabel(
						oops.stoppedAt,
						new Date()
					)}. That was {formatHM(hoursSince(oops.stoppedAt, Date.now()))} ago.
				</Dialog.Description>
			</Dialog.Header>
			<p class="text-sm">Tracked until then: {formatHM(oops.elapsedSecs / 3600)}</p>
		{/if}
		<Dialog.Footer>
			{#if oops?.kind === 'interruptedTracking'}
				<Button variant="outline" onclick={() => resolve(false)}>
					End at {clock(new Date(oops.stoppedAt))}
				</Button>
				<Button onclick={() => resolve(true)}>Extend to now</Button>
			{:else}
				<Button onclick={dismiss}>OK</Button>
			{/if}
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
