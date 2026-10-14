<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { placeTaskAt } from '$lib/api';
	import { clock } from '$lib/dates';
	import type { Task } from '$lib/types';
	import TaskQuickAdd from '$lib/components/shared/TaskQuickAdd.svelte';

	/**
	 * The timeline's "Add task" (right-click on empty space): the task list's add-task box (`TaskQuickAdd`,
	 * opened at once) in a panel at the pointer. Saving it creates the task (In Progress in the past, To Do
	 * from now on), which is then placed on the timeline at `at` like a card dropped there (`placeTaskAt`:
	 * tracked time in the past, a planned block from now on; a refusal goes to `say`). The panel hides as
	 * soon as the box closes; `onclose` is called once it is done: at once for a cancelled box, else after the
	 * task was placed. The placing goes on even when the panel is replaced meanwhile.
	 */
	let {
		at,
		x,
		y,
		date,
		say,
		onclose
	}: {
		at: number;
		x: number;
		y: number;
		/** The timeline's day (date key), the new task's date. */
		date: string;
		say: (err: unknown) => void;
		onclose: () => void;
	} = $props();

	const WIDTH = 320;
	const MARGIN = 8;

	let panel: HTMLElement | undefined = $state();
	let shown = $state(true);
	// A task placed in the past has tracked time (started); one from now on is only planned.
	const status = $derived(at < Date.now() ? 'in-progress' : 'todo');

	const left = $derived(Math.max(MARGIN, Math.min(x, window.innerWidth - WIDTH - MARGIN)));
	const top = $derived(Math.max(MARGIN, Math.min(y, window.innerHeight - 320)));

	// Moves the panel to the page's end so no ancestor's clipping or transform affects it.
	function toBody(node: HTMLElement) {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}

	function finished(created: Promise<Task> | null) {
		shown = false;
		if (!created) return onclose();
		created
			.then((task) => placeTaskAt(task.id, at))
			.catch(say)
			.finally(onclose);
	}

	onMount(() => void tick().then(() => panel?.querySelector('input')?.focus()));
</script>

<div
	bind:this={panel}
	use:toBody
	role="dialog"
	aria-label="Add a task at {clock(at)}"
	data-testid="timeline-add-task"
	class="fixed z-50 w-80 rounded-lg bg-popover p-2 text-popover-foreground shadow-md ring-1 ring-foreground/10"
	class:hidden={!shown}
	style:left="{left}px"
	style:top="{top}px"
>
	<p class="px-1 pb-1 text-xs text-muted-foreground">Add task at {clock(at)}</p>
	<TaskQuickAdd {date} {status} opened onfinish={finished} />
</div>
