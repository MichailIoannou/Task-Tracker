<script lang="ts">
	/** Kit colour picker: native colour well plus a hex field. */
	let {
		value = $bindable('#000000'),
		label = '',
		state = 'normal'
	}: { value?: string; label?: string; state?: string } = $props();
</script>

<label
	class="inline-flex items-center gap-2 text-xs {state === 'disabled'
		? 'pointer-events-none opacity-50'
		: ''}"
>
	{#if label}<span class="w-12 shrink-0 text-muted-foreground">{label}</span>{/if}
	<input
		type="color"
		bind:value
		class="h-7 w-9 cursor-pointer rounded-md border border-input bg-transparent p-0.5"
	/>
	<input
		type="text"
		bind:value
		spellcheck="false"
		class="h-7 w-24 rounded-md border border-input bg-transparent px-2 font-mono text-xs"
	/>
</label>
