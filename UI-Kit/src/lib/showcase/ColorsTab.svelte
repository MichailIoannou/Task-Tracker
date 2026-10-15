<script lang="ts">
	import { themeValueNames } from '$lib/kit/bundle';
	import { contrast } from '$lib/kit/contrast';
	import type { ElementDef } from '$lib/kit/loader';
	import type { KitStore } from '$lib/kit/store.svelte';
	import type { Mode, Scheme, ThemeColors, ValuePath } from '$lib/kit/types';
	import Field from './Field.svelte';
	import Row from './Row.svelte';
	import type { Ui } from './ui';

	let {
		elements,
		store,
		ui,
		surface,
		scheme,
		mode
	}: {
		elements: ElementDef[];
		store: KitStore;
		ui: Ui;
		surface: string;
		scheme: Scheme;
		mode: Mode;
	} = $props();

	/** For each role: the background it is drawn on / the text drawn on it, and the minimum ratio (0 = no warning). */
	const pairs: Record<string, [bg: string, fg: string, min: number]> = {
		background: ['background', 'foreground', 4.5],
		foreground: ['background', 'foreground', 4.5],
		card: ['card', 'card-foreground', 4.5],
		'card-foreground': ['card', 'card-foreground', 4.5],
		popover: ['popover', 'popover-foreground', 4.5],
		'popover-foreground': ['popover', 'popover-foreground', 4.5],
		primary: ['primary', 'primary-foreground', 4.5],
		'primary-foreground': ['primary', 'primary-foreground', 4.5],
		secondary: ['secondary', 'secondary-foreground', 4.5],
		'secondary-foreground': ['secondary', 'secondary-foreground', 4.5],
		muted: ['muted', 'foreground', 4.5],
		'muted-foreground': ['background', 'muted-foreground', 4.5],
		accent: ['accent', 'accent-foreground', 4.5],
		'accent-foreground': ['accent', 'accent-foreground', 4.5],
		destructive: ['background', 'destructive', 3],
		border: ['background', 'border', 0],
		input: ['background', 'input', 0],
		ring: ['background', 'ring', 3]
	};
	const schemes: Scheme[] = ['nord', 'catppuccin', 'islands'];
	const modes: Mode[] = ['dark', 'light'];

	type Cell = { bg: string; fg: string; min: number; value?: string };
	/** The colors.json key of a single theme value (`color.hint` -> `hintMix`), else undefined. */
	const themeKey = (name: string) =>
		Object.entries(themeValueNames).find(([, n]) => n === name)?.[0] as
			'swatchOn10' | 'oneTagDark' | 'oneTagLight' | 'hintMix' | 'radius' | undefined;
	function cell(name: string, t: ThemeColors): Cell {
		const tk = themeKey(name);
		if (tk === 'swatchOn10') return { bg: t.swatches.nord10, fg: t.swatchOn10, min: 4.5 };
		if (tk) {
			const unit = tk === 'hintMix' ? '%' : tk === 'radius' ? 'rem' : '';
			return { bg: t.roles.background, fg: '', min: 0, value: `${t[tk]}${unit}` };
		}
		if (name.startsWith('color.swatch.')) {
			const k = name.slice(13);
			const n = Number(k.slice(4));
			return n >= 7
				? { bg: t.swatches[k], fg: t.swatchText[k], min: 4.5 }
				: { bg: t.swatches[k], fg: t.roles.foreground, min: 0 };
		}
		const [bg, fg, min] = pairs[name.slice(6)] ?? ['background', name.slice(6), 0];
		return { bg: t.roles[bg], fg: t.roles[fg], min };
	}
	function pathsOf(name: string): ValuePath[] {
		const base = ['colors', scheme, mode];
		const tk = themeKey(name);
		if (tk) return [[...base, tk]];
		if (!name.startsWith('color.swatch.')) return [[...base, 'roles', name.slice(6)]];
		const k = name.slice(13);
		return Number(k.slice(4)) >= 7
			? [
					[...base, 'swatches', k],
					[...base, 'swatchText', k]
				]
			: [[...base, 'swatches', k]];
	}
	const groupOf = (el: ElementDef) => el.description.match(/Role: (\w+)/)?.[1] ?? 'other';
	const groups = $derived([...new Set(elements.map(groupOf))]);
	const theme = $derived(store.draft.colors[scheme][mode]);
