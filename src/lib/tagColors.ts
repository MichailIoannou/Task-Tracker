// No imports: the e2e fake backend loads this under Node, where @lucide/svelte cannot be imported.

/** The colours new tags cycle through, in the backend's order (`TAG_COLORS` in store/task.rs). */
export const NEW_TAG_COLORS = [
	'nord11',
	'nord13',
	'nord7',
	'nord8',
	'nord9',
	'nord10',
	'nord12',
	'nord14',
	'nord15'
];

/** The classes (background and text) of each tag colour. */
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

/** The neutral fallback colour (for a missing tag or an unknown colour); its CSS var is `--color-${NEUTRAL_TAG_COLOR}`. */
export const NEUTRAL_TAG_COLOR = 'nord3';
const NEUTRAL_TAG_BG = `bg-${NEUTRAL_TAG_COLOR}`;
const NEUTRAL_TAG_CLASS = `${NEUTRAL_TAG_BG} text-nord6`;

/** Whether `color` is one of the tag colours in `TAG_COLOR_CLASS`. */
export const isTagColor = (color?: string): color is string => !!color && color in TAG_COLOR_CLASS;

/** The badge classes of a tag colour, with the neutral fallback when the colour is missing or unknown. */
export const tagColorClass = (color?: string) =>
	(color && TAG_COLOR_CLASS[color]) || NEUTRAL_TAG_CLASS;
/** Only the background class of a tag colour (for bars), with the neutral fallback. */
export const tagBgClass = (color?: string) => (color && TAG_COLOR_CLASS[color]) || NEUTRAL_TAG_BG;
