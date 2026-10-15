/**
 * What the showcase offers per component element: state controls (demo props, never saved), design controls
 * (saved in values/components.json under the element name), the visual states the expanded row shows side by
 * side, and an optional prop whose every value the expanded row shows too (button variants, tag colours).
 */
export type Field =
	| { kind: 'number'; label: string; min: number; max: number; step: number; unit?: string }
	| { kind: 'choice'; label: string; options: { value: string; label: string }[] }
	| { kind: 'bool'; label: string }
	| { kind: 'color'; label: string }
	| { kind: 'text'; label: string };
export type Spec = {
	/** Demo props with their start value. */
	state: Record<string, Field & { initial: unknown }>;
	/** Design props; their values come from values/components.json. */
	design: Record<string, Field>;
	/** Visual states (`state` prop): normal, hovered, active, selected, disabled, dragged. */
	states: string[];
	/** A prop whose every option is shown in the expanded row. */
	each?: string;
	/** Animated: the row gets a Replay button (bumps the `replay` prop). */
	animated?: boolean;
};

const opts = (...v: string[]) => v.map((value) => ({ value, label: value }));
const px = (label: string, max: number, min = 0): Field => ({
	kind: 'number',
	label,
	min,
	max,
	step: 1,
	unit: 'px'
});
const num = (label: string, min: number, max: number, initial: number) =>
	({ kind: 'number', label, min, max, step: 1, initial }) as const;
const text = (label: string, initial: string) => ({ kind: 'text', label, initial }) as const;
const bool = (label: string, initial: boolean) => ({ kind: 'bool', label, initial }) as const;
const choice = (label: string, initial: string, ...v: string[]) =>
	({ kind: 'choice', label, options: opts(...v), initial }) as const;
const swatches = [
	'nord7',
	'nord8',
	'nord9',
	'nord10',
	'nord11',
	'nord12',
	'nord13',
	'nord14',
	'nord15'
];
const swatch = (label: string): Field => ({ kind: 'choice', label, options: opts(...swatches) });
const onOff = ['normal', 'disabled'];
/** Demo speed factor of animated elements: below 1 slows the animation down. */
const speed = {
	kind: 'number',
	label: 'Speed',
	min: 0.05,
	max: 2,
	step: 0.05,
	unit: '×',
	initial: 1
} as const;
const ms = (label: string, max: number): Field => ({
	kind: 'number',
	label,
	min: 0,
	max,
	step: 10,
	unit: 'ms'
});
const easing: Field = {
	kind: 'choice',
	label: 'Easing',
	options: [
		{ value: 'in-out', label: 'ease in-out (app)' },
		{ value: 'in', label: 'ease in' },
		{ value: 'out', label: 'ease out' },
		{ value: 'linear', label: 'linear' }
	]
};

