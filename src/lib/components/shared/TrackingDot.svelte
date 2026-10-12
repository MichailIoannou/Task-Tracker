<script lang="ts">
	/** The recording icon: a light that fades almost out and back, green while tracking, red otherwise. */
	let {
		tracking = false,
		tone = tracking ? 'green' : 'red',
		decorative = false
	}: { tracking?: boolean; tone?: 'green' | 'red'; decorative?: boolean } = $props();
</script>

<span
	role={decorative ? undefined : 'img'}
	aria-label={decorative ? undefined : tracking ? 'Tracking' : 'Not tracking'}
	aria-hidden={decorative ? 'true' : undefined}
	class="tracking-dot size-2.5 shrink-0 rounded-full {tone === 'green' ? 'bg-nord14' : 'bg-nord11'}"
></span>

<style>
	/* Slow pulse marking the live state (not a loading spinner). Opacity only: scaling a 10px dot rasterises it at
	   fractional sizes, which showed as a flicker/jump each cycle. The element never changes size or layout. */
	@keyframes tracking-dot-pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.12;
		}
	}

	.tracking-dot {
		animation: tracking-dot-pulse 2.4s ease-in-out infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.tracking-dot {
			animation: none;
		}
	}
</style>
