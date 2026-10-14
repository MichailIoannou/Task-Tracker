<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import MinusIcon from '@lucide/svelte/icons/minus';
	import SquareIcon from '@lucide/svelte/icons/square';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import XIcon from '@lucide/svelte/icons/x';

	// The app's own title bar, shown while the native decorations are off (Settings → Appearance). It holds the whole header (children: tabs and buttons), then the window controls.
	let { children }: { children: Snippet } = $props();
	const win = getCurrentWindow();
	let maximized = $state(false);

	// An undecorated GTK window has no resize borders, so thin handles around the edge start the resize.
	const edges = [
		['North', 'inset-x-2 top-0 h-0.5 cursor-ns-resize'],
		['South', 'inset-x-2 bottom-0 h-0.5 cursor-ns-resize'],
		['West', 'inset-y-2 left-0 w-0.5 cursor-ew-resize'],
		['East', 'inset-y-2 right-0 w-0.5 cursor-ew-resize'],
		['NorthWest', 'top-0 left-0 size-2 cursor-nwse-resize'],
		['SouthEast', 'right-0 bottom-0 size-2 cursor-nwse-resize'],
		['NorthEast', 'top-0 right-0 size-2 cursor-nesw-resize'],
		['SouthWest', 'bottom-0 left-0 size-2 cursor-nesw-resize']
	] as const;

	onMount(() => {
		const sync = () => win.isMaximized().then((m) => (maximized = m));
		sync();
		const unlisten = win.onResized(sync);
		return () => {
			unlisten.then((f) => f());
		};
	});

	const button =
		'inline-flex h-full w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset [&_svg]:size-4 [&_svg]:stroke-[1.5]';
</script>

<div
	data-testid="title-bar"
	data-tauri-drag-region
	class="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-3 select-none lg:gap-6 lg:px-4"
>
	{@render children()}
	<div class="-mr-3 ml-6 flex h-full self-stretch lg:-mr-4 lg:ml-10">
		<button type="button" class={button} aria-label="Minimize" onclick={() => win.minimize()}>
			<MinusIcon />
		</button>
		<button
			type="button"
			class={button}
			aria-label={maximized ? 'Restore' : 'Maximize'}
			onclick={() => win.toggleMaximize()}
		>
			{#if maximized}<CopyIcon />{:else}<SquareIcon />{/if}
		</button>
		<button
			type="button"
			class="{button} hover:bg-destructive hover:text-swatch-on-nord11"
			aria-label="Close"
			onclick={() => win.close()}
		>
			<XIcon />
		</button>
	</div>
</div>
{#if !maximized}
	{#each edges as [direction, place] (direction)}
		<div
			aria-hidden="true"
			class="fixed z-50 {place}"
			onpointerdown={(e) => {
				if (e.button === 0) win.startResizeDragging(direction);
			}}
		></div>
	{/each}
{/if}
