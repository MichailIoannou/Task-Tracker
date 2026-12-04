<script lang="ts">
	import TabNavigation from './TabNavigation.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import ShortcutsHelp from './ShortcutsHelp.svelte';
	import { tooltipProps } from '$lib/tooltip';
	import { APP_VERSION } from '$lib/constants';
	import { Button } from '$lib/components/ui/button';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import ListTree from '@lucide/svelte/icons/list-tree';
	import { showPopup } from '$lib/api';
	import { day } from '$lib/stores/day.svelte';
	import { dayRunning } from '$lib/tracking';
	import TitleBar from './TitleBar.svelte';
	import { windowDecorated } from '$lib/stores/settings';
	import UpdateButton from '$lib/components/updates/UpdateButton.svelte';
	import { updater } from '$lib/updates/updater.svelte';
</script>

{#snippet bar()}
	{#if $windowDecorated}<span class="hidden items-baseline gap-1 lg:inline-flex">
			<span class="font-semibold text-foreground">Task Tracker</span>
			<button
				type="button"
				class="text-[0.625rem] text-muted-foreground hover:text-foreground"
				data-testid="app-version"
				onclick={() => updater.openWhatsNew()}
				{...tooltipProps('What’s new')}>v{APP_VERSION}</button
			>
		</span>{/if}
	<TabNavigation />
	<div class="ml-auto flex shrink-0 items-center gap-1">
		<UpdateButton />
		{#if dayRunning(day.current)}
			<Button
				variant="ghost"
				size="icon"
				aria-label="Show timer popup"
				onclick={showPopup}
				{...tooltipProps('Show the timer popup')}
			>
				<TimerIcon />
			</Button>
		{/if}
		<Button
			variant="ghost"
			size="icon"
			href="/tasks"
			aria-label="Manage tasks"
			{...tooltipProps('Manage tasks across days')}
		>
			<ListTree />
		</Button>
		<ShortcutsHelp />
		<ThemeToggle />
		<Button
			variant="ghost"
			size="icon"
			href="/settings"
			aria-label="Settings"
			{...tooltipProps('Open settings')}
		>
			<SettingsIcon />
		</Button>
	</div>
{/snippet}

{#if $windowDecorated}
	<header
		class="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-3 lg:gap-6 lg:px-4"
	>
		{@render bar()}
	</header>
{:else}
	<TitleBar>{@render bar()}</TitleBar>
{/if}
