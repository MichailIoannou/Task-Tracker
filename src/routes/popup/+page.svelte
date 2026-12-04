<script lang="ts">
	import { onMount } from 'svelte';
	import { listen } from '@tauri-apps/api/event';
	import { autoShowPopup, setPopupExpanded } from '$lib/api';
	import { hints } from '$lib/hints/hints.svelte';
	import HintsHost from '$lib/components/hints/HintsHost.svelte';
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

	// The window grows upwards while its hints show; the bar keeps its place at the bottom.
	const expanded = $derived(hints.active !== null);
	let wasExpanded = false;
	$effect(() => {
		if (expanded === wasExpanded) return;
		wasExpanded = expanded;
		setPopupExpanded(expanded);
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
	class="flex h-screen w-screen flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground"
>
	<!-- 88 px: the normal window's 90 less its border. -->
	<div class={expanded ? 'mt-auto h-[88px] shrink-0' : 'h-full'}>
		<TimerPopup />
	</div>
</div>
<HintsHost window="popup" />
