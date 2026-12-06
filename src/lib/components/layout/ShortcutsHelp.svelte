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
		{ key: 'Delete', label: 'Delete the focused card or the selection' }
	];
	// Multi-select in the lists that have one (cards, task names, the days table): `$lib/selection`.
	const selectionKeys = [
		{ label: 'Add to the selection', keys: ['Ctrl+click'] },
		{ label: 'Select a range', keys: ['Shift+click'] },
		{ label: 'Select all in the list', keys: ['Ctrl+A'] },
		{ label: 'Clear the selection', keys: ['Esc'] }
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
	<Popover.Content align="end" class="w-80">
		<!-- Grouped, with the two Redo keys on one row. -->
		{@const groups = [
			[
				'Views',
				shortcuts
					.filter((s) => /^\d$/.test(s.key))
					.map((s) => ({ label: s.label.replace('Go to ', ''), keys: [s.key] }))
			],
			[
				'Tasks',
				[
					...shortcuts.filter((s) => ['n', 'Escape'].includes(s.key)),
					...historyKeys.filter((s) => s.key === 'Delete')
				].map((s) => ({ label: s.label, keys: [s.key] }))
			],
			['Select', selectionKeys],
			[
				'Edit',
				[
					{ label: 'Undo', keys: ['Ctrl+Z'] },
					{ label: 'Redo', keys: ['Ctrl+Shift+Z', 'Ctrl+Y'] }
				]
			],
			[
				'App',
				shortcuts
					.filter((s) => ['t', '?', 'r'].includes(s.key))
					.map((s) => ({ label: s.label, keys: [s.key] }))
			]
		] as const}
		<div class="flex w-full flex-col gap-3 text-sm">
			{#each groups as [name, rows] (name)}
				<div class="flex flex-col gap-1">
					<div class="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
						{name}
					</div>
					{#each rows as row (row.label)}
						<div class="flex items-center justify-between gap-4">
							<span>{row.label}</span>
							<span class="flex gap-1">
								{#each row.keys as k (k)}<kbd
										class="min-w-6 rounded border border-border bg-muted px-1.5 py-0.5 text-center font-mono text-xs"
										>{k}</kbd
									>{/each}
							</span>
						</div>
					{/each}
				</div>
			{/each}
		</div>
	</Popover.Content>
</Popover.Root>
