// The onboarding hints, as data: only what a new user can't guess, one short sentence each (8 in all).
// Components mark what a hint points at with `data-hint="<name>"`; a step's `target` is that selector.
// Weekly, Calendar, Stats and Tasks have no hints. No imports: the e2e helpers read this file too.

export type SequenceId = 'firstRun' | 'daily' | 'taskPopup' | 'timerPopup';

/** Which side of its target a callout goes; `auto` tries below, above, right, then left. */
export type Placement = 'auto' | 'top' | 'bottom' | 'left' | 'right';

/** What a step's text may depend on. */
export interface HintContext {
	/** The popup's own global key (Windows), or null where it is bound in the desktop's settings (Linux). */
	popupShortcut: string | null;
}

export interface HintStep {
	/** CSS selector of the element pointed at; the first match counts. Missing: the hint hides. */
	target: string;
	text: string | ((ctx: HintContext) => string);
	/** Room around the target in the cut-out (default 6; 4 for whole regions). */
	pad?: number;
	/** Corner radius of the cut-out (default 10); `round` is half its smaller side. */
	radius?: number | 'round';
	placement?: Placement;
}

export interface HintSequence {
	id: SequenceId;
	/** The window it shows in: the main window or the timer popup. */
	window: 'main' | 'popup';
	/** Main window: the page it shows on. */
	route?: string;
	/** Starts by itself the first time this element is on screen. None: started by the app (first run, replay). */
	trigger?: string;
	/** Callout width (default 300). */
	width?: number;
	/** Opens with the welcome card. */
	welcome?: boolean;
	steps: HintStep[];
}

export const WELCOME = {
	title: 'Welcome to Task Tracker',
	body: 'Track what you work on, one day at a time. Three quick hints show the basics.',
	primary: 'Show me',
	secondary: 'Skip',
	note: 'You can replay them in Settings.'
};

/** `data-hint` selector. */
const hint = (name: string) => `[data-hint="${name}"]`;

export const SEQUENCES: HintSequence[] = [
	{
		id: 'firstRun',
		window: 'main',
		route: '/today',
		welcome: true,
		steps: [
			{
				target: hint('start-day'),
				text: 'Click to start tracking your day. Click again to stop.',
				radius: 'round'
			},
			{ target: hint('new-task'), text: 'Add a task here.' },
			{
				target: hint('views'),
				text: 'Switch views here: your week, month and stats.',
				pad: 4
			}
		]
	},
	{
		id: 'daily',
		window: 'main',
		route: '/today',
		trigger: hint('task-dot'),
		steps: [
			{
				target: hint('task-dot'),
				text: 'Click a task’s dot to time it. Click it again to pause.',
				radius: 16
			},
			{
				target: hint('timeline'),
				text: 'Drag a block or its edges to fix the times.',
				pad: 4,
				placement: 'top'
			}
		]
	},
	{
		id: 'taskPopup',
		window: 'main',
		trigger: hint('task-days'),
		steps: [
			{
				target: hint('task-days'),
				text: 'A task used on several days is one task. Click a day to show it.',
				pad: 4,
				placement: 'bottom'
			}
		]
	},
	{
		id: 'timerPopup',
		window: 'popup',
		trigger: hint('popup-dot'),
		width: 336,
		steps: [
			{ target: hint('popup-dot'), text: 'Click the dot to pause or resume.', radius: 14 },
			{
				target: hint('popup-hide'),
				text: ({ popupShortcut }) =>
					popupShortcut
						? `The popup hides itself while you work. ${popupShortcut} brings it back.`
						: 'The popup hides itself while you work. Settings → Shortcuts shows how to bring it back.',
				radius: 8
			}
		]
	}
];

export const SEQUENCE_IDS: SequenceId[] = SEQUENCES.map((s) => s.id);

export function sequence(id: SequenceId): HintSequence {
	return SEQUENCES.find((s) => s.id === id)!;
}

export function stepText(step: HintStep, ctx: HintContext): string {
	return typeof step.text === 'function' ? step.text(ctx) : step.text;
}
