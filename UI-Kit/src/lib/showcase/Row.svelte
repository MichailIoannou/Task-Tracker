<script lang="ts">
	/** One element row: a. live showcase, b. name (click to copy), c. description + app files, d. controls. */
	import type { Snippet } from 'svelte';
	import type { ElementDef } from '$lib/kit/loader';
	import { DEFAULT_KIT, summarize, usedFiles } from '$lib/kit/bundle';
	import { getKitContext } from './context';
	import Safe from './Safe.svelte';
	import type { Ui } from './ui';

	let {
		el,
		ui,
		surface,
		dirty = false,
		source,
		onreset,
		onsave,
		showcase,
		controls,
		states
	}: {
		el: ElementDef;
		ui: Ui;
		surface: string;
		dirty?: boolean;
		source?: string;
		onreset?: () => void;
		onsave?: () => void;
		showcase: Snippet;
		controls?: Snippet;
		states?: Snippet;
	} = $props();

	const ctx = getKitContext();
	/** Why this element is not the kit's own (missing name, file, values; failed load): the default is used. */
	const problems = $derived(
		summarize(ctx?.issues.filter((i) => i.name === el.name) ?? []).map((l) =>
			l.slice(el.name.length + 2)
		)
	);
	let copying = $state(false);
	let copyError = $state('');
	async function copyDefault() {
		copying = true;
		copyError = '';
		try {
			await ctx?.copy(el.name);
		} catch (e) {
			copyError = e instanceof Error ? e.message : String(e);
		} finally {
			copying = false;
		}
	}

	let copied = $state(false);
	let open = $state(false);
	let showFiles = $state(false);

	async function copy() {
		await navigator.clipboard.writeText(el.name);
		copied = true;
		setTimeout(() => (copied = false), 1200);
	}
</script>

<div
	class="grid grid-cols-[minmax(220px,1.2fr)_minmax(160px,0.7fr)_minmax(200px,1fr)_minmax(260px,1.2fr)] items-start gap-4 border-b border-border px-3 py-3 {dirty
		? 'bg-primary/5'
		: ''}"
	data-element={el.name}
>
	<div class="rounded-md border border-border p-3 {surface}">{@render showcase()}</div>
	<div class="flex flex-col gap-1 {ctx?.safe ? 'kit-safe rounded-md p-1' : ''}">
		<Safe {ui}>
			{#snippet children(c: Ui)}
				<c.Button
					variant="ghost"
					size="sm"
					class="h-auto justify-start px-1 py-0.5 text-left font-mono text-sm break-all whitespace-normal"
					title="Copy name"
					onclick={copy}
				>
					{el.name}
				</c.Button>
				<span class="text-xs text-muted-foreground">
					{copied ? 'copied' : 'click to copy'}{source === 'default' && !problems.length
						? ' · from default kit'
						: ''}
				</span>
				{#if problems.length}
					<div class="flex flex-col items-start gap-1" data-fallback>
						<span class="text-xs font-medium text-destructive">Not in this kit, using default</span>
						<ul class="text-xs break-words text-muted-foreground">
							{#each problems as p (p)}<li>{p}</li>{/each}
						</ul>
						{#if ctx?.kit && ctx.kit.dir !== DEFAULT_KIT}
							<!-- A broken kit Button cannot hide the fix: the safety switch draws it with the default kit. -->
							<c.Button size="sm" variant="outline" disabled={copying} onclick={copyDefault}>
								{copying ? 'Copying…' : 'Copy default into kit'}
							</c.Button>
						{/if}
						{#if copyError}<span class="text-xs text-destructive">{copyError}</span>{/if}
					</div>
				{/if}
				{#if dirty}<span class="text-xs font-medium text-primary">unsaved</span>{/if}
			{/snippet}
		</Safe>
	</div>
	<div class="text-sm">
		<p>{el.description}</p>
		<Safe {ui}>
			{#snippet children(c: Ui)}
				{#if usedFiles(el.usedIn).length}
					<c.Button
						variant="link"
						size="sm"
						class="mt-1 h-auto px-0 py-0 text-xs text-muted-foreground"
						onclick={() => (showFiles = !showFiles)}
					>
						Used in {usedFiles(el.usedIn).length} file{usedFiles(el.usedIn).length === 1 ? '' : 's'}
						{showFiles ? '▾' : '▸'}
					</c.Button>
					{#if showFiles}
						<ul class="mt-1 font-mono text-xs text-muted-foreground">
							{#each Object.entries(Array.isArray(el.usedIn) ? { '': el.usedIn } : el.usedIn) as [project, files] (project)}
								{#each files as f (f)}<li>{project ? `${project}: ` : ''}{f}</li>{/each}
							{/each}
						</ul>
					{/if}
				{:else}
					<p class="mt-1 text-xs text-muted-foreground">Not found in the app's files.</p>
				{/if}
			{/snippet}
		</Safe>
	</div>
	<div class="flex flex-col gap-2 {ctx?.safe ? 'kit-safe rounded-md p-1' : ''}">
		{@render controls?.()}
		<Safe {ui}>
			{#snippet children(c: Ui)}
				<div class="flex flex-wrap gap-2">
					{#if onsave && ctx?.kit?.dir !== DEFAULT_KIT}
						<c.Button size="sm" disabled={!dirty} onclick={onsave}>Save</c.Button>
						<c.Button size="sm" variant="outline" disabled={!dirty} onclick={onreset}
							>Reset</c.Button
						>
					{/if}
					{#if states}
						<c.Button size="sm" variant="ghost" onclick={() => (open = !open)}>
							{open ? 'Hide states' : 'All states'}
						</c.Button>
					{/if}
				</div>
			{/snippet}
		</Safe>
	</div>
	{#if states && open}
		<div class="col-span-4">{@render states()}</div>
	{/if}
</div>
