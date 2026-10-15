<script lang="ts">
	/**
	 * Kit timeline strip: the look of the app's day Timeline (main/Timeline.svelte + lib/timeline.ts).
	 * Reduced: static sample blocks between 8:00 and 14:00 laid out in percent (no data, drag, resize, menu or
	 * scrolling): tracked blocks (one-tag and two-tag gradients), a break block, a break dot, a running block
	 * with its planned part joined on, a fully planned block, the now line, ticks and hour labels.
	 * Opening animation as in the app: the strip wipes in from the left and the blocks fade in one after
	 * another; `replay` runs it again, `speed` scales every duration.
	 * `state`: normal, hovered (resize handles of the first block), selected (first block is the drop
	 * target), dragged (first block being moved).
	 */
	import { onDestroy, untrack } from 'svelte';

	let {
		tagColor = 'nord8',
		titles = true,
		showNow = true,
		state: shown = 'normal',
		replay = 0,
		speed = 1,
		height = 32,
		radius = 6,
		wipeMs = 900,
		fadeMs = 900,
		staggerMs = 160,
		easing = 'in-out'
	}: {
		/** Tag colour of the first block (a swatch nord7..15). */
		tagColor?: string;
		titles?: boolean;
		showNow?: boolean;
		state?: string;
		/** Bump to run the opening animation again. */
		replay?: number;
		/** Animation speed factor (0.5 = half speed). */
		speed?: number;
		height?: number;
		radius?: number;
		wipeMs?: number;
		fadeMs?: number;
		staggerMs?: number;
		easing?: string;
	} = $props();

	const START = 8 * 60;
	const SPAN = 6 * 60;
	const at = (h: number, m = 0) => ((h * 60 + m - START) / SPAN) * 100;

	type Block = {
		kind: 'tracked' | 'break' | 'dot';
		title: string;
		from: number;
		to: number;
		colors: string[];
		running?: boolean;
		planTo?: number;
	};
	const blocks: Block[] = $derived([
		{
			kind: 'tracked',
			title: 'Write the weekly report',
			from: at(8),
			to: at(9, 30),
			colors: [tagColor]
		},
		{ kind: 'dot', title: 'Break 3m', from: at(9), to: at(9), colors: [] },
		{
			kind: 'tracked',
			title: 'Review',
			from: at(9, 40),
			to: at(10, 50),
			colors: ['nord14', 'nord15']
		},
		{ kind: 'break', title: 'Break', from: at(11), to: at(11, 30), colors: [] },
		{
			kind: 'tracked',
			title: 'Plan the sprint',
			from: at(11, 30),
			to: at(12, 30),
			colors: ['nord12'],
			running: true,
			planTo: at(13, 10)
		},
		{
			kind: 'tracked',
			title: 'Call',
			from: at(13, 20),
			to: at(13, 20),
			colors: ['nord9'],
			planTo: at(14)
		}
	]);
	const now = at(12, 30);
	const ticks = Array.from({ length: 13 }, (_, i) => ({
		left: (i / 12) * 100,
		major: i % 2 === 0,
		label: i % 2 === 0 ? `${8 + i / 2}:00` : ''
	}));

	// Copy of the app's TAG_COLOR_CLASS (src/lib/tagColors.ts) and BREAK_COLOR (src/lib/timeline.ts).
	const tagClass: Record<string, string> = {
		nord7: 'bg-nord7 text-swatch-on',
		nord8: 'bg-nord8 text-swatch-on',
		nord9: 'bg-nord9 text-swatch-on-nord9',
		nord10: 'bg-nord10 text-swatch-on-10',
		nord11: 'bg-nord11 text-swatch-on-nord11',
		nord12: 'bg-nord12 text-swatch-on',
		nord13: 'bg-nord13 text-swatch-on',
		nord14: 'bg-nord14 text-swatch-on-nord14',
		nord15: 'bg-nord15 text-swatch-on-nord15'
	};
	const BREAK_COLOR = 'bg-muted text-muted-foreground ring-1 ring-inset ring-border';
	const colorClass = (b: Block) =>
		b.kind === 'break' ? BREAK_COLOR : (tagClass[b.colors[0]] ?? 'bg-nord3 text-nord6');
	// Copy of the app's blockGradient: one tag darkens to lightens, several tags blend left to right.
	function gradient(colors: string[]): string | undefined {
		if (colors.length === 0) return undefined;
		if (colors.length === 1) {
			const own = `var(--color-${colors[0]})`;
			return `linear-gradient(to right, color-mix(in oklab, ${own} calc(100% - var(--one-tag-dark)), black), color-mix(in oklab, ${own} calc(100% - var(--one-tag-light)), white))`;
		}
		return `linear-gradient(to right, ${colors.map((c) => `var(--color-${c})`).join(', ')})`;
	}

	// Cubic easings; in-out is the app's count-up easing.
	const ease: Record<string, (t: number) => number> = {
		linear: (t) => t,
		in: (t) => t * t * t,
		out: (t) => 1 - (1 - t) ** 3,
		'in-out': (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
	};
	const factor = $derived(1 / Math.max(speed, 0.01));
	let wipe = $state(1);
	let frame = 0;
	$effect(() => {
		void replay;
		untrack(() => {
			const ms = wipeMs * factor;
			const f = ease[easing] ?? ease['in-out'];
			let start: number | null = null;
			cancelAnimationFrame(frame);
			const step = (t: number) => {
				start ??= t;
				const p = ms <= 0 ? 1 : Math.min((t - start) / ms, 1);
				wipe = f(p);
				if (p < 1) frame = requestAnimationFrame(step);
			};
			wipe = 0;
			frame = requestAnimationFrame(step);
		});
	});
	onDestroy(() => cancelAnimationFrame(frame));
	const wipeClip = (p: number) => (p >= 1 ? undefined : `inset(0 ${(1 - p) * 100}% 0 0)`);
	const fadeStyle = (i: number) =>
		`animation: kit-timeline-fade ${fadeMs * factor}ms linear ${i * staggerMs * factor}ms both`;
</script>

{#snippet handles()}
	{#each ['left-0 justify-start', 'right-0 justify-end'] as side (side)}
		<span class="absolute inset-y-0 z-10 flex w-1.5 items-center {side}">
			<span
				class="h-3/5 w-0.5 rounded-full bg-foreground/70 opacity-0 transition-opacity group-hover:opacity-100 {shown ===
				'hovered'
					? 'opacity-100'
					: ''}"
			></span>
		</span>
	{/each}
{/snippet}

<div class="w-full">
	{#key replay}
		<div
			class="relative overflow-hidden bg-muted/50 ring-1 ring-border ring-inset"
			style:height="{height}px"
			style:border-radius="{radius}px"
			style:clip-path={wipeClip(wipe)}
		>
			<div aria-hidden="true" class="pointer-events-none absolute inset-0">
				{#each ticks as tick (tick.left)}
					<div
						class="absolute inset-y-0 w-px {tick.major ? 'bg-border' : 'bg-border/50'}"
						style:left="{tick.left}%"
					></div>
				{/each}
			</div>
			<ul class="absolute inset-0" style:clip-path={wipeClip(Math.max(0, (wipe - 0.25) / 0.75))}>
				{#each blocks as b, i (i)}
					{@const first = i === 0}
					{@const width = b.to - b.from}
					{@const plan = (b.planTo ?? b.to) - b.to}
					{@const g = gradient(b.colors)}
					{#if b.kind === 'dot'}
						<li
							class="absolute inset-y-0 z-[15]"
							style:left="{b.from}%"
							style={fadeStyle(i)}
							title={b.title}
						>
							<span
								class="absolute top-1/2 left-0 flex size-2.5 -translate-1/2 items-center justify-center rounded-full"
							>
								<span class="size-1.5 rounded-full bg-muted-foreground/80 ring-1 ring-background"
								></span>
							</span>
						</li>
					{:else}
						<li
							class="group absolute inset-y-0 {first && shown === 'dragged' ? 'z-20' : ''}"
							style:left="{b.from}%"
							style:width="{width + plan}%"
							style={fadeStyle(i)}
							title={b.title}
						>
							{#if width > 0}
								<div
									class="{colorClass(
										b
									)} absolute inset-y-0 left-0 flex items-center overflow-hidden rounded-l-sm border-l border-background px-1.5 text-xs select-none {b.running ||
									plan > 0
										? 'rounded-r-none'
										: 'rounded-r-sm border-r'} {b.running ? 'brightness-110' : ''} {first &&
									shown === 'selected'
										? 'ring-2 ring-ring ring-inset'
										: ''} {first && shown === 'dragged' ? 'opacity-70 shadow-md' : ''}"
									style:width="{(width / (width + plan)) * 100}%"
									style:background-image={g}
								>
									{#if titles}<span class="min-w-0 truncate">{b.title}</span>{/if}
								</div>
							{/if}
							{#if plan > 0}
								<!-- The planned part: an outline of the tag gradient (60%) around a lighter fill (40%). -->
								<div
									class="absolute inset-y-0 right-0 overflow-hidden bg-background {width > 0
										? 'rounded-l-none rounded-r-sm'
										: 'rounded-sm'}"
									style:width="{(plan / (width + plan)) * 100}%"
								>
									<div
										class="{colorClass(b)} absolute inset-0 opacity-60"
										style:background-image={g}
									></div>
									<div
										class="absolute inset-0.5 overflow-hidden {width > 0
											? 'rounded-l-none rounded-r-[3px]'
											: 'rounded-[3px]'} bg-background"
									>
										<div
											class="{colorClass(b)} absolute inset-0 opacity-40"
											style:background-image={g}
										></div>
									</div>
								</div>
							{/if}
							{#if first}{@render handles()}{/if}
						</li>
					{/if}
				{/each}
			</ul>
			{#if showNow}
				<div
					aria-hidden="true"
					class="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-destructive"
					style:left="{now}%"
				></div>
			{/if}
		</div>
	{/key}
	<div aria-hidden="true" class="relative h-4 overflow-hidden text-[10px] text-muted-foreground">
		{#each ticks as tick (tick.left)}
			{#if tick.label}
				<span class="absolute top-0.5 pl-0.5 leading-none" style:left="{tick.left}%"
					>{tick.label}</span
				>
			{/if}
		{/each}
	</div>
</div>

<style>
	@keyframes -global-kit-timeline-fade {
		from {
			opacity: 0;
		}
	}
</style>
