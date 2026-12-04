<script lang="ts">
	import { page } from '$app/state';
	import { LOGS_TAB, TABS } from '$lib/constants';
	import { developerMode } from '$lib/stores/settings';

	const tabs = $derived($developerMode ? [...TABS, LOGS_TAB] : TABS);
</script>

<nav aria-label="Main" data-hint="views" class="flex h-full min-w-0 items-stretch gap-1">
	{#each tabs as { href, label, icon: Icon } (href)}
		{@const active = page.url.pathname === href}
		<a
			{href}
			aria-current={active ? 'page' : undefined}
			class="flex items-center gap-2 border-b-2 px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-3 {active
				? 'border-primary text-foreground'
				: 'border-transparent text-muted-foreground hover:text-foreground'}"
		>
			<Icon class="size-4" />
			{label}
		</a>
	{/each}
</nav>
