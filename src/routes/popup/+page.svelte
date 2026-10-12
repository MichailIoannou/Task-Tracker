<script lang="ts">
	import { onMount } from 'svelte';
	import { listen } from '@tauri-apps/api/event';
	import { autoShowPopup } from '$lib/api';
	import '$lib/stores/settings';
	import { beep } from '$lib/windows';
	import TimerPopup from '$lib/components/popup/TimerPopup.svelte';

	onMount(() => {
		const unlisten = listen('timer-elapsed', () => {
			beep();
			autoShowPopup();
		});
		return () => {
			unlisten.then((f) => f());
		};
	});
</script>

<svelte:head>
	<!-- Unlayered, so it beats the @layer base body background; `color-scheme: dark` would otherwise paint an opaque canvas. -->
	<style>
		:root {
			color-scheme: normal;
		}
		body {
			background: transparent;
		}
	</style>
</svelte:head>

<div
	class="h-screen w-screen overflow-hidden rounded-xl border border-border bg-background text-foreground"
>
	<TimerPopup />
</div>
