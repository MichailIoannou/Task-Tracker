import { describe, expect, it } from 'vitest';
import cargoToml from '../../../src-tauri/Cargo.toml?raw';
import tauriConf from '../../../src-tauri/tauri.conf.json';
import pkg from '../../../package.json';
import { APP_VERSION } from '$lib/constants';
import { compareVersions, isNewer, startupWhatsNew } from './version';

describe('APP_VERSION', () => {
	// The label ("1.00b") and the semver the build tools need ("1.0.0-beta") name the same version.
	it('matches package.json, tauri.conf.json and Cargo.toml', () => {
		const [, major, minor, stage] = APP_VERSION.match(/^(\d+)\.(\d{2})([ab])$/)!;
		const semver = `${major}.${Number(minor)}.0-${stage === 'a' ? 'alpha' : 'beta'}`;
		expect(pkg.version).toBe(semver);
		expect(tauriConf.version).toBe(semver);
		expect(cargoToml).toContain(`
version = "${semver}"`);
	});
});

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
		['v1.06', '1.06', 0],
		// The alpha builds predate the beta line that restarted at 1.00b.
		['1.00b', '1.05a', 1],
		['1.0.0-beta', '1.05a', 1],
		['1.04a', '1.00b', -1],
		['2.00a', '1.05b', 1]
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

	it('the first beta opens What’s new after the alpha builds', () => {
		expect(startupWhatsNew('1.05a', '1.00b', true).show).toBe(true);
	});

	it('a downgrade opens nothing', () => {
		expect(startupWhatsNew('1.06', '1.05a', true)).toEqual({
			show: false,
			remember: true,
			updatedFrom: null
		});
	});
});
