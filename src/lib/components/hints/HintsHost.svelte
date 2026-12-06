<script lang="ts">
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import { listen } from '@tauri-apps/api/event';
	import { page } from '$app/state';
	import { getPopupShortcut } from '$lib/api';
	import { hints, HINTS_CHANGED, HINTS_SKIPPED } from '$lib/hints/hints.svelte';
	import { SEQUENCES, stepText } from '$lib/hints/sequences';
	import { firstLaunch, knownUserState, mayStart, parseHints, shownHere } from '$lib/hints/state';
	import { initTaskStores, tasks } from '$lib/stores/tasks';
	import HintOverlay from './HintOverlay.svelte';

	/**
	 * Starts the onboarding hints of this window when their time comes and shows the one running. Main
	 * window: on the first start it tells a fresh install (welcome) from an upgrade (nothing); a sequence with
	 * a trigger starts the first time its trigger element is on its page.
	 */
	let { window: kind }: { window: 'main' | 'popup' } = $props();

	// Triggers are checked when the page changes (a debounced DOM watch), the saved state changes or a hint ends.
	let checkQueued = false;
	function queueCheck() {
		if (checkQueued) return;
		checkQueued = true;
		requestAnimationFrame(() => {
			checkQueued = false;
			check();
		});
	}

	function check() {
		if (!hints.loaded || hints.active || document.hidden) return;
		const path = page.url.pathname;
		if (hints.welcomePending && kind === 'main' && path === '/today') {
			hints.welcomePending = false;
			hints.start('firstRun', { welcome: true });
			return;
		}
		for (const seq of SEQUENCES) {
			if (!seq.trigger || !shownHere(seq, kind, path) || !mayStart(hints.saved, seq)) continue;
			if (document.querySelector(seq.trigger) && hints.start(seq.id)) return;
		}
	}

	/** First start of this version: a fresh install gets the welcome, anyone with tasks is marked as knowing the app. */
	async function decideFirstLaunch() {
		await initTaskStores();
		const decision = firstLaunch(hints.saved, get(tasks).length);
		if (decision === 'known') await hints.change(knownUserState);
		else if (decision === 'welcome') hints.welcomePending = true;
	}

	onMount(() => {
		hints.windowKind = kind;
		const unlisten = [
			listen(HINTS_CHANGED, (e) => {
				hints.saved = parseHints(e.payload);
			}),
			...(kind === 'main' ? [listen(HINTS_SKIPPED, () => hints.toastHintsOff())] : [])
		];
		getPopupShortcut()
			.then((key) => (hints.context.popupShortcut = key))
			.catch(() => {});
		hints
			.load()
			.then(() => (kind === 'main' ? decideFirstLaunch() : undefined))
			.then(queueCheck)
			.catch((e) => console.error('Could not read the hints state:', e));

		const observer = new MutationObserver(queueCheck);
		observer.observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['data-hint']
		});
		document.addEventListener('visibilitychange', queueCheck);
		return () => {
			observer.disconnect();
			document.removeEventListener('visibilitychange', queueCheck);
			for (const u of unlisten) u.then((f) => f());
		};
	});

	$effect(() => {
		void [page.url.pathname, hints.saved, hints.active, hints.welcomePending];
		queueCheck();
	});

	const active = $derived(hints.active);
	const step = $derived(active && !active.welcome ? active.steps[active.index] : undefined);
</script>

{#if active}
	<!-- Optional chaining below: while the overlay fades out, its props are read again after `active` is null. -->
	{#key active.seq.id}
		<HintOverlay
			welcome={active?.welcome ?? false}
			target={step?.target}
			text={step ? stepText(step, hints.context) : ''}
			index={active?.index ?? 0}
			total={active?.steps.length ?? 0}
			width={active?.seq.width}
			pad={step?.pad}
			radius={step?.radius}
			placement={step?.placement}
			onnext={() => hints.next()}
			onclose={() => hints.close()}
			onskip={() => hints.skip()}
		/>
	{/key}
{/if}
