<script lang="ts">
	/** Kit toggle: the app's Switch with an optional label. `state` 'disabled' greys it out. */
	import { Switch } from '$lib/components/ui/switch';

	let {
		checked = $bindable(false),
		label = '',
		state = 'normal'
	}: { checked?: boolean; label?: string; state?: string } = $props();
	const id = `toggle-${Math.random().toString(36).slice(2)}`;
</script>

<span
	class="inline-flex items-center gap-2 text-sm {state === 'disabled'
		? 'pointer-events-none opacity-50'
		: ''}"
>
	<Switch {checked} labelledby={id} onchange={(on) => (checked = on)} />
	{#if label}<span {id}>{label}</span>{/if}
</span>
