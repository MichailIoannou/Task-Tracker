<script lang="ts">
	/** Kit tag badge: the app's TagBadge, a shadcn Badge in the tag's colour (unknown colour: neutral nord3). */
	import { Badge } from '$lib/components/ui/badge';

	let {
		name = 'Tag',
		color = 'nord8',
		radius = 26,
		paddingX = 8
	}: { name?: string; color?: string; radius?: number; paddingX?: number } = $props();

	// Copy of the app's TAG_COLOR_CLASS (src/lib/tagColors.ts).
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
</script>

<Badge
	class={tagClass[color] ?? 'bg-nord3 text-nord6'}
	style="border-radius: {radius}px; padding-inline: {paddingX}px">{name}</Badge
>
