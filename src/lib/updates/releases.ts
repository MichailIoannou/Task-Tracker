// Release notes bundled with the app, so What's new works offline on the first start of a version.
// Newest first. When a version ships, its notes go at the top (the same blocks a release's
// whats-new.json would hold on GitHub); media files go in static/whats-new/ and stay small (posters a
// few tens of kB). Each image and clip comes in a dark and a light copy, shown with the app's theme;
// e2e/whats-new/capture.spec.ts records them from the app.

import { formatDate } from '$lib/dates';
import type { Theme } from '$lib/stores/settings';

/** A media file, or one per theme. */
export type MediaSrc = string | Record<Theme, string>;

/** One piece of a release's notes, in reading order. */
export type ReleaseBlock =
	| { kind: 'heading'; text: string }
	| { kind: 'text'; text: string }
	| { kind: 'list'; items: string[] }
	/** `src` absent (not bundled, not downloaded yet): a placeholder says so. */
	| { kind: 'image'; src?: MediaSrc; caption?: string }
	/** A short muted looping video. `length` is shown on the poster, e.g. "0:12". */
	| { kind: 'clip'; src?: MediaSrc; poster?: MediaSrc; length?: string; caption?: string };

/** The file of `src` for the app's theme. */
export const mediaFor = (src: MediaSrc | undefined, theme: Theme): string | undefined =>
	typeof src === 'object' ? src[theme] : src;

/** static/whats-new/<name>-dark.<ext> and -light.<ext>. */
const themed = (name: string, ext: string): Record<Theme, string> => ({
	dark: `/whats-new/${name}-dark.${ext}`,
	light: `/whats-new/${name}-light.${ext}`
});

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
		version: '1.00b',
		date: '2026-12-06',
		summary: 'The first beta: track your day, task by task',
		highlights: [
			'Track time on each task, with breaks',
			'Daily, weekly, calendar, stats and Tasks'
		],
		blocks: [
			{ kind: 'heading', text: 'Track your day' },
			{
				kind: 'text',
				text: 'Start the day, press play on a task and the timer follows it on the timeline. Switch tasks or take a break in one click; planned and tracked time sit side by side.'
			},
			{
				kind: 'clip',
				src: themed('tracking', 'webm'),
				poster: themed('tracking', 'jpg'),
				length: '0:12',
				caption: 'Start a task, take a break, resume'
			},
			{ kind: 'heading', text: 'See the bigger picture' },
			{
				kind: 'text',
				text: 'The weekly view, calendar, stats and Tasks page show where the time went.'
			},
			{ kind: 'image', src: themed('weekly', 'jpg'), caption: 'The weekly view' }
		]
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
