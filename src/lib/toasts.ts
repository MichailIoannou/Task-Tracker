// The one way the app shows toasts (shared contract between sections). A minimal stand-in that forwards to
// svelte-sonner; the UI-polish version replaces this file with the app-wide toast look.
import { toast } from 'svelte-sonner';

type Action = { label: string; onClick: () => void };

export function showToast(opts: {
	id?: string;
	variant?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
	title: string;
	detail?: string;
	action?: Action;
	secondary?: Action;
	persistent?: boolean;
}): string | number {
	const show = opts.variant && opts.variant !== 'neutral' ? toast[opts.variant] : toast;
	return show(opts.title, {
		id: opts.id,
		description: opts.detail,
		action: opts.action,
		cancel: opts.secondary,
		// A toast with an action stays long enough to use it.
		duration: opts.persistent ? Infinity : opts.action ? 8000 : undefined
	});
}

export function dismissToast(id: string | number): void {
	toast.dismiss(id);
}
