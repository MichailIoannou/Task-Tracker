<script lang="ts">
	/** Kit dropdown: a single choice from a list. */
	let {
		value = $bindable(''),
		options,
		label = '',
		state = 'normal'
	}: {
		value?: string;
		options: { value: string; label: string }[];
		label?: string;
		state?: string;
	} = $props();
</script>

<label
	class="inline-flex items-center gap-2 text-xs {state === 'disabled'
		? 'pointer-events-none opacity-50'
		: ''}"
>
	{#if label}<span class="text-muted-foreground">{label}</span>{/if}
	<select
		bind:value
		class="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
	>
		{#each options as o (o.value)}
			<option value={o.value}>{o.label}</option>
		{/each}
	</select>
</label>
