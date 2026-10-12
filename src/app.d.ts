// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** The task whose panel is open over the current tab (desktop). */
			taskId?: string;
		}
		// interface Platform {}
	}

	/** Replaced at build time by vite.config.js (see src/lib/platform.ts). */
	const __PHONE__: boolean;
}

export {};
