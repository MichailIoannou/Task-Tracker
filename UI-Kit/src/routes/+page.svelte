<script lang="ts">
	import { onMount } from 'svelte';
	import {
		DEFAULT_KIT,
		WORKING_KIT,
		isDeletableKit,
		isFallback,
		renderIssue,
		summarize
	} from '$lib/kit/bundle';
	import {
		checkKitFile,
		copyFromDefault,
		exportKit,
		writeBundle,
		type Written
	} from '$lib/kit/kitFiles';
	import {
		defaultKit,
		filesOf,
		initKitFiles,
		kitDirs,
		loadKit,
		type LoadedKit
	} from '$lib/kit/loader';
	import { deleteKit, KitStore } from '$lib/kit/store.svelte';
	import { colorsCss, fontsCss } from '$lib/kit/themeCss';
	import type { KitValues, Mode, Scheme } from '$lib/kit/types';
	import ColorsTab from '$lib/showcase/ColorsTab.svelte';
	import ComponentsTab from '$lib/showcase/ComponentsTab.svelte';
	import FontsTab from '$lib/showcase/FontsTab.svelte';
	import Safe from '$lib/showcase/Safe.svelte';
	import { setKitContext } from '$lib/showcase/context';
	import { controlsOf, surfaces, type Surface, type Ui } from '$lib/showcase/ui';

	const SAFE_KEY = 'kit-safe-controls';
	const ACTIVE_KEY = 'kit-active';
	const SUMMARY_KEY = 'kit-import-summary';
	/** Files just written: after the reload, the page waits until Vite's globs list them. */
	const PENDING_KEY = 'kit-pending-files';
	const MAX_TRIES = 10;
	const tabs = [
		{ id: 'fonts', label: 'Fonts' },
		{ id: 'colors', label: 'Colors' },
		{ id: 'buttons', label: 'Buttons' },
		{ id: 'panels', label: 'Panels' },
		{ id: 'special', label: 'Special components' }
	];
	const tabFile: Record<string, keyof KitValues | undefined> = { fonts: 'fonts', colors: 'colors' };

	let kit = $state.raw<LoadedKit>();
	let store = $state<KitStore>();
	let loadError = $state('');
	/** The default kit, loaded when the chosen kit fails to load at all, so the controls still draw. */
	let rescue = $state.raw<LoadedKit>();
	// Safety switch (also `?safe=1`): draws the showcase's own controls (header, kit management, row controls)
	// with the default kit's components and colours (`.kit-safe`); the rows' showcase column still shows the
	// loaded kit. The switch itself is always the default kit's Toggle in default colours, so a kit with a
	// broken toggle or unreadable colours can always turn it on.
	let safe = $state(false);
	// The kit shown: `kits/kit`, an imported `kits/<slug>`, or the default kit (read-only). Kit management is drawn
	// with kit controls inside a boundary that falls back to the default kit's, so a broken kit cannot lock you
	// out of switching away from it.
	// Known once the kit files are read (at run time in a built showcase, see `initKitFiles`).
	let dirs = $state<string[]>([]);
	let active = $state(WORKING_KIT);
	let kitError = $state('');
	let busy = $state(false);
	/** What the last import was missing (kept over the reload that shows the new kit). */
	let summary = $state<{ name: string; dir: string; lines: string[]; ignored: string[] } | null>(
		null
	);
	let waiting = $state('');
	let fileInput = $state<HTMLInputElement>();

	let tab = $state('fonts');
	let query = $state('');
	let dark = $state(true);
	let scheme = $state<Scheme>('nord');
	let surface = $state<Surface>('page');
	let showIssues = $state(false);

	/** Kit components that threw while rendering (name -> message): fallbacks like the load issues. */
	let renderFailed = $state<Record<string, string>>({});
	const issues = $derived([
		...(kit?.issues ?? []),
		...Object.entries(renderFailed).map(([name, m]) => renderIssue(name, m))
	]);
	async function load() {
		loadError = '';
		renderFailed = {};
		try {
			kit = await loadKit(active);
			store = new KitStore(kit.values, kit.dir);
		} catch (e) {
			loadError = e instanceof Error ? e.message : String(e);
			kit = undefined;
			rescue ??= await loadKit(DEFAULT_KIT).catch(() => undefined);
		}
	}
	/**
	 * A reload right after a write can outrun Vite's watcher, so the new files are not in the globs yet: reload
	 * again (up to MAX_TRIES), then say so instead of silently showing another kit. True while waiting.
	 */
	function awaitPending(): boolean {
		let pending: (Written & { tries: number }) | null = null;
		try {
			pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null');
		} catch {
			/* no pending write */
		}
		if (!pending) return false;
		const seen = filesOf(pending.dir);
		const missing = pending.files.filter((f) => !seen.includes(f));
		if (!missing.length) {
			sessionStorage.removeItem(PENDING_KEY);
			return false;
		}
		if (pending.tries < MAX_TRIES) {
			sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...pending, tries: pending.tries + 1 }));
			waiting = `Waiting for Vite to pick up the new files in ${pending.dir}/…`;
			setTimeout(() => location.reload(), 300 * (pending.tries + 1));
			return true;
		}
		sessionStorage.removeItem(PENDING_KEY);
		kitError =
			`Vite does not see ${missing.length} written file${missing.length === 1 ? '' : 's'} in ` +
			`${pending.dir}/ (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', …' : ''}). ` +
			`Restart \`bun run dev\` (a built app needs a rebuild) to load them.`;
		return false;
	}
	onMount(async () => {
		await initKitFiles();
		dirs = kitDirs();
		const params = new URLSearchParams(location.search);
		safe = params.has('safe') || localStorage.getItem(SAFE_KEY) === '1';
		try {
			summary = JSON.parse(sessionStorage.getItem(SUMMARY_KEY) ?? 'null');
		} catch {
			summary = null;
		}
		if (awaitPending()) return;
		// Old folder names (`kit`, `default-kit`) of a stored choice or an old link.
		const old: Record<string, string> = { kit: WORKING_KIT, 'default-kit': DEFAULT_KIT };
		const asked = params.get('kit') ?? localStorage.getItem(ACTIVE_KEY) ?? WORKING_KIT;
		const wanted = old[asked] ?? asked;
		active = dirs.includes(wanted) ? wanted : WORKING_KIT;
		if (active !== wanted)
			kitError ||= `Kit ${wanted}/ not found (not in the project, or not seen by Vite); showing kits/kit/.`;
		load();
	});
	/** Picking a tab while searching ends the search (the tab bar shows no active tab during a search). */
	function pickTab(id: string) {
		tab = id;
		query = '';
	}
	function setSafe(on: boolean) {
		safe = on;
		localStorage.setItem(SAFE_KEY, on ? '1' : '0');
	}
	function switchKit(dir: string) {
		if (dir === active) return;
		active = dir;
		localStorage.setItem(ACTIVE_KEY, dir);
		load();
	}
	/** Runs a kit file operation; on success the page reloads, so Vite picks up the new kit files. */
	async function run(op: () => Promise<Written | void>) {
		busy = true;
		kitError = '';
		try {
			const written = await op();
			if (written) sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...written, tries: 0 }));
			location.reload();
		} catch (e) {
			kitError = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			busy = false;
		}
	}
	async function importFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		const check = checkKitFile(await file.text());
		if (!check.ok) {
			kitError = `Import of ${file.name} failed: ${check.error}`;
			return;
		}
		const dir = `kits/${check.slug}`;
		if (dirs.includes(dir) && !confirm(`Replace the kit in ${dir}/ with ${file.name}?`)) return;
		await run(async () => {
			const written = await writeBundle(check.bundle, check.slug);
			const lines = summarize(check.missing.filter(isFallback));
			const ignored = summarize(check.missing.filter((i) => !isFallback(i)));
			sessionStorage.setItem(
				SUMMARY_KEY,
				JSON.stringify({ name: check.bundle.name, dir, lines, ignored })
			);
			localStorage.setItem(ACTIVE_KEY, dir);
			return written;
		}).catch(() => {});
	}
	async function removeKit() {
		if (!confirm(`Delete the kit ${active}/? This cannot be undone.`)) return;
		const dir = active;
		await run(async () => {
			await deleteKit(dir);
			localStorage.setItem(ACTIVE_KEY, WORKING_KIT);
		}).catch(() => {});
	}
	function closeSummary() {
		summary = null;
		sessionStorage.removeItem(SUMMARY_KEY);
	}
	setKitContext({
		get kit() {
			return kit;
		},
		get safe() {
			return safe;
		},
		get issues() {
			return issues;
		},
		get renderFailed() {
			return renderFailed;
		},
		failed: (name, e) => {
			const m = e instanceof Error ? e.message : String(e);
			if (renderFailed[name] !== m) renderFailed[name] = m;
		},
		copy: async (name) => {
			const k = kit;
			if (k) await run(() => copyFromDefault(k, name, issues));
		}
	});

	$effect(() => {
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
		document.documentElement.dataset.scheme = scheme;
	});
	$effect(() => store?.persist());

	const mode: Mode = $derived(dark ? 'dark' : 'light');
	const searching = $derived(query.trim().length > 0);
	const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
	const byTab = $derived(
		Object.fromEntries(
			tabs.map((t) => [
				t.id,
				(kit?.required ?? []).filter((e) => e.category === t.id && (!searching || match(e.name)))
			])
		)
	);
	const shownTabs = $derived(
		searching ? tabs.filter((t) => byTab[t.id].length) : tabs.filter((t) => t.id === tab)
	);
	/** The showcase's own controls (kit or, with the safety switch, default kit). */
	const ui = $derived<Ui | undefined>(kit ? controlsOf(kit, safe) : undefined);
	/** The default kit's controls: the fallback of every boundary, and the controls when no kit loaded. */
	const defaultUi = $derived((kit ?? rescue) ? controlsOf((kit ?? rescue)!, true) : undefined);
	const chrome = $derived(ui ?? defaultUi);
	const SafeToggle = $derived((kit ?? rescue)?.defaults['control.Toggle']);
	const kitOptions = $derived(
		dirs.map((d) => ({
			value: d,
			label: d === DEFAULT_KIT ? `${d} (read-only)` : d
		}))
	);
	// `.kit-safe` always gets the default kit's colours: the safety switch's area, and with it on, all controls.
	const safeCss =
		colorsCss(defaultKit.values.colors, '.kit-safe') +
		'.kit-safe { color: var(--foreground); background-color: var(--background) }';
	const themeCss = $derived(
		(store ? colorsCss(store.draft.colors) + fontsCss(store.draft.fonts) : '') + safeCss
	);
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html `<style id="kit-values">${themeCss}</style>`}
</svelte:head>

