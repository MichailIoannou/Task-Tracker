<script lang="ts">
	import { CalendarDays, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { tick } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { addDays, addMonths, addMonthsKeepDay, formatDate, monthGrid } from '$lib/dates';
	import { today } from '$lib/stores/today.svelte';
	import { cn } from '$lib/utils';

	let {
		value,
		onchange,
		label = 'Date',
		clearable = false,
		placeholder = 'No date',
		class: className
	}: {
		/** 'YYYY-MM-DD', or '' for no date. */
		value: string;
		onchange: (value: string) => void;
		/** Accessible name of the field. */
		label?: string;
		/** Offers "Clear" (an empty value) in the popover. */
		clearable?: boolean;
		/** What the field shows with no date. */
		placeholder?: string;
		class?: string;
	} = $props();

	let open = $state(false);
	let content: HTMLElement | null = $state(null);
	// The day the arrow keys are on; the shown month follows it.
	let cursor = $state('');

	const month = $derived(cursor.slice(0, 8) + '01');
	const days = $derived(cursor ? monthGrid(month) : []);
	const weekdays = Array.from({ length: 7 }, (_, i) =>
		formatDate(addDays('2024-01-01', i), { weekday: 'short' })
	);

	$effect(() => {
		if (open) cursor = value || today.current;
	});

	async function moveTo(day: string) {
		cursor = day;
		await tick();
		content?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
	}

	function pick(day: string) {
		open = false;
		if (day !== value) onchange(day);
	}

	const moves: Record<string, (day: string) => string> = {
		ArrowLeft: (d) => addDays(d, -1),
		ArrowRight: (d) => addDays(d, 1),
		ArrowUp: (d) => addDays(d, -7),
		ArrowDown: (d) => addDays(d, 7),
		PageUp: (d) => addMonthsKeepDay(d, -1),
		PageDown: (d) => addMonthsKeepDay(d, 1)
	};

	function onkeydown(e: KeyboardEvent) {
		const move = moves[e.key];
		if (!move) return;
		e.preventDefault();
		moveTo(move(cursor));
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		aria-label={label}
		class={cn(
			'flex min-h-8 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
			!value && 'text-muted-foreground',
			className
		)}
	>
		<CalendarDays class="size-4 shrink-0 text-muted-foreground" />
		{value ? formatDate(value, { year: 'numeric', month: 'short', day: 'numeric' }) : placeholder}
	</Popover.Trigger>
	<Popover.Content
		bind:ref={content}
		data-date-picker
		align="start"
		class="w-72"
		onOpenAutoFocus={(e) => {
			e.preventDefault();
			moveTo(cursor);
		}}
	>
		<div class="flex items-center gap-1">
			<span class="ml-1 flex-1 text-sm font-semibold" aria-live="polite">
				{cursor && formatDate(month, { month: 'long', year: 'numeric' })}
			</span>
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label="Previous month"
				onclick={() => (cursor = addMonthsKeepDay(cursor, -1))}
			>
				<ChevronLeft />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label="Next month"
				onclick={() => (cursor = addMonthsKeepDay(cursor, 1))}
			>
				<ChevronRight />
			</Button>
		</div>
		<div class="grid grid-cols-7 text-center text-xs text-muted-foreground">
			{#each weekdays as weekday (weekday)}
				<div>{weekday}</div>
			{/each}
		</div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="grid grid-cols-7 gap-0.5" {onkeydown}>
			{#each days as day (day)}
				<button
					type="button"
					data-day={day}
					tabindex={day === cursor ? 0 : -1}
					aria-label={formatDate(day, {
						weekday: 'long',
						year: 'numeric',
						month: 'long',
						day: 'numeric'
					})}
					aria-pressed={day === value}
					onclick={() => pick(day)}
					class={cn(
						'flex size-8 items-center justify-center rounded-md text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
						day === value ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
						day !== value && !day.startsWith(month.slice(0, 7)) && 'text-muted-foreground/50',
						day === today.current && 'ring-2 ring-ring'
					)}
				>
					{Number(day.slice(8))}
				</button>
			{/each}
		</div>
		<div class="flex justify-between">
			<Button variant="ghost" size="sm" onclick={() => pick(today.current)}>Today</Button>
			{#if clearable && value}
				<Button variant="ghost" size="sm" onclick={() => pick('')}>Clear</Button>
			{/if}
		</div>
	</Popover.Content>
</Popover.Root>