</script>

{#snippet swatch(c: Cell, label: string)}
	{@const ratio = contrast(c.bg, c.fg)}
	<div class="flex items-center gap-3">
		<div
			class="flex h-12 w-24 shrink-0 items-center justify-center rounded-md border border-border text-sm font-medium"
			style="background: {c.bg}; color: {c.fg}{c.value?.endsWith('rem')
				? `; border-radius: ${c.value}`
				: ''}"
		>
			Aa
		</div>
		<div class="flex flex-col font-mono text-xs">
			<span>{label}</span>
			<span>{c.value ?? `${c.bg}${c.fg ? ` / ${c.fg}` : ''}`}</span>
			{#if c.value !== undefined}
				<span class="text-muted-foreground">theme value</span>
			{:else if ratio !== null}
				<span
					class={c.min && ratio < c.min
						? 'font-semibold text-destructive'
						: 'text-muted-foreground'}
				>
					{ratio.toFixed(2)}:1{c.min && ratio < c.min ? ` ⚠ below ${c.min}:1` : ''}
				</span>
			{:else}
				<span class="text-muted-foreground">contrast n/a</span>
			{/if}
		</div>
	</div>
{/snippet}

{#each groups as group (group)}
	<h3 class="mt-4 mb-1 px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
		{group}
	</h3>
	{#each elements.filter((e) => groupOf(e) === group) as el (el.name)}
		{@const paths = pathsOf(el.name)}
		{@const key = paths[0][4]}
		<Row
			{el}
			{ui}
			{surface}
			dirty={store.dirty(paths)}
			onreset={() => store.reset(paths)}
			onsave={() => store.saveRow(paths)}
		>
			{#snippet showcase()}
				{@render swatch(cell(el.name, theme), `${scheme} ${mode}`)}
			{/snippet}
			{#snippet controls()}
				{@const tk = themeKey(el.name)}
				{#if tk === 'swatchOn10'}
					<ui.ColorPicker label="Text" bind:value={store.draft.colors[scheme][mode].swatchOn10} />
				{:else if tk === 'hintMix'}
					<Field
						f={{ kind: 'number', label: 'Muted text %', min: 0, max: 100, step: 1, unit: '%' }}
						{ui}
						bind:value={store.draft.colors[scheme][mode].hintMix}
					/>
				{:else if tk === 'radius'}
					<Field
						f={{ kind: 'number', label: 'Radius', min: 0, max: 2, step: 0.025, unit: 'rem' }}
						{ui}
						bind:value={store.draft.colors[scheme][mode].radius}
					/>
				{:else if tk}
					<ui.TextField bind:value={store.draft.colors[scheme][mode][tk]} />
				{:else if paths[0][3] === 'roles'}
					<ui.ColorPicker label="Value" bind:value={store.draft.colors[scheme][mode].roles[key]} />
				{:else}
					<ui.ColorPicker
						label="Value"
						bind:value={store.draft.colors[scheme][mode].swatches[key]}
					/>
					{#if paths.length > 1}
						<ui.ColorPicker
							label="Text"
							bind:value={store.draft.colors[scheme][mode].swatchText[key]}
						/>
					{/if}
				{/if}
			{/snippet}
			{#snippet states()}
				<div class="grid grid-cols-3 gap-3">
					{#each schemes as s (s)}
						{#each modes as m (m)}
							{@render swatch(cell(el.name, store.draft.colors[s][m]), `${s} ${m}`)}
						{/each}
					{/each}
				</div>
			{/snippet}
		</Row>
	{/each}
{/each}
