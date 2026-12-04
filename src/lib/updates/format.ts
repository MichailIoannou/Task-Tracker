// Text for sizes, download progress and time left, as the update UI shows them.

/** "7.4 MB" (decimal megabytes, one decimal). */
export const formatSize = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

/** "3.1 of 7.4 MB", or "3.1 MB" while the total is unknown. */
export function formatReceived(received: number, total: number | null): string {
	const mb = (received / 1_000_000).toFixed(1);
	return total ? `${mb} of ${formatSize(total)}` : `${mb} MB`;
}

/**
 * "about 10 s left" / "about 2 min left" from the time the download has run and how far it got; null
 * until there is enough to go on (some data and at least half a second).
 */
export function timeLeft(elapsedMs: number, received: number, total: number | null): string | null {
	if (!total || received <= 0 || elapsedMs < 500 || received >= total) return null;
	const secs = Math.max(1, Math.round(((total - received) / received) * (elapsedMs / 1000)));
	return secs < 90 ? `about ${secs} s left` : `about ${Math.round(secs / 60)} min left`;
}
