<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { listen } from '@tauri-apps/api/event';
	import { toast } from 'svelte-sonner';
	import { Toaster } from '$lib/components/ui/sonner';
	import TitleBar from '$lib/components/layout/TitleBar.svelte';
	import { loadNativeDecorations, windowDecorated } from '$lib/stores/settings';
	import AppHeader from '$lib/components/layout/AppHeader.svelte';
	import PhoneShell from '$lib/components/phone/PhoneShell.svelte';
	import { isPhone } from '$lib/platform';
	import OopsPopup from '$lib/components/main/OopsPopup.svelte';

	let { children } = $props();

	onMount(() => {
		if (!isPhone) loadNativeDecorations();
		const unlisten = listen<string>('open-task', (e) => goto('/task/' + e.payload));
		// Tauri command errors arrive as plain strings.
		function onRejection(e: PromiseRejectionEvent) {
			toast.error(typeof e.reason === 'string' ? e.reason : String(e.reason));
			e.preventDefault();
		}
		window.addEventListener('unhandledrejection', onRejection);
		return () => {
			window.removeEventListener('unhandledrejection', onRejection);
			unlisten.then((f) => f());
		};
	});
</script>

{#if isPhone}
	<PhoneShell>{@render children()}</PhoneShell>
{:else}
	<div class="flex h-screen flex-col bg-background text-foreground">
		{#if !$windowDecorated}<TitleBar />{/if}
		<AppHeader />
		<main class="flex-1 overflow-y-auto p-4 md:p-6">
			{@render children()}
		</main>
	</div>
{/if}
<OopsPopup />
<!-- On the phone the toasts sit above the bottom bar. -->
{#if isPhone}
	<Toaster
		offset={{
			bottom: 'calc(4.5rem + env(safe-area-inset-bottom))',
			left: '0.75rem',
			right: '0.75rem'
		}}
		mobileOffset={{
			bottom: 'calc(4.5rem + env(safe-area-inset-bottom))',
			left: '0.75rem',
			right: '0.75rem'
		}}
	/>
{:else}
	<Toaster />
{/if}
