<script lang="ts">
	// Settings › Updates: the state of the update with its one action (check, view, restart), the
	// automatic-check and What's-new switches, and What's new / release history on demand.
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import History from '@lucide/svelte/icons/history';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { APP_VERSION } from '$lib/constants';
	import { clock } from '$lib/dates';
	import {
		autoCheckUpdates,
		chooseAutoCheckUpdates,
		chooseWhatsNewAfterUpdate,
		whatsNewAfterUpdate
	} from '$lib/stores/settings';
	import { formatSize } from '$lib/updates/format';
	import { progressOf } from '$lib/updates/machine';
	import { updater } from '$lib/updates/updater.svelte';

	const phase = $derived(updater.state);
	const update = $derived(updater.update);
	const pct = $derived(Math.round(progressOf(phase) * 100));

	/** "today at 09:12", or the date before the time on another day. */
	function checkedAt(at: Date): string {
		const day = at.toDateString() === new Date().toDateString() ? 'today' : at.toLocaleDateString();
		return `${day} at ${clock(at)}`;
	}
</script>

<Card.Root id="updates-card">
	<Card.Header>
		<Card.Title>Updates</Card.Title>
		<Card.Description>
			Task Tracker {APP_VERSION} · new versions come from the app’s GitHub releases.
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		<div
			class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-background/40 px-3 py-2.5"
			data-testid="update-status"
		>
			<div class="flex min-w-0 items-center gap-2 text-sm" aria-live="polite">
				{#if phase.kind === 'checking'}
					<LoaderCircle class="size-4 animate-spin text-muted-foreground" />
					<span>Checking for updates…</span>
				{:else if phase.kind === 'up-to-date'}
					<CircleCheck class="size-4 text-nord14" />
					<span
						>You’re up to date. <span class="text-muted-foreground">Checked just now.</span></span
					>
				{:else if phase.kind === 'available' && update}
					<ArrowDownToLine class="size-4 text-primary" />
					<span>
						<span class="font-medium">{update.version}</span> is available{update.sizeBytes
							? ` · ${formatSize(update.sizeBytes)}`
							: ''}
					</span>
				{:else if phase.kind === 'downloading'}
					<LoaderCircle class="size-4 animate-spin text-primary" />
					<span class="tabular-nums">Downloading {update?.version} · {pct}%</span>
				{:else if phase.kind === 'installing'}
					<LoaderCircle class="size-4 animate-spin text-primary" />
					<span>Installing {update?.version}…</span>
				{:else if phase.kind === 'ready'}
					<CircleCheck class="size-4 text-nord14" />
					<span>{update?.version} is downloaded. Restart to finish.</span>
				{:else if phase.kind === 'error' && !phase.update}
					<WifiOff class="size-4 text-destructive" />
					<span class="text-destructive">Couldn’t reach GitHub. Check your connection.</span>
				{:else if phase.kind === 'error'}
					<CircleAlert class="size-4 text-destructive" />
					<span class="text-destructive">
						{phase.error === 'signature-failed'
							? `${update?.version} could not be verified and was not installed.`
							: `The ${update?.version} download stopped.`}
					</span>
				{:else}
					<span class="text-muted-foreground">
						{updater.lastChecked
							? `Last checked ${checkedAt(updater.lastChecked)}`
							: 'Not checked yet'}
					</span>
				{/if}
			</div>
			{#if phase.kind === 'available' || (phase.kind === 'error' && phase.update)}
				<Button size="sm" onclick={() => updater.openDialog()}>
					<ArrowDownToLine /> View update
				</Button>
			{:else if phase.kind === 'ready'}
				<Button size="sm" onclick={() => updater.restart()}><RotateCw /> Restart to update</Button>
			{:else if phase.kind === 'downloading' || phase.kind === 'installing'}
				<div class="h-2 w-32 overflow-hidden rounded-full bg-muted">
					<div class="h-full rounded-full bg-primary" style="width: {pct}%"></div>
				</div>
			{:else}
				<Button
					variant="outline"
					size="sm"
					disabled={phase.kind === 'checking'}
					onclick={() => updater.check(true)}
				>
					<RotateCw />
					{phase.kind === 'error' ? 'Try again' : 'Check for updates'}
				</Button>
			{/if}
		</div>
		<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
			<div class="flex flex-col">
				<span id="auto-check-label" class="text-sm">Check for updates automatically</span>
				<span class="text-xs text-muted-foreground">
					At start and every few hours. Nothing is downloaded until you choose.
				</span>
			</div>
			<Switch
				checked={$autoCheckUpdates}
				labelledby="auto-check-label"
				onchange={chooseAutoCheckUpdates}
			/>
		</div>
		<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
			<div class="flex flex-col">
				<span id="show-notes-label" class="text-sm">Show what’s new after an update</span>
				<span class="text-xs text-muted-foreground">
					Opens the release notes once, the first time the new version starts.
				</span>
			</div>
			<Switch
				checked={$whatsNewAfterUpdate}
				labelledby="show-notes-label"
				onchange={chooseWhatsNewAfterUpdate}
			/>
		</div>
		<div class="flex flex-wrap gap-2">
			<Button variant="outline" onclick={() => updater.openWhatsNew()}>
				<Sparkles /> What’s new in {APP_VERSION}
			</Button>
			<Button variant="outline" onclick={() => updater.openWhatsNew(APP_VERSION, 'releases')}>
				<History /> Release history
			</Button>
		</div>
	</Card.Content>
</Card.Root>
