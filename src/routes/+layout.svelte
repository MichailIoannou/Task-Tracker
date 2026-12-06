<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { isPhone } from '$lib/platform';
	import { initLogging } from '$lib/logging';
	import { initTaskStores } from '$lib/stores/tasks';
	import { initTimerStore } from '$lib/stores/timer.svelte';
	import { initDayStore } from '$lib/stores/day.svelte';

	let { children } = $props();

	// Hooks for the phone-only rules in app.css (touch target sizes, 16 px inputs).
	if (isPhone) document.documentElement.dataset.phone = '';

	onMount(() => {
		initLogging(page.url.pathname.startsWith('/popup') ? 'popup' : 'main');
		initTaskStores();
		initTimerStore();
		initDayStore();
	});
</script>

{@render children()}
