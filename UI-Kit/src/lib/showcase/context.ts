import { getContext, setContext } from 'svelte';
import type { Issue, LoadedKit } from '$lib/kit/loader';

/** What a row needs to mark a fallen-back element and copy it from the default kit. */
export type KitContext = {
	readonly kit: LoadedKit | undefined;
	/** Safety switch on: the showcase's controls use the default kit's components and colours (`.kit-safe`). */
	readonly safe: boolean;
	/** The kit's load issues plus the render failures seen so far (every fallback, for rows and banner). */
	readonly issues: Issue[];
	/** Names whose kit component threw while rendering: the default is shown instead. */
	readonly renderFailed: Record<string, string>;
	/** Records a render failure of a kit component (called from its row's boundary). */
	failed: (name: string, error: unknown) => void;
	copy: (name: string) => Promise<void>;
};
const KEY = Symbol('kit');
export const setKitContext = (c: KitContext) => setContext(KEY, c);
export const getKitContext = () => getContext<KitContext | undefined>(KEY);
