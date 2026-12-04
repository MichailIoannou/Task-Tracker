<script lang="ts">
	// The header's update indicator, left of the header icons: a dot while an update is offered (or its
	// download stopped), a ring with the percentage while it downloads and installs, and a "Restart to
	// update" pill once it is ready. Nothing shows otherwise.
	import { fade, fly } from 'svelte/transition';
	import { Button } from '$lib/components/ui/button';
	import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import { motionMs } from '$lib/motion';
	import { tooltipProps } from '$lib/tooltip';
	import { progressOf } from '$lib/updates/machine';
	import { updater } from '$lib/updates/updater.svelte';

	const phase = $derived(updater.state);
	const version = $derived(updater.update?.version);
	const pct = $derived(Math.round(progressOf(phase) * 100));
	// The ring's circumference (r = 6.5).
	const RING = 2 * Math.PI * 6.5;
	const ms = motionMs(150);
</script>

{#if phase.kind === 'available' || (phase.kind === 'error' && phase.update && phase.error !== 'signature-failed')}
	<span in:fade={{ duration: ms }}>
		<Button
			variant="ghost"
			size="icon"
			class="relative"
			aria-label="Update {version} available"
			onclick={() => updater.openDialog()}
			{...tooltipProps(`Update ${version} available`)}
		>
			<ArrowDownToLine />
			<span class="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-card"></span>
		</Button>
	</span>
{:else if phase.kind === 'downloading' || phase.kind === 'installing'}
	<Button
		variant="ghost"
		size="sm"
		class="gap-2 text-muted-foreground"
		aria-label={phase.kind === 'installing' ? `Installing ${version}` : `Downloading ${version}`}
		onclick={() => updater.openDialog()}
	>
		<svg viewBox="0 0 16 16" class="size-4 -rotate-90" aria-hidden="true">
			<circle
				cx="8"
				cy="8"
				r="6.5"
				fill="none"
				stroke="currentColor"
				stroke-opacity="0.3"
				stroke-width="2"
			/>
			<circle
				cx="8"
				cy="8"
				r="6.5"
				fill="none"
				stroke="var(--primary)"
				stroke-width="2"
				stroke-dasharray={RING}
				stroke-dashoffset={RING * (1 - pct / 100)}
				stroke-linecap="round"
				class="transition-[stroke-dashoffset]"
			/>
		</svg>
		<span class="tabular-nums">{phase.kind === 'installing' ? 'Installing' : `${pct}%`}</span>
	</Button>
{:else if phase.kind === 'ready'}
	<span in:fly={{ x: 16, duration: ms }}>
		<Button size="sm" class="mr-1 rounded-full" onclick={() => updater.restart()}>
			<RotateCw /> Restart to update
		</Button>
	</span>
{/if}
