import type { AnyComponent, LoadedKit } from '$lib/kit/loader';

/** The showcase's own controls, all kit components. */
export const controlNames = [
	'Button',
	'Toggle',
	'SliderNumber',
	'NumberField',
	'Dropdown',
	'ColorPicker',
	'TextField',
	'Tabs'
] as const;
export type Ui = Record<(typeof controlNames)[number], AnyComponent>;

/** `safe`: the safety switch; the showcase's own controls are drawn with the default kit. */
export function controlsOf(kit: LoadedKit, safe = false): Ui {
	return Object.fromEntries(
		controlNames.map((n) => [
			n,
			(safe ? undefined : kit.components[`control.${n}`]) ?? kit.defaults[`control.${n}`]
		])
	) as Ui;
}

export const surfaces = {
	page: 'bg-background text-foreground',
	panel: 'bg-card text-card-foreground',
	timeline: 'bg-muted/50 text-foreground'
} as const;
export type Surface = keyof typeof surfaces;
