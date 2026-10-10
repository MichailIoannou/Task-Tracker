<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { TAG_COLOR_CLASS } from '$lib/constants';
	import type { Tag } from '$lib/types';

	let { tag }: { tag: Tag } = $props();
</script>

<Badge class={TAG_COLOR_CLASS[tag.color] ?? 'bg-nord3 text-nord6'}>{tag.name}</Badge>
