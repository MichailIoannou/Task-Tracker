<script lang="ts">
	/**
	 * Kit tooltip: the app's hover description (src/lib/tooltip.ts), a small popover-coloured label shown
	 * after a short delay above an icon button. Reduced: drawn in place and always shown, so `delayMs` (the
	 * app's show delay, a design value) has no effect here.
	 */
	let {
		text = 'Stop day',
		radius = 6,
		delayMs = 150
	}: { text?: string; radius?: number; delayMs?: number } = $props();
</script>

<div
	role="tooltip"
	data-delay-ms={delayMs}
	class="inline-block bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-md ring-1 ring-foreground/10"
	style="border-radius: {radius}px"
>
	{text}
</div>
