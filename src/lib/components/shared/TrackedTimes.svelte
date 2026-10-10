<script lang="ts">
	import Timeline from '$lib/components/main/Timeline.svelte';
	import { isPhone } from '$lib/platform';
	import { formatDate, toDateKey } from '$lib/dates';
	import { tasks } from '$lib/stores/tasks';
	import { taskSpans } from '$lib/timeline';
	import { timer } from '$lib/stores/timer';
	import { clock } from '$lib/tracking';
	import { formatHM } from '$lib/utils';
	import type { Task } from '$lib/types';

	/**
	 * A task's tracked stretches: a timeline strip per day (focused on the task, newest day first, the 7
	 * latest unless asked for more), and below them the only place start and end times are listed, as text.
	 */
	let { task }: { task: Task } = $props();

	const RECENT_DAYS = 7;
	let showOlder = $state(false);

	const days = $derived.by(() => {
		const now = Date.now();
		const out: { key: string; label: string; rows: { text: string; time: string }[] }[] = [];
		let total = 0;
		for (const s of taskSpans(task, $timer, now)) {
			if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) continue;
			const key = toDateKey(new Date(s.start));
			let day = out.find((d) => d.key === key);
			if (!day) {
				const label = formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' });
				day = { key, label, rows: [] };
				out.push(day);
			}
			const hours = (s.end - s.start) / 3_600_000;
			total += hours;
			day.rows.push({
				text: `${clock(new Date(s.start))}–${s.running ? 'now' : clock(new Date(s.end))}`,
				time: formatHM(hours)
			});
		}
		return { out, total };
	});
	const stripDays = $derived(
		days.out
			.map((d) => d.key)
			.sort()
			.reverse()
	);
	const stripsShown = $derived(showOlder ? stripDays : stripDays.slice(0, RECENT_DAYS));
</script>

{#if days.out.length > 0}
	<section aria-label="Timeline" class="flex min-w-0 flex-col gap-4 text-sm">
		{#each stripsShown as key (key)}
			<!-- gap-4 (16 px) clears the strip's scroll bar, which hangs 12 px below it (Timeline.svelte's pb-3 and
				-mb-3): change them together. -->
			<div class="flex min-w-0 flex-col gap-0.5">
				<span class="text-xs text-muted-foreground">
					{formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' })}
				</span>
				<Timeline tasks={$tasks} day={key} focusTaskId={task.id} readonly={isPhone} />
			</div>
		{/each}
		{#if stripDays.length > RECENT_DAYS}
			<button
				type="button"
				class="self-start text-xs text-muted-foreground underline"
				onclick={() => (showOlder = !showOlder)}
			>
				{showOlder ? 'Show fewer days' : `Show older (${stripDays.length - RECENT_DAYS})`}
			</button>
		{/if}
	</section>
	<section aria-label="Tracked" class="flex flex-col gap-1 text-sm">
		<h2 class="text-sm text-muted-foreground">Tracked</h2>
		<ul class="flex flex-col gap-0.5 tabular-nums">
			{#each days.out as day (day.key)}
				{#each day.rows as row, i (i)}
					<li class="flex gap-3">
						<span class="w-24 shrink-0 text-muted-foreground">{i === 0 ? day.label : ''}</span>
						<span>{row.text} ({row.time})</span>
					</li>
				{/each}
			{/each}
		</ul>
		<p class="tabular-nums">
			<span class="inline-block w-24 text-muted-foreground">Total</span>
			{formatHM(days.total)}
		</p>
	</section>
{/if}
