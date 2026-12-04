<script lang="ts">
	// The small check badge in the top right corner of a selected card (multi-select).
	import Check from '@lucide/svelte/icons/check';
</script>

<span
	aria-hidden="true"
	data-testid="selected-check"
	class="pointer-events-none absolute top-2 right-2 z-10 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
	><Check class="size-3" strokeWidth={3} /></span
>
