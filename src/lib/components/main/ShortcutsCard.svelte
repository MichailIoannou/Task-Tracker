<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import { getPopupShortcut } from '$lib/api';
	import { onMount } from 'svelte';

	// The popup's built-in global key (Windows), or null where a command is bound in the desktop's
	// settings instead (Linux). Undefined until the backend has answered, so neither text flashes.
	let popupShortcut = $state<string | null | undefined>(undefined);

	onMount(() => {
		getPopupShortcut()
			.then((key) => (popupShortcut = key))
			.catch((e) => {
				console.error('Could not read the popup shortcut:', e);
				popupShortcut = null;
			});
	});
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Shortcuts</Card.Title>
	</Card.Header>
	<Card.Content class="space-y-2 text-sm">
		{#if popupShortcut}
			<!-- Windows: the app registers the key itself. -->
			<p>
				Press <kbd class="rounded bg-muted px-1.5 py-0.5">{popupShortcut}</kbd> anywhere to show or hide
				the timer popup.
			</p>
		{:else if popupShortcut === null}
			<!-- Linux: Wayland apps cannot grab a global key, so the desktop binds a command. -->
			<p>
				To show or hide the timer popup with a global key, bind a custom shortcut in your desktop's
				keyboard-shortcut settings to this command:
			</p>
			<code class="block rounded bg-muted px-2 py-1 break-all select-all"
				>busctl --user call com.mike.task-tracker.SingleInstance
				/com/mike/task_tracker/SingleInstance org.SingleInstance.DBus ExecuteCallback ass -- 2
				task-tracker --show-popup &quot;&quot;</code
			>
			<p>
				It messages whichever Task Tracker is already running, so it does not depend on where the
				app file is. (Running the app itself again with <code>--show-popup</code> does the same.)
			</p>
		{/if}
	</Card.Content>
</Card.Root>
