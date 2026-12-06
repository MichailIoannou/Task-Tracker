<script lang="ts">
	import { onMount } from 'svelte';
	import { listen } from '@tauri-apps/api/event';
	import { Button } from '$lib/components/ui/button';
	import { clearLogs, getLogs } from '$lib/api';
	import { tagColorClass } from '$lib/tagColors';
	import { ScrollText } from '@lucide/svelte';
	import EmptyState from '$lib/components/shared/EmptyState.svelte';
	import { formatDate, todayKey } from '$lib/dates';
	import type { LogEntry } from '$lib/types';

	let entries = $state<LogEntry[]>([]);

	const levelClass = (level: string) =>
		level === 'warn'
			? tagColorClass('nord13')
			: level === 'error'
				? tagColorClass('nord11')
				: 'bg-muted text-muted-foreground';

	const clock = (time: string) => new Date(time).toTimeString().slice(0, 8);

	onMount(() => {
		getLogs().then((l) => (entries = l));
		const unlisten = Promise.all([
			listen<LogEntry>('log-added', (e) => (entries = [...entries, e.payload])),
			listen('logs-cleared', () => (entries = []))
		]);
		return () => {
			unlisten.then((fns) => fns.forEach((f) => f()));
		};
	});
</script>

<div class="mx-auto flex max-w-4xl flex-col gap-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h1 class="text-2xl font-semibold">
			Logs
			<span class="text-base font-normal text-muted-foreground"
				>{formatDate(todayKey(), { weekday: 'long', day: 'numeric', month: 'long' })}</span
			>
		</h1>
		<!-- Soft (a page-level button), and disabled with nothing to clear. -->
		<Button
			variant="outline"
			class="text-destructive"
			disabled={entries.length === 0}
			onclick={() => clearLogs()}>Clear</Button
		>
	</div>

	{#if entries.length === 0}
		<EmptyState
			icon={ScrollText}
			title="No log entries today"
			hint="Warnings and errors the app writes today are listed here, oldest first."
		/>
	{:else}
		<!-- Oldest first. The bottom padding lets the last entry be scrolled up to the top, leaving room for new ones to appear below it. -->
		<ul class="flex flex-col gap-1 pb-[calc(100vh-12rem)] font-mono text-xs">
			{#each entries as e, i (e.time + i)}
				<li class="flex items-start gap-2">
					<span class="shrink-0 text-muted-foreground">{clock(e.time)}</span>
					<span class="shrink-0 rounded px-1.5 uppercase {levelClass(e.level)}">{e.level}</span>
					<span class="shrink-0 text-muted-foreground">{e.source}</span>
					<span class="min-w-0 break-words whitespace-pre-wrap">{e.message}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>
