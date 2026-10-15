<script lang="ts">
	/**
	 * Component rows: live demo, name, description, state controls (demo props, not saved) and design controls
	 * (values/components.json, saved per row or per tab). The expanded row shows every visual state side by side.
	 */
	import type { AnyComponent, ElementDef, LoadedKit } from '$lib/kit/loader';
	import type { KitStore } from '$lib/kit/store.svelte';
	import type { ValuePath } from '$lib/kit/types';
	import { getKitContext } from './context';
	import Field from './Field.svelte';
	import Row from './Row.svelte';
	import { initialState, specs } from './specs';
	import type { Ui } from './ui';

	let {
		elements,
		kit,
		store,
		ui,
		surface
	}: { elements: ElementDef[]; kit: LoadedKit; store: KitStore; ui: Ui; surface: string } =
		$props();

	const ctx = getKitContext();
	let demo = $state(initialState());
	let visual = $state<Record<string, string>>({});
	/** Per animated element: bumped by its Replay button, passed as the `replay` prop. */
	let replays = $state<Record<string, number>>({});

	const dropdownOptions = [
		{ value: 'a', label: 'Option A' },
		{ value: 'b', label: 'Option B' }
	];
	const tabList = [
		{ id: 'one', label: 'One' },
		{ id: 'two', label: 'Two' },
		{ id: 'three', label: 'Three' }
	];
	const valueBound = [
		'control.SliderNumber',
		'control.NumberField',
		'control.ColorPicker',
		'control.TextField'
	];
	const pathOf = (name: string): ValuePath => ['components', name];
	/** Design values + this row's demo props + its chosen visual state (+ replay count if animated). */
	const propsOf = (name: string): Record<string, unknown> => ({
		...(store.draft.components[name] ?? {}),
		...demo[name],
		state: visual[name] ?? 'normal',
		...(specs[name]?.animated ? { replay: replays[name] ?? 0 } : {})
	});
</script>

<!-- Controls bind their value to the demo state, so using the live control moves its state control too. -->
{#snippet live(name: string, C: AnyComponent, p: Record<string, unknown>)}
	{#if name === 'control.Toggle'}
		<C {...p} bind:checked={demo[name].checked} />
	{:else if name === 'control.Dropdown'}
		<C {...p} options={dropdownOptions} bind:value={demo[name].value} />
	{:else if name === 'control.Tabs'}
		<C {...p} tabs={tabList} bind:active={demo[name].active} />
	{:else if valueBound.includes(name)}
		<C {...p} bind:value={demo[name].value} />
	{:else}
		<C {...p} />
	{/if}
{/snippet}

{#snippet labelled(label: string, name: string, C: AnyComponent, p: Record<string, unknown>)}
	<div class="flex flex-col items-start gap-1">
		<span class="text-xs text-muted-foreground">{label}</span>
		{@render live(name, C, p)}
	</div>
{/snippet}

{#each elements as el (el.name)}
	{@const C = kit.components[el.name]}
	{@const D = kit.defaults[el.name]}
	{@const spec = specs[el.name]}
	{@const hasDesign = !!spec && Object.keys(spec.design).length > 0}
	{@const path = pathOf(el.name)}
	<Row
		{el}
		{ui}
		{surface}
		source={kit.source[el.name]}
		dirty={hasDesign && store.dirty([path])}
		onreset={hasDesign ? () => store.reset([path]) : undefined}
		onsave={hasDesign ? () => store.saveRow([path]) : undefined}
	>
		{#snippet showcase()}
			{#if C}
				<!-- A component that fails while rendering is treated as missing: the default is shown. -->
				<!-- The failure is recorded as a fallback: the row's name cell and the banner list it. -->
				<svelte:boundary onerror={(e) => ctx?.failed(el.name, e)}>
					{@render live(el.name, C, propsOf(el.name))}
					{#snippet failed(error)}
						<p class="mb-1 text-xs text-destructive">
							Render failed ({error instanceof Error ? error.message : 'error'}), showing default
						</p>
						{#if D}{@render live(el.name, D, propsOf(el.name))}{/if}
					{/snippet}
				</svelte:boundary>
			{:else}
				<p class="text-xs text-destructive">Missing in both kits</p>
			{/if}
		{/snippet}
		{#snippet controls()}
			{#if spec}
				{#if spec.animated}
					<div>
						<ui.Button
							size="sm"
							variant="outline"
							onclick={() => (replays[el.name] = (replays[el.name] ?? 0) + 1)}>Replay</ui.Button
						>
					</div>
				{/if}
				{#if spec.states.length > 1}
					<ui.Dropdown
						label="Shown state"
						options={spec.states.map((s) => ({ value: s, label: s }))}
						bind:value={() => visual[el.name] ?? 'normal', (v: string) => (visual[el.name] = v)}
					/>
				{/if}
				{#each Object.entries(spec.state) as [k, f] (k)}
					<Field {f} {ui} bind:value={demo[el.name][k]} />
				{/each}
				{#if hasDesign && store.draft.components[el.name]}
					<p class="mt-1 text-xs font-medium text-muted-foreground">Design</p>
					{#each Object.entries(spec.design) as [k, f] (k)}
						<Field {f} {ui} bind:value={store.draft.components[el.name][k]} />
					{/each}
				{/if}
			{/if}
		{/snippet}
		{#snippet states()}
			<!-- A kit component that failed to render shows its states with the default. -->
			{@const S = ctx?.renderFailed[el.name] ? (D ?? C) : C}
			{#if S}
				<div class="flex flex-wrap items-start gap-6">
					{#each spec?.states ?? ['normal'] as s (s)}
						{@render labelled(s, el.name, S, { ...propsOf(el.name), state: s })}
					{/each}
				</div>
				{#if spec?.each && spec.state[spec.each]?.kind === 'choice'}
					{@const key = spec.each}
					{@const f = spec.state[key]}
					<div class="mt-3 flex flex-wrap items-start gap-6">
						{#each f.kind === 'choice' ? f.options : [] as o (o.value)}
							{@render labelled(o.label, el.name, S, {
								...propsOf(el.name),
								state: 'normal',
								[key]: o.value
							})}
						{/each}
					</div>
				{/if}
			{/if}
		{/snippet}
	</Row>
{/each}
