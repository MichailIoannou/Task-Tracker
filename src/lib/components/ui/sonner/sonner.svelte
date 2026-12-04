<script lang="ts">
	import { theme } from '$lib/stores/settings';
	import { Toaster as Sonner, type ToasterProps as SonnerProps } from 'svelte-sonner';

	let { ...restProps }: SonnerProps = $props();
</script>

<!-- Every toast is drawn by `toast-card.svelte` (through `showToast` in `$lib/toasts`), so sonner only
     places, stacks and times them: newest on top, 8 px apart, three at most, the older ones tucked
     behind until the pointer fans them out. `group/toast` lets a card show its close X while its
     <li> is hovered or focused. -->
<Sonner
	theme={$theme}
	class="toaster group"
	visibleToasts={3}
	gap={8}
	toastOptions={{ classes: { toast: 'group/toast' } }}
	{...restProps}
/>
