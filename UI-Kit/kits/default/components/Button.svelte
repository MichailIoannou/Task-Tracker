<script lang="ts">
	/**
	 * Kit button: the app's shadcn Button (all variants and sizes). `state` forces a look for the showcase
	 * (hovered / active / disabled); `radius` (px) overrides the corner radius when set.
	 */
	import { Button, type ButtonProps } from '$lib/components/ui/button';

	let {
		children,
		state = 'normal',
		radius,
		label,
		class: className = '',
		style = '',
		disabled,
		...rest
	}: ButtonProps & { state?: string; radius?: number; label?: string } = $props();

	// The variant's hover classes without the `hover:` prefix, so a forced hover looks like a real one.
	const hovered: Record<string, string> = {
		default: 'bg-primary/80',
		outline: 'bg-muted text-foreground dark:bg-input/50',
		secondary: 'bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]',
		ghost: 'bg-muted text-foreground dark:bg-muted/50',
		destructive: 'bg-destructive/20 dark:bg-destructive/30',
		link: 'underline'
	};
	const forced = $derived(
		state === 'hovered'
			? hovered[rest.variant ?? 'default']
			: state === 'active'
				? `${hovered[rest.variant ?? 'default']} translate-y-px`
				: ''
	);
</script>

<Button
	{...rest}
	disabled={disabled || state === 'disabled'}
	class="{forced} {className}"
	style="{radius ? `border-radius: ${radius}px;` : ''}{style}"
>
	{#if children}{@render children()}{:else}{label}{/if}
</Button>
