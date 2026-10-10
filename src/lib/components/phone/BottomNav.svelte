<script lang="ts">
	import { page } from '$app/state';
	import { PHONE_TABS } from '$lib/constants';
</script>

<nav
	aria-label="Main"
	class="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
>
	{#each PHONE_TABS as { href, label, icon: Icon } (href)}
		{@const active = page.url.pathname === href}
		<a
			{href}
			aria-current={active ? 'page' : undefined}
			class="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring {active
				? 'text-primary'
				: 'text-muted-foreground'}"
		>
			<Icon class="size-5" />
			{label}
		</a>
	{/each}
</nav>
