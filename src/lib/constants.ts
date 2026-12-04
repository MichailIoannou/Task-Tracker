import type { Tag, Task, TaskStatus } from '$lib/types';
import {
	CalendarDays,
	CalendarRange,
	ChartColumn,
	ListTree,
	ScrollText,
	Settings,
	SquareKanban
} from '@lucide/svelte';

const TAB = {
	stats: { href: '/stats', label: 'Stats', icon: ChartColumn },
	calendar: { href: '/calendar', label: 'Calendar', icon: CalendarDays },
	weekly: { href: '/weekly', label: 'Weekly', icon: CalendarRange },
	daily: { href: '/today', label: 'Daily', icon: SquareKanban },
	tasks: { href: '/tasks', label: 'Tasks', icon: ListTree },
	settings: { href: '/settings', label: 'Settings', icon: Settings }
} as const;

/** The desktop tab bar; the order differs from the phone's on purpose. */
export const TABS = [TAB.stats, TAB.calendar, TAB.weekly, TAB.daily, TAB.tasks] as const;

/** The phone's bottom bar. Logs (developer mode) is a row in Settings instead. */
export const PHONE_TABS = [TAB.daily, TAB.weekly, TAB.stats, TAB.calendar, TAB.settings] as const;

export const LOGS_TAB = { href: '/logs', label: 'Logs', icon: ScrollText } as const;

export const STATUSES: { value: TaskStatus; label: string; class: string; dot: string }[] = [
	{ value: 'todo', label: 'Todo', class: 'bg-nord12 text-swatch-on', dot: 'bg-nord12' },
	{
		value: 'in-progress',
		label: 'In Progress',
		class: 'bg-nord15 text-swatch-on-nord15',
		dot: 'bg-nord15'
	},
	{ value: 'done', label: 'Done', class: 'bg-nord14 text-swatch-on-nord14', dot: 'bg-nord14' },
	{
		value: 'no-status',
		label: 'No Status',
		class: 'bg-nord4 text-swatch-on dark:bg-nord3 dark:text-nord6',
		dot: 'bg-muted-foreground'
	}
];

/** The fixed tag every break carries; it cannot be deleted or renamed. */
export const BREAK_TAG = 'Break';

/** Whether a tag name is the Break tag; as in the backend, ignoring case and surrounding spaces. */
export const isBreakTagName = (name: string) =>
	name.trim().toLowerCase() === BREAK_TAG.toLowerCase();

/** Whether a task is a break: it carries the Break tag (the backend's `is_break`). */
export const isBreakTask = (task: Pick<Task, 'tagIds'>, tags: Tag[]): boolean =>
	tags.some((t) => isBreakTagName(t.name) && task.tagIds.includes(t.id));

/** The app version shown next to the title. Format X.YYa/b: X major, YY minor, a alpha, b beta. */
export const APP_VERSION = '1.05a';
