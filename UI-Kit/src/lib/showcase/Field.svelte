<script lang="ts">
	/** One state or design control, drawn with the kit's own controls. */
	import { getKitContext } from './context';
	import type { Field } from './specs';
	import { controlsOf, type Ui } from './ui';

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let { f, ui, value = $bindable() }: { f: Field; ui: Ui; value: any } = $props();
	const ctx = getKitContext();
	/** The default kit's controls, drawn when a kit control fails while rendering. */
	const fallback = $derived(ctx?.kit ? controlsOf(ctx.kit, true) : ui);
</script>

<svelte:boundary>
	{@render field(ui)}
	{#snippet failed(error)}
		<span class="text-xs text-destructive">
			Control failed ({error instanceof Error ? error.message : 'error'}), default shown
		</span>
		{@render field(fallback)}
	{/snippet}
</svelte:boundary>

{#snippet field(c: Ui)}
	{#if f.kind === 'number'}
		<!-- A number: the kit's slider and the kit's number field, both bound to the same value. -->
		<div class="flex flex-wrap items-center gap-2">
			<c.SliderNumber
				label={f.label}
				min={f.min}
				max={f.max}
				step={f.step}
				numberField={false}
				bind:value
			/>
			<c.NumberField min={f.min} max={f.max} step={f.step} width={56} bind:value />
			{#if f.unit}<span class="text-xs text-muted-foreground">{f.unit}</span>{/if}
		</div>
	{:else if f.kind === 'choice'}
		<c.Dropdown label={f.label} options={f.options} bind:value />
	{:else if f.kind === 'bool'}
		<c.Toggle label={f.label} bind:checked={value} />
	{:else if f.kind === 'color'}
		<c.ColorPicker label={f.label} bind:value />
	{:else}
		<label class="flex items-center gap-2 text-xs">
			<span class="w-20 shrink-0 text-muted-foreground">{f.label}</span>
			<c.TextField bind:value class="h-7 text-xs" />
		</label>
	{/if}
{/snippet}
