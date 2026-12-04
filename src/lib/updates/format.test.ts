import { describe, expect, it } from 'vitest';
import { formatReceived, formatSize, timeLeft } from './format';
import { BUNDLED_RELEASES, changeCount } from './releases';
import { SAMPLE_UPDATE } from './simulatedSource';
import { compareVersions } from './version';

describe('format', () => {
	it('sizes and progress', () => {
		expect(formatSize(7_400_000)).toBe('7.4 MB');
		expect(formatReceived(3_100_000, 7_400_000)).toBe('3.1 of 7.4 MB');
		expect(formatReceived(3_100_000, null)).toBe('3.1 MB');
	});

	it('time left', () => {
		expect(timeLeft(5000, 2_000_000, 6_000_000)).toBe('about 10 s left');
		expect(timeLeft(60_000, 1_000_000, 4_000_000)).toBe('about 3 min left');
		expect(timeLeft(200, 1_000_000, 4_000_000)).toBeNull();
		expect(timeLeft(5000, 0, 4_000_000)).toBeNull();
		expect(timeLeft(5000, 1_000_000, null)).toBeNull();
	});
});

describe('release notes', () => {
	it('count the changes as the design does', () => {
		expect(changeCount(SAMPLE_UPDATE)).toBe(8);
		expect(changeCount(BUNDLED_RELEASES[0])).toBe(3);
		expect(changeCount(BUNDLED_RELEASES.at(-1)!)).toBe(0);
	});

	it('bundled releases are newest first', () => {
		const versions = BUNDLED_RELEASES.map((r) => r.version);
		expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions);
	});
});
