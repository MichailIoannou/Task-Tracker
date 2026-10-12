<script lang="ts">
	import { closeTask, taskOpen } from '$lib/taskPanel';
	import { goto } from '$app/navigation';
	import KeyboardIcon from '@lucide/svelte/icons/keyboard';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { tooltipProps } from '$lib/tooltip';
	import { TABS } from '$lib/constants';
	import { redo, undo } from '$lib/api';
	import { toggleTheme } from '$lib/stores/settings';
	import { replayCountUps } from '$lib/countUp.svelte';

	let open = $state(false);

	const FIELD_SELECTOR = 'input, textarea, select, [contenteditable]';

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
		{ key: 'Escape', label: 'Close task', run: closeTask },
		{ key: '?', label: 'Show keyboard shortcuts', run: () => (open = true) },
		// Development only: replays the count-up animations, which otherwise run once per 30 minutes.
		...(import.meta.env.DEV
			? [{ key: 'r', label: 'Replay count-up animations (dev)', run: replayCountUps }]
			: [])
	];

	const historyKeys = [
		{ key: 'Ctrl+Z', label: 'Undo' },
		{ key: 'Ctrl+Shift+Z', label: 'Redo' },
		{ key: 'Ctrl+Y', label: 'Redo' },
		{ key: 'Delete', label: 'Delete the focused task card' }
	];

	function onkeydown(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && !e.altKey) {
			const k = e.key.toLowerCase();
			const isUndo = k === 'z' && !e.shiftKey;
			const isRedo = (k === 'z' && e.shiftKey) || k === 'y';
			if (isUndo || isRedo) {
				// Inside a field the browser's own text undo applies.
				if ((e.target as HTMLElement | null)?.closest(FIELD_SELECTOR)) return;
				e.preventDefault();
				if (isUndo) undo();
				else redo();
			}
			return;
		}
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (document.querySelector('[role="dialog"]')) return;

		const target = e.target as HTMLElement | null;
		// The date picker uses letters-free keys (Escape, arrows, Enter); Escape there only closes it.
		if (target?.closest('[data-date-picker]')) return;
		const inField = !!target?.closest(FIELD_SELECTOR);
		if (inField) {
			if (e.key === 'Escape' && taskOpen()) target?.blur();
			return;
		}

		if (e.key === 'Escape' && !taskOpen()) return;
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
			{#each [...shortcuts, ...historyKeys] as s (s.key)}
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
