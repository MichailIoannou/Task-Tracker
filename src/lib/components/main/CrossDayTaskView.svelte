<script lang="ts">
	import { tick, untrack } from 'svelte';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import * as Select from '$lib/components/ui/select';
	import { Switch } from '$lib/components/ui/switch';
	import BlockEditor from '$lib/components/shared/BlockEditor.svelte';
	import StatusBadge from '$lib/components/shared/StatusBadge.svelte';
	import {
		mergeTasksEverywhere,
		renameTaskEverywhere,
		setTagEverywhere,
		setTaskHidden,
		splitTaskDays
	} from '$lib/api';
	import { isBreakTagName } from '$lib/constants';
	import { renameImpact, sharedDates, type CrossDayTask } from '$lib/crossDay';
	import { formatDate } from '$lib/dates';
	import { saveDescription, tags } from '$lib/stores/tasks';
	import { tagColorClass } from '$lib/tagColors';
	import { taskHref } from '$lib/taskPanel';
	import { normalizeTitle } from '$lib/taskSuggest';
	import { formatSecsHM } from '$lib/utils';

	/** One cross-day task on the Tasks view: rename, tags, hide, merge, split, and its days with their notes. */
	let {
		task,
		all,
		onselect
	}: { task: CrossDayTask; all: CrossDayTask[]; onselect: (key: string | null) => void } = $props();

	let name = $state('');
	let chosen = $state<string[]>([]);
	let notesOpen = $state<string | null>(null);
	// Another task picked: start from its title, with nothing chosen.
	$effect(() => {
		name = task.title;
		untrack(() => {
			chosen = [];
			notesOpen = null;
		});
	});
	// Chosen days that left the task (merged, split off elsewhere) are dropped.
	$effect(() => {
		const ids = new Set(task.days.map((d) => d.id));
		if (untrack(() => chosen).some((id) => !ids.has(id)))
			chosen = untrack(() => chosen).filter((id) => ids.has(id));
	});

	/** The open confirmation: what it asks, and what Yes does. */
	let confirm = $state<{
		title: string;
		text: string;
		yes: string;
		run: () => Promise<void>;
	} | null>(null);
	// The two pickers act on a choice and go back to empty, so the same item can be picked again.
	let addTag = $state('');
	let mergeKey = $state('');
	const picked = (reset: () => void, run: () => unknown) => {
		run();
		void tick().then(reset);
	};
	let splitOpen = $state(false);
	let splitName = $state('');

	const others = $derived(all.filter((t) => t.key !== task.key));
	const total = $derived(task.days.length);
	const tagRows = $derived(
		Object.entries(task.tagCounts).flatMap(([id, count]) => {
			const tag = $tags.find((t) => t.id === id);
			return tag ? [{ tag, count }] : [];
		})
	);
	const addable = $derived(
		$tags.filter((t) => !isBreakTagName(t.name) && (task.tagCounts[t.id] ?? 0) < total)
	);

	const dayLabel = (date: string | null) =>
		date
			? formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
			: 'No date';
	/** "Used on 3 days (Mon 1 Dec – Wed 3 Dec) · 0:45 tracked · 1 undated" */
	const usage = $derived.by(() => {
		const dated = task.days.filter((d) => d.date).length;
		const undated = total - dated;
		const { firstDate: first, lastDate: last } = task;
		const span =
			first && last
				? first === last
					? dayLabel(first)
					: `${dayLabel(first)} – ${dayLabel(last)}`
				: '';
		return [
			`Used on ${days(dated)}${span ? ` (${span})` : ''}`,
			`${formatSecsHM(task.trackedSecs)} tracked`,
			undated && `${undated} undated`
		]
			.filter(Boolean)
			.join(' · ');
	});
	const dateList = (dates: string[]) => dates.map((d) => dayLabel(d)).join(', ');
	const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
	const both = (n: number) =>
		`${days(n)} ${n === 1 ? 'has' : 'have'} both and become${n === 1 ? 's' : ''} one task`;

	function rename(e: SubmitEvent) {
		e.preventDefault();
		const next = name.trim();
		if (!next || next === task.title) return;
		const go = async () => {
			await renameTaskEverywhere(task.title, next);
			onselect(normalizeTitle(next));
		};
		const { target, shared } = renameImpact(all, task.key, next);
		if (!target) return void go();
		confirm = {
			title: `Merge with “${target.title}”?`,
			text:
				`A task named “${target.title}” already exists. Renaming merges the two into one task on every day.` +
				(shared.length
					? ` ${both(shared.length)} (their segments, notes and tags are combined): ${dateList(shared)}.`
					: ''),
			yes: 'Rename and merge',
			run: go
		};
	}

	function mergeInto(key: string) {
		const target = others.find((t) => t.key === key);
		if (!target) return;
		const shared = sharedDates(task, target);
		confirm = {
			title: `Merge “${task.title}” into “${target.title}”?`,
			text:
				`Every day of “${task.title}” (${days(total)}) takes the name “${target.title}”.` +
				(shared.length ? ` ${both(shared.length)}: ${dateList(shared)}.` : ''),
			yes: 'Merge',
			run: async () => {
				await mergeTasksEverywhere(target.title, task.title);
				onselect(target.key);
			}
		};
	}

	function toggle(id: string, on: boolean) {
		chosen = on ? [...chosen, id] : chosen.filter((c) => c !== id);
	}

	function openSplit() {
		splitName = '';
		splitOpen = true;
	}

	async function split(e: SubmitEvent) {
		e.preventDefault();
		const next = splitName.trim();
		if (!next || normalizeTitle(next) === task.key) return;
		splitOpen = false;
		const ids = chosen;
		chosen = [];
		await splitTaskDays(ids, next);
	}

	async function answer(yes: boolean) {
		const c = confirm;
		confirm = null;
		if (yes && c) await c.run();
	}
