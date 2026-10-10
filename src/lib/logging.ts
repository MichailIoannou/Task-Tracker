import { logMessage } from '$lib/api';

let started = false;

function text(args: unknown[]): string {
	return args
		.map((a) => {
			if (a instanceof Error) return a.stack ?? a.message;
			if (typeof a === 'string') return a;
			try {
				return JSON.stringify(a) ?? String(a);
			} catch {
				return String(a);
			}
		})
		.join(' ');
}

const STALE_CALLBACK = "[TAURI] Couldn't find callback id";
// Requests cut off by a dev reload; Tauri's own message, not an app fault. Logged in production.
const DEV_RELOAD_IPC =
	'IPC custom protocol failed, Tauri will now use the postMessage interface instead';

/** Console noise that is not worth a backend log entry. `dev` is true for the development build. */
export function isDevNoise(message: string, dev: boolean): boolean {
	if (message.startsWith(STALE_CALLBACK)) return true;
	return dev && message.includes(DEV_RELOAD_IPC);
}

/** Pipes console warnings/errors and uncaught errors to the backend log. Call once per window. */
export function initLogging(source: 'main' | 'popup') {
	if (started) return;
	started = true;

	// Never log from in here: a failure to log is swallowed, not reported.
	const send = (level: string, message: string) => {
		try {
			logMessage(level, source, message).catch(() => {});
		} catch {}
	};

	for (const level of ['warn', 'error'] as const) {
		const original = console[level].bind(console);
		console[level] = (...args: unknown[]) => {
			original(...args);
			const message = text(args);
			if (isDevNoise(message, import.meta.env.DEV)) return;
			send(level, message);
		};
	}

	window.addEventListener('error', (e) =>
		send('error', e.error ? text([e.error]) : `${e.message} (${e.filename}:${e.lineno})`)
	);
	window.addEventListener('unhandledrejection', (e) => send('error', text([e.reason])));
}
