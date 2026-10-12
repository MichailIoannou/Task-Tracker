/** True when the user prefers reduced motion; also true under browser automation (Playwright), so animations never make UI tests flaky. */
export function prefersReducedMotion(): boolean {
	if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
	return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A transition duration: 0 under reduced motion, else `ms`. */
export const motionMs = (ms: number) => (prefersReducedMotion() ? 0 : ms);