</script>

<div class="flex flex-col gap-4">
	<form class="flex items-center gap-2" onsubmit={rename}>
		<Input
			bind:value={name}
			aria-label="Task name"
			class="h-10 text-xl font-semibold md:text-xl"
			placeholder="Task name"
		/>
		<Button type="submit" variant="outline" disabled={!name.trim() || name.trim() === task.title}
			>Rename everywhere</Button
		>
	</form>

	<p class="text-sm text-muted-foreground" data-testid="task-usage">{usage}</p>

	<Card.Root>
		<Card.Content class="flex flex-col gap-4">
			<div class="flex flex-col gap-2">
				<span class="text-sm font-medium">Tags on its days</span>
				<div class="flex flex-wrap items-center gap-2">
					{#each tagRows as { tag, count } (tag.id)}
						<span
							class="inline-flex items-center gap-1 rounded-md py-0.5 pr-0.5 pl-2 text-xs font-medium {tagColorClass(
								tag.color
							)}"
						>
							{tag.name}
							<span class="opacity-75">{count}/{total}</span>
							<button
								type="button"
								class="rounded p-0.5 hover:bg-black/10"
								aria-label="Remove tag {tag.name} from every day"
								onclick={() => setTagEverywhere(task.title, tag.id, false)}
							>
								<X class="size-3" />
							</button>
						</span>
					{:else}
						<span class="text-sm text-muted-foreground">No tags.</span>
					{/each}
					{#if addable.length}
						<Select.Root
							type="single"
							bind:value={addTag}
							onValueChange={(id) =>
								id &&
								picked(
									() => (addTag = ''),
									() => setTagEverywhere(task.title, id, true)
								)}
						>
							<Select.Trigger size="sm" aria-label="Add a tag to every day"
								>Add to every day…</Select.Trigger
							>
							<Select.Content>
								{#each addable as tag (tag.id)}
									<Select.Item value={tag.id}>{tag.name}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/if}
				</div>
			</div>

			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="flex flex-col">
					<span id="hide-task-label" class="text-sm font-medium">Hide from suggestions</span>
					<span class="text-xs text-muted-foreground"
						>Not offered while typing a new task's name. Its days stay as they are.</span
					>
				</div>
				<Switch
					checked={task.hidden}
					labelledby="hide-task-label"
					onchange={(on) => setTaskHidden(task.title, on)}
				/>
			</div>

			{#if others.length}
				<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
					<div class="flex flex-col">
						<span class="text-sm font-medium">Merge into another task</span>
						<span class="text-xs text-muted-foreground"
							>For a duplicate under another name: its days take the other task's name.</span
						>
					</div>
					<Select.Root
						type="single"
						bind:value={mergeKey}
						onValueChange={(key) =>
							key &&
							picked(
								() => (mergeKey = ''),
								() => mergeInto(key)
							)}
					>
						<Select.Trigger size="sm" aria-label="Merge into another task"
							>Merge into…</Select.Trigger
						>
						<Select.Content>
							{#each others as t (t.key)}
								<Select.Item value={t.key}>{t.title}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
			{/if}
		</Card.Content>
	</Card.Root>

	<div class="flex items-center justify-between gap-2">
		<h2 class="text-lg font-semibold">Days</h2>
		<Button variant="outline" size="sm" disabled={!chosen.length} onclick={openSplit}
			>Split off {chosen.length ? days(chosen.length) : 'days'}…</Button
		>
	</div>
	<ul class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
		{#each task.days as day (day.id)}
			<li class="flex flex-col gap-2 px-3 py-2" aria-label={dayLabel(day.date)}>
				<div class="flex items-center gap-3">
					<input
						type="checkbox"
						class="size-4 accent-primary"
						aria-label="Choose {dayLabel(day.date)}"
						checked={chosen.includes(day.id)}
						onchange={(e) => toggle(day.id, e.currentTarget.checked)}
					/>
					<span class="w-40 shrink-0 text-sm">{dayLabel(day.date)}</span>
					<StatusBadge status={day.status} />
					<span class="text-sm text-muted-foreground tabular-nums" title="Tracked"
						>{formatSecsHM(day.trackedSecs)}</span
					>
					{#if day.title !== task.title}
						<span class="truncate text-xs text-muted-foreground">as “{day.title}”</span>
					{/if}
					<div class="ml-auto flex shrink-0 items-center gap-1">
						<Button
							variant={notesOpen === day.id ? 'secondary' : 'ghost'}
							size="sm"
							aria-expanded={notesOpen === day.id}
							aria-label="Notes of {dayLabel(day.date)}"
							onclick={() => (notesOpen = notesOpen === day.id ? null : day.id)}
						>
							<NotebookPen />{day.description.trim() ? 'Notes' : 'Add notes'}
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							href={taskHref(day.id)}
							aria-label="Open {dayLabel(day.date)}"
						>
							<ExternalLink />
						</Button>
					</div>
				</div>
				{#if notesOpen === day.id}
					<div class="pl-7">
						<BlockEditor
							value={day.description}
							onchange={(d) => saveDescription(day.id, d)}
							aria-label="Notes of {dayLabel(day.date)}"
						/>
					</div>
				{:else if day.description.trim()}
					<p class="truncate pl-7 text-xs text-muted-foreground">{day.description.trim()}</p>
				{/if}
			</li>
		{/each}
	</ul>
</div>

<Dialog.Root open={confirm !== null} onOpenChange={(open) => !open && answer(false)}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{confirm?.title}</Dialog.Title>
			<Dialog.Description>{confirm?.text} Undo takes it back.</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => answer(false)}>Cancel</Button>
			<Button onclick={() => answer(true)}>{confirm?.yes}</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={splitOpen}>
	<Dialog.Content>
		<form class="flex flex-col gap-4" onsubmit={split}>
			<Dialog.Header>
				<Dialog.Title>Split off {days(chosen.length)}</Dialog.Title>
				<Dialog.Description>
					The chosen days get a new name, so they are no longer “{task.title}”. A name another task
					already has moves them into that task.
				</Dialog.Description>
			</Dialog.Header>
			<Input bind:value={splitName} aria-label="New name" placeholder="New name" />
			<Dialog.Footer>
				<Button variant="outline" type="button" onclick={() => (splitOpen = false)}>Cancel</Button>
				<Button type="submit" disabled={!splitName.trim() || normalizeTitle(splitName) === task.key}
					>Split off</Button
				>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
