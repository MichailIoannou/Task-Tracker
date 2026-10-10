<script lang="ts">
	import * as Popover from '$lib/components/ui/popover';
	import { Input } from '$lib/components/ui/input';
	import TagBadge from './TagBadge.svelte';
	import { createTag } from '$lib/api';
	import { tags } from '$lib/stores/tasks';
	import type { Tag } from '$lib/types';

	let { value = $bindable([]) }: { value: string[] } = $props();

	let open = $state(false);
	let query = $state('');

	const selected = $derived(value.flatMap((id) => $tags.find((t) => t.id === id) ?? []));
	const needle = $derived(query.trim().toLowerCase());
	const matches = $derived($tags.filter((t) => t.name.toLowerCase().includes(needle)));
	const canCreate = $derived(needle !== '' && !$tags.some((t) => t.name.toLowerCase() === needle));

	function toggle(tag: Tag) {
		value = value.includes(tag.id) ? value.filter((id) => id !== tag.id) : [...value, tag.id];
	}

	async function create() {
		const tag = await createTag(query.trim());
		value = [...value, tag.id];
		query = '';
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		if (matches.length > 0) toggle(matches[0]);
		else if (canCreate) create();
	}

	$effect(() => {
		if (!open) query = '';
	});
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		class="flex min-h-8 w-full flex-wrap items-center gap-1 rounded-md px-2 py-1 text-left text-sm hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	>
		{#each selected as tag (tag.id)}
			<TagBadge {tag} />
		{:else}
			<span class="text-muted-foreground">Add Tags</span>
		{/each}
	</Popover.Trigger>
	<Popover.Content align="start" class="w-64">
		<Input bind:value={query} {onkeydown} placeholder="Search for an option..." />
		<p class="text-xs text-muted-foreground">Select an option or create one</p>
		<ul class="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
			{#each matches as tag (tag.id)}
				<li>
					<button
						type="button"
						onclick={() => toggle(tag)}
						aria-pressed={value.includes(tag.id)}
						class="flex w-full items-center rounded-md px-2 py-1 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none aria-pressed:bg-muted"
					>
						<TagBadge {tag} />
					</button>
				</li>
			{/each}
			{#if canCreate}
				<li>
					<button
						type="button"
						onclick={create}
						class="flex w-full items-center gap-1 rounded-md px-2 py-1 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
					>
						Create <span class="font-medium">{query.trim()}</span>
					</button>
				</li>
			{/if}
		</ul>
	</Popover.Content>
</Popover.Root>
