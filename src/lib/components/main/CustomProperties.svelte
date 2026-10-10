<script lang="ts">
	import Calendar from '@lucide/svelte/icons/calendar';
	import Hash from '@lucide/svelte/icons/hash';
	import Plus from '@lucide/svelte/icons/plus';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import Type from '@lucide/svelte/icons/type';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import DateField from '$lib/components/shared/DateField.svelte';
	import NumberField from '$lib/components/shared/NumberField.svelte';
	import { isPhone } from '$lib/platform';
	import * as Popover from '$lib/components/ui/popover';
	import PropertyRow, { inputClass } from './PropertyRow.svelte';
	import { updateTask } from '$lib/api';
	import { tooltipProps } from '$lib/tooltip';
	import type { CustomProperty, PropertyType, Task } from '$lib/types';

	let { task }: { task: Task } = $props();

	const types: {
		type: PropertyType;
		label: string;
		icon: typeof Type;
		initial: CustomProperty['value'];
	}[] = [
		{ type: 'text', label: 'Text', icon: Type, initial: '' },
		{ type: 'number', label: 'Number', icon: Hash, initial: null },
		{ type: 'date', label: 'Date', icon: Calendar, initial: '' },
		{ type: 'checkbox', label: 'Checkbox', icon: SquareCheck, initial: false }
	];

	let open = $state(false);
	let name = $state('');

	const canAdd = $derived(name.trim() !== '');

	function save(customProperties: CustomProperty[]) {
		updateTask({ ...task, customProperties });
	}

	function setValue(id: string, value: CustomProperty['value']) {
		save(task.customProperties.map((p) => (p.id === id ? { ...p, value } : p)));
	}

	function add(t: (typeof types)[number]) {
		if (!canAdd) return;
		const property = { id: crypto.randomUUID(), name: name.trim(), type: t.type, value: t.initial };
		save([...task.customProperties, property]);
		open = false;
	}

	$effect(() => {
		if (!open) name = '';
	});
</script>

{#each task.customProperties as property (property.id)}
	<div class="group relative">
		<PropertyRow icon={types.find((t) => t.type === property.type)!.icon} label={property.name}>
			<div class="flex items-center gap-1">
				{#if property.type === 'text'}
					<input
						type="text"
						value={property.value}
						onchange={(e) => setValue(property.id, e.currentTarget.value)}
						aria-label={property.name}
						class="{inputClass} min-w-0 flex-1"
					/>
				{:else if property.type === 'number'}
					<NumberField
						value={typeof property.value === 'number' ? property.value : null}
						onchange={(n) => setValue(property.id, n)}
						label={property.name}
						inputmode="decimal"
					/>
				{:else if property.type === 'date' && isPhone}
					<input
						type="date"
						value={property.value}
						onchange={(e) => setValue(property.id, e.currentTarget.value)}
						aria-label={property.name}
						class={inputClass}
					/>
				{:else if property.type === 'date'}
					<DateField
						value={typeof property.value === 'string' ? property.value : ''}
						onchange={(d) => setValue(property.id, d)}
						label={property.name}
						clearable
					/>
				{:else}
					<input
						type="checkbox"
						checked={property.value === true}
						onchange={(e) => setValue(property.id, e.currentTarget.checked)}
						aria-label={property.name}
						class="mx-2 size-4 accent-primary"
					/>
				{/if}
				<Button
					variant="ghost"
					size="icon-sm"
					onclick={() => save(task.customProperties.filter((p) => p.id !== property.id))}
					aria-label="Remove property {property.name}"
					{...tooltipProps('Remove property')}
					class="ml-auto opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
				>
					<X />
				</Button>
			</div>
		</PropertyRow>
	</div>
{/each}

<Popover.Root bind:open>
	<Popover.Trigger
		class="flex min-h-8 w-fit items-center gap-2 rounded-md px-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		<Plus class="size-4" /> Add a property
	</Popover.Trigger>
	<Popover.Content align="start" class="w-64">
		<Input bind:value={name} placeholder="Property name" aria-label="Property name" />
		<p class="text-xs text-muted-foreground">Choose a type</p>
		<div class="grid grid-cols-2 gap-1">
			{#each types as t (t.type)}
				<Button variant="outline" size="sm" disabled={!canAdd} onclick={() => add(t)}>
					<t.icon />
					{t.label}
				</Button>
			{/each}
		</div>
	</Popover.Content>
</Popover.Root>
