<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { STATUSES } from '$lib/constants';
	import type { TaskStatus } from '$lib/types';

	let { status }: { status: TaskStatus } = $props();

	const info = $derived(STATUSES.find((s) => s.value === status) ?? STATUSES[3]);
</script>

<!-- An outlined chip with a status dot, so a status never reads as a (filled) tag. -->
<Badge
	variant="outline"
	class="gap-1.5 border-border bg-transparent pl-1.5 font-medium text-foreground"
	><span class="size-2 rounded-full {info.dot}"></span>{info.label}</Badge
>
