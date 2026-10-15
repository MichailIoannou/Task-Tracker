<script lang="ts">
	/** Kit separator: the app's shadcn Separator, a 1 px line in the border colour (settings cards, menus). */
	let {
		orientation = 'horizontal',
		thickness = 1
	}: { orientation?: 'horizontal' | 'vertical'; thickness?: number } = $props();
</script>

<div class="flex h-16 w-64 items-center justify-center">
	<div
		role="separator"
		aria-orientation={orientation}
		class="shrink-0 bg-border"
		style={orientation === 'horizontal'
			? `height: ${thickness}px; width: 100%`
			: `width: ${thickness}px; height: 100%`}
	></div>
</div>
