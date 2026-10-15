<script lang="ts">
	import * as Popover from '$lib/components/ui/popover';
	import TagBadge from './TagBadge.svelte';
	import { createTag } from '$lib/api';
	import { NEW_TAG_COLORS } from '$lib/tagColors';
	import { tagKeyAction } from '$lib/tagPicker';
	import { tags } from '$lib/stores/tasks';
	import type { Tag } from '$lib/types';

	let { value = $bindable([]) }: { value: string[] } = $props();

	let open = $state(false);
	let query = $state('');
	let box = $state<HTMLElement | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	let field = $state<HTMLElement | null>(null);

	/** The hovered option: moved by Up/Down or the mouse, reset to the first when typing. */
	let rawActive = $state(0);

	const selected = $derived(value.flatMap((id) => $tags.find((t) => t.id === id) ?? []));
	const needle = $derived(query.trim().toLowerCase());
	const matches = $derived($tags.filter((t) => t.name.toLowerCase().includes(needle)));
	/** `rawActive` kept inside the list, which shrinks as you type. */
	const active = $derived(Math.min(rawActive, Math.max(matches.length - 1, 0)));
	const canCreate = $derived(needle !== '' && !$tags.some((t) => t.name.toLowerCase() === needle));

	/** The hovered result when it continues what was typed: shown as grey text after the cursor. */
	const hint = $derived(
		query !== '' && matches[active]?.name.toLowerCase().startsWith(query.toLowerCase())
			? matches[active].name.slice(query.length)
			: ''
	);
	/** The colour the backend gives the next new tag (it cycles by tag count). */
	const newTag = $derived<Tag>({
		id: '',
		name: query.trim(),
		color: NEW_TAG_COLORS[$tags.length % NEW_TAG_COLORS.length],
		track: true
	});

	function toggle(tag: Tag) {
		value = value.includes(tag.id) ? value.filter((id) => id !== tag.id) : [...value, tag.id];
	}

	async function create() {
		const name = query.trim();
		query = '';
		const tag = await createTag(name);
		value = [...value, tag.id];
	}

	function onkeydown(e: KeyboardEvent) {
		const action = tagKeyAction({
			key: e.key,
			query,
			matchCount: matches.length,
			active,
			canCreate,
			selectedCount: value.length
		});
		if (action.type === 'remove-last') {
			value = value.slice(0, -1);
		} else if (action.type === 'move') {
			e.preventDefault();
			rawActive = action.index;
		} else if (action.type === 'enter') {
			e.preventDefault();
			e.stopPropagation();
			if (action.then === 'select-active') {
				toggle(matches[active]);
				query = '';
			} else if (action.then === 'create') create();
		}
	}

	$effect(() => {
		if (!open) query = '';
	});
</script>

<div
	bind:this={box}
	role="presentation"
	onclick={() => {
		input?.focus();
		open = true;
	}}
	class="flex min-h-8 w-full cursor-text flex-wrap items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-muted"
>
	{#each selected as tag (tag.id)}
		<TagBadge {tag} />
	{/each}
	<span bind:this={field} class="inline-grid min-w-16 grow">
		<span aria-hidden="true" class="invisible col-start-1 row-start-1 whitespace-pre">
			{query}<span>{hint}</span>{query === '' ? 'Search...' : ''}
		</span>
		<span
			aria-hidden="true"
			class="pointer-events-none col-start-1 row-start-1 whitespace-pre text-hint"
		>
			<span class="invisible">{query}</span>{hint}
		</span>
		<input
			bind:this={input}
			bind:value={query}
			{onkeydown}
			onfocus={() => (open = true)}
			oninput={() => {
				open = true;
				rawActive = 0;
			}}
			onblur={() => (open = false)}
			aria-label="Tags"
			placeholder="Search..."
			autocomplete="off"
			class="col-start-1 row-start-1 w-full min-w-0 bg-transparent outline-none placeholder:text-hint"
		/>
	</span>
</div>
<Popover.Root bind:open>
	<Popover.Content
		customAnchor={field}
		align="start"
		trapFocus={false}
		onOpenAutoFocus={(e) => e.preventDefault()}
		onCloseAutoFocus={(e) => e.preventDefault()}
		onInteractOutside={(e) => {
			if (box?.contains(e.target as Node)) e.preventDefault();
		}}
		onmousedown={(e) => e.preventDefault()}
		class="w-64"
	>
		<p class="text-xs text-muted-foreground">
			{#if needle === ''}
				Select an option or type to create
			{:else if matches.length > 0}
				Press enter to select
			{:else}
				Press enter to create
			{/if}
		</p>
		<ul class="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
			{#each matches as tag, i (tag.id)}
				<li>
					<button
						type="button"
						onclick={() => toggle(tag)}
						onpointermove={() => (rawActive = i)}
						data-active={i === active ? '' : undefined}
						aria-pressed={value.includes(tag.id)}
						class="flex w-full items-center rounded-md px-2 py-1 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none aria-pressed:bg-muted data-active:bg-muted"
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
						aria-label="New {newTag.name}"
						class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
					>
						New <TagBadge tag={newTag} />
					</button>
				</li>
			{/if}
		</ul>
	</Popover.Content>
</Popover.Root>
