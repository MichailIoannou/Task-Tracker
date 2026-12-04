<script lang="ts">
	import { CalendarPlus, ChevronLeft, ChevronRight, Circle, Square } from '@lucide/svelte';
	import { startDay, stopDay } from '$lib/api';
	import CardSelectionBar from '$lib/components/main/CardSelectionBar.svelte';
	import CurrentTimer from '$lib/components/main/CurrentTimer.svelte';
	import Timeline from '$lib/components/main/Timeline.svelte';
	import StatusColumn from '$lib/components/main/StatusColumn.svelte';
	import { Button } from '$lib/components/ui/button';
	import { STATUSES, isBreakTask } from '$lib/constants';
	import { boardTasks } from '$lib/boardTasks';
	import { addDays, clock, fromDateKey } from '$lib/dates';
	import { todayDay } from '$lib/components/phone/viewState';
	import { day } from '$lib/stores/day.svelte';
	import BreakBox from '$lib/components/main/BreakBox.svelte';
	import EmptyState from '$lib/components/shared/EmptyState.svelte';
	import { tags, tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today.svelte';
	import { tooltipProps } from '$lib/tooltip';
	import { dayRunning } from '$lib/tracking';
	import PhoneToday from '$lib/components/phone/PhoneToday.svelte';
	import { isPhone } from '$lib/platform';

	// The day shown; any day but today hides the tracking controls (as on the phone).
	const date = $derived($todayDay && $todayDay !== today.current ? $todayDay : today.current);
	const isToday = $derived(date === today.current);
	// Weekday as the title, then "10 October 2026" (day, month name, year; no commas).
	const headerDate = $derived(fromDateKey(date));
	const weekday = $derived(headerDate.toLocaleDateString('en-GB', { weekday: 'long' }));
	const dateLine = $derived(
		headerDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
	);

	const todays = $derived(boardTasks($tasks, date));
	// Breaks are not listed as tasks; the break box shows them.
	const listed = $derived(todays.filter((t) => !isBreakTask(t, $tags)));
	const running = $derived(dayRunning(day.current));
</script>

{#if isPhone}
	<PhoneToday />
{:else}
	<div class="flex h-full min-h-0 flex-col gap-4">
		<div class="relative z-[2] flex h-10 items-center gap-x-4">
			<div class="flex items-center gap-2">
				<Button
					variant="outline"
					size="icon"
					aria-label="Previous day"
					onclick={() => ($todayDay = addDays(date, -1))}
				>
					<ChevronLeft />
				</Button>
				<Button
					variant="outline"
					size="icon"
					aria-label="Next day"
					onclick={() => ($todayDay = addDays(date, 1))}
				>
					<ChevronRight />
				</Button>
			</div>
			<!-- Weekday, date and start time sit together and hug their content; CurrentTimer follows at the same gap as its title to its bar. -->
			<div data-testid="date-group" class="flex shrink-0 items-baseline gap-x-3 whitespace-nowrap">
				<h1 class="flex items-baseline gap-x-3 text-2xl font-semibold">
					<span>{weekday}</span>
					<span class="text-base font-normal text-muted-foreground">{dateLine}</span>
				</h1>
			</div>
			{#if isToday}
				<CurrentTimer />
			{:else}
				<Button variant="outline" size="sm" onclick={() => ($todayDay = null)}>Today</Button>
			{/if}
		</div>
		<div class="relative min-h-0 flex-1">
			<div class="h-full overflow-y-auto">
				{#if listed.length === 0}
					<EmptyState
						icon={CalendarPlus}
						class="mx-1 mb-3"
						title="Nothing planned for {isToday ? 'today' : weekday}"
						hint="Add a task under a status, paste a list of lines, or drag a card here from Weekly."
					/>
				{/if}
				<div class="grid grid-cols-2 gap-4 p-1 lg:grid-cols-4">
					{#each STATUSES as { value } (value)}
						<StatusColumn
							status={value}
							tasks={listed.filter((t) => t.status === value)}
							date={value === 'todo' && isToday ? null : date}
							reorder
							intro="day:{date}:{value}"
						/>
					{/each}
				</div>
			</div>
			<CardSelectionBar scope={date} />
		</div>
		<div
			class="relative z-[2] -mx-2 flex shrink-0 items-end gap-4 border-t border-border bg-background pt-3"
		>
			<!-- Start begins (or continues) the day with a timed break; Stop ends all tracking, with no break. -->
			{#if isToday}
				<!-- Start / Stop day and the Breaks box beside it are one matched pair: 148 x 48, rounded-xl, 1 px
				     border + 13 px padding (14 px insets), a 14 px icon slot with the icon's ink on its left edge,
				     gap-2.5, then title (text-sm semibold) over detail (text-xs): when the day started. The negative
				     margins put each icon's ink, not its 16 px box, on the slot edge (Circle ink starts 0.67 px in,
				     Square 1.33 px). Its own aria-label: without one the tooltip would name it with its longer text. -->
				<Button
					class="h-12 w-[9.25rem] shrink-0 justify-start gap-2.5 rounded-xl border px-[13px] text-left"
					variant={running ? 'outline' : 'default'}
					aria-label={running ? 'Stop day' : 'Start day'}
					data-hint="start-day"
					{...tooltipProps(running ? 'Stop day' : 'Start day: a break runs until you start a task')}
					onclick={running ? stopDay : startDay}
				>
					<span class="flex w-3.5 shrink-0 items-center overflow-visible">
						{#if running}
							<Square class="-ml-[1.333px] size-4 shrink-0" />
						{:else}
							<Circle fill="currentColor" class="-ml-[0.667px] size-4 shrink-0" />
						{/if}
					</span>
					<span class="flex min-w-0 flex-1 flex-col tabular-nums">
						<span class="text-sm leading-5 font-semibold">{running ? 'Stop day' : 'Start day'}</span
						>
						<span
							data-testid="day-detail"
							class="truncate text-xs leading-4 font-normal {running
								? 'text-muted-foreground'
								: 'text-primary-foreground/75'}"
						>
							{running && day.current
								? `Started ${clock(new Date(day.current.startedAt))}`
								: 'Not started yet'}
						</span>
					</span>
				</Button>
			{/if}
			<!-- Breaks sits after Start day at the bar's left end, so it never covers a card on the board. -->
			<BreakBox {date} canStart={isToday} />
			<Timeline
				tasks={isToday ? todays : $tasks}
				day={isToday ? undefined : date}
				intro="day:{date}:timeline"
				hint="timeline"
				bar
			/>
		</div>
	</div>
{/if}
