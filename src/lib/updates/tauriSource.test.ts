import { describe, expect, it } from 'vitest';
import { releaseFromNotes } from './tauriSource';

describe('releaseFromNotes', () => {
	it('reads the release script’s JSON notes', () => {
		const notes = JSON.stringify({
			version: '1.01b',
			date: '2026-12-20',
			summary: 'Fixes',
			highlights: ['One'],
			sizeBytes: 5,
			blocks: [{ kind: 'text', text: 'Hi' }]
		});
		expect(releaseFromNotes(notes, '1.1.0-beta')).toEqual({
			version: '1.01b',
			date: '2026-12-20',
			summary: 'Fixes',
			highlights: ['One'],
			sizeBytes: 5,
			blocks: [{ kind: 'text', text: 'Hi' }]
		});
	});

	it('turns plain text into a list, its first line the summary', () => {
		const release = releaseFromNotes(
			'- Faster start\n- Fewer bugs\n',
			'1.1.0-beta',
			'2026-12-20T10:00:00Z'
		);
		expect(release).toMatchObject({
			version: '1.1.0-beta',
			date: '2026-12-20',
			summary: 'Faster start',
			blocks: [{ kind: 'list', items: ['Faster start', 'Fewer bugs'] }]
		});
	});

	it('copes with no notes at all', () => {
		expect(releaseFromNotes(undefined, '1.1.0-beta', '2026-12-20').blocks).toEqual([]);
	});
});
