<script lang="ts">
	import * as Select from '$lib/components/ui/select';
	import StatusBadge from './StatusBadge.svelte';
	import { STATUSES } from '$lib/constants';
	import type { TaskStatus } from '$lib/types';

	let { status, onchange }: { status: TaskStatus; onchange: (status: TaskStatus) => void } =
		$props();
</script>

<Select.Root type="single" value={status} onValueChange={(value) => onchange(value as TaskStatus)}>
	<Select.Trigger size="sm" class="border-0 px-1" aria-label="Status">
		<StatusBadge {status} />
	</Select.Trigger>
	<Select.Content>
		{#each STATUSES as { value } (value)}
			<Select.Item {value}><StatusBadge status={value} /></Select.Item>
		{/each}
	</Select.Content>
</Select.Root>