export const specs: Record<string, Spec> = {
	'control.Button': {
		state: {
			label: text('Label', 'Button'),
			variant: choice(
				'Variant',
				'default',
				'default',
				'secondary',
				'outline',
				'ghost',
				'destructive',
				'link'
			),
			size: choice('Size', 'default', 'xs', 'sm', 'default', 'lg')
		},
		design: { radius: px('Radius (0 = per size)', 24) },
		states: ['normal', 'hovered', 'active', 'disabled'],
		each: 'variant'
	},
	'control.Toggle': {
		state: { checked: bool('On', true), label: text('Label', 'Toggle') },
		design: {},
		states: onOff
	},
	'control.SliderNumber': {
		state: { value: num('Value', 0, 100, 40), label: text('Label', 'Value') },
		design: { width: px('Slider width', 300, 40) },
		states: onOff
	},
	'control.NumberField': {
		state: { value: num('Value', 0, 10, 3), size: choice('Size', 'sm', 'sm', 'default') },
		design: { width: px('Field width', 160, 32) },
		states: ['normal', 'hovered', 'disabled']
	},
	'control.Dropdown': {
		state: { value: choice('Value', 'a', 'a', 'b'), label: text('Label', '') },
		design: {},
		states: onOff
	},
	'control.ColorPicker': {
		state: { value: { kind: 'color', label: 'Value', initial: '#88c0d0' } },
		design: {},
		states: onOff
	},
	'control.TextField': {
		state: { value: text('Value', 'Text'), placeholder: text('Placeholder', 'Placeholder') },
		design: {},
		states: onOff
	},
	'control.Tabs': {
		state: { active: choice('Active', 'one', 'one', 'two', 'three') },
		design: {},
		states: ['normal']
	},
	'control.DurationStepper': {
		state: {
			value: { kind: 'number', label: 'Hours', min: 0, max: 24, step: 0.25, initial: 1.5 },
			buttons: bool('Buttons', true),
			size: choice('Size', 'default', 'default', 'sm')
		},
		design: { stepMinutes: num('Step', 1, 60, 15), width: px('Field width', 160, 32) },
		states: onOff,
		each: 'size'
	},
	'control.TagPicker': {
		state: {
			tags: text('Chosen (name:colour)', 'Work:nord8, Health:nord14'),
			query: text('Typed', ''),
			open: bool('List open', true)
		},
		design: { chipRadius: px('Chip radius', 26), listWidth: px('List width', 400, 160) },
		states: ['normal', 'hovered']
	},
	'control.StatusSelect': {
		state: {
			status: choice('Status', 'in-progress', 'todo', 'in-progress', 'done', 'no-status'),
			open: bool('Open', false)
		},
		design: { chipRadius: px('Chip radius', 26), listRadius: px('List radius', 24) },
		states: ['normal', 'hovered', 'disabled'],
		each: 'status'
	},
	'button.WindowButtons': {
		state: { maximized: bool('Maximized', false) },
		design: { height: px('Bar height', 80, 24), buttonWidth: px('Button width', 80, 24) },
		states: ['normal', 'hovered']
	},
	'button.UndoRedo': {
		state: { canUndo: bool('Can undo', true), canRedo: bool('Can redo', false) },
		design: { gap: px('Gap', 24) },
		states: ['normal']
	},
	'button.TimerButton': {
		state: {
			action: choice('Action', 'start', 'start', 'resume', 'pause'),
			tinted: bool('Tinted (card)', false),
			labelled: bool('Labelled', false)
		},
		design: {
			dotSize: px('Dot size', 20, 4),
			recordHover: swatch('Record hover'),
			pauseHover: swatch('Pause hover')
		},
		states: ['normal', 'hovered', 'active', 'disabled'],
		each: 'action'
	},
	'panel.Card': {
		state: {
			title: text('Title', 'Appearance'),
			description: text('Description', 'Theme, colours and sizes'),
			footer: bool('Footer', false),
			size: choice('Size', 'default', 'default', 'sm')
		},
		design: { radius: px('Radius', 32), spacing: px('Spacing', 40) },
		states: ['normal'],
		each: 'size'
	},
	'panel.TaskCard': {
		state: {
			title: text('Title', 'Write the weekly report'),
			spent: text('Spent', '1h 20m'),
			tags: text('Tag colours', 'nord8,nord14')
		},
		design: { radius: px('Radius', 24), padding: px('Padding', 32), gap: px('Gap', 24) },
		states: ['normal', 'hovered', 'selected', 'dragged']
	},
	'panel.CompactTask': {
		state: {
			title: text('Title', 'Plan the sprint review'),
			spent: text('Spent', '45m'),
			tags: text('Tag colours', 'nord12')
		},
		design: { radius: px('Radius', 24), padding: px('Padding', 24) },
		states: ['normal', 'hovered', 'dragged']
	},
	'panel.BreakBox': {
		state: {
			total: text('Total', '0:25'),
			count: num('Count', 0, 20, 2),
			action: choice('Action', 'break', 'break', 'resume'),
			canStart: bool('Can start', true)
		},
		design: { radius: px('Radius', 24), shadow: { kind: 'bool', label: 'Shadow' } },
		states: ['normal', 'hovered', 'disabled', 'dragged'],
		each: 'action'
	},
	'panel.TagBadge': {
		state: { name: text('Name', 'Work'), color: choice('Colour', 'nord8', ...swatches, 'neutral') },
		design: { radius: px('Radius', 26), paddingX: px('Padding x', 16) },
		states: ['normal'],
		each: 'color'
	},
	'panel.StatusBadge': {
		state: { status: choice('Status', 'todo', 'todo', 'in-progress', 'done', 'no-status') },
		design: { radius: px('Radius', 26), paddingX: px('Padding x', 16) },
		states: ['normal'],
		each: 'status'
	},
	'panel.Dialog': {
		state: {
			title: text('Title', 'Delete “Write the weekly report”?'),
			description: text('Description', 'You can undo this afterwards.'),
			confirm: text('Confirm', 'Delete'),
			destructive: bool('Destructive', true),
			closeButton: bool('Close button', false)
		},
		design: { radius: px('Radius', 32), width: px('Max width', 640, 200) },
		states: ['normal']
	},
	'panel.Popover': {
		state: {
			items: text('Items', 'Open, Rename, Delete'),
			destructiveLast: bool('Last is destructive', true)
		},
		design: {
			radius: px('Radius', 24),
			padding: px('Padding', 16),
			minWidth: px('Min width', 320, 80)
		},
		states: ['normal', 'hovered']
	},
	'panel.Tooltip': {
		state: { text: text('Text', 'Stop day') },
		design: { radius: px('Radius', 16), delayMs: ms('Show delay (app)', 1000) },
		states: ['normal']
	},
	'panel.Toast': {
		state: {
			message: text('Message', 'Task deleted'),
			description: text('Description', ''),
			action: text('Action', 'Undo'),
			type: choice('Type', 'normal', 'normal', 'success', 'info', 'warning', 'error')
		},
		design: { radius: px('Radius', 24), width: px('Width', 480, 200) },
		states: ['normal'],
		each: 'type'
	},
	'panel.Calendar': {
		state: { mini: bool('Mini (DateField)', true), popover: bool('On popover', true) },
		design: { radius: px('Day radius', 16), gap: px('Gap', 8) },
		states: ['normal', 'hovered']
	},
	'panel.Separator': {
		state: { orientation: choice('Orientation', 'horizontal', 'horizontal', 'vertical') },
		design: { thickness: px('Thickness', 8, 1) },
		states: ['normal'],
		each: 'orientation'
	},
	'panel.TimerPopup': {
		state: {
			title: text('Title', 'Write the weekly report'),
			time: text('Time', '1:24 / 2:00'),
			percent: num('Filled %', 0, 100, 70)
		},
		design: {
			width: px('Width', 600, 200),
			height: px('Height', 160, 40),
			radius: px('Radius', 24)
		},
		states: ['normal', 'break', 'stopped']
	},
	'panel.NotesEditor': {
		state: { toolbar: bool('Toolbar', true) },
		design: { radius: px('Radius', 16), width: px('Width', 640, 200) },
		states: ['normal', 'active', 'empty']
	},
	'panel.PhoneBottomNav': {
		state: {
			active: choice('Active', 'Daily', 'Daily', 'Weekly', 'Stats', 'Calendar', 'Settings')
		},
		design: { height: px('Height', 96, 40), width: px('Width', 480, 280) },
		states: ['normal'],
		each: 'active'
	},
	'panel.PhoneDayStrip': {
		state: { selected: num('Selected day', 0, 6, 2), today: num('Today', 0, 6, 3) },
		design: { radius: px('Radius', 24), width: px('Width', 480, 280) },
		states: ['normal']
	},
	'panel.PhoneDropBar': {
		state: { over: choice('Under finger', 'done', 'todo', 'in-progress', 'done', 'no-status') },
		design: { radius: px('Radius', 24), width: px('Width', 480, 280) },
		states: ['normal', 'dragged'],
		each: 'over'
	},
	'panel.PhoneTaskCard': {
		state: {
			title: text('Title', 'Write the weekly report'),
			spent: text('Spent', '1h 20m'),
			tags: text('Tag colours', 'nord8,nord14')
		},
		design: { radius: px('Radius', 24), width: px('Width', 480, 240) },
		states: ['normal', 'selected', 'dragged']
	},
	'panel.PhoneTimerCard': {
		state: { title: text('Task', 'Write the weekly report'), time: text('Time', '1:24:10') },
		design: { radius: px('Radius', 32), width: px('Width', 480, 280) },
		states: ['normal', 'idle', 'stopped']
	},
	'special.TrackingDot': {
		state: {
			speed,
			tracking: bool('Tracking', true),
			pausable: bool('Pause button', false)
		},
		design: {
			size: px('Size', 24, 4),
			pulseMs: ms('Pulse', 6000),
			minOpacity: { kind: 'number', label: 'Faintest', min: 0, max: 1, step: 0.01 }
		},
		states: ['normal', 'hovered'],
		animated: true
	},
	'special.Timeline': {
		state: {
			speed,
			tagColor: choice('First tag', 'nord8', ...swatches),
			titles: bool('Titles', true),
			showNow: bool('Now line', true)
		},
		design: {
			height: px('Height', 64, 16),
			radius: px('Radius', 16),
			wipeMs: ms('Wipe', 3000),
			fadeMs: ms('Block fade', 3000),
			staggerMs: ms('Fade stagger', 1000),
			easing
		},
		states: ['normal', 'hovered', 'selected', 'dragged'],
		each: 'tagColor',
		animated: true
	},
	'special.SquigglyProgress': {
		state: {
			speed,
			value: { kind: 'number', label: 'Filled', min: 0, max: 100, step: 1, unit: '%', initial: 60 },
			color: choice('Colour', 'nord14', ...swatches),
			size: choice('Size', 'md', 'sm', 'md'),
			animated: bool('Flowing', true),
			slow: bool('Slow (break)', false)
		},
		design: {
			flowMs: ms('Flow (1 wave)', 5000),
			slowFactor: { kind: 'number', label: 'Break slower ×', min: 1, max: 10, step: 0.5 },
			fillMs: ms('Fill', 3000),
			easing
		},
		states: ['normal', 'break', 'stopped'],
		each: 'size',
		animated: true
	},
	'special.ProgressBar': {
		state: {
			speed,
			percent: {
				kind: 'number',
				label: 'Filled',
				min: 0,
				max: 100,
				step: 1,
				unit: '%',
				initial: 60
			},
			color: choice('Colour', 'nord14', ...swatches, 'primary')
		},
		design: {
			height: px('Height', 24, 2),
			radius: px('Radius', 16),
			fillMs: ms('Fill', 3000),
			easing
		},
		states: ['normal', 'empty', 'full'],
		each: 'color',
		animated: true
	}
};

/** Start values of every element's demo props. */
export function initialState(): Record<string, Record<string, unknown>> {
	return Object.fromEntries(
		Object.entries(specs).map(([name, s]) => [
			name,
			Object.fromEntries(Object.entries(s.state).map(([k, f]) => [k, f.initial]))
		])
	);
}
