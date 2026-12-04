<script lang="ts" generics="T extends string">
	import { Button } from '$lib/components/ui/button';

	/** A quiet segmented control (Stats' Week / Month, Settings' Theme and Colour scheme): the chosen
	 * option is a filled segment inside one outline. */
	let {
		label,
		options,
		value = $bindable(),
		onchange,
		class: className = ''
	}: {
		/** The group's accessible name. */
		label: string;
		options: [value: T, label: string][];
		value: T;
		onchange?: (value: T) => void;
		class?: string;
	} = $props();

	function choose(v: T) {
		value = v;
		onchange?.(v);
	}
</script>

<div class="flex rounded-md border border-border p-0.5 {className}" role="group" aria-label={label}>
	{#each options as [v, text] (v)}
		<Button
			variant={value === v ? 'secondary' : 'ghost'}
			class="h-8 px-3"
			aria-pressed={value === v}
			onclick={() => choose(v)}>{text}</Button
		>
	{/each}
</div>
