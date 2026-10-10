<script lang="ts">
	/** Green while a task is being tracked, red otherwise. */
	let { tracking }: { tracking: boolean } = $props();
</script>

<span
	role="img"
	aria-label={tracking ? 'Tracking' : 'Not tracking'}
	class="size-2.5 shrink-0 rounded-full {tracking ? 'bg-nord14' : 'bg-nord11'}"
></span>
