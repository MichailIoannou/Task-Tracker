<script lang="ts">
	/** Kit status badge: the app's StatusBadge, a shadcn Badge in the status colour. */
	import { Badge } from '$lib/components/ui/badge';

	let {
		status = 'todo',
		radius = 26,
		paddingX = 8
	}: { status?: string; radius?: number; paddingX?: number } = $props();

	// Copy of the app's STATUSES (src/lib/constants.ts).
	const statuses: Record<string, { label: string; class: string }> = {
		todo: { label: 'Todo', class: 'bg-nord12 text-swatch-on' },
		'in-progress': { label: 'In Progress', class: 'bg-nord15 text-swatch-on-nord15' },
		done: { label: 'Done', class: 'bg-nord14 text-swatch-on-nord14' },
		'no-status': {
			label: 'No Status',
			class: 'bg-nord4 text-swatch-on dark:bg-nord3 dark:text-nord6'
		}
	};
	const info = $derived(statuses[status] ?? statuses['no-status']);
</script>

<Badge class={info.class} style="border-radius: {radius}px; padding-inline: {paddingX}px"
	>{info.label}</Badge
>
