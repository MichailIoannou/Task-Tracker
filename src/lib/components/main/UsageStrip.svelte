<script lang="ts">
	// "When it was used": a year of days in Monday-first week columns, each day shaded by the time tracked
	// on it (summed when several of `days` share a date). The Tasks page shows it for one task and for a
	// multi-selection.
	import { usageLevel, usageWeeks } from '$lib/crossDay';
	import { formatDate } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import { formatSecsHM } from '$lib/utils';
	import type { Task } from '$lib/types';

	let { days, title, note = '' }: { days: Task[]; title: string; note?: string } = $props();

	const heat = $derived(usageWeeks(days, today.current));
	const months = $derived(
		heat.map((col, i) => {
			const m = formatDate(col[0].date, { month: 'short' });
			const prev = i ? formatDate(heat[i - 1][0].date, { month: 'short' }) : '';
			return m !== prev && i < heat.length - 2 ? m : '';
		})
	);
	const shortDay = (d: string) =>
		formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
</script>

<div
	class="flex flex-col gap-2 rounded-lg border border-border bg-card px-4 py-3"
	aria-label={title}
>
	<div class="flex items-center justify-between text-xs text-muted-foreground">
		<span class="text-sm font-medium text-foreground"
			>{title}{#if note}<span class="ml-1 font-normal text-muted-foreground">· {note}</span
				>{/if}</span
		>
		<span class="inline-flex items-center gap-1"
			>less
			<span class="size-2.5 rounded-[2px] bg-foreground/8"></span><span
				class="size-2.5 rounded-[2px] bg-primary/40"
			></span><span class="size-2.5 rounded-[2px] bg-primary/70"></span><span
				class="size-2.5 rounded-[2px] bg-primary"
			></span>
			more</span
		>
	</div>
	<div class="flex gap-2 overflow-x-auto">
		<div
			class="flex flex-col justify-between pt-[1px] pb-[15px] text-[10px] leading-none text-muted-foreground"
		>
			<span>Mon</span><span>Thu</span><span>Sun</span>
		</div>
		<div class="flex flex-1 flex-col gap-1">
			<div class="flex gap-[3px]">
				{#each heat as col, i (i)}
					<div class="flex flex-col gap-[3px]">
						{#each col as cell (cell.date)}
							<span
								class="size-3 rounded-[2px] {cell.future
									? 'bg-transparent'
									: usageLevel(cell.secs)}"
								title={cell.secs === null
									? shortDay(cell.date)
									: `${shortDay(cell.date)} · ${formatSecsHM(cell.secs)}`}
							></span>
						{/each}
					</div>
				{/each}
			</div>
			<div class="flex gap-[3px] text-[10px] leading-none text-muted-foreground">
				{#each months as m, i (i)}<span class="w-3 shrink-0 overflow-visible whitespace-nowrap"
						>{m}</span
					>{/each}
			</div>
		</div>
	</div>
</div>
