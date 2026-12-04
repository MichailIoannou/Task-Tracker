import { toast } from 'svelte-sonner';
import ToastCard from '$lib/components/ui/sonner/toast-card.svelte';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error' | 'neutral';

export type ToastButton = { label: string; onClick: () => void };

export type ToastOptions = {
	/** Showing a toast with an id already on screen replaces it instead of adding another. */
	id?: string;
	variant?: ToastVariant;
	/** One short line. */
	title: string;
	/** The reason or the next step: one or two short lines, no paragraphs. */
	detail?: string;
	/** The main button (Undo, View, Restart), on the right. */
	action?: ToastButton;
	/** A second, outlined button left of the action. */
	secondary?: ToastButton;
	/** Stay until dismissed with the X. Errors always stay. */
	persistent?: boolean;
};

/** How long a toast that is not persistent stays (paused while the pointer is over the toasts). */
export const TOAST_MS = 4000;
/** Longer when there is a button to reach. */
export const TOAST_WITH_ACTION_MS = 8000;

/** The app's one way to show a toast: every toast has the same surface, the variant only colours
 * its icon. Returns the toast's id, for `dismissToast`. */
export function showToast(opts: ToastOptions): string | number {
	const { id, variant = 'info', title, detail, action, secondary, persistent } = opts;
	const stays = persistent || variant === 'error';
	return toast.custom(ToastCard, {
		id,
		duration: stays ? Infinity : action || secondary ? TOAST_WITH_ACTION_MS : TOAST_MS,
		// Errors interrupt a screen reader; the rest wait their turn.
		important: variant === 'error',
		componentProps: { variant, title, detail, action, secondary }
	});
}

export function dismissToast(id: string | number): void {
	toast.dismiss(id);
}
