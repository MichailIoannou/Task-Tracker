<script lang="ts">
	// The update dialog, one look per state of the update: offered, downloading, installing, ready to
	// restart, and the errors (no connection, download stopped, signature check failed).
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import ShieldAlert from '@lucide/svelte/icons/shield-alert';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { openUrl } from '@tauri-apps/plugin-opener';
	import { APP_VERSION } from '$lib/constants';
	import { tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import { formatReceived, formatSize, timeLeft } from '$lib/updates/format';
	import { progressOf } from '$lib/updates/machine';
	import { releaseDate, releaseUrl } from '$lib/updates/releases';
	import { updater } from '$lib/updates/updater.svelte';

	const phase = $derived(updater.state);
	const update = $derived(updater.update);
	const v = $derived(update?.version ?? '');
	const shown = $derived(
		updater.dialogOpen &&
			phase.kind !== 'idle' &&
			phase.kind !== 'checking' &&
			phase.kind !== 'up-to-date'
	);
	const pageUrl = $derived(update ? releaseUrl(update.version) : null);

	// When the download started, for the time left.
	let startedAt = $state(0);
	$effect(() => {
		if (phase.kind === 'downloading' && phase.received === 0) startedAt = Date.now();
	});

	const look = $derived.by(() => {
		switch (phase.kind) {
			case 'downloading':
				return {
					icon: ArrowDownToLine,
					tone: 'bg-primary/15 text-primary',
					title: `Downloading ${v}…`
				};
			case 'installing':
				return {
					icon: LoaderCircle,
					tone: 'bg-primary/15 text-primary',
					title: `Installing ${v}…`
				};
			case 'ready':
				return { icon: CircleCheck, tone: 'bg-nord14/20 text-nord14', title: `${v} is ready` };
			case 'error':
				if (phase.error === 'offline' && !phase.update)
					return {
						icon: WifiOff,
						tone: 'bg-muted text-muted-foreground',
						title: 'Can’t check for updates'
					};
				if (phase.error === 'signature-failed')
					return {
						icon: ShieldAlert,
						tone: 'bg-destructive/15 text-destructive',
						title: 'The update could not be verified'
					};
				return {
					icon: CircleAlert,
					tone: 'bg-destructive/15 text-destructive',
					title: 'The download stopped'
				};
			default:
				return {
					icon: ArrowDownToLine,
					tone: 'bg-primary/15 text-primary',
					title: 'Update available'
				};
		}
	});
	const Icon = $derived(look.icon);

	/** The task being timed (not a break): its time carries on across the restart. */
	const timedTitle = $derived.by(() => {
		const t = timer.current;
		if (!t || t.isBreak) return null;
		return $tasks.find((task) => task.id === t.taskId)?.title ?? null;
	});

	// Closing the dialog while it shows an error dismisses the error.
	function onOpenChange(open: boolean) {
		if (open) return;
		updater.closeDialog();
		if (phase.kind === 'error') updater.dismissError();
	}

	function seeWhatsNew() {
		updater.closeDialog();
		updater.openWhatsNew(v);
	}

	const openReleasePage = () => pageUrl && openUrl(pageUrl);
</script>

<Dialog.Root open={shown} {onOpenChange}>
	<Dialog.Content>
		<div class="flex items-start gap-3">
			<div class="flex size-10 shrink-0 items-center justify-center rounded-full {look.tone}">
				<Icon class="size-5 {phase.kind === 'installing' ? 'animate-spin' : ''}" />
			</div>
			<div class="flex flex-col gap-1 pr-6">
				<Dialog.Title class="text-base font-semibold">{look.title}</Dialog.Title>
				<Dialog.Description class="flex flex-col gap-1">
					{#if phase.kind === 'available' && update}
						<span>Task Tracker {v} · you have {APP_VERSION}</span>
						<span class="text-xs">
							Released {releaseDate(update)}{update.sizeBytes
								? ` · ${formatSize(update.sizeBytes)}`
								: ''}
						</span>
					{:else if phase.kind === 'downloading'}
						You can keep working. It installs when the download ends.
					{:else if phase.kind === 'installing'}
						Checking the signature, then installing. This takes a few seconds.
					{:else if phase.kind === 'ready'}
						Restart Task Tracker to finish updating from {APP_VERSION}.
					{:else if phase.kind === 'error' && phase.error === 'signature-failed'}
						The downloaded file’s signature does not match Task Tracker’s key, so it was deleted and
						not installed. {APP_VERSION} is unchanged.
					{:else if phase.kind === 'error' && phase.update}
						The connection dropped{phase.received
							? ` at ${formatReceived(phase.received, phase.total ?? null)}`
							: ''}. Nothing was installed.
					{:else if phase.kind === 'error'}
						GitHub can’t be reached. Check your connection; the app checks again when it is back.
					{/if}
				</Dialog.Description>
			</div>
		</div>

		{#if phase.kind === 'available' && update}
			<div class="rounded-lg border border-border bg-background/40 p-3">
				{#if update.highlights.length}
					<ul class="ml-4 list-disc space-y-1 text-foreground/90">
						{#each update.highlights as line (line)}<li>{line}</li>{/each}
					</ul>
				{:else}
					<p class="text-foreground/90">{update.summary}</p>
				{/if}
				<div class="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
					<button
						type="button"
						class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
						onclick={seeWhatsNew}
					>
						See everything that’s new <ArrowRight class="size-3.5" />
					</button>
					<button
						type="button"
						class="text-xs text-muted-foreground underline-offset-2 hover:underline"
						onclick={() => updater.skip()}
					>
						Skip this version
					</button>
				</div>
			</div>
		{:else if phase.kind === 'downloading'}
			{@const left = timeLeft(Date.now() - startedAt, phase.received, phase.total)}
			<div class="flex flex-col gap-1.5">
				<div
					class="h-2 overflow-hidden rounded-full bg-muted"
					role="progressbar"
					aria-label="Download"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Math.round(progressOf(phase) * 100)}
				>
					<div
						class="h-full rounded-full bg-primary transition-[width]"
						style="width: {progressOf(phase) * 100}%"
					></div>
				</div>
				<div class="flex justify-between text-xs text-muted-foreground tabular-nums">
					<span>{formatReceived(phase.received, phase.total)}</span>
					<span>{Math.round(progressOf(phase) * 100)}%{left ? ` · ${left}` : ''}</span>
				</div>
			</div>
		{:else if phase.kind === 'installing'}
			<div class="h-2 overflow-hidden rounded-full bg-muted">
				<div class="h-full w-full rounded-full bg-primary/70"></div>
			</div>
		{:else if phase.kind === 'ready' && timedTitle}
			<div class="rounded-lg border border-border bg-background/40 p-3 text-foreground/90">
				<span class="font-medium">{timedTitle}</span> is being timed. Its time is saved and the timer
				carries on after the restart.
			</div>
		{:else if phase.kind === 'error' && phase.error === 'signature-failed'}
			<p class="text-xs text-muted-foreground">
				This can mean a damaged download or a file that did not come from the app’s releases.{pageUrl
					? ' Download it from the release page only if you trust it.'
					: ''}
			</p>
		{/if}

		<Dialog.Footer>
			{#if phase.kind === 'available'}
				<Button variant="outline" onclick={() => updater.closeDialog()}>Later</Button>
				<Button onclick={() => updater.download()}><ArrowDownToLine /> Download and install</Button>
			{:else if phase.kind === 'downloading'}
				<Button variant="outline" onclick={() => updater.cancelDownload()}>Cancel download</Button>
				<Button onclick={() => updater.closeDialog()}>Hide</Button>
			{:else if phase.kind === 'installing'}
				<Button disabled>Installing…</Button>
			{:else if phase.kind === 'ready'}
				<Button variant="outline" onclick={() => updater.closeDialog()}>Later</Button>
				<Button onclick={() => updater.restart()}><RotateCw /> Restart to update</Button>
			{:else if phase.kind === 'error' && phase.error === 'signature-failed'}
				{#if pageUrl}
					<Button variant="outline" onclick={openReleasePage}
						><ExternalLink /> Open release page</Button
					>
				{/if}
				<Button onclick={() => onOpenChange(false)}>Close</Button>
			{:else if phase.kind === 'error' && phase.update}
				{#if pageUrl}
					<Button variant="outline" onclick={openReleasePage}><ExternalLink /> Release page</Button>
				{/if}
				<Button onclick={() => updater.download()}><RotateCw /> Try again</Button>
			{:else if phase.kind === 'error'}
				<Button variant="outline" onclick={() => onOpenChange(false)}>Close</Button>
				<Button onclick={() => updater.check(true)}><RotateCw /> Try again</Button>
			{/if}
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
