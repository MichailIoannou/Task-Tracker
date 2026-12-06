<script lang="ts">
	import { openTask } from '$lib/taskPanel';
	import { onMount } from 'svelte';
	import { listen } from '@tauri-apps/api/event';
	import { showToast } from '$lib/toasts';
	import { Toaster } from '$lib/components/ui/sonner';
	import { loadSettings, loadWindowDecorated } from '$lib/stores/settings';
	import AppHeader from '$lib/components/layout/AppHeader.svelte';
	import PhoneShell from '$lib/components/phone/PhoneShell.svelte';
	import { isPhone } from '$lib/platform';
	import OopsPopup from '$lib/components/main/OopsPopup.svelte';
	import TaskPanel from '$lib/components/main/TaskPanel.svelte';
	import MergePrompt from '$lib/components/shared/MergePrompt.svelte';
	import UpdateDialog from '$lib/components/updates/UpdateDialog.svelte';
	import WhatsNewPanel from '$lib/components/updates/WhatsNewPanel.svelte';
	import { updater } from '$lib/updates/updater.svelte';
	import HintsHost from '$lib/components/hints/HintsHost.svelte';

	let { children } = $props();

	function onclick(e: MouseEvent) {
		if (isPhone || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey)
			return;
		const m = (e.target as HTMLElement)
			.closest('a')
			?.getAttribute('href')
			?.match(/^\/task\/([^/?#]+)$/);
		if (!m) return;
		e.preventDefault();
		openTask(m[1]);
	}

	onMount(() => {
		if (!isPhone) loadWindowDecorated();
		loadSettings();
		// The updater does not cover the phone (side-loaded APK).
		if (!isPhone) updater.start();
		const unlisten = listen<string>('open-task', (e) => openTask(e.payload));
		// A save that failed in any window (the popup has no toasts) or in a call that caught its
		// error: a short title, the reason as the detail. The toast id is the text, so the same error
		// from a rejection here shows once. Errors stay until dismissed.
		const unlistenSave = listen<string>('save-failed', (e) =>
			showToast({
				id: e.payload,
				variant: 'error',
				title: 'Your change could not be saved',
				detail: e.payload
			})
		);
		// Tauri command errors arrive as plain strings.
		function onRejection(e: PromiseRejectionEvent) {
			const message = typeof e.reason === 'string' ? e.reason : String(e.reason);
			showToast({ id: message, variant: 'error', title: 'Something went wrong', detail: message });
			e.preventDefault();
		}
		window.addEventListener('unhandledrejection', onRejection);
		return () => {
			window.removeEventListener('unhandledrejection', onRejection);
			unlisten.then((f) => f());
			unlistenSave.then((f) => f());
		};
	});
</script>

{#if isPhone}
	<PhoneShell>{@render children()}</PhoneShell>
{:else}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="flex h-screen flex-col bg-background text-foreground" {onclick}>
		<AppHeader />
		<main class="flex-1 overflow-y-auto p-4 md:p-6">
			{@render children()}
		</main>
		<TaskPanel />
		<WhatsNewPanel />
		<UpdateDialog />
	</div>
	<HintsHost window="main" />
{/if}
<OopsPopup />
<MergePrompt />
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
	<!-- Top right, just under the 56 px header and the page gutter in from the right: clear of
	     Daily's busy bottom bar, and beside the header's update button. -->
	<Toaster position="top-right" offset={{ top: '4.25rem', right: '1.5rem' }} />
{/if}
