<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { DURATION_STEP } from '$lib/tracking';
	import { QUARTER_SECS } from '$lib/utils';

	const QUARTER_MINUTES = QUARTER_SECS / 60;

	let {
		value,
		onchange,
		direction,
		min = 0,
		size = 'default',
		class: className = '',
		suffix = '',
		minus = '−'
	}: {
		value: number;
		onchange: (hours: number) => void;
		/** -1 subtracts a step (and disables at `min`), 1 adds one. */
		direction: -1 | 1;
		/** Lowest duration allowed. */
		min?: number;
		size?: 'sm' | 'default';
		class?: string;
		/** Appended to the label, e.g. "m" where space is tight. */
		suffix?: string;
		/** The minus sign of the label. */
		minus?: string;
	} = $props();
</script>

<Button
	variant="outline"
	{size}
	class={className}
	aria-label={direction < 0
		? `Subtract ${QUARTER_MINUTES} minutes`
		: `Add ${QUARTER_MINUTES} minutes`}
	disabled={direction < 0 && value <= min}
	onclick={() => onchange(Math.max(min, value + direction * DURATION_STEP))}
>
	{direction < 0 ? minus : '+'}{QUARTER_MINUTES}{suffix}
</Button>
