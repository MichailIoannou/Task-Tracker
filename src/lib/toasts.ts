// Minimal stand-in for the shared toast helper (the ui-polish section writes the real one, with the
// app-wide look): every section shows toasts only through `showToast` / `dismissToast`.
import { toast } from 'svelte-sonner';

export type ToastAction = { label: string; onClick: () => void };

export function showToast(opts: {
	id?: string;
	variant?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
	title: string;
	detail?: string;
	action?: ToastAction;
	secondary?: ToastAction;
	persistent?: boolean;
}): string | number {
	const show = !opts.variant || opts.variant === 'neutral' ? toast : toast[opts.variant];
	return show(opts.title, {
		id: opts.id,
		description: opts.detail,
		action: opts.action,
		cancel: opts.secondary,
		duration: opts.persistent ? Number.POSITIVE_INFINITY : undefined
	});
}

export function dismissToast(id: string | number): void {
	toast.dismiss(id);
}
