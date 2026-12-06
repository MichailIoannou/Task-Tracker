<script lang="ts">
	const NOTICE_FADE_MS = 400;
	const NOTICE_MS = 4000;
	// Blocks fade in one after another when the strip is drawn.
	const BLOCK_FADE_MS = 900;
	const BLOCK_FADE_STAGGER_MS = 160;
	// The grab width (px) of the end handle of a fully planned block.
	const PLANNED_HANDLE_PX = 6;
	/** Width of the outline around a block's planned part (the `inset-0.5` of its fill). */
	const PLAN_FRAME_PX = 2;

	import { taskHref } from '$lib/taskPanel';
	import { Maximize, Minus, Plus } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { Button } from '$lib/components/ui/button';
	import TimelineMenu from './TimelineMenu.svelte';
	import TimelineAddTask from './TimelineAddTask.svelte';
	import { clock, formatDate, fromDateKey, toDateKey } from '$lib/dates';
	import { tags } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer.svelte';
	import {
		blockClass,
		blockGradient,
		blockLabel,
		breakDotLabel,
		mergeOthers,
		otherLabel,
		buildBlocks,
		handleTime,
		handleWidth,
		layoutTimeline,
		readingClock,
		TITLE_MIN_PX,
		type PlacedBlock
	} from '$lib/timeline';
	import type { Edge, ResizeMode } from '$lib/timelineRules';
	import { createCountUp } from '$lib/countUp.svelte';
	import { createTimelineDrag } from './timelineDrag.svelte';
	import { createTimelinePlace } from './timelinePlace.svelte';
	import type { StripView } from './timelineEdgeExpand.svelte';
	import { createTimelineScroll } from './timelineScroll';
	import { createTimelineZoom } from './timelineZoom.svelte';
	import { tooltipProps } from '$lib/tooltip';
	import type { Task } from '$lib/types';

	/**
	 * `day` is the date key to show (default today). With `focusTaskIds` the strip is in focus mode: only
	 * those tasks' blocks are live (colour, title, handles, move; they never steal from a neighbour and do
	 * not link anywhere), the rest of the day is muted grey, untitled and untouchable.
	 * `readonly` (the phone): always the fit scale; no zoom buttons, wheel, resize handles or moving;
	 * blocks still open their task. A day without blocks draws nothing.
	 */
	let {
		tasks,
		day,
		focusTaskIds,
		readonly = false,
		intro,
		hint,
		bar = false
	}: {
		tasks: Task[];
		day?: string;
		focusTaskIds?: string[];
		readonly?: boolean;
		/** Opening animation key (the Today tab); none: no animation. */
		intro?: string;
		/** Marks the strip as an onboarding hint's target (`data-hint`). */
		hint?: string;
		/** Daily's bottom bar: the labels above a 42 px track whose bottom lines up with the bar's 48 px pills,
		 * and the zoom group as a matching pill. Off (the task page): the compact strip. */
		bar?: boolean;
	} = $props();

	// Opening animation (`intro`, the Today tab): the background wipes in from the left and the blocks
	// follow slightly behind, so the oldest appear first; the shared count-up easing, off when motion is reduced.
	const count = createCountUp(() => intro);
	const wipe = $derived(count.value);
	const wipeClip = (p: number) => (p >= 1 ? undefined : `inset(0 ${(1 - p) * 100}% 0 0)`);
	const focus = $derived(focusTaskIds !== undefined);

	// The viewport (the scrolling box); `strip` is the content inside it, `contentWidth` wide.
	let width = $state(0);
	let scroller: HTMLElement | undefined = $state();
	let strip: HTMLElement | undefined = $state();
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	// The timer store ticks once a second while something is timed; the beat keeps "now" moving otherwise.
	let beat = $state(0);
	onMount(() => {
		const id = setInterval(() => beat++, 15_000);
		return () => clearInterval(id);
	});
	// One "now" per render: the open block's end and the now line both use it.
	const now = $derived.by(() => {
		void beat;
		void timer.current;
		return Date.now();
	});
	// The open block starts where the timer's reading arrived, not at each render's "now".
	const readingAt = readingClock();

	const dayMs = $derived.by(() => {
		if (!day) return now;
		const noon = fromDateKey(day);
		noon.setHours(12);
		return noon.getTime();
	});
	const isToday = $derived(toDateKey(new Date(dayMs)) === toDateKey(new Date(now)));
	// The blocks the rules work on (all of the day) and the ones drawn (focus mode merges the others).
	const blocks = $derived(
		buildBlocks(tasks, $tags, timer.current, now, readingAt(timer.current, now), dayMs)
	);
	const drawn = $derived(focusTaskIds === undefined ? blocks : mergeOthers(blocks, focusTaskIds));
	// What the drag, the placing and the held-edge expansion read of the strip, all lazily.
	const view: StripView = {
		blocks: () => blocks,
		layout: () => layout,
		now: () => now,
		focus: () => focus,
		strip: () => strip,
		stripLeft: () =>
			strip?.getBoundingClientRect().left ??
			(scroller?.getBoundingClientRect().left ?? 0) - (scroller?.scrollLeft ?? 0),
		viewLeft: () => scroller?.getBoundingClientRect().left,
		viewWidth: () => scroller?.clientWidth,
		scrollLeft: () => scroller?.scrollLeft ?? 0,
		scrollTo: (left) => {
			if (scroller) scroller.scrollLeft = left;
		}
	};
	// The drag (resize / move); the layout takes what a held drag adds to the strip.
	const drag = createTimelineDrag({ ...view, say });
	// A task card dragged over the strip and dropped, and the empty-space menu's time and break.
	const place = createTimelinePlace({ ...view, tasks: () => tasks, say });
	// How the strip scrolls in its viewport (staying at "now"), and its zoom (view state, the buttons, the wheel).
	const scroll = createTimelineScroll({
		scroller: () => scroller,
		layout: () => layout,
		busy: () => drag.active || place.active,
		retime: () => {
			drag.retime();
			place.retime();
		}
	});
	const zoom = createTimelineZoom({
		readonly: () => readonly,
		focus: () => focus,
		layout: () => layout,
		scroller: () => scroller,
		width: () => width,
		busy: () => drag.active || place.active,
		scroll
	});
	// The "Add task" panel of a right-click on empty space (the Today strip): the time and the pointer's
	// place; `n` counts the openings, so each one mounts a fresh panel.
	let adding: { at: number; x: number; y: number; n: number } | null = $state(null);
	let addings = 0;
	// What a held drag (a block, or a task card being placed) has added to the strip.
	const layout = $derived(
		layoutTimeline(drawn, width, now, zoom.value, isToday, { ...drag.range, ...place.range })
	);

	/** A block's `li` placement on the strip. */
	function blockLiStyle(block: PlacedBlock): string {
		return `left: ${block.left}px; width: ${block.width}px;`;
	}

	/** The props of a block's link (a plain group in focus mode): its task, its tooltip, the move drag. */
	function blockLinkProps(block: PlacedBlock, label: string) {
		return {
			href: focus ? undefined : taskHref(block.taskId),
			role: focus ? 'group' : undefined,
			'data-task-id': block.taskId,
			'data-block-start': new Date(block.start).toISOString(),
			draggable: 'false' as const,
			'aria-label': label,
			...tooltipProps(label),
			onpointerdown: readonly ? undefined : (e: PointerEvent) => drag.startMove(e, block),
			onpointermove: readonly ? undefined : drag.moveMove,
			onpointerup: readonly ? undefined : drag.endMove,
			onpointercancel: readonly ? undefined : drag.endMove,
			onclick: (e: MouseEvent) => {
				if (drag.swallowClick) e.preventDefault();
			},
			ondragstart: (e: DragEvent) => e.preventDefault()
		};
	}
	// The label over the strip: a task card's placement while one is dragged over, else the dragged edge's.
	const label = $derived(place.label ?? drag.label);
	const listLabel = $derived(
		day
			? `Timeline of ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`
			: "Timeline of today's tracked time"
	);

	function say(err: unknown) {
		notice = err instanceof Error ? err.message : String(err);
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), NOTICE_MS);
	}

	// Keep "now" in view while pinned to the right end.
	$effect(() => scroll.keepEnd());

	// When the strip's origin moves, the time under the left edge is kept.
	$effect(() => scroll.keepOrigin());

	// The wheel over the strip zooms or scrolls it (`zoom.wheel`); the page never scrolls under it.
	// (Added by hand: the listener must be non-passive to cancel the page's own zoom / scroll.)
	$effect(() => {
		const el = scroller;
		if (!el || readonly) return;
		const onWheel = (e: WheelEvent) => zoom.wheel(e, el);
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});
</script>

