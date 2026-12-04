<script lang="ts">
	import { ChevronLeft, ChevronRight, Circle, Square } from '@lucide/svelte';
	import { startDay, stopDay } from '$lib/api';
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
			<div class="flex items-center">
				<Button
					variant="ghost"
					size="icon"
					aria-label="Previous day"
					onclick={() => ($todayDay = addDays(date, -1))}
				>
					<ChevronLeft />
				</Button>
				<Button
					variant="ghost"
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
				{#if isToday && day.current}
					<span class="text-xs text-muted-foreground/70">
						Started at {clock(new Date(day.current.startedAt))}
					</span>
				{/if}
			</div>
			{#if isToday}
				<CurrentTimer />
			{:else}
				<Button variant="outline" size="sm" onclick={() => ($todayDay = null)}>Today</Button>
			{/if}
		</div>
		<div class="relative min-h-0 flex-1">
			<div class="h-full overflow-y-auto">
				<!-- Bottom room for the Breaks box floating over the board's bottom left, so no card stays under it. -->
				<div class="grid grid-cols-2 gap-4 p-1 pb-16 lg:grid-cols-4">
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
			<BreakBox {date} canStart={isToday} />
		</div>
		<div
			class="relative z-[2] flex shrink-0 items-center gap-4 border-t border-border bg-background pt-3"
		>
			<!-- Start begins (or continues) the day with a timed break; Stop ends all tracking, with no break. -->
			{#if isToday}
				<Button
					size="icon"
					class="size-12 shrink-0 rounded-full [&_svg:not([class*='size-'])]:size-6"
					variant={running ? 'outline' : 'default'}
					aria-label={running ? 'Stop day' : 'Start day'}
					{...tooltipProps(
						running ? 'Stop day' : 'Start day: a break runs until you start a task'
					)}
					onclick={running ? stopDay : startDay}
				>
					{#if running}<Square />{:else}<Circle fill="currentColor" />{/if}
				</Button>
			{/if}
			<Timeline
				tasks={isToday ? todays : $tasks}
				day={isToday ? undefined : date}
				intro="day:{date}:timeline"
			/>
		</div>
	</div>
{/if}
