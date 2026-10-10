<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import KeyboardIcon from '@lucide/svelte/icons/keyboard';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { tooltipProps } from '$lib/tooltip';
	import { TABS } from '$lib/constants';
	import { toggleTheme } from '$lib/stores/settings';

	let open = $state(false);

	const shortcuts = [
		...TABS.map((tab, i) => ({
			key: String(i + 1),
			label: `Go to ${tab.label}`,
			run: () => goto(tab.href)
		})),
		{ key: 't', label: 'Toggle theme', run: toggleTheme },
		{
			key: 'n',
			label: 'New task on this page',
			run: () => document.querySelector<HTMLElement>('[data-quick-add]')?.click()
		},
		{ key: 'Escape', label: 'Back from task details', run: () => history.back() },
		{ key: '?', label: 'Show keyboard shortcuts', run: () => (open = true) }
	];

	function onkeydown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (document.querySelector('[role="dialog"]')) return;

		const target = e.target as HTMLElement | null;
		// The date picker uses letters-free keys (Escape, arrows, Enter); Escape there only closes it.
		if (target?.closest('[data-date-picker]')) return;
		const inField = !!target?.closest('input, textarea, select, [contenteditable]');
		if (inField) {
			if (e.key === 'Escape' && page.url.pathname.startsWith('/task/')) target?.blur();
			return;
		}

		if (e.key === 'Escape' && !page.url.pathname.startsWith('/task/')) return;
		const shortcut = shortcuts.find((s) => s.key === e.key);
		if (!shortcut) return;
		// Stops the key from also being typed into a field the shortcut just focused.
		e.preventDefault();
		shortcut.run();
	}
</script>

<svelte:window {onkeydown} />

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="ghost"
				size="icon"
				aria-label="Keyboard shortcuts"
				{...tooltipProps('Show keyboard shortcuts')}
			>
				<KeyboardIcon />
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content align="end">
		<ul class="flex flex-col gap-1.5">
			{#each shortcuts as s (s.key)}
				<li class="flex items-center justify-between gap-4">
					<span>{s.label}</span>
					<kbd class="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs"
						>{s.key}</kbd
					>
				</li>
			{/each}
		</ul>
	</Popover.Content>
</Popover.Root>