<!-- `range`: the tracked end of a fully planned block (its <li> is zero wide) sits inside its planned part from
	its start, so it never covers the previous block's end handle. -->
{#snippet handle(block: PlacedBlock, edge: Edge, mode: ResizeMode, hw: number)}
	{@const at = handleTime(block, edge, mode)}
	{@const plan = mode === 'plan'}
	<!-- A focusable separator is a widget (ARIA); Svelte does not know that. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		role="separator"
		tabindex="0"
		aria-orientation="vertical"
		aria-label="{plan
			? 'Planned end'
			: edge === 'start'
				? 'Start'
				: 'End'} of {block.title}, {clock(at)}"
		aria-valuenow={new Date(at).getHours() * 60 + new Date(at).getMinutes()}
		aria-valuetext={clock(at)}
		data-edge={edge}
		data-plan={plan ? 'true' : undefined}
		onpointerdown={(e) => drag.startResize(e, block, edge, mode)}
		onpointermove={drag.moveResize}
		onpointerup={drag.endResize}
		onpointercancel={drag.endResize}
		onkeydown={(e) => drag.keyResize(e, block, edge, mode)}
		class="absolute inset-y-0 z-10 flex cursor-ew-resize touch-none items-center outline-none {edge ===
		'start'
			? 'left-0 justify-start'
			: plan
				? 'justify-end'
				: 'right-0 justify-end'} group/handle"
		style:width="{hw}px"
		style:left={plan
			? `${block.width + block.planWidth - hw}px`
			: mode === 'range'
				? '0px'
				: undefined}
	>
		<span
			class="h-3/5 w-0.5 rounded-full bg-foreground/70 opacity-0 transition-opacity group-hover:opacity-100 group-hover/handle:opacity-100 group-focus-visible/handle:opacity-100 group-has-[:focus-visible]:opacity-100 {drag.isResizing(
				block,
				edge,
				mode
			)
				? 'opacity-100'
				: ''}"
		></span>
	</div>
{/snippet}

