import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * The shared timeline rules (`src/lib/timelineRules.ts`, import-free) compiled to a plain script
 * that sets `window.__timelineRules`; the fake backend runs inside the page and cannot import.
 */
export function timelineRulesScript(): string {
	const ts = require('typescript') as typeof import('typescript');
	const source = readFileSync(new URL('../../src/lib/timelineRules.ts', import.meta.url), 'utf8');
	const out = ts.transpileModule(source, {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
	}).outputText;
	return `(() => { const exports = {}; ${out}; window.__timelineRules = exports; })();`;
}
