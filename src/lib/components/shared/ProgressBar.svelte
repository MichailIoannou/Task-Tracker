<script lang="ts">
	let {
		percent,
		colorClass,
		height = 'h-2',
		class: className = ''
	}: { percent: number; colorClass: string; height?: string; class?: string } = $props();
</script>

<div class="{height} overflow-hidden rounded-full bg-muted {className}">
	<div class="h-full rounded-full {colorClass}" style="width: {percent}%"></div>
</div>
