<script lang="ts">
	import { fade } from 'svelte/transition';
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { Button } from '$lib/components/ui/button';
	import { motionMs } from '$lib/motion';
	import { theme } from '$lib/stores/settings';
	import {
		bubblePath,
		cutout,
		cutoutRadius,
		placeCallout,
		scrimPath,
		tailAlong,
		type Box
	} from '$lib/hints/geometry';
	import { WELCOME, type Placement } from '$lib/hints/sequences';

	/**
	 * One onboarding hint over the whole window: a scrim with a cut-out around the target, a ring inside the
	 * cut-out, and a speech-bubble callout pointing at it. With `welcome`, the centred welcome card instead.
	 * The target is looked up every frame, so the hint follows it through resizes, scrolling and layout
	 * changes, and hides while it is gone.
	 */
	let {
		welcome = false,
		target = '',
		text = '',
		index = 0,
		total = 1,
		width = 300,
		pad = 6,
		radius = 10,
		placement = 'auto',
		onnext,
		onclose,
		onskip
	}: {
		welcome?: boolean;
		/** CSS selector of the element pointed at. */
		target?: string;
		text?: string;
		index?: number;
		total?: number;
		width?: number;
		pad?: number;
		radius?: number | 'round';
		placement?: Placement;
		/** Next / Got it / a click anywhere / Enter (the welcome: Show me). */
		onnext: () => void;
		/** Esc. */
		onclose: () => void;
		/** Skip. */
		onskip: () => void;
	} = $props();

	const WELCOME_WIDTH = 400;
	const GLIDE_MS = 200;

	let view = $state({ width: document.documentElement.clientWidth, height: window.innerHeight });
	let targetBox = $state<Box | null>(null);
	let cardHeight = $state(0);
	let card = $state<HTMLElement>();
	let main = $state<HTMLButtonElement | null>(null);

	const same = (a: Box | null, b: Box | null) =>
		a === b ||
		(!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

	function measure() {
		const w = document.documentElement.clientWidth;
		const h = window.innerHeight;
		if (w !== view.width || h !== view.height) view = { width: w, height: h };
		const r = target ? document.querySelector(target)?.getBoundingClientRect() : undefined;
		const box =
			r && r.width + r.height > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
		if (!same(box, targetBox)) targetBox = box;
	}

	$effect(() => {
		let frame = 0;
		const loop = () => {
			measure();
			frame = requestAnimationFrame(loop);
		};
		loop();
		return () => cancelAnimationFrame(frame);
	});

	// A new step brings its target into view.
	$effect(() => {
		if (target) document.querySelector(target)?.scrollIntoView({ block: 'nearest' });
	});

	const cardWidth = $derived(welcome ? WELCOME_WIDTH : width);
	const hole = $derived(!welcome && targetBox ? cutout(targetBox, pad, view) : null);
	// Hidden while the target is missing; the welcome needs none.
	const shown = $derived(welcome || hole !== null);
	const placed = $derived(
		hole
			? placeCallout(hole, { width: cardWidth, height: cardHeight }, view, placement)
			: {
					side: null,
					x: (view.width - cardWidth) / 2,
					y: Math.max(12, (view.height - cardHeight) / 2)
				}
	);

	// Between hints the cut-out and the callout glide; following a moving target (or a resize) is instant.
	const holeAt = new Tween<Box>({ x: 0, y: 0, width: 0, height: 0 }, { easing: cubicOut });
	const cardAt = new Tween({ x: 0, y: 0 }, { easing: cubicOut });
	// The step last drawn with its target: a different one glides, the same one follows instantly.
	let lastIndex = -1;
	$effect(() => {
		const duration = lastIndex >= 0 && lastIndex !== index ? motionMs(GLIDE_MS) : 0;
		if (hole) {
			lastIndex = index;
			holeAt.set(hole, { duration });
		}
		cardAt.set({ x: placed.x, y: placed.y }, { duration });
	});

	const holeRadius = $derived(hole ? cutoutRadius(holeAt.current, radius) : 0);
	const scrim = $derived(scrimPath(view, hole ? holeAt.current : null, holeRadius));
	const bubble = $derived(
		bubblePath(
			{ width: cardWidth, height: cardHeight },
			placed.side,
			placed.side ? tailAlong(holeAt.current, placed.side, cardAt.current) : 0
		)
	);
	const last = $derived(index >= total - 1);

	// The main button has the focus, and keeps it within the callout.
	$effect(() => {
		void index;
		if (shown) main?.focus({ preventScroll: true });
	});

	// Keys go to the hint, not the app below. Enter / Space on one of its own buttons press that button.
	$effect(() => {
		if (!shown) return;
		function onkeydown(e: KeyboardEvent) {
			const own = e.target instanceof HTMLButtonElement && !!card?.contains(e.target);
			e.stopPropagation();
			if (e.key === 'Escape') {
				e.preventDefault();
				if (welcome) onskip();
				else onclose();
			} else if ((e.key === 'Enter' || e.key === ' ') && !own) {
				e.preventDefault();
				onnext();
			} else if (e.key === 'Tab') {
				const buttons = [...(card?.querySelectorAll('button') ?? [])];
				if (buttons.length === 0) return;
				const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
				const to = (at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
				e.preventDefault();
				buttons[to].focus();
			}
		}
		window.addEventListener('keydown', onkeydown, true);
		return () => window.removeEventListener('keydown', onkeydown, true);
	});

	// A click anywhere goes on (the highlighted control does not react); the welcome waits for its buttons.
	function onclick(e: MouseEvent) {
		if (welcome || card?.contains(e.target as Node)) return;
		onnext();
	}

	const scrimFill = $derived(
		$theme === 'light' ? { color: '#2e3440', opacity: 0.45 } : { color: '#000000', opacity: 0.6 }
	);
</script>

{#if shown}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-[1000]"
		data-testid="hint-overlay"
		transition:fade|global={{ duration: motionMs(150) }}
		{onclick}
	>
		<svg
			class="pointer-events-none absolute inset-0"
			width={view.width}
			height={view.height}
			viewBox="0 0 {view.width} {view.height}"
			aria-hidden="true"
		>
			<path d={scrim} fill-rule="evenodd" fill={scrimFill.color} fill-opacity={scrimFill.opacity} />
		</svg>
		{#if hole}
			<div
				class="pointer-events-none absolute box-border border-2 border-primary"
				style:left="{holeAt.current.x}px"
				style:top="{holeAt.current.y}px"
				style:width="{holeAt.current.width}px"
				style:height="{holeAt.current.height}px"
				style:border-radius="{holeRadius}px"
				aria-hidden="true"
			></div>
		{/if}

		<div
			bind:this={card}
			bind:clientHeight={cardHeight}
			role="dialog"
			aria-modal="true"
			aria-label={welcome ? WELCOME.title : 'Hint'}
			class="absolute text-left text-popover-foreground"
			style:left="{cardAt.current.x}px"
			style:top="{cardAt.current.y}px"
			style:width="{cardWidth}px"
		>
			<!-- The bubble: box and tail are one path, one fill and one stroke, so there is no seam. -->
			<svg
				class="pointer-events-none absolute inset-0 overflow-visible"
				width={cardWidth}
				height={cardHeight}
				aria-hidden="true"
			>
				<path
					d={bubble}
					style="fill: var(--popover); stroke: var(--border)"
					stroke-width="1"
					stroke-linejoin="round"
				/>
			</svg>
			{#if welcome}
				<div class="relative p-6">
					<img src="/favicon.png" alt="" class="mb-4 size-14" />
					<h2 class="mb-2 text-xl leading-7 font-semibold">{WELCOME.title}</h2>
					<p class="mb-5 text-sm leading-[21px] text-muted-foreground">{WELCOME.body}</p>
					<div class="flex gap-2">
						<Button bind:ref={main} class="h-8 rounded-md px-3.5 text-[13px]" onclick={onnext}
							>{WELCOME.primary}</Button
						>
						<Button variant="outline" class="h-8 rounded-md px-3.5 text-[13px]" onclick={onskip}
							>{WELCOME.secondary}</Button
						>
					</div>
					<p class="mt-4 text-xs leading-[18px] text-muted-foreground">{WELCOME.note}</p>
				</div>
			{:else}
				<div class="relative px-4 pt-3.5 pb-3">
					<p class="text-sm leading-5">{text}</p>
					<div class="mt-3 flex items-center gap-3">
						<button
							type="button"
							class="rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline"
							onclick={onskip}>Skip</button
						>
						<span class="ml-auto text-xs text-muted-foreground tabular-nums">
							{total > 1 ? `${index + 1} of ${total}` : ''}
						</span>
						<Button bind:ref={main} class="h-8 rounded-md px-3.5 text-[13px]" onclick={onnext}
							>{last ? 'Got it' : 'Next'}</Button
						>
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
