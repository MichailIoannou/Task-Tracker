// Release notes bundled with the app, so What's new works offline on the first start of a version.
// Newest first. When a version ships, its notes go at the top (the same blocks a release's
// whats-new.json would hold on GitHub); media files go in static/whats-new/ and stay small (posters a
// few tens of kB; clips are better fetched on demand from the release, see source.ts).

import { formatDate } from '$lib/dates';

/** One piece of a release's notes, in reading order. */
export type ReleaseBlock =
	| { kind: 'heading'; text: string }
	| { kind: 'text'; text: string }
	| { kind: 'list'; items: string[] }
	/** `src` absent (not bundled, not downloaded yet): a placeholder says so. */
	| { kind: 'image'; src?: string; caption?: string }
	/** A short muted looping video. `length` is shown on the poster, e.g. "0:12". */
	| { kind: 'clip'; src?: string; poster?: string; length?: string; caption?: string };

export type Release = {
	version: string;
	/** Local YYYY-MM-DD. */
	date: string;
	/** One line for the release list and the update toast. */
	summary: string;
	/** A few short lines for the update dialog. */
	highlights: string[];
	/** The download's size in bytes, when known (an update's; installed ones need none). */
	sizeBytes?: number;
	blocks: ReleaseBlock[];
};

export const BUNDLED_RELEASES: Release[] = [
	{
		version: '1.05a',
		date: '2026-10-15',
		summary: 'UI kit, colour schemes and contrast',
		highlights: ['Colour schemes: Nord, Catppuccin, Islands', 'Contrast and vibrancy sliders'],
		blocks: [
			{ kind: 'heading', text: 'Colour schemes' },
			{
				kind: 'text',
				text: 'Choose Nord, Catppuccin or Islands in Settings › Appearance, then tune contrast and vibrancy.'
			},
			{ kind: 'heading', text: 'Also in this release' },
			{ kind: 'list', items: ['Keyboard shortcuts help (press ?)', 'Many small fixes'] }
		]
	},
	{
		version: '1.04a',
		date: '2026-10-14',
		summary: 'Breaks, timer popup fixes',
		highlights: [],
		blocks: [{ kind: 'text', text: 'Breaks on the timeline and fixes to the timer popup.' }]
	},
	{
		version: '1.02a',
		date: '2026-10-12',
		summary: 'Weekly and calendar views',
		highlights: [],
		blocks: [{ kind: 'text', text: 'Weekly and calendar views, tags and stats.' }]
	}
];

/**
 * How many changes a release lists: every list item, plus every heading that introduces its own text
 * (a heading right above a list, like "Also in this release", only names the list).
 */
export function changeCount(release: Release): number {
	return release.blocks.reduce((n, block, i) => {
		if (block.kind === 'list') return n + block.items.length;
		if (block.kind === 'heading' && release.blocks[i + 1]?.kind !== 'list') return n + 1;
		return n;
	}, 0);
}

/** "2 Dec 2026" (in the machine's locale order). */
export const releaseDate = (release: Release) =>
	formatDate(release.date, { day: 'numeric', month: 'short', year: 'numeric' });

/** Where releases live online; null until the app is wired to GitHub (the links stay hidden). */
export const RELEASES_URL: string | null = null;

/** A release's page online, or null while there is none. */
export const releaseUrl = (version: string) =>
	RELEASES_URL === null ? null : `${RELEASES_URL}/tag/v${version}`;
