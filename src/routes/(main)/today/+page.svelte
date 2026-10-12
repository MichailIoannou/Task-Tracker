<script lang="ts">
	import { ChevronLeft, ChevronRight, Circle, Square } from '@lucide/svelte';
	import { startDay, stopDay } from '$lib/api';
	import CurrentTimer from '$lib/components/main/CurrentTimer.svelte';
	import Timeline from '$lib/components/main/Timeline.svelte';
	import StatusColumn from '$lib/components/main/StatusColumn.svelte';
	import { Button } from '$lib/components/ui/button';
	import { STATUSES } from '$lib/constants';
	import { boardTasks } from '$lib/boardTasks';
	import { addDays, fromDateKey } from '$lib/dates';
	import { todayDay } from '$lib/components/phone/viewState';
	import { day } from '$lib/stores/day';
	import { tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
	import { tooltipProps } from '$lib/tooltip';
	import { dayRunning } from '$lib/tracking';

	// Weekday as the title, then "10 October 2026" (day, month name, year; no commas).
	// The day shown; any day but today hides the tracking controls (as on the phone).
	const date = $derived($todayDay && $todayDay !== $today ? $todayDay : $today);
	const isToday = $derived(date === $today);
	const headerDate = $derived(fromDateKey(date));
	const weekday = $derived(headerDate.toLocaleDateString('en-GB', { weekday: 'long' }));
	const dateLine = $derived(
		headerDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
	);

	const todays = $derived(boardTasks($tasks, date));
	const running = $derived(dayRunning($day));
	import PhoneToday from '$lib/components/phone/PhoneToday.svelte';
	import { isPhone } from '$lib/platform';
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
			<h1 class="flex shrink-0 items-baseline gap-x-3 text-2xl font-semibold">
				<span class="inline-block min-w-[10ch]">{weekday}</span>
				<span class="inline-block min-w-[10.5rem] text-base font-normal text-muted-foreground"
					>{dateLine}</span
				>
			</h1>
			{#if isToday}
				<CurrentTimer />
			{:else}
				<Button variant="outline" size="sm" onclick={() => ($todayDay = null)}>Today</Button>
			{/if}
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
			<div class="grid grid-cols-2 gap-4 p-1 lg:grid-cols-4">
				{#each STATUSES as { value } (value)}
					<StatusColumn
						status={value}
						tasks={todays.filter((t) => t.status === value)}
						date={value === 'todo' && isToday ? null : date}
						reorder
						intro="day:{date}:{value}"
					/>
				{/each}
			</div>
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
					{...tooltipProps(running ? 'Stop day' : 'Start day')}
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
