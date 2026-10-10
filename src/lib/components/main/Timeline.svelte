<script module lang="ts">
	// The Today strip's zoom (1 = fit) is view state: it outlives the tab but is not saved. Focus-mode
	// strips keep their own, per instance.
	let todayZoom = $state(1);
</script>

<script lang="ts">
	import { Maximize, Minus, Plus } from '@lucide/svelte';
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { Button } from '$lib/components/ui/button';
	import TimelineMenu from './TimelineMenu.svelte';
	import { formatDate, toDateKey } from '$lib/dates';
	import { tags } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer';
	import {
		blockLabel,
		mergeOthers,
		otherLabel,
		buildBlocks,
		clock,
		handleWidth,
		layoutTimeline,
		readingClock
	} from '$lib/timeline';
	import { MINUTE } from '$lib/timelineRules';
	import { createTimelineDrag } from './timelineDrag.svelte';
	import { tooltipProps } from '$lib/tooltip';
	import type { Task } from '$lib/types';

	// A block shows its title once it has this much room.
	const TITLE_MIN_PX = 44;

	/**
	 * `day` is the date key to show (default today). With `focusTaskId` the strip is in focus mode: only
	 * that task's blocks are live (colour, title, handles, move; they never steal from a neighbour and do
	 * not link anywhere), the rest of the day is muted grey, untitled and untouchable.
	 * `readonly` (the phone): always the fit scale; no zoom buttons, wheel, resize handles or moving;
	 * blocks still open their task. A day without blocks draws nothing.
	 */
	let {
		tasks,
		day,
		focusTaskId,
		readonly = false
	}: { tasks: Task[]; day?: string; focusTaskId?: string; readonly?: boolean } = $props();
	const focus = $derived(focusTaskId !== undefined);
	let ownZoom = $state(1);
	const zoom = $derived(readonly ? 1 : focus ? ownZoom : todayZoom);
	function setZoom(z: number) {
		if (focus) ownZoom = z;
		else todayZoom = z;
	}

	// How much one "+" / "−" press zooms
	const ZOOM_STEP = 1.5;
	const NOTICE_MS = 4000;

	// The viewport (the scrolling box); `strip` is the content inside it, `contentWidth` wide.
	let width = $state(0);
	let scroller: HTMLElement | undefined = $state();
	let strip: HTMLElement | undefined = $state();
	// Not scrolled away from the right end: "now" stays in view as time passes.
	let pinned = true;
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
		void $timer;
		return Date.now();
	});
	// The open block starts where the timer's reading arrived, not at each render's "now".
	const readingAt = readingClock();

	const dayMs = $derived.by(() => {
		if (!day) return now;
		const [y, m, d] = day.split('-').map(Number);
		return new Date(y, m - 1, d, 12).getTime();
	});
	const isToday = $derived(toDateKey(new Date(dayMs)) === toDateKey(new Date(now)));
	// The blocks the rules work on (all of the day) and the ones drawn (focus mode merges the others).
	const blocks = $derived(buildBlocks(tasks, $tags, $timer, now, readingAt($timer, now), dayMs));
	const drawn = $derived(focusTaskId === undefined ? blocks : mergeOthers(blocks, focusTaskId));
	// The drag (resize / move / swap) reads everything lazily; the layout takes its previewed start.
	const drag = createTimelineDrag({
		blocks: () => blocks,
		layout: () => layout,
		now: () => now,
		focus: () => focus,
		strip: () => strip,
		scrollLeft: () => scroller?.scrollLeft ?? 0,
		say
	});
	const layout = $derived(layoutTimeline(drawn, width, now, zoom, isToday, drag.dragStart));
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

	/** Zooms by `factor`, keeping the time at viewport x `anchorX` where it is (or, with `keepEnd`, the right end when it was in view). */
	async function zoomBy(factor: number, anchorX: number, keepEnd = false) {
		if (drag.active || !scroller || layout.origin === null) return;
		const next = Math.min(Math.max(layout.zoom * factor, 1), layout.maxZoom);
		if (next === layout.zoom) return;
		const minutes = (scroller.scrollLeft + anchorX) / layout.pxPerMin;
		// The buttons keep "now" in view when the strip was at its right end.
		const toEnd = keepEnd && pinned;
		pinned = toEnd;
		setZoom(next);
		await tick();
		if (toEnd) return;
		if (scroller) scroller.scrollLeft = minutes * layout.fitPxPerMin * next - anchorX;
	}

	function fit() {
		pinned = true;
		setZoom(1);
		if (scroller) scroller.scrollLeft = 0;
	}

	function onScroll() {
		if (scroller) pinned = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 2;
	}

	// Keep "now" in view while pinned to the right end.
	$effect(() => {
		void layout.contentWidth;
		void layout.nowLeft;
		if (!drag.active && pinned && scroller) scroller.scrollLeft = scroller.scrollWidth;
	});

	// The origin moves when the first block is dragged earlier, and the scale can change with it. Keep the
	// same time under the left edge: convert the offset at the old scale and origin to the new one. Not during
	// a drag, where the strip grows under the pointer and the drag counts the scroll offset as movement.
	let seen: { origin: number | null; pxPerMin: number } | null = null;
	$effect(() => {
		const { origin, pxPerMin } = layout;
		const prev = seen;
		seen = { origin, pxPerMin };
		if (
			drag.active ||
			!prev ||
			pinned ||
			!scroller ||
			origin === null ||
			prev.origin === null ||
			origin === prev.origin
		)
			return;
		const minutes = scroller.scrollLeft / prev.pxPerMin + (prev.origin - origin) / MINUTE;
		scroller.scrollLeft = minutes * pxPerMin;
	});

	// The wheel over the strip: up / down zooms around the pointer (Ctrl or not); a horizontal wheel, a
	// swipe, or Shift + wheel scrolls the zoomed strip sideways. The page never scrolls under it.
	// (Added by hand: the listener must be non-passive to cancel the page's own zoom / scroll.)
	$effect(() => {
		const el = scroller;
		if (!el || readonly) return;
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			// Wheel deltas come in lines or pages in some browsers; turn them into pixels.
			const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1;
			const dx = e.deltaX * unit;
			const dy = e.deltaY * unit;
			const horizontal = !e.ctrlKey && (e.shiftKey || Math.abs(dx) > Math.abs(dy));
			if (horizontal) {
				el.scrollLeft += Math.abs(dx) > Math.abs(dy) ? dx : dy;
			} else {
				void zoomBy(Math.exp(-dy * 0.0025), e.clientX - el.getBoundingClientRect().left);
			}
		};
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});
</script>

