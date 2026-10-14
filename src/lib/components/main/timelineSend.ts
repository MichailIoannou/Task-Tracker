/** Starts a backend call; a synchronous throw becomes a rejection, so the caller's `.catch` and `.finally` still run. */
function attempt(start: () => Promise<void>): Promise<void> {
	try {
		return start();
	} catch (err) {
		return Promise.reject(err);
	}
}

/** Sends a backend call of the strip (a drag, a dropped card, a break), reporting a failure with `say`. */
export function sendCall(call: () => Promise<void>, say: (err: unknown) => void): Promise<void> {
	return attempt(call).catch(say);
}
