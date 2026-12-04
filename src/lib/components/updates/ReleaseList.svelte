<script lang="ts">
	// All releases, newest first, each with its summary; the shown one is marked. Tags: the update being
	// offered or installed (its progress), the installed version, and the version the last update came from.
	import { APP_VERSION } from '$lib/constants';
	import { progressOf } from '$lib/updates/machine';
	import { RELEASES_URL, releaseDate, type Release } from '$lib/updates/releases';
	import { updater } from '$lib/updates/updater.svelte';

	let {
		releases,
		selected,
		onchoose
	}: { releases: Release[]; selected: string; onchoose: (version: string) => void } = $props();

	const phase = $derived(updater.state);
	const updateVersion = $derived(updater.update?.version ?? null);

	/** The tag of a release: its text, and whether it is the strong (accent) one. */
	function tagOf(version: string): { text: string; strong: boolean } | null {
		if (version === updateVersion) {
			if (phase.kind === 'downloading')
				return { text: `Updating… ${Math.round(progressOf(phase) * 100)}%`, strong: true };
			if (phase.kind === 'installing') return { text: 'Installing…', strong: true };
			if (phase.kind === 'ready') return { text: 'Downloaded', strong: true };
			return { text: 'Available', strong: true };
		}
		// The installed version leads unless an update has the accent tag.
		if (version === APP_VERSION) return { text: 'Installed', strong: updateVersion === null };
		if (version === updater.updatedFrom) return { text: 'Updated from', strong: false };
		return null;
	}
</script>

<ul class="flex flex-col">
	{#each releases as r (r.version)}
		{@const tag = tagOf(r.version)}
		{@const current = r.version === selected}
		<li>
			<button
				type="button"
				class="flex w-full flex-col gap-0.5 rounded-md border-l-2 px-3 py-2.5 text-left {current
					? 'border-primary bg-muted'
					: 'border-transparent hover:bg-muted/50'}"
				aria-current={current ? 'true' : undefined}
				onclick={() => onchoose(r.version)}
			>
				<span class="flex items-center gap-2">
					<span class="font-medium">{r.version}</span>
					<span class="text-sm whitespace-nowrap text-muted-foreground">{releaseDate(r)}</span>
					{#if tag}
						<span
							class="ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs whitespace-nowrap {tag.strong
								? 'bg-primary/20 text-primary'
								: 'border border-border text-muted-foreground'}">{tag.text}</span
						>
					{/if}
				</span>
				<span class="text-sm text-foreground/80">{r.summary}</span>
			</button>
		</li>
	{/each}
</ul>
{#if RELEASES_URL}
	<p class="px-3 pt-4 text-xs text-muted-foreground">
		Older releases are on the GitHub releases page.
	</p>
{/if}
