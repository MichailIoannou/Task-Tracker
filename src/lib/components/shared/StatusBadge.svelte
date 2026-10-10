<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { STATUSES } from '$lib/constants';
	import type { TaskStatus } from '$lib/types';

	let { status }: { status: TaskStatus } = $props();

	const info = $derived(STATUSES.find((s) => s.value === status) ?? STATUSES[3]);
</script>

<Badge class={info.class}>{info.label}</Badge>
