<script lang="ts">
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleXIcon from '@lucide/svelte/icons/circle-x';
	import InfoIcon from '@lucide/svelte/icons/info';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import XIcon from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';
	import type { ToastButton, ToastVariant } from '$lib/toasts';

	/** The body of every toast (see `showToast`). `closeToast` comes from svelte-sonner. */
	let {
		variant,
		title,
		detail,
		action,
		secondary,
		closeToast
	}: {
		variant: ToastVariant;
		title: string;
		detail?: string;
		action?: ToastButton;
		secondary?: ToastButton;
		/** Passed by svelte-sonner when it renders the toast, so `showToast` leaves it out. */
		closeToast?: () => void;
	} = $props();

	// The variant is only the icon and its colour: no coloured fills or edges.
	const ICONS = {
		info: [InfoIcon, 'text-primary'],
		success: [CircleCheckIcon, 'text-nord14'],
		warning: [TriangleAlertIcon, 'text-nord13'],
		error: [CircleXIcon, 'text-destructive'],
		neutral: [InfoIcon, 'text-muted-foreground']
	} as const;
	const [Icon, iconColor] = $derived(ICONS[variant]);

	function run(button: ToastButton) {
		button.onClick();
		closeToast?.();
	}
</script>

<div
	data-testid="toast"
	data-variant={variant}
	class="relative flex w-full flex-col gap-3 rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-lg"
>
	<div class="flex gap-3">
		<Icon class="mt-0.5 size-4 shrink-0 {iconColor}" aria-hidden="true" />
		<!-- The 16.5rem cap keeps the text clear of the close X. -->
		<div class="flex max-w-[16.5rem] min-w-0 flex-col gap-1">
			<div class="truncate text-sm font-medium" data-title>{title}</div>
			{#if detail}
				<div class="text-sm text-muted-foreground" data-description>{detail}</div>
			{/if}
		</div>
	</div>
	{#if action || secondary}
		<div class="flex justify-end gap-2">
			{#if secondary}
				<Button variant="outline" size="sm" class="h-8" onclick={() => run(secondary)}
					>{secondary.label}</Button
				>
			{/if}
			{#if action}
				<Button size="sm" class="h-8" onclick={() => run(action)}>{action.label}</Button>
			{/if}
		</div>
	{/if}
	<!-- Shown only while this toast is hovered or holds keyboard focus (`group/toast` is the toast's <li>). -->
	<Button
		variant="ghost"
		size="icon-xs"
		aria-label="Dismiss"
		class="absolute top-2 right-2 text-muted-foreground opacity-0 group-focus-within/toast:opacity-100 group-hover/toast:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100"
		onclick={() => closeToast?.()}
	>
		<XIcon class="size-3.5" />
	</Button>
</div>
