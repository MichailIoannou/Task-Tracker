<script lang="ts">
	import { closeTask, switchTask } from '$lib/taskPanel';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import TimerButton from '$lib/components/shared/TimerButton.svelte';
	import DeleteTaskDialog from '$lib/components/shared/DeleteTaskDialog.svelte';
	import TaskFields from '$lib/components/main/TaskFields.svelte';
	import PhoneTask from '$lib/components/phone/PhoneTask.svelte';
	import { isPhone } from '$lib/platform';
	import { commitTitle } from '$lib/rename';
	import { loaded, tags, tasks } from '$lib/stores/tasks';
	import { isBreakTask } from '$lib/constants';
	import { normalizeTitle } from '$lib/taskSuggest';
	import { formatDate } from '$lib/dates';
	import { newestFirst, usageLevel, usageWeeks } from '$lib/crossDay';
	import { today } from '$lib/stores/today.svelte';
	import { formatSecsHM } from '$lib/utils';
	import type { Task } from '$lib/types';

	let { id, ongone }: { id: string; ongone: () => void } = $props();

	const task = $derived($tasks.find((t) => t.id === id));

	// Its days: every task with its name (the cross-day task, see crossDay.ts), undated first, then newest.
	const key = $derived(task ? normalizeTitle(task.title) : '');
	const days = $derived(
		task && !isBreakTask(task, $tags)
			? newestFirst($tasks.filter((t) => normalizeTitle(t.title) === key && !isBreakTask(t, $tags)))
			: []
	);
	// The name it goes by across days (the newest day's spelling, as on the Tasks page).
	const crossName = $derived(days[0]?.title ?? '');
	const index = $derived(days.findIndex((d) => d.id === id));
	const total = $derived(days.reduce((s, d) => s + d.trackedSecs, 0));
	const first = $derived(days.filter((d) => d.date).at(-1)?.date ?? null);

	const shortDay = (d: string | null) =>
		d ? formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date';
	const show = (t: Task) => switchTask(t.id);

	// "When it was used": the Tasks page's year of days up to today; a used day links to its task.
	const heat = $derived.by(() => {
		const byDate = new Map(days.flatMap((d) => (d.date ? [[d.date, d] as const] : [])));
		return usageWeeks(days, today.current).map((col) =>
			col.map((cell) => ({ ...cell, task: byDate.get(cell.date) ?? null }))
		);
	});
	const months = $derived(
		heat.map((col, i) => {
			const m = formatDate(col[0].date, { month: 'short' });
			const starts = (j: number) =>
				j === 0 ||
				formatDate(heat[j][0].date, { month: 'short' }) !==
					formatDate(heat[j - 1][0].date, { month: 'short' });
			return starts(i) &&
				!(i + 1 < heat.length && starts(i + 1)) &&
				!(i + 2 < heat.length && starts(i + 2))
				? m
				: '';
		})
	);
	const level = (t: Task | null) => usageLevel(t ? t.trackedSecs : null);

	// Thin popup: "This day" and "All days" become tabs (the wide popup shows both side by side).
	let tab = $state<'day' | 'all'>('day');
	const pick = (t: Task) => {
		show(t);
		tab = 'day';
	};
	let deleteOpen = $state(false);
	let shown = false;

	// A task that was on screen and then vanished was deleted (here or in another window).
	$effect(() => {
		if (task) shown = true;
		else if (shown) ongone();
	});
</script>

