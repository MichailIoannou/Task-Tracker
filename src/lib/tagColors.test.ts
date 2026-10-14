import { describe, expect, it } from 'vitest';
import rust from '../../src-tauri/src/store/task.rs?raw';
import { NEW_TAG_COLORS } from './tagColors';

// The backend assigns new tags' colours from `TAG_COLORS` in store/task.rs; the frontend previews the same
// colour from NEW_TAG_COLORS. This keeps the two lists equal, in order.
describe('NEW_TAG_COLORS matches the backend', () => {
	it('equals TAG_COLORS in src-tauri/src/store/task.rs', () => {
		const m = rust.match(/const TAG_COLORS: \[&str; \d+\] = \[([\s\S]*?)\];/);
		expect(m, 'TAG_COLORS not found in store/task.rs').not.toBeNull();
		const rustColors = [...m![1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
		expect(rustColors).toEqual(NEW_TAG_COLORS);
	});
});
