<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import TagBadge from '$lib/components/shared/TagBadge.svelte';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { deleteTag, updateTag } from '$lib/api';
	import { isBreakTagName } from '$lib/constants';
	import { TAG_COLOR_CLASS } from '$lib/tagColors';
	import { tags, tasks } from '$lib/stores/tasks';
	import { isPhone } from '$lib/platform';
	import { tooltipProps } from '$lib/tooltip';
	import type { Tag } from '$lib/types';

	let pending = $state<Tag | null>(null);

	const colors = Object.keys(TAG_COLOR_CLASS);
	const usage = $derived($tasks.filter((t) => pending && t.tagIds.includes(pending.id)).length);

	async function rename(tag: Tag, input: HTMLInputElement) {
		const name = input.value.trim();
		if (!name || name === tag.name) {
			input.value = tag.name;
			return;
		}
		await updateTag({ ...tag, name });
	}

	const isBreak = (tag: Tag) => isBreakTagName(tag.name);

	async function confirmDelete() {
		if (!pending) return;
		const { id } = pending;
		pending = null;
		await deleteTag(id);
	}
</script>

{#if $tags.length === 0}
	<p class="text-sm text-muted-foreground">No tags yet — create one from any task's tag picker.</p>
{:else}
	<ul class="flex flex-col gap-3">
		{#each $tags as tag (tag.id)}
			<li class="flex flex-wrap items-center gap-3">
				<div class="w-24 shrink-0"><TagBadge {tag} /></div>
				<Input
					class="w-40"
					aria-label="Tag name"
					disabled={isBreak(tag)}
					value={tag.name}
					onchange={(e) => rename(tag, e.currentTarget)}
				/>
				<div class={isPhone ? 'flex flex-wrap' : 'flex gap-1.5'}>
					{#each colors as color}
						{#if isPhone}
							<!-- A 44 px tap area around the small colour dot. -->
							<button
								type="button"
								class="flex size-11 items-center justify-center"
								aria-label="Colour {color}"
								aria-pressed={tag.color === color}
								onclick={() => updateTag({ ...tag, color })}
							>
								<span
									class="size-6 rounded-full {TAG_COLOR_CLASS[color]} {tag.color === color
										? 'ring-2 ring-ring ring-offset-2 ring-offset-background'
										: ''}"
								></span>
							</button>
						{:else}
							<button
								type="button"
								class="size-5 rounded-full {TAG_COLOR_CLASS[color]} {tag.color === color
									? 'ring-2 ring-ring ring-offset-2 ring-offset-background'
									: ''}"
								aria-label="Colour {color}"
								aria-pressed={tag.color === color}
								onclick={() => updateTag({ ...tag, color })}
							></button>
						{/if}
					{/each}
				</div>
				<div class="ml-auto flex items-center gap-1.5">
					<Button
						variant={tag.track ? 'default' : 'outline'}
						size="sm"
						aria-pressed={tag.track}
						aria-label="Track tasks tagged {tag.name} in time totals"
						{...tooltipProps('Count tasks with this tag in time totals')}
						disabled={isBreak(tag)}
						onclick={() => updateTag({ ...tag, track: !tag.track })}
					>
						Track
					</Button>
					{#if !isBreak(tag)}
						<Button
							variant="ghost"
							size="icon"
							aria-label="Delete tag {tag.name}"
							onclick={() => (pending = tag)}
						>
							<Trash2Icon />
						</Button>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{/if}

<Dialog.Root open={pending !== null} onOpenChange={(o) => !o && (pending = null)}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Delete tag “{pending?.name}”?</Dialog.Title>
			<Dialog.Description>It will be removed from {usage} task(s).</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (pending = null)}>Cancel</Button>
			<Button variant="destructive" onclick={confirmDelete}>Delete</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
