<script lang="ts">
	// What's new: a release's notes beside the list of all releases, over the current tab like the task
	// popup (same size, backdrop fade and panel scale). In a thin window the two halves become tabs. While
	// the shown release is downloading, its title fills like water and the header offers the next step.
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { Button } from '$lib/components/ui/button';
	import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import { openUrl } from '@tauri-apps/plugin-opener';
	import { APP_VERSION } from '$lib/constants';
	import { motionMs } from '$lib/motion';
	import { progressOf } from '$lib/updates/machine';
	import { changeCount, releaseDate, releaseUrl } from '$lib/updates/releases';
	import { updater, type WhatsNewTab } from '$lib/updates/updater.svelte';
	import GlowIcon from './GlowIcon.svelte';
	import ReleaseList from './ReleaseList.svelte';
	import ReleaseNotes from './ReleaseNotes.svelte';
	import WaterTitle from './WaterTitle.svelte';

	const ms = motionMs(180);
	const view = $derived(updater.whatsNew);
	const releases = $derived(updater.releases);
	const release = $derived(releases.find((r) => r.version === view?.version) ?? releases[0]);
	const phase = $derived(updater.state);
	/** The shown release is the update being offered or installed. */
	const isUpdate = $derived(updater.update?.version === release.version);
	const updating = $derived(
		isUpdate &&
			(phase.kind === 'downloading' || phase.kind === 'installing' || phase.kind === 'ready')
	);
	const canDownload = $derived(isUpdate && (phase.kind === 'available' || phase.kind === 'error'));
	const canRestart = $derived(isUpdate && phase.kind === 'ready');
	// With a next step (Download / Restart) in the header, the release link shrinks to its icon.
	const compactLink = $derived(canDownload || canRestart);
	const pageUrl = $derived(releaseUrl(release.version));

	const status = $derived.by(() => {
		if (isUpdate) {
			if (phase.kind === 'downloading')
				return `downloading ${Math.round(progressOf(phase) * 100)}%`;
			if (phase.kind === 'installing') return 'installing…';
			if (phase.kind === 'ready') return 'ready to restart';
			return 'available';
		}
		return release.version === APP_VERSION ? 'installed' : null;
	});
	const meta = $derived(
		[
			`Released ${releaseDate(release)}`,
			changeCount(release) ? `${changeCount(release)} changes` : null,
			status
		]
			.filter(Boolean)
			.join(' · ')
	);
	const title = $derived(`What’s new in ${release.version}`);

	function setTab(tab: WhatsNewTab) {
		if (view) updater.whatsNew = { ...view, tab };
	}

	function choose(version: string) {
		updater.whatsNew = { version, tab: 'notes' };
	}

	function onkeydown(e: KeyboardEvent) {
		// An update dialog over the panel takes its own Escape.
		if (view && e.key === 'Escape' && !updater.dialogOpen) updater.closeWhatsNew();
	}

	const openReleasePage = () => pageUrl && openUrl(pageUrl);
</script>

<svelte:window {onkeydown} />

{#if view}
	<div
		class="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
		transition:fade={{ duration: ms }}
		role="presentation"
		onmousedown={(e) => e.target === e.currentTarget && updater.closeWhatsNew()}
	>
		<div
			class="@container flex h-[80vh] min-h-[24rem] w-[80vw] max-w-6xl min-w-[min(40rem,100%)] flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-2xl"
			role="dialog"
			aria-modal="true"
			aria-label="What’s new"
			in:scale={{ duration: ms, start: 0.95, easing: cubicOut }}
			out:scale={{ duration: ms, start: 0.95, easing: cubicOut }}
		>
			<!-- One header row: Back, the app icon, the title with one meta line, and the next step or the release's page. -->
			<div class="flex items-center gap-3 px-5 py-4">
				<Button variant="ghost" size="sm" aria-label="Back" onclick={() => updater.closeWhatsNew()}>
					<ArrowLeft /> <span class="hidden @3xl:inline">Back</span>
				</Button>
				<GlowIcon size={52} />
				<div class="flex min-w-0 flex-col">
					{#if updating}
						<WaterTitle text={title} fill={progressOf(phase)} />
					{:else}
						<h1 class="truncate text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h1>
					{/if}
					<p class="truncate text-sm text-muted-foreground" data-testid="release-meta">{meta}</p>
				</div>
				<div class="ml-auto flex shrink-0 items-center gap-2">
					{#if pageUrl}
						<Button
							variant="outline"
							size="sm"
							class="hidden {compactLink ? '' : '@3xl:inline-flex'}"
							onclick={openReleasePage}
						>
							<ExternalLink /> Release on GitHub
						</Button>
						<Button
							variant="outline"
							size="icon-sm"
							class={compactLink ? '' : '@3xl:hidden'}
							aria-label="Release on GitHub"
							title="Release on GitHub"
							onclick={openReleasePage}
						>
							<ExternalLink />
						</Button>
					{/if}
					{#if canDownload}
						<Button size="sm" onclick={() => updater.download()}>
							<ArrowDownToLine /> Download and install
						</Button>
					{:else if canRestart}
						<Button size="sm" onclick={() => updater.restart()}>
							<RotateCw /> Restart to update
						</Button>
					{/if}
				</div>
			</div>

			<!-- Thin window only: the two halves become tabs, as in the task popup. -->
			<div class="flex gap-1 border-t border-border px-6 @3xl:hidden" role="tablist">
				{#each [{ id: 'notes', label: title }, { id: 'releases', label: 'All releases' }] as t (t.id)}
					<button
						type="button"
						role="tab"
						aria-selected={view.tab === t.id}
						class="relative px-3 py-2.5 text-sm font-medium {view.tab === t.id
							? 'text-foreground'
							: 'text-muted-foreground hover:text-foreground'}"
						onclick={() => setTab(t.id as WhatsNewTab)}
					>
						{t.label}
						{#if view.tab === t.id}
							<span class="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary"></span>
						{/if}
					</button>
				{/each}
			</div>

			<div class="flex min-h-0 flex-1 border-t border-border">
				<div
					class="min-h-0 flex-[2] overflow-y-auto px-6 py-5 @3xl:block @3xl:px-8 @3xl:py-6 {view.tab ===
					'notes'
						? 'block'
						: 'hidden'}"
				>
					<ReleaseNotes {release} />
				</div>
				<aside
					class="min-h-0 flex-1 overflow-y-auto px-6 py-5 @3xl:block @3xl:border-l @3xl:border-border @3xl:px-4 @3xl:py-6 {view.tab ===
					'releases'
						? 'block'
						: 'hidden'}"
					aria-label="All releases"
				>
					<h2
						class="hidden px-2 pb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase @3xl:block"
					>
						All releases
					</h2>
					<ReleaseList selected={release.version} onchoose={choose} />
				</aside>
			</div>
		</div>
	</div>
{/if}
