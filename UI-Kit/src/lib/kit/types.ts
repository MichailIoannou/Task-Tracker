export type FontStep = { size: number; lineHeight: number; weight: number; family: string };
export type Fonts = {
	families: Record<string, string>;
	scale: Record<string, FontStep>;
	/** Named weights (normal, medium, semibold, bold): Tailwind's font-medium etc. */
	weights: Record<string, number>;
};
export type ThemeColors = {
	roles: Record<string, string>;
	swatches: Record<string, string>;
	swatchText: Record<string, string>;
	swatchOn10: string;
	oneTagDark: string;
	oneTagLight: string;
	/** `--hint`: this % of muted-foreground mixed into the background. */
	hintMix: number;
	/** `--radius` in rem; the radius-sm..4xl steps are multiples of it. */
	radius: number;
};
export type Scheme = 'nord' | 'catppuccin' | 'islands';
export type Mode = 'dark' | 'light';
export type Colors = Record<Scheme, Record<Mode, ThemeColors>>;
/** Design values of the component elements, keyed by element name (`panel.TaskCard` -> { radius: 10, ... }). */
export type ComponentDesign = Record<string, Record<string, number | string | boolean>>;
export type KitValues = { fonts: Fonts; colors: Colors; components: ComponentDesign };
/** A path into KitValues: first key is the value file ('fonts' | 'colors' | 'components'). */
export type ValuePath = string[];
