import { describe, expect, it } from 'vitest';
// @ts-expect-error -- @types/node is not installed; node:fs works at runtime under vitest.
import { readFileSync } from 'node:fs';

// The command contract: every command the Rust backend registers (`generate_handler!` in
// src-tauri/src/lib.rs) has a wrapper in api.ts and a handler in the e2e fake backend, and neither
// of those names a command Rust does not have. A rename or a new command that misses one side
// fails here instead of at run time ("command not found", or an e2e "no handler" throw).
// Read as text so the test needs neither a Rust build nor the fake's page globals.

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

/** `module::name,` entries inside `generate_handler![ ... ]`. */
function rustCommands(src: string): Set<string> {
	const list = src.match(/generate_handler!\[([\s\S]*?)\]/);
	if (!list) throw new Error('generate_handler![...] not found in lib.rs');
	const body = list[1].replace(/\/\/.*$/gm, '');
	return new Set([...body.matchAll(/(?:\w+::)*(\w+)/g)].map((m) => m[1]));
}

/** First argument of every `invoke<...>('name'` / `invoke('name'` call. */
function invokedCommands(src: string): Set<string> {
	return new Set([...src.matchAll(/\binvoke(?:<[^(]*>)?\(\s*'([\w:|-]+)'/g)].map((m) => m[1]));
}

/** Plain-identifier keys of the fake's `handlers` table; `'plugin:...'` keys are Tauri's own. */
function fakeCommands(src: string): Set<string> {
	const table = src.match(/const handlers\b.*\{\r?\n([\s\S]*?)\r?\n\t\};/);
	if (!table) throw new Error('const handlers = { ... } not found in fake-backend.ts');
	return new Set([...table[1].matchAll(/^\t\t(\w+):/gm)].map((m) => m[1]));
}

// Intended gaps, each with its reason. Add to them only for a command that really is one-sided;
// an e2e test that reaches one of these commands still throws "no handler" in the fake.
/** Registered in Rust, no wrapper in api.ts. */
const NOT_WRAPPED: string[] = [];
/** Registered in Rust, no handler in the fake backend. */
const NOT_FAKED: string[] = [
	// The fake keeps no edit history (history.rs); no e2e test presses undo or redo.
	'undo',
	'redo',
	// Hides the separate popup window; e2e runs the popup as a page of its own and never dismisses it.
	'dismiss_popup'
];

const without = (set: Set<string>, gaps: string[]) =>
	[...set].filter((c) => !gaps.includes(c)).sort();
const sorted = (set: Set<string>) => [...set].sort();

describe('command contract', () => {
	const rust = rustCommands(read('../../src-tauri/src/lib.rs'));
	const api = invokedCommands(read('./api.ts'));
	const fake = fakeCommands(read('../../e2e/fake-backend.ts'));

	it('finds the commands in every source', () => {
		// Guards the regexes: an empty set would make the comparisons below pass vacuously.
		expect(rust.size).toBeGreaterThan(40);
		expect(api.size).toBeGreaterThan(40);
		expect(fake.size).toBeGreaterThan(40);
	});

	it('api.ts wraps exactly the commands Rust registers', () => {
		expect(sorted(api)).toEqual(without(rust, NOT_WRAPPED));
	});

	it('the fake backend handles exactly the commands Rust registers', () => {
		expect(sorted(fake)).toEqual(without(rust, NOT_FAKED));
	});
});
