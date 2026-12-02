<script lang="ts">
	import { Minus, Plus } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { clamp } from '$lib/utils';

	let {
		value,
		onchange,
		min = -Infinity,
		max = Infinity,
		step = 1,
		id,
		label,
		inputmode = 'numeric',
		size = 'sm'
	}: {
		/** Null is an empty field (a custom property not filled in yet). */
		value: number | null;
		/** Called with the clamped number, or null when the field was emptied. */
		onchange: (value: number | null) => void;
		min?: number;
		max?: number;
		step?: number;
		id?: string;
		/** Names the input when there is no `id` for a `<label>`, and always names the
		 *  steppers ("Increase …"), so several fields on one page can be told apart. */
		label?: string;
		/** `decimal` shows a keyboard with a point on the phone. */
		inputmode?: 'numeric' | 'decimal';
		size?: 'sm' | 'default';
	} = $props();

	const show = (n: number | null) => (n === null ? '' : String(n));

	// Steps like 0.1 would otherwise print 0.30000000000000004.
	const decimals = $derived(String(step).split('.')[1]?.length ?? 0);
	const round = (n: number) => Number(n.toFixed(decimals));

	let input: HTMLInputElement | undefined = $state();

	function set(next: number | null) {
		if (next !== value) onchange(next);
		// Also when unchanged, so "5000" typed over 3600 doesn't stay as stale text.
		else if (input) input.value = show(value);
	}

	function commit(e: Event & { currentTarget: HTMLInputElement }) {
		const text = e.currentTarget.value.trim().replace(',', '.');
		if (text === '') return set(null);
		const typed = Number(text);
		if (Number.isFinite(typed)) set(clamp(typed, min, max));
		else e.currentTarget.value = show(value);
	}

	function stepBy(direction: 1 | -1) {
		// Start from what is typed, so ↑ right after typing steps from that.
		const typed = Number((input?.value ?? '').trim().replace(',', '.'));
		const from = input?.value.trim() && Number.isFinite(typed) ? typed : (value ?? 0);
		set(clamp(round(from + direction * step), min, max));
	}

	function onkeydown(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (e.key === 'Enter') e.currentTarget.blur();
		else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault();
			stepBy(e.key === 'ArrowUp' ? 1 : -1);
		}
	}
</script>

<div class="flex items-center gap-2">
	<Button
		variant="outline"
		{size}
		aria-label={label ? `Decrease ${label}` : 'Decrease'}
		disabled={value !== null && value <= min}
		onclick={() => stepBy(-1)}
	>
		<Minus />
	</Button>
	<input
		bind:this={input}
		{id}
		type="text"
		{inputmode}
		autocomplete="off"
		value={show(value)}
		onchange={commit}
		{onkeydown}
		aria-label={id ? undefined : label}
		class="w-16 rounded-md bg-transparent px-1 py-0.5 text-center text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
	/>
	<Button
		variant="outline"
		{size}
		aria-label={label ? `Increase ${label}` : 'Increase'}
		disabled={value !== null && value >= max}
		onclick={() => stepBy(1)}
	>
		<Plus />
	</Button>
</div>
