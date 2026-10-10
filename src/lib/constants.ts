import type { TaskStatus } from '$lib/types';
import { CalendarDays, CalendarRange, ScrollText, Settings, SquareKanban } from '@lucide/svelte';

export const TABS = [
	{ href: '/calendar', label: 'Calendar', icon: CalendarDays },
	{ href: '/weekly', label: 'Weekly', icon: CalendarRange },
	{ href: '/today', label: 'Today', icon: SquareKanban }
] as const;

/** The phone's bottom bar. Logs (developer mode) is a row in Settings instead. */
export const PHONE_TABS = [
	{ href: '/today', label: 'Today', icon: SquareKanban },
	{ href: '/weekly', label: 'Weekly', icon: CalendarRange },
	{ href: '/calendar', label: 'Calendar', icon: CalendarDays },
	{ href: '/settings', label: 'Settings', icon: Settings }
] as const;

export const LOGS_TAB = { href: '/logs', label: 'Logs', icon: ScrollText } as const;

export const STATUSES: { value: TaskStatus; label: string; class: string }[] = [
	{ value: 'todo', label: 'Todo', class: 'bg-nord12 text-swatch-on' },
	{ value: 'in-progress', label: 'In Progress', class: 'bg-nord15 text-swatch-on-nord15' },
	{ value: 'done', label: 'Done', class: 'bg-nord14 text-swatch-on-nord14' },
	{
		value: 'no-status',
		label: 'No Status',
		class: 'bg-nord4 text-swatch-on dark:bg-nord3 dark:text-nord6'
	}
];

/** The fixed tag every break carries; it cannot be deleted or renamed. */
export const BREAK_TAG = 'Break';

export const TAG_COLOR_CLASS: Record<string, string> = {
	nord7: 'bg-nord7 text-swatch-on',
	nord8: 'bg-nord8 text-swatch-on',
	nord9: 'bg-nord9 text-swatch-on-nord9',
	nord10: 'bg-nord10 text-swatch-on-10',
	nord11: 'bg-nord11 text-swatch-on-nord11',
	nord12: 'bg-nord12 text-swatch-on',
	nord13: 'bg-nord13 text-swatch-on',
	nord14: 'bg-nord14 text-swatch-on-nord14',
	nord15: 'bg-nord15 text-swatch-on-nord15'
};
