<script lang="ts">
	/** Kit number field: the app's NumberField, a number between − and + step buttons (reduced: no empty value). */
	import { Minus, Plus } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		value = $bindable(0),
		min = -Infinity,
		max = Infinity,
		step = 1,
		label = '',
		size = 'sm',
		state = 'normal',
		width = 64
	}: {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		label?: string;
		size?: 'sm' | 'default';
		state?: string;
		width?: number;
	} = $props();

	const disabled = $derived(state === 'disabled');
	const decimals = $derived(String(step).split('.')[1]?.length ?? 0);
	const clamp = (n: number) => Math.min(max, Math.max(min, Number(n.toFixed(decimals))));
	function commit(e: Event & { currentTarget: HTMLInputElement }) {
		const typed = Number(e.currentTarget.value.trim().replace(',', '.'));
		if (Number.isFinite(typed)) value = clamp(typed);
		e.currentTarget.value = String(value);
	}
</script>

<div class="flex items-center gap-2">
	{#if label}<span class="text-xs text-muted-foreground">{label}</span>{/if}
	<Button
		variant="outline"
		{size}
		aria-label="Decrease"
		disabled={disabled || value <= min}
		onclick={() => (value = clamp(value - step))}
	>
		<Minus />
	</Button>
	<input
		type="text"
		inputmode="decimal"
		autocomplete="off"
		value={String(value)}
		onchange={commit}
		{disabled}
		aria-label={label || 'Value'}
		style="width: {width}px"
		class="rounded-md bg-transparent px-1 py-0.5 text-center text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 {state ===
		'hovered'
			? 'bg-muted'
			: ''}"
	/>
	<Button
		variant="outline"
		{size}
		aria-label="Increase"
		disabled={disabled || value >= max}
		onclick={() => (value = clamp(value + step))}
	>
		<Plus />
	</Button>
</div>
