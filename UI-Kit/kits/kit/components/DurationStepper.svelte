<script lang="ts">
	/**
	 * Kit duration stepper: the app's DurationStepper, an H:MM field between −15 / +15 outline buttons
	 * (task panel, timer popup, phone timer card). `state`: normal, disabled (− at the minimum).
	 */
	import { Button } from '$lib/components/ui/button';

	let {
		value = $bindable(1.5),
		min = 0,
		buttons = true,
		size = 'default',
		state: visual = 'normal',
		stepMinutes = 15,
		width = 56
	}: {
		/** Hours. */
		value?: number;
		min?: number;
		buttons?: boolean;
		size?: 'sm' | 'default';
		state?: string;
		stepMinutes?: number;
		width?: number;
	} = $props();

	const formatHM = (h: number) => {
		const m = Math.round(h * 60);
		return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
	};
	function parse(s: string): number | null {
		const t = s.trim().replace(',', '.');
		const hm = /^(\d+):(\d{1,2})$/.exec(t);
		if (hm) return Number(hm[1]) + Number(hm[2]) / 60;
		const n = Number(t);
		return t && Number.isFinite(n) ? n : null;
	}
	const step = (dir: -1 | 1) => (value = Math.max(min, value + (dir * stepMinutes) / 60));
	const atMin = $derived(visual === 'disabled' || value <= min);
	function commit(e: Event & { currentTarget: HTMLInputElement }) {
		const typed = parse(e.currentTarget.value);
		if (typed !== null) value = Math.max(min, typed);
		e.currentTarget.value = formatHM(value);
	}
</script>

<div class="flex items-center gap-2">
	{#if buttons}
		<Button
			variant="outline"
			{size}
			aria-label="Subtract {stepMinutes} minutes"
			disabled={atMin}
			onclick={() => step(-1)}>−{stepMinutes}</Button
		>
	{/if}
	<input
		value={formatHM(value)}
		onchange={commit}
		onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
		aria-label="Duration"
		class="rounded-md bg-transparent px-1 py-0.5 text-center text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
		style="width: {width}px"
	/>
	{#if buttons}
		<Button variant="outline" {size} aria-label="Add {stepMinutes} minutes" onclick={() => step(1)}
			>+{stepMinutes}</Button
		>
	{/if}
</div>