<svelte:window onkeydown={drag.onKey} />

{#if !readonly || drawn.length > 0}
	<div class="relative flex min-w-0 flex-1 items-start gap-2">
		{#if notice}
			<p
				role="status"
				transition:fade={{ duration: 400 }}
				class="pointer-events-none absolute right-0 bottom-full left-0 z-30 mb-1 truncate rounded bg-popover px-2 py-1 text-xs text-popover-foreground shadow ring-1 ring-foreground/10"
			>
				{notice}
			</p>
		{/if}
		<!-- The 12 px under the scroller (pb-3) hold its horizontal scroll bar; the negative margin (-mb-3) cancels
			them. The gap-4 between strips in TrackedTimes.svelte is sized to clear that bar: change them together. -->
		<div
			bind:this={scroller}
			bind:clientWidth={width}
			onscroll={onScroll}
			class="-mb-3 min-w-0 flex-1 [scrollbar-width:thin] pb-3 {readonly
				? 'touch-pan-y overflow-hidden'
				: 'overflow-x-auto overflow-y-hidden'}"
		>
			<div bind:this={strip} style:width="{layout.contentWidth}px">
				<div
					class="relative {readonly
						? 'h-7'
						: 'h-8'} overflow-hidden rounded-md bg-muted/50 ring-1 ring-border ring-inset"
				>
					<div aria-hidden="true" class="pointer-events-none absolute inset-0">
						{#each layout.ticks as tick (tick.left)}
							<div
								class="absolute inset-y-0 w-px {tick.major ? 'bg-border' : 'bg-border/50'}"
								style:left="{tick.left}px"
							></div>
						{/each}
					</div>
					<TimelineMenu {tasks} enabled={!readonly && !focus}>
						{#snippet children(props)}
							<ul {...props} aria-label={listLabel} class="absolute inset-0">
								{#each drag.shown as block (`${block.taskId}:${block.start}`)}
									{#if block.removed}
										<!-- consumed by the dragged edge: gone from the strip -->
									{:else if block.other}
										{@const label = otherLabel(block)}
										<li
											data-testid="timeline-other"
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
										</li>
									{:else}
										{@const label = blockLabel(block)}
										{@const hw = handleWidth(block.width)}
										<li
											class="group absolute inset-y-0 {drag.isMoving(block) ? 'z-20' : ''}"
											style:left="{block.left}px"
											style:width="{block.width}px"
											style:transform={drag.offsetOf(block) !== undefined
												? `translateX(${drag.offsetOf(block)}px)`
												: undefined}
										>
											<svelte:element
												this={focus ? 'div' : 'a'}
												href={focus ? undefined : `/task/${block.taskId}`}
												role={focus ? 'group' : undefined}
												data-task-id={block.taskId}
												draggable="false"
												aria-label={label}
												{...tooltipProps(label)}
												onpointerdown={readonly
													? undefined
													: (e: PointerEvent) => drag.startMove(e, block)}
												onpointermove={readonly ? undefined : drag.moveMove}
												onpointerup={readonly ? undefined : drag.endMove}
												onpointercancel={readonly ? undefined : drag.endMove}
												onclick={(e: MouseEvent) => {
													if (drag.swallowClick) e.preventDefault();
												}}
												ondragstart={(e: DragEvent) => e.preventDefault()}
												class="{block.colorClass} flex h-full items-center overflow-hidden {block.running
													? 'rounded-l-sm rounded-r-none'
													: 'rounded-sm'} border-x border-background {block.width >= TITLE_MIN_PX
													? 'px-1.5'
													: ''} text-xs outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset {block.running
													? 'brightness-110'
													: ''} {drag.isTarget(block)
													? 'ring-2 ring-ring ring-inset'
													: ''} {drag.isMoving(block) ? 'opacity-70 shadow-md' : ''}"
											>
												{#if block.width >= TITLE_MIN_PX}
													<span class="min-w-0 truncate">{block.title}</span>
												{/if}
											</svelte:element>
											{#if !readonly && hw > 0 && !drag.moving}
												{#each ['start', 'end'] as const as edge (edge)}
													{#if !(edge === 'end' && block.running)}
														{@const at = edge === 'start' ? block.start : block.end}
														<!-- A focusable separator is a widget (ARIA); Svelte does not know that. -->
														<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
														<div
															role="separator"
															tabindex="0"
															aria-orientation="vertical"
															aria-label="{edge === 'start'
																? 'Start'
																: 'End'} of {block.title}, {clock(at)}"
															aria-valuenow={new Date(at).getHours() * 60 +
																new Date(at).getMinutes()}
															aria-valuetext={clock(at)}
															data-edge={edge}
															onpointerdown={(e) => drag.startResize(e, block, edge)}
															onpointermove={drag.moveResize}
															onpointerup={drag.endResize}
															onpointercancel={drag.endResize}
															onkeydown={(e) => drag.keyResize(e, block, edge)}
															class="absolute inset-y-0 z-10 flex cursor-ew-resize touch-none items-center outline-none {edge ===
															'start'
																? 'left-0 justify-start'
																: 'right-0 justify-end'} group/handle"
															style:width="{hw}px"
														>
															<span
																class="h-3/5 w-0.5 rounded-full bg-foreground/70 opacity-0 transition-opacity group-hover:opacity-100 group-hover/handle:opacity-100 group-focus-visible/handle:opacity-100 group-has-[:focus-visible]:opacity-100 {drag.isResizing(
																	block,
																	edge
																)
																	? 'opacity-100'
																	: ''}"
															></span>
														</div>
													{/if}
												{/each}
											{/if}
										</li>
									{/if}
								{/each}
							</ul>
						{/snippet}
					</TimelineMenu>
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
					{#if drag.dragLabel}
						<span
							data-testid="timeline-drag-label"
							class="absolute top-0 z-10 -translate-x-1/2 rounded bg-popover px-1 leading-4 font-medium text-popover-foreground shadow ring-1 ring-foreground/10"
							style:left="{drag.dragLabel.left}px"
						>
							{drag.dragLabel.text}
						</span>
					{/if}
				</div>
			</div>
		</div>
		{#if !readonly}
			<div class="flex shrink-0 items-center gap-0.5">
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label="Zoom out"
					disabled={layout.zoom <= 1}
					{...tooltipProps('Zoom out')}
					onclick={() => zoomBy(1 / ZOOM_STEP, width / 2, true)}
				>
					<Minus />
				</Button>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label="Zoom in"
					disabled={layout.zoom >= layout.maxZoom}
					{...tooltipProps('Zoom in')}
					onclick={() => zoomBy(ZOOM_STEP, width / 2, true)}
				>
					<Plus />
				</Button>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label="Fit the day"
					disabled={layout.zoom <= 1}
					{...tooltipProps('Fit the whole day')}
					onclick={fit}
				>
					<Maximize />
				</Button>
			</div>
		{/if}
	</div>
{/if}
