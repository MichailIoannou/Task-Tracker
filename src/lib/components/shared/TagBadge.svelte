<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { tagColorClass } from '$lib/tagColors';
	import type { Tag } from '$lib/types';

	let { tag }: { tag: Tag } = $props();
</script>

<Badge class={tagColorClass(tag.color)}>{tag.name}</Badge>