<svelte:window onkeydown={drag.onKey} />

{#if !readonly || drawn.length > 0}
	<div
		class="relative flex min-w-0 flex-1 {bar ? 'items-end gap-4' : 'items-start gap-2'}"
		data-hint={hint}
	>
		{#if notice}
			<p
				role="status"
				transition:fade={{ duration: NOTICE_FADE_MS }}
				class="pointer-events-none absolute right-0 bottom-full left-0 z-30 mb-1 truncate rounded bg-popover px-2 py-1 text-xs text-popover-foreground shadow ring-1 ring-foreground/10"
			>
				{notice}
			</p>
		{/if}
		<!-- The scroller's fixed height is its content (strip h-8 / h-7, or h-[42px] in the bar, + labels h-4) plus 12 px that hold its
			horizontal scroll bar, so the timeline does not move when the bar appears or goes (zoom); the negative
			margin (-mb-3) cancels those 12 px. The gap-4 between strips in TrackedTimes.svelte is sized to clear
			that bar: change them together. -->
		<div
			bind:this={scroller}
			bind:clientWidth={width}
			onscroll={scroll.onScroll}
			class="-mb-3 min-w-0 flex-1 [scrollbar-width:thin] {readonly
				? 'h-14 touch-pan-y overflow-hidden'
				: `${bar ? 'h-[70px]' : 'h-15'} overflow-x-auto overflow-y-hidden`}"
		>
			<!-- In the bar the time labels sit above the track (a 16 px row), so the track's bottom meets the pills'. -->
			<div
				bind:this={strip}
				class="flex {bar ? 'flex-col-reverse' : 'flex-col'}"
				style:width="{layout.contentWidth}px"
			>
				<div
					class="relative {readonly
						? 'h-7'
						: bar
							? 'h-[42px]'
							: 'h-8'} overflow-hidden rounded-md bg-muted/50 ring-1 ring-border ring-inset"
					style:clip-path={wipeClip(wipe)}
				>
					{#if drawn.length === 0}
						<!-- An empty strip says what it is for. -->
						<span
							class="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center text-xs text-muted-foreground"
							>{isToday
								? 'Nothing tracked yet. Start the day to fill this in.'
								: 'Nothing tracked on this day.'}</span
						>
					{/if}
					<div aria-hidden="true" class="pointer-events-none absolute inset-0">
						{#each layout.ticks as tick (tick.left)}
							<div
								class="absolute inset-y-0 w-px {tick.major ? 'bg-border' : 'bg-border/50'}"
								style:left="{tick.left}px"
							></div>
						{/each}
					</div>
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="absolute inset-0"
						style:clip-path={wipeClip(Math.max(0, (wipe - 0.25) / 0.75))}
						ondragenter={place.over}
						ondragover={place.over}
						ondragleave={place.leave}
						ondrop={place.drop}
					>
						<TimelineMenu
							{tasks}
							enabled={!readonly && !focus}
							empty={{
								timeAt: place.timeAtX,
								addTask: (at, x, y) => (adding = { at, x, y, n: ++addings }),
								addBreak: place.addBreakHere
							}}
						>
							{#snippet children(props)}
								<ul {...props} aria-label={listLabel} class="absolute inset-0">
									{#each drag.shown as block, i (block.running ? `${block.taskId}:running` : `${block.taskId}:${block.start}`)}
										{#if block.removed}
											<!-- consumed by the dragged edge: gone from the strip -->
										{:else if block.other}
											{@const label = otherLabel(block)}
											<li
												data-testid="timeline-other"
												in:fade={{ duration: BLOCK_FADE_MS, delay: i * BLOCK_FADE_STAGGER_MS }}
												class="absolute inset-y-0"
												style:left="{block.left}px"
												style:width="{block.width}px"
											>
												<div
													role="img"
													aria-label={label}
													{...tooltipProps(label)}
													class="{block.colorClass} h-full rounded-sm border-x border-background"
												></div>
												{#if block.planWidth > 0}
													<!-- Another task's planned time: an outline, no fill. -->
													<div
														data-testid="timeline-other-planned"
														class="absolute inset-y-0 rounded-sm ring-1 ring-muted-foreground/40 ring-inset"
														style:left="{block.width}px"
														style:width="{block.planWidth}px"
													></div>
												{/if}
											</li>
										{:else if block.dot}
											<!-- A short break: a small grey dot over the continuous bar (smaller than the tracking dot); moved, never resized. -->
											{@const label = breakDotLabel(block)}
											<li
												data-testid="timeline-break-dot"
												in:fade={{ duration: BLOCK_FADE_MS, delay: i * BLOCK_FADE_STAGGER_MS }}
												class="absolute inset-y-0 {drag.isMoving(block) ? 'z-20' : 'z-[15]'}"
												style={blockLiStyle(block)}
											>
												<svelte:element
													this={focus ? 'div' : 'a'}
													{...blockLinkProps(block, label)}
													class="absolute top-1/2 left-1/2 flex size-2.5 -translate-1/2 items-center justify-center rounded-full outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
												>
													<span
														class="size-1.5 rounded-full bg-muted-foreground/80 ring-1 ring-background"
													></span>
												</svelte:element>
											</li>
										{:else}
											{@const label = blockLabel(block)}
											{@const hw = handleWidth(block.width)}
											{@const gradient = blockGradient(block.tagColors)}
											{@const joined = block.width > 0}
											<li
												in:fade={{ duration: BLOCK_FADE_MS, delay: i * BLOCK_FADE_STAGGER_MS }}
												class="group absolute inset-y-0 {drag.isMoving(block) ? 'z-20' : ''}"
												style={blockLiStyle(block)}
											>
												{#if block.width > 0}
													<svelte:element
														this={focus ? 'div' : 'a'}
														{...blockLinkProps(block, label)}
														style:background-image={gradient}
														style:background-size={gradient && block.run
															? `${block.run.width}px 100%`
															: undefined}
														style:background-position={gradient && block.run
															? `${block.run.left - block.left}px 0`
															: undefined}
														class={blockClass(
															block,
															TITLE_MIN_PX,
															drag.isTarget(block),
															drag.isMoving(block)
														)}
													>
														{#if block.width >= TITLE_MIN_PX && !block.untitled}
															<span class="min-w-0 truncate">{block.title}</span>
														{/if}
													</svelte:element>
												{/if}
												{#if block.planWidth > 0}
													<!-- The planned part: a faint outline of the tag gradient (60%) around a lighter fill of it (40%), stronger where it lies before now; joined flat to the tracked part. -->
													<div
														data-testid="timeline-planned"
														role="img"
														data-task-id={block.width > 0 ? undefined : block.taskId}
														data-block-start={block.width > 0
															? undefined
															: new Date(block.start).toISOString()}
														aria-label={label}
														{...tooltipProps(label)}
														style:left="{block.width}px"
														style:width="{block.planWidth}px"
														class="absolute inset-y-0 overflow-hidden bg-background {joined
															? 'rounded-l-none rounded-r-sm'
															: 'rounded-sm'}"
													>
														<div
															class="{block.colorClass} absolute inset-0 opacity-60"
															style:background-image={gradient}
														></div>
														<div
															class="absolute inset-0.5 overflow-hidden {joined
																? 'rounded-l-none rounded-r-[3px]'
																: 'rounded-[3px]'} bg-background"
														>
															<div
																data-testid="timeline-planned-fill"
																class="{block.colorClass} absolute inset-0 opacity-40"
																style:background-image={gradient}
															></div>
															{#if block.planFill > 0}
																<div
																	data-testid="timeline-planned-past"
																	class="{block.colorClass} absolute inset-y-0 left-0 opacity-30"
																	style:width="{Math.max(block.planFill - PLAN_FRAME_PX, 0)}px"
																	style:background-image={gradient}
																></div>
															{/if}
														</div>
													</div>
												{/if}
												{#if !readonly && !block.continued && !drag.moving}
													<!-- The edges set the tracked time (snapping, stealing); not the running block's end. -->
													{#if hw > 0}
														{#each ['start', 'end'] as const as edge (edge)}
															{#if !(edge === 'end' && block.running)}
																{@render handle(block, edge, 'edge', hw)}
															{/if}
														{/each}
													{:else if block.width === 0 && !block.running && block.start < now}
														<!-- A fully planned block starting in the past gains tracked time at its end, exactly. -->
														{@render handle(block, 'end', 'range', PLANNED_HANDLE_PX)}
													{/if}
													<!-- The right edge of the planned part: only planned time changes. -->
													{#if block.planEnd !== undefined && !block.running && handleWidth(block.planWidth) > 0}
														{@render handle(block, 'end', 'plan', handleWidth(block.planWidth))}
													{/if}
												{/if}
											</li>
										{/if}
									{/each}
								</ul>
							{/snippet}
						</TimelineMenu>
						{#if place.preview}
							<div
								aria-hidden="true"
								data-testid="timeline-place-preview"
								class="pointer-events-none absolute inset-y-0 z-20 rounded-sm bg-primary/60 ring-2 ring-ring ring-inset"
								style:left="{place.preview.left}px"
								style:width="{place.preview.width}px"
							></div>
						{/if}
					</div>
					{#if layout.nowLeft !== null}
						<div
							aria-hidden="true"
							data-testid="timeline-now"
							class="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-destructive"
							style:left="{layout.nowLeft}px"
						></div>
					{/if}
				</div>
				<div
					aria-hidden="true"
					class="relative h-4 overflow-hidden text-[10px] text-muted-foreground"
				>
					{#each layout.ticks as tick (tick.left)}
						{#if tick.label}
							<span class="absolute top-0.5 pl-0.5 leading-none" style:left="{tick.left}px">
								{tick.label}
							</span>
						{/if}
					{/each}
					{#if label}
						<span
							data-testid="timeline-drag-label"
							class="absolute top-0 z-10 -translate-x-1/2 rounded bg-popover px-1 leading-4 font-medium text-popover-foreground shadow ring-1 ring-foreground/10"
							style:left="{label.left}px"
						>
							{label.text}
						</span>
					{/if}
				</div>
			</div>
		</div>
		{#if adding}
			{#key adding.n}
				{@const n = adding.n}
				<TimelineAddTask
					at={adding.at}
					x={adding.x}
					y={adding.y}
					date={toDateKey(new Date(dayMs))}
					{say}
					onclose={() => {
						// A newer panel may be open by now: only close this one.
						if (adding?.n === n) adding = null;
					}}
				/>
			{/key}
		{/if}
		{#if !readonly}
			<!-- One outlined group as tall as the strip; in the bar, a pill like Start day and Breaks. -->
			<div
				class="flex shrink-0 items-center border border-border {bar
					? 'h-12 rounded-xl bg-card px-[7px] shadow-sm'
					: 'h-8 rounded-md p-0.5'}"
				role="group"
				aria-label="Zoom"
			>
				<Button
					variant="ghost"
					size={bar ? 'icon' : 'icon-xs'}
					aria-label="Zoom out"
					disabled={layout.zoom <= 1}
					{...tooltipProps('Zoom out')}
					onclick={zoom.zoomOut}
				>
					<Minus class={bar ? 'size-5' : undefined} strokeWidth={bar ? 1.6 : 2} />
				</Button>
				<Button
					variant="ghost"
					size={bar ? 'icon' : 'icon-xs'}
					aria-label="Zoom in"
					disabled={layout.zoom >= layout.maxZoom}
					{...tooltipProps('Zoom in')}
					onclick={zoom.zoomIn}
				>
					<Plus class={bar ? 'size-5' : undefined} strokeWidth={bar ? 1.6 : 2} />
				</Button>
				<Button
					variant="ghost"
					size={bar ? 'icon' : 'icon-xs'}
					aria-label="Fit the day"
					disabled={layout.zoom <= 1}
					{...tooltipProps('Fit the whole day')}
					onclick={zoom.fit}
				>
					<Maximize />
				</Button>
			</div>
		{/if}
	</div>
{/if}
