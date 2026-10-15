<script lang="ts">
	import type { ElementDef } from '$lib/kit/loader';
	import type { KitStore } from '$lib/kit/store.svelte';
	import { fontStyle } from '$lib/kit/themeCss';
	import type { ValuePath } from '$lib/kit/types';
	import Field from './Field.svelte';
	import Row from './Row.svelte';
	import { surfaces, type Ui } from './ui';

	let {
		elements,
		store,
		ui,
		surface,
		searching
	}: { elements: ElementDef[]; store: KitStore; ui: Ui; surface: string; searching: boolean } =
		$props();

	const sample = 'The quick brown fox jumps over the lazy dog 0123456789';
	const familyOptions = [
		{ value: 'sans', label: 'Sans' },
		{ value: 'mono', label: 'Mono' }
	];
	const pathOf = (name: string): ValuePath =>
		name.startsWith('font.family.')
			? ['fonts', 'families', name.slice(12)]
			: name.startsWith('font.weight.')
				? ['fonts', 'weights', name.slice(12)]
				: ['fonts', 'scale', name.slice(5)];
	const scale = $derived(Object.keys(store.draft.fonts.scale));
</script>

{#if !searching}
	<div class="mb-4 rounded-lg border border-border p-4 {surface}">
		<h3 class="mb-2 text-xs text-muted-foreground">Scale</h3>
		{#each scale as step (step)}
			<div class="flex items-baseline gap-4">
				<span class="w-24 shrink-0 font-mono text-xs text-muted-foreground">{step}</span>
				<span style={fontStyle(store.draft.fonts, step)} class="truncate">{sample}</span>
			</div>
		{/each}
	</div>
{/if}

{#each elements as el (el.name)}
	{@const path = pathOf(el.name)}
	{#if path[1] === 'families'}
		{@const key = path[2]}
		<Row
			{el}
			{ui}
			{surface}
			dirty={store.dirty([path])}
			onreset={() => store.reset([path])}
			onsave={() => store.saveRow([path])}
		>
			{#snippet showcase()}
				<p style="font-family: {store.draft.fonts.families[key]}">{sample}</p>
			{/snippet}
			{#snippet controls()}
				<ui.TextField bind:value={store.draft.fonts.families[key]} />
			{/snippet}
		</Row>
	{:else if path[1] === 'weights'}
		{@const key = path[2]}
		<Row
			{el}
			{ui}
			{surface}
			dirty={store.dirty([path])}
			onreset={() => store.reset([path])}
			onsave={() => store.saveRow([path])}
		>
			{#snippet showcase()}
				<p style="font-weight: {store.draft.fonts.weights[key]}">{sample}</p>
			{/snippet}
			{#snippet controls()}
				<Field
					f={{ kind: 'number', label: 'Weight', min: 100, max: 900, step: 10 }}
					{ui}
					bind:value={store.draft.fonts.weights[key]}
				/>
			{/snippet}
		</Row>
	{:else if store.draft.fonts.scale[path[2]]}
		{@const step = path[2]}
		<Row
			{el}
			{ui}
			{surface}
			dirty={store.dirty([path])}
			onreset={() => store.reset([path])}
			onsave={() => store.saveRow([path])}
		>
			{#snippet showcase()}
				<p style={fontStyle(store.draft.fonts, step)}>{sample}</p>
			{/snippet}
			{#snippet controls()}
				<Field
					f={{ kind: 'number', label: 'Size', min: 0.5, max: 3, step: 0.0125, unit: 'rem' }}
					{ui}
					bind:value={store.draft.fonts.scale[step].size}
				/>
				<Field
					f={{ kind: 'number', label: 'Line height', min: 0.8, max: 2.5, step: 0.01 }}
					{ui}
					bind:value={store.draft.fonts.scale[step].lineHeight}
				/>
				<Field
					f={{ kind: 'number', label: 'Weight', min: 100, max: 900, step: 10 }}
					{ui}
					bind:value={store.draft.fonts.scale[step].weight}
				/>
				<ui.Dropdown
					label="Family"
					options={familyOptions}
					bind:value={store.draft.fonts.scale[step].family}
				/>
			{/snippet}
			{#snippet states()}
				<div class="grid grid-cols-3 gap-2">
					{#each Object.entries(surfaces) as [name, cls] (name)}
						<div class="rounded-md border border-border p-3 {cls}">
							<p class="mb-1 text-xs text-muted-foreground">{name}</p>
							<p style={fontStyle(store.draft.fonts, step)}>{sample}</p>
							<p style={fontStyle(store.draft.fonts, step)} class="text-muted-foreground">
								{sample}
							</p>
						</div>
					{/each}
				</div>
			{/snippet}
		</Row>
	{/if}
{/each}
