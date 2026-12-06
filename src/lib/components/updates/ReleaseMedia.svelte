<script lang="ts">
	// An image or clip of the release notes. A clip is a muted looping video with its poster: it plays
	// while at least half of it is on screen and pauses when scrolled away, a click toggles it (its pause
	// button shows only on hover, so it hides none of the recording), and a thin line shows its progress
	// while it plays. With reduced motion it waits on the poster for a click. If
	// the video cannot play, the poster stays as a still; with no media at all a placeholder says so.
	// Media with a dark and a light copy show the one for the app's theme, switching with it.
	import { onMount } from 'svelte';
	import Pause from '@lucide/svelte/icons/pause';
	import Play from '@lucide/svelte/icons/play';
	import Repeat from '@lucide/svelte/icons/repeat';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { prefersReducedMotion } from '$lib/motion';
	import { theme } from '$lib/stores/settings';
	import { mediaFor, type ReleaseBlock } from '$lib/updates/releases';

	let { block }: { block: Extract<ReleaseBlock, { kind: 'image' | 'clip' }> } = $props();

	const clip = $derived(block.kind === 'clip' ? block : null);
	const videoSrc = $derived(mediaFor(clip?.src, $theme));
	const still = $derived(mediaFor(block.kind === 'image' ? block.src : clip?.poster, $theme));
	let stillFailed = $state(false);
	let videoFailed = $state(false);
	// Another theme's copy gets its own chance to load.
	$effect.pre(() => {
		void [videoSrc, still];
		stillFailed = videoFailed = false;
	});
	const playable = $derived(!!videoSrc && !videoFailed);
	const missing = $derived(!playable && (!still || stillFailed));

	let video: HTMLVideoElement | undefined = $state();
	let frame: HTMLDivElement | undefined = $state();
	let playing = $state(false);
	let progress = $state(0);
	/** A click paused it: scrolling back does not start it again. */
	let heldByUser = false;
	/** At least half of it is on screen, with motion allowed: it should be playing. */
	let inView = false;

	function toggle() {
		if (!video) return;
		heldByUser = !video.paused;
		if (video.paused) video.play().catch(() => (videoFailed = true));
		else video.pause();
	}

	onMount(() => {
		if (!frame || prefersReducedMotion()) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				inView = entry.intersectionRatio >= 0.5;
				if (!video || videoFailed) return;
				if (inView && !heldByUser) video.play().catch(() => (videoFailed = true));
				else if (!inView) video.pause();
			},
			{ threshold: [0, 0.5] }
		);
		observer.observe(frame);
		return () => observer.disconnect();
	});
</script>

<figure class="flex flex-col gap-2">
	<div
		bind:this={frame}
		class="relative overflow-hidden rounded-lg border border-border bg-muted"
		style="aspect-ratio: 16 / 10"
	>
		{#if missing}
			<div
				class="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground"
			>
				<WifiOff class="size-6" />
				<span>{clip ? 'Clip' : 'Image'} not downloaded</span>
				<span class="text-xs">It loads when you are online.</span>
			</div>
		{:else if playable}
			<!-- svelte-ignore a11y_media_has_caption: the clips are silent screen recordings -->
			<video
				bind:this={video}
				src={videoSrc}
				poster={still}
				muted
				loop
				playsinline
				preload="metadata"
				class="h-full w-full object-cover"
				aria-label={clip!.caption ?? 'Clip'}
				oncanplay={() => {
					// A new source (the theme changed) loads paused: carry on playing if it was.
					if (inView && !heldByUser && video?.paused)
						video.play().catch(() => (videoFailed = true));
				}}
				onplay={() => (playing = true)}
				onpause={() => (playing = false)}
				ontimeupdate={() => video && (progress = video.currentTime / (video.duration || 1))}
				onerror={() => (videoFailed = true)}
			></video>
			<button
				type="button"
				class="group absolute inset-0 flex items-center justify-center"
				aria-label={playing ? 'Pause clip' : 'Play clip'}
				onclick={toggle}
			>
				{#if playing}
					<span
						class="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
					>
						<Pause class="size-4" />
					</span>
				{:else}
					<span class="absolute inset-0 bg-black/25"></span>
					<span
						class="relative flex size-16 items-center justify-center rounded-full bg-black/60 text-white shadow-lg ring-1 ring-white/30"
					>
						<Play class="ml-1 size-7 fill-white" />
					</span>
				{/if}
			</button>
			{#if playing}
				<div class="absolute right-0 bottom-0 left-0 h-1 bg-white/25">
					<div class="h-full bg-primary" style="width: {progress * 100}%"></div>
				</div>
			{/if}
		{:else}
			<img
				src={still}
				alt={block.caption ?? ''}
				class="h-full w-full object-cover"
				onerror={() => (stillFailed = true)}
			/>
		{/if}
	</div>
	<!-- The loop length sits under the clip, not on it, so it covers none of the recorded UI. -->
	{#if block.caption || (clip?.length && !missing)}
		<figcaption class="flex items-center gap-3 text-sm text-muted-foreground">
			{#if block.caption}<span class="min-w-0 flex-1">{block.caption}</span>{/if}
			{#if clip?.length && !missing}
				<span class="ml-auto inline-flex shrink-0 items-center gap-1 text-xs">
					<Repeat class="size-3" /> Loop · {clip.length}
				</span>
			{/if}
		</figcaption>
	{/if}
</figure>
