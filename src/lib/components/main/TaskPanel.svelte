<script lang="ts">
	import { closeTask } from '$lib/taskPanel';
	import { page } from '$app/state';
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { motionMs } from '$lib/motion';
	import TaskView from '$lib/components/main/TaskView.svelte';

	const id = $derived(page.state.taskId);
	// The backdrop fades (outer transition) while the panel scales (in:/out: scale), split so the panel's scale does not fade with the backdrop.
	const ms = motionMs(180);
</script>

<!-- The task opens over the tab it was opened from, which stays mounted; Escape (shortcut) and the backdrop go back in history. -->
{#if id}
	<div
		class="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
		transition:fade={{ duration: ms }}
		role="presentation"
		onmousedown={(e) => e.target === e.currentTarget && closeTask()}
	>
		<div
			class="h-[80vh] min-h-[24rem] w-[80vw] max-w-6xl min-w-[min(40rem,100%)] overflow-y-auto rounded-xl border bg-background p-6 text-foreground shadow-2xl"
			aria-label="Task"
			in:scale={{ duration: ms, start: 0.95, easing: cubicOut }}
			out:scale={{ duration: ms, start: 0.95, easing: cubicOut }}
		>
			<TaskView {id} ongone={() => closeTask()} />
		</div>
	</div>
{/if}
