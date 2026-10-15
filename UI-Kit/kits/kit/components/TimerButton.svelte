<script lang="ts">
	/**
	 * Kit timer button: the app's TimerButton (record / resume / pause in one icon button). Record hovers red,
	 * pause hovers yellow. `tinted` is the task-card look: a faint record dot that turns red on card hover.
	 * Reduced: no timer behind it, `action` picks what it shows.
	 */
	import { Circle, Pause } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		action = 'start',
		tinted = false,
		labelled = false,
		state = 'normal',
		dotSize = 10,
		recordHover = 'nord11',
		pauseHover = 'nord13',
		class: className = ''
	}: {
		action?: 'start' | 'resume' | 'pause';
		tinted?: boolean;
		labelled?: boolean;
		state?: string;
		dotSize?: number;
		recordHover?: string;
		pauseHover?: string;
		class?: string;
	} = $props();

	const pause = $derived(action === 'pause');
	const hoverBg = $derived(`var(--color-${pause ? pauseHover : recordHover})`);
	// Text colour on the hover swatch, light or dark per swatch (set per scheme by the kit's colours):
	// nord10 has its own --swatch-on-10, every other swatch --swatch-on-<name>, else the plain --swatch-on.
	const onSwatch = (s: string) =>
		s === 'nord10' ? 'var(--swatch-on-10)' : `var(--swatch-on-${s}, var(--swatch-on))`;
	const hoverText = $derived(onSwatch(pause ? pauseHover : recordHover));
	const forced = $derived(
		state === 'hovered' || state === 'active'
			? `bg-(--hover-bg) text-(--hover-text) ${state === 'active' ? 'translate-y-px' : ''}`
			: ''
	);
	const tint = $derived(
		tinted ? 'text-foreground/20 dark:text-background group-hover:text-nord11' : ''
	);
	const text = $derived(pause ? 'Pause' : action === 'resume' ? 'Resume' : 'Start timer');
</script>

<Button
	variant="ghost"
	size={labelled ? 'sm' : 'icon-sm'}
	aria-label={text}
	disabled={state === 'disabled'}
	style="--hover-bg: {hoverBg}; --hover-text: {hoverText}"
	class="hover:bg-(--hover-bg) hover:text-(--hover-text) dark:hover:bg-(--hover-bg) {tint} {forced} {className}"
>
	{#if tinted && !pause}
		<span
			aria-hidden="true"
			class="rounded-full bg-current"
			style="width: {dotSize}px; height: {dotSize}px"
		></span>
	{:else if pause}
		<Pause />
	{:else}
		<Circle fill="currentColor" />
	{/if}
	{#if labelled}{text}{/if}
</Button>
