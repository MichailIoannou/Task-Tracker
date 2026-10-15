<script lang="ts">
	/**
	 * Kit tag picker: the app's TagPicker (task panel, quick add): the chosen tags as chips followed by a
	 * borderless input with a faint hint; while typing, a popover lists matching tags and "New <name>".
	 * Reduced: sample tags, the list shown when `open`. `state`: normal, hovered.
	 */
	let {
		tags = 'Work:nord8, Health:nord14',
		query = $bindable(''),
		open = true,
		state: visual = 'normal',
		chipRadius = 26,
		listWidth = 256
	}: {
		/** The chosen tags, `name:colour` comma-separated. */
		tags?: string;
		query?: string;
		open?: boolean;
		state?: string;
		chipRadius?: number;
		listWidth?: number;
	} = $props();

	const chosen = $derived(
		tags
			.split(',')
			.map((t) => t.trim().split(':'))
			.filter(([n]) => n)
	);
	const all = [
		['Work', 'nord8'],
		['Health', 'nord14'],
		['Reading', 'nord15'],
		['Errands', 'nord12']
	];
	const matches = $derived(all.filter(([n]) => n.toLowerCase().includes(query.toLowerCase())));
</script>

<div class="flex flex-col gap-1">
	<div
		class="flex min-h-8 w-72 cursor-text flex-wrap items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-muted {visual ===
		'hovered'
			? 'bg-muted'
			: ''}"
	>
		{#each chosen as [name, color], i (i)}
			<span
				class="inline-flex h-5 items-center px-2 text-xs font-medium"
				style="border-radius: {chipRadius}px; background-color: var(--color-{color}); color: var(--swatch-on-{color}, var(--swatch-on))"
				>{name}</span
			>
		{/each}
		<input
			bind:value={query}
			aria-label="Tags"
			placeholder="Add tag…"
			class="min-w-16 grow bg-transparent outline-none placeholder:text-hint"
		/>
	</div>
	{#if open}
		<div
			class="flex flex-col gap-2.5 rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
			style="width: {listWidth}px"
		>
			<p class="text-xs text-muted-foreground">Pick a tag or type a new one</p>
			<ul class="flex flex-col gap-0.5">
				{#each matches as [name, color] (name)}
					<li>
						<button
							type="button"
							class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left hover:bg-muted"
							><span class="size-2 rounded-full" style="background-color: var(--color-{color})"
							></span>{name}</button
						>
					</li>
				{/each}
				{#if query && !matches.some(([n]) => n.toLowerCase() === query.toLowerCase())}
					<li>
						<button
							type="button"
							class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-muted"
							>+ New “{query}”</button
						>
					</li>
				{/if}
			</ul>
		</div>
	{/if}
</div>
