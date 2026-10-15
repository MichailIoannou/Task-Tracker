<script lang="ts">
	/**
	 * Kit slider + number field: both edit the same value. `numberField` false leaves only the slider (the
	 * showcase pairs it with the kit's NumberField).
	 */
	let {
		value = $bindable(0),
		min = 0,
		max = 100,
		step = 1,
		label = '',
		unit = '',
		state = 'normal',
		width = 112,
		numberField = true
	}: {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		label?: string;
		unit?: string;
		state?: string;
		/** Slider width in px. */
		width?: number;
		numberField?: boolean;
	} = $props();
</script>

<label
	class="flex items-center gap-2 text-xs {state === 'disabled'
		? 'pointer-events-none opacity-50'
		: ''}"
>
	{#if label}<span class="w-20 shrink-0 text-muted-foreground">{label}</span>{/if}
	<input
		type="range"
		{min}
		{max}
		{step}
		bind:value
		style="width: {width}px"
		class="accent-primary"
	/>
	{#if numberField}
		<input
			type="number"
			{min}
			{max}
			{step}
			bind:value
			class="h-7 w-20 rounded-md border border-input bg-transparent px-2 text-xs"
		/>
	{/if}
	{#if unit}<span class="text-muted-foreground">{unit}</span>{/if}
</label>
