<script lang="ts">
	import { isPhone } from '$lib/platform';

	/** Named by the element `labelledby` points at, or by `label` when the visible text is too short to stand alone. */
	let {
		checked,
		labelledby,
		label,
		disabled = false,
		onchange
	}: {
		checked: boolean;
		labelledby?: string;
		label?: string;
		disabled?: boolean;
		onchange: (on: boolean) => void;
	} = $props();
</script>

<!-- On the phone the switch is a 44 px-tall, 64 px-wide track like the other settings controls (the phone's 44 px
	 minimum would otherwise make the 44 px wide one a square); the knob sits at the end of the track instead of moving by a translate. -->
<button
	type="button"
	role="switch"
	aria-checked={checked}
	aria-labelledby={labelledby}
	aria-label={label}
	{disabled}
	class="inline-flex shrink-0 items-center rounded-full border border-border p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 {isPhone
		? `h-11 w-16 ${checked ? 'justify-end' : 'justify-start'}`
		: 'h-6 w-11'} {checked ? 'bg-primary' : 'bg-muted'}"
	onclick={() => onchange(!checked)}
>
	<span
		class="rounded-full bg-background transition-transform {isPhone
			? 'size-7'
			: `size-4 ${checked ? 'translate-x-5' : ''}`}"
	></span>
</button>
