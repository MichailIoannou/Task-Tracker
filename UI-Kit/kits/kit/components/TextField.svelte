<script lang="ts">
	/** Kit text field: the app's Input. */
	import { Input } from '$lib/components/ui/input';

	let {
		value = $bindable(''),
		placeholder = '',
		class: className = '',
		state = 'normal'
	}: { value?: string; placeholder?: string; class?: string; state?: string } = $props();
</script>

<Input bind:value {placeholder} class={className} disabled={state === 'disabled'} />
