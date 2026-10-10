import { describe, expect, it } from 'vitest';
import { isDevNoise } from '$lib/logging';

const IPC =
	'IPC custom protocol failed, Tauri will now use the postMessage interface instead: Load failed';
const STALE = "[TAURI] Couldn't find callback id 1234";

describe('isDevNoise', () => {
	it('drops the IPC fallback warning in development', () => {
		expect(isDevNoise(IPC, true)).toBe(true);
	});

	it('keeps the IPC fallback warning in production', () => {
		expect(isDevNoise(IPC, false)).toBe(false);
	});

	it('keeps an unrelated warning in both builds', () => {
		expect(isDevNoise('Something else went wrong', true)).toBe(false);
		expect(isDevNoise('Something else went wrong', false)).toBe(false);
	});

	it('drops the stale callback warning in development', () => {
		expect(isDevNoise(STALE, true)).toBe(true);
	});

	it('still drops the stale callback warning in production', () => {
		expect(isDevNoise(STALE, false)).toBe(true);
	});
});
