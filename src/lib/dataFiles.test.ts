import { describe, expect, it } from 'vitest';
import { displayName } from '$lib/dataFiles';

describe('displayName', () => {
	it.each([
		[
			'content://com.android.externalstorage.documents/document/primary%3ADownload%2Fbackup.json',
			'backup.json'
		],
		['content://media/external/file/task-tracker-2026-10-09.json', 'task-tracker-2026-10-09.json'],
		['/home/me/My%20data.json', 'My data.json'],
		['C:\\Users\\me\\data.json', 'data.json'],
		['content://com.android.providers.downloads.documents/document/msf%3A1234', 'the file'],
		['', 'the file']
	])('%s -> %s', (address, expected) => {
		expect(displayName(address)).toBe(expected);
	});

	it('uses the given fallback and survives bad escapes', () => {
		expect(displayName('content://x/doc/100%', 'x.json')).toBe('x.json');
		expect(displayName('content://x/doc/a%.json')).toBe('a%.json');
	});
});