<div class="flex min-h-screen flex-col">
	<header
		class="sticky top-0 z-10 flex flex-wrap items-center gap-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur {safe
			? 'kit-safe'
			: ''}"
	>
		<h1 class="text-lg font-semibold">UI Kit</h1>
		{#if chrome}
			<Safe ui={chrome} fallback={defaultUi}>
				{#snippet children(c: Ui)}
					{#if ui}
						<c.TextField bind:value={query} placeholder="Search elements by name" class="w-64" />
						<c.Dropdown
							label="Scheme"
							bind:value={scheme}
							options={[
								{ value: 'nord', label: 'Nord' },
								{ value: 'catppuccin', label: 'Catppuccin' },
								{ value: 'islands', label: 'Islands' }
							]}
						/>
						<c.Toggle bind:checked={dark} label="Dark" />
						<c.Dropdown
							label="Background"
							bind:value={surface}
							options={[
								{ value: 'page', label: 'Page' },
								{ value: 'panel', label: 'Panel' },
								{ value: 'timeline', label: 'Timeline' }
							]}
						/>
					{/if}
				{/snippet}
			</Safe>
			<div class="ml-auto flex flex-wrap items-center gap-2" data-kit-manage>
				<Safe ui={chrome} fallback={defaultUi}>
					{#snippet children(c: Ui)}
						<c.Dropdown label="Kit" options={kitOptions} bind:value={() => active, switchKit} />
						<c.Button
							size="sm"
							variant="outline"
							disabled={!kit || busy}
							onclick={() => kit && exportKit(kit).catch((e) => (kitError = String(e)))}
						>
							Export
						</c.Button>
						<c.Button
							size="sm"
							variant="outline"
							disabled={busy}
							onclick={() => fileInput?.click()}
						>
							Import…
						</c.Button>
						{#if isDeletableKit(active)}
							<c.Button size="sm" variant="outline" disabled={busy} onclick={removeKit}>
								Delete kit
							</c.Button>
						{/if}
					{/snippet}
				</Safe>
				<!-- The file chooser behind Import (never visible). -->
				<input
					bind:this={fileInput}
					type="file"
					accept=".json,application/json"
					class="hidden"
					onchange={importFile}
				/>
				<!-- Always the default kit's Toggle in default colours: it must work when the kit's do not. -->
				<span
					class="kit-safe rounded-md px-2 py-1"
					title="Draw the showcase's own controls with the default kit"
					data-safe-switch
				>
					{#if SafeToggle}
						<SafeToggle label="Safe controls (default kit)" bind:checked={() => safe, setSafe} />
					{/if}
				</span>
			</div>
		{/if}
	</header>
	{#if kitError}<p class="mx-4 mt-3 text-sm text-destructive">{kitError}</p>{/if}
	{#if waiting}<p class="mx-4 mt-3 text-sm text-muted-foreground">{waiting}</p>{/if}
	{#if summary}
		<div class="mx-4 mt-3 rounded-md border border-border bg-muted/40 p-3 text-sm">
			<div class="flex items-center gap-3">
				<span class="font-medium">
					Imported "{summary.name}" into {summary.dir}/:
					{summary.lines.length
						? `${summary.lines.length} element${summary.lines.length === 1 ? '' : 's'} missing, using default`
						: 'complete, nothing missing'}
				</span>
				{#if chrome}
					<Safe ui={chrome} fallback={defaultUi}>
						{#snippet children(c: Ui)}
							<c.Button size="sm" variant="ghost" class="ml-auto" onclick={closeSummary}>
								Close
							</c.Button>
						{/snippet}
					</Safe>
				{/if}
			</div>
			{#if summary.lines.length}
				<ul class="mt-2 max-h-48 overflow-auto font-mono text-xs">
					{#each summary.lines as l (l)}<li>{l}</li>{/each}
				</ul>
			{/if}
			{#if summary.ignored?.length}
				<p class="mt-2 text-xs text-muted-foreground">Ignored (unknown element names):</p>
				<ul class="font-mono text-xs text-muted-foreground">
					{#each summary.ignored as l (l)}<li>{l}</li>{/each}
				</ul>
			{/if}
		</div>
	{/if}

	{#if loadError}
		<p class="m-4 text-destructive">Kit failed to load: {loadError}</p>
	{:else if !kit || !store || !ui}
		<p class="m-4 text-muted-foreground">Loading kit…</p>
	{:else}
		{#if issues.length}
			{@const lines = summarize(issues.filter(isFallback))}
			{@const ignored = summarize(issues.filter((i) => !isFallback(i)))}
			<div class="mx-4 mt-3 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm">
				<Safe {ui} fallback={defaultUi}>
					{#snippet children(c: Ui)}
						<c.Button
							size="sm"
							variant="ghost"
							class="h-auto px-1 font-medium whitespace-normal"
							onclick={() => (showIssues = !showIssues)}
						>
							{lines.length} element{lines.length === 1 ? '' : 's'} of {kit?.dir}/ fell back to the
							default kit
							{showIssues ? '▾' : '▸'}
						</c.Button>
					{/snippet}
				</Safe>
				{#if showIssues}
					<ul class="mt-2 font-mono text-xs">
						{#each lines as l (l)}<li>{l}</li>{/each}
					</ul>
					{#if ignored.length}
						<p class="mt-2 text-xs">Ignored (unknown element names in the kit manifest):</p>
						<ul class="font-mono text-xs">
							{#each ignored as l (l)}<li>{l}</li>{/each}
						</ul>
					{/if}
				{/if}
			</div>
		{/if}
		{#if store.error}<p class="mx-4 mt-3 text-sm text-destructive">{store.error}</p>{/if}

		<div class="flex items-center gap-4 px-4 pt-3">
			<div class={safe ? 'kit-safe rounded-md' : ''}>
				<Safe {ui} fallback={defaultUi}>
					{#snippet children(c: Ui)}
						<c.Tabs
							bind:active={() => (searching ? '' : tab), pickTab}
							tabs={tabs.map((t) => ({ ...t, count: searching ? byTab[t.id].length : 0 }))}
						/>
					{/snippet}
				</Safe>
			</div>
		</div>

		{#each shownTabs as t (t.id)}
			{@const file = tabFile[t.id]}
			<!-- Component tabs share values/components.json: their Save all writes only this tab's elements. -->
			{@const paths = file
				? null
				: (kit.required ?? [])
						.filter((e) => e.category === t.id && store?.draft.components[e.name])
						.map((e) => ['components', e.name])}
			{@const tabDirty = file ? store.fileDirty(file) : store.dirty(paths ?? [])}
			<section class="px-4 py-3">
				<div class="mb-2 flex items-center gap-3">
					<h2 class="text-xl font-semibold">{t.label}</h2>
					<!-- The default kit is read-only: no Save. -->
					{#if (file || paths?.length) && kit.dir !== DEFAULT_KIT}
						<span class={safe ? 'kit-safe rounded-md' : ''}>
							<Safe {ui} fallback={defaultUi}>
								{#snippet children(c: Ui)}
									<c.Button
										size="sm"
										disabled={!tabDirty}
										onclick={() => (file ? store?.saveFile(file) : store?.saveRow(paths ?? []))}
									>
										Save all
									</c.Button>
								{/snippet}
							</Safe>
						</span>
						{#if tabDirty}<span class="text-xs text-primary">unsaved changes</span>{/if}
						<span class="text-xs text-muted-foreground"
							>writes {kit.dir}/values/{file ?? 'components'}.json</span
						>
					{/if}
				</div>
				<div class="rounded-lg border border-border">
					<div
						class="grid grid-cols-[minmax(220px,1.2fr)_minmax(160px,0.7fr)_minmax(200px,1fr)_minmax(260px,1.2fr)] gap-4 border-b border-border px-3 py-2 text-xs text-muted-foreground"
					>
						<span>Showcase</span><span>Name</span><span>Description</span><span>Controls</span>
					</div>
					{#if t.id === 'fonts'}
						<FontsTab elements={byTab.fonts} {store} {ui} surface={surfaces[surface]} {searching} />
					{:else if t.id === 'colors'}
						<ColorsTab
							elements={byTab.colors}
							{store}
							{ui}
							surface={surfaces[surface]}
							{scheme}
							{mode}
						/>
					{:else if byTab[t.id].length}
						<ComponentsTab elements={byTab[t.id]} {kit} {store} {ui} surface={surfaces[surface]} />
					{:else}
						<p class="p-4 text-sm text-muted-foreground">No elements in this category yet.</p>
					{/if}
				</div>
			</section>
		{/each}
		{#if searching && !shownTabs.length}
			<p class="p-4 text-sm text-muted-foreground">No element matches “{query}”.</p>
		{/if}
	{/if}
</div>
