<script lang="ts">
	import { Play, Square } from '@lucide/svelte';
	import { startDay, stopDay } from '$lib/api';
	import CurrentTimer from '$lib/components/main/CurrentTimer.svelte';
	import Timeline from '$lib/components/main/Timeline.svelte';
	import StatusColumn from '$lib/components/main/StatusColumn.svelte';
	import { Button } from '$lib/components/ui/button';
	import { STATUSES } from '$lib/constants';
	import { formatDate } from '$lib/dates';
	import { day } from '$lib/stores/day';
	import { tasks } from '$lib/stores/tasks';
	import { today } from '$lib/stores/today';
	import { tooltipProps } from '$lib/tooltip';
	import { dayRunning } from '$lib/tracking';

	const todays = $derived($tasks.filter((t) => t.date === $today || t.date === null));
	const running = $derived(dayRunning($day));
	import PhoneToday from '$lib/components/phone/PhoneToday.svelte';
	import { isPhone } from '$lib/platform';
</script>

{#if isPhone}
	<PhoneToday />
{:else}
	<div class="flex h-full min-h-0 flex-col gap-4">
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
			<h1 class="text-2xl font-semibold">
				Today
				<span class="ml-2 text-base font-normal text-muted-foreground">
					{formatDate($today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
				</span>
			</h1>
			<CurrentTimer />
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
			<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
				{#each STATUSES as { value } (value)}
					<StatusColumn
						status={value}
						tasks={todays.filter((t) => t.status === value)}
						date={value === 'todo' ? null : $today}
						reorder
					/>
				{/each}
			</div>
		</div>
		<div class="flex shrink-0 items-center gap-4 border-t border-border pt-3">
			<!-- Start begins (or continues) the day with a timed break; Stop ends all tracking, with no break. -->
			<Button
				size="icon"
				class="size-12 shrink-0 rounded-full [&_svg:not([class*='size-'])]:size-6"
				variant={running ? 'outline' : 'default'}
				aria-label={running ? 'Stop day' : 'Start day'}
				{...tooltipProps(running ? 'Stop day' : 'Start day')}
				onclick={running ? stopDay : startDay}
			>
				{#if running}<Square />{:else}<Play />{/if}
			</Button>
			<Timeline tasks={todays} />
		</div>
	</div>
{/if}
