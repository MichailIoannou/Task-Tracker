import { describe, expect, it } from 'vitest';
import { compareVersions, isNewer, startupWhatsNew } from './version';

describe('compareVersions', () => {
	it.each([
		['1.06', '1.05a', 1],
		['1.05a', '1.06', -1],
		['1.05a', '1.05a', 0],
		['1.05b', '1.05a', 1],
		['1.05', '1.05b', 1],
		['1.10a', '1.09a', 1],
		['2.00a', '1.99', 1],
		['1.06', '1.6.0', 0],
		['1.6.1', '1.06', 1],
		['1.6.0-beta', '1.6.0', -1],
		['v1.06', '1.06', 0]
	])('%s vs %s -> %d', (a, b, expected) => {
		expect(compareVersions(a, b)).toBe(expected);
	});

	it('isNewer is a strict comparison', () => {
		expect(isNewer('1.06', '1.05a')).toBe(true);
		expect(isNewer('1.05a', '1.05a')).toBe(false);
		expect(isNewer('1.04a', '1.05a')).toBe(false);
	});
});

describe('startupWhatsNew', () => {
	it('a fresh install opens nothing and remembers the version', () => {
		expect(startupWhatsNew(null, '1.06', true)).toEqual({
			show: false,
			remember: true,
			updatedFrom: null
		});
	});

	it('the same version opens nothing and saves nothing', () => {
		expect(startupWhatsNew('1.06', '1.06', true)).toEqual({
			show: false,
			remember: false,
			updatedFrom: null
		});
	});

	it('the first start of a newer version opens What’s new once and remembers where it came from', () => {
		expect(startupWhatsNew('1.05a', '1.06', true)).toEqual({
			show: true,
			remember: true,
			updatedFrom: '1.05a'
		});
	});

	it('with the setting off it only remembers', () => {
		expect(startupWhatsNew('1.05a', '1.06', false)).toEqual({
			show: false,
			remember: true,
			updatedFrom: '1.05a'
		});
	});

	it('a downgrade opens nothing', () => {
		expect(startupWhatsNew('1.06', '1.05a', true)).toEqual({
			show: false,
			remember: true,
			updatedFrom: null
		});
	});
});
