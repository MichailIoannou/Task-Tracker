<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { tooltipProps } from '$lib/tooltip';
	import SunIcon from '@lucide/svelte/icons/sun';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import { theme, toggleTheme } from '$lib/stores/settings';
</script>

<Button
	variant="ghost"
	size="icon"
	onclick={toggleTheme}
	aria-label="Toggle theme"
	{...tooltipProps($theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')}
>
	{#if $theme === 'dark'}
		<SunIcon />
	{:else}
		<MoonIcon />
	{/if}
</Button>