{#if task}
	{#if isPhone}
		<PhoneTask {task} />
	{:else}
		<div class="@container flex flex-col gap-5">
			<div class="flex items-center gap-2">
				<Button variant="ghost" size="sm" onclick={() => closeTask()}><ArrowLeft /> Back</Button>
				<span class="flex-1"></span>
				<TimerButton {task} labelled variant="default" size="sm" />
			</div>

			<div class="flex flex-col gap-1">
				<input
					value={task.title}
					onchange={(e) => commitTitle(task, e.currentTarget)}
					aria-label="Title"
					placeholder="Untitled"
					class="w-full rounded-md bg-transparent px-2 py-1 text-4xl leading-tight font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
				/>
				<!-- The same facts as the Tasks page's number tiles, as one line under the name. -->
				<p
					class="flex flex-wrap items-center gap-x-2 px-2 text-sm text-muted-foreground tabular-nums"
				>
					{#if days.length > 1}
						<span>Used on {days.length} days</span><span>·</span>
						<span>{formatSecsHM(total)} in all</span><span>·</span>
						<span>since {first ? formatDate(first, { day: 'numeric', month: 'short' }) : '-'}</span
						><span>·</span>
						<a
							href="/tasks?task={encodeURIComponent(key)}"
							class="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
							>Manage across days <ArrowRight class="size-3.5" /></a
						>
					{:else}
						<span>Only used on this day so far</span>
					{/if}
				</p>
			</div>

			{#if days.length}
				<!-- "When it was used": the Tasks page's strip, full width; used days are buttons, the ring is the day shown. -->
				<!-- A task used on several days is the task popup's hint target. -->
				<section
					class="flex flex-col gap-2 px-2"
					aria-label="When it was used"
					data-hint={days.length > 1 ? 'task-days' : undefined}
				>
					<div class="flex items-center gap-3">
						<span class="text-sm font-medium">When it was used</span>
						{#if days.length > 1}
							<div class="flex items-center gap-1">
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label="Earlier day"
									disabled={index >= days.length - 1}
									onclick={() => show(days[index + 1])}><ChevronLeft /></Button
								>
								<span class="text-sm tabular-nums">{shortDay(task.date)}</span>
								<span class="hidden text-xs text-muted-foreground tabular-nums @xl:inline"
									>· day {days.length - index} of {days.length}</span
								>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label="Later day"
									disabled={index <= 0}
									onclick={() => show(days[index - 1])}><ChevronRight /></Button
								>
							</div>
						{/if}
						<span class="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground"
							>less
							<span class="size-2.5 rounded-[2px] bg-foreground/8"></span><span
								class="size-2.5 rounded-[2px] bg-primary/40"
							></span><span class="size-2.5 rounded-[2px] bg-primary/70"></span><span
								class="size-2.5 rounded-[2px] bg-primary"
							></span>
							more</span
						>
					</div>
					<div class="flex gap-2">
						<div
							class="flex flex-col justify-between pt-[2px] pb-[16px] text-[10px] leading-none text-muted-foreground"
						>
							<span>Mon</span><span>Thu</span><span>Sun</span>
						</div>
						<div class="flex flex-1 flex-col gap-1">
							<div class="flex gap-[3px]">
								{#each heat as col, i (i)}
									<div
										class="flex-1 flex-col gap-[3px] {i < heat.length / 2
											? 'hidden @3xl:flex'
											: 'flex'}"
									>
										{#each col as cell (cell.date)}
											{#if cell.task}
												{@const t = cell.task}
												<button
													type="button"
													class="aspect-square w-full rounded-[2px] {level(t)} {t.id === id
														? 'outline-2 outline-offset-1 outline-primary'
														: 'hover:ring-1 hover:ring-foreground/60'}"
													aria-label="Show {shortDay(cell.date)}"
													title={shortDay(cell.date)}
													onclick={() => pick(t)}
												></button>
											{:else}
												<span
													class="aspect-square w-full rounded-[2px] {cell.future
														? ''
														: level(null)}"
												></span>
											{/if}
										{/each}
									</div>
								{/each}
							</div>
							<div class="flex gap-[3px] text-[10px] leading-none text-muted-foreground">
								{#each months as m, i (i)}<span
										class="min-w-0 flex-1 overflow-visible whitespace-nowrap {i < heat.length / 2
											? 'hidden @3xl:block'
											: ''}">{m}</span
									>{/each}
							</div>
						</div>
					</div>
				</section>
			{/if}

			<Separator class="hidden @3xl:block" />

			<!-- Thin popup only: the two columns become tabs, styled like the app's top navigation. -->
			<div class="-mt-2 flex border-b border-border @3xl:hidden" role="tablist">
				{#each [{ v: 'day', l: `This day · ${shortDay(task.date)}` }, { v: 'all', l: `All days · ${days.length}` }] as t (t.v)}
					<button
						type="button"
						role="tab"
						aria-selected={tab === t.v}
						class="relative px-4 py-2 text-sm font-medium {tab === t.v
							? 'text-foreground'
							: 'text-muted-foreground hover:text-foreground'}"
						onclick={() => (tab = t.v as 'day' | 'all')}
					>
						{t.l}
						{#if tab === t.v}<span
								class="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary"
							></span>{/if}
					</button>
				{/each}
			</div>

			<!-- Two even columns, the same flat section style on both sides. -->
			<div class="grid grid-cols-1 @3xl:grid-cols-2 @3xl:divide-x @3xl:divide-border">
				<div class="min-w-0 flex-col gap-4 @3xl:flex @3xl:pr-6 {tab === 'day' ? 'flex' : 'hidden'}">
					<h3
						class="hidden px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase @3xl:block"
					>
						This day · {shortDay(task.date)}
					</h3>
					<TaskFields {task} notesLabel="Notes" />
				</div>

				{#if days.length}
					<!-- Its days: the Tasks page's days table, narrowed to one column per row. -->
					<section
						class="min-w-0 flex-col gap-2 @3xl:flex @3xl:pl-6 {tab === 'all' ? 'flex' : 'hidden'}"
						aria-label="Days"
					>
						<h3
							class="hidden px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase @3xl:block"
						>
							All days
						</h3>
						<ul class="flex flex-col divide-y divide-border">
							{#each days as d (d.id)}
								<li>
									<button
										type="button"
										class="relative grid w-full grid-cols-[1fr_auto_3rem] items-center gap-x-3 gap-y-0.5 rounded-md px-2 py-2 text-left hover:bg-muted/60 {d.id ===
										id
											? 'bg-muted'
											: ''}"
										aria-label="Show {shortDay(d.date)}"
										aria-current={d.id === id}
										onclick={() => pick(d)}
									>
										{#if d.id === id}<span
												class="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-primary"
											></span>{/if}
										<span class="text-sm">{shortDay(d.date)}</span>
										<span class="justify-self-end"><StatusBadge status={d.status} /></span>
										<span class="text-right text-sm tabular-nums"
											>{formatSecsHM(d.trackedSecs)}</span
										>
										{#if d.description.trim() || d.title !== crossName}
											<span class="col-span-3 truncate text-xs text-muted-foreground">
												{#if d.title !== crossName}as “{d.title}”{d.description.trim()
														? ' · '
														: ''}{/if}{d.description.trim().split('\n')[0]}
											</span>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
						{#if days.length === 1}
							<p class="px-2 text-xs text-muted-foreground">
								Give another day's task the same name and it is listed here, with its own notes.
							</p>
						{/if}
					</section>
				{/if}
			</div>
			<!-- At the foot of the page, away from Start timer, so a missed click cannot reach it. -->
			<div class="flex justify-end border-t border-border pt-4">
				<Button
					variant="ghost"
					size="sm"
					class="text-destructive hover:bg-destructive/10 hover:text-destructive"
					onclick={() => (deleteOpen = true)}><Trash2 /> Delete task</Button
				>
			</div>
		</div>
		<DeleteTaskDialog {task} bind:open={deleteOpen} />
	{/if}
{:else if $loaded}
	<p class="text-center text-sm text-muted-foreground">
		Task not found. <a href="/today" class="underline">Back to Daily</a>
	</p>
{/if}
