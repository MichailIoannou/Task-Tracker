import { defineConfig, type Connect, type Plugin } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

import { fileURLToPath } from 'node:url';
import { isDeletableKit, isWritableKit, WORKING_KIT } from './src/lib/kit/bundle';
import { readKits } from './scripts/read-kits';

const root = dirname(fileURLToPath(import.meta.url));
const port = 1430;
/** Only the showcase itself may save: same host, and (when sent) the same origin. */
const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
const allowedOrigins = allowedHosts.map((h) => `http://${h}`);

/** The kit folder `kit` names (`kits/<slug>`); anything else, `kits/default` included, is refused. */
function kitDir(kit: unknown): string {
	if (typeof kit !== 'string' || !isWritableKit(kit)) throw new Error(`refused kit: ${kit}`);
	return resolve(root, kit);
}

/**
 * Kit endpoints of the dev server and of `vite preview` (the built showcase in a browser) (the showcase itself only: same host, and when sent the same origin):
 * - `POST /__kit/save` `{ kit, files: { path: content }, replace? }` writes `<kit>/<path>` for each file;
 *   `replace` empties the folder first (an import replacing a kit of the same name).
 * - `POST /__kit/delete` `{ kit }` deletes an imported kit (`kits/<slug>` only).
 * - `GET /__kit/read` returns every kit file as it is now (`scripts/read-kits.ts`): a built showcase reads values at run
 *   time, so a saved or imported values change needs no rebuild.
 * `kits/default/` can never be written or deleted; paths that leave the kit folder are refused.
 * Vite's watcher then hot-reloads the changed files: no build/export step.
 */
function kitSave(): Plugin {
	const route =
		(handle: (body: Record<string, unknown>) => Promise<void>) =>
		(req: IncomingMessage, res: ServerResponse) => {
			if (req.method !== 'POST') {
				res.statusCode = 405;
				return res.end('POST only');
			}
			const origin = req.headers.origin;
			if (
				!allowedHosts.includes(req.headers.host ?? '') ||
				(origin !== undefined && !allowedOrigins.includes(origin)) ||
				req.headers['sec-fetch-site'] === 'cross-site'
			) {
				res.statusCode = 403;
				return res.end('forbidden origin');
			}
			let body = '';
			req.on('data', (chunk) => (body += chunk));
			req.on('end', async () => {
				try {
					await handle(JSON.parse(body));
					res.end('ok');
				} catch (e) {
					res.statusCode = 400;
					res.end(String(e));
				}
			});
		};
	return {
		name: 'kit-save',
		configureServer: (server) => use(server.middlewares),
		configurePreviewServer: (server) => use(server.middlewares)
	};
	function use(middlewares: Connect.Server) {
		middlewares.use('/__kit/read', (req: IncomingMessage, res: ServerResponse) => {
			if (!allowedHosts.includes(req.headers.host ?? '')) {
				res.statusCode = 403;
				return res.end('forbidden host');
			}
			readKits(root).then(
				(files) => {
					res.setHeader('content-type', 'application/json');
					res.end(JSON.stringify(files));
				},
				(e) => {
					res.statusCode = 500;
					res.end(String(e));
				}
			);
		});
		middlewares.use(
			'/__kit/save',
			route(async ({ kit, files, replace }) => {
				const dir = kitDir(kit ?? WORKING_KIT);
				const entries = Object.entries((files ?? {}) as Record<string, string>);
				const targets = entries.map(([path, content]) => {
					const target = resolve(dir, path);
					if (!target.startsWith(dir + sep) || typeof content !== 'string')
						throw new Error(`refused path: ${path}`);
					return [target, content] as const;
				});
				if (replace) {
					if (!isDeletableKit(String(kit))) throw new Error(`refused replace: ${kit}`);
					await rm(dir, { recursive: true, force: true });
				}
				for (const [target, content] of targets) {
					await mkdir(dirname(target), { recursive: true });
					await writeFile(target, content);
				}
			})
		);
		middlewares.use(
			'/__kit/delete',
			route(async ({ kit }) => {
				if (typeof kit !== 'string' || !isDeletableKit(kit)) throw new Error(`refused kit: ${kit}`);
				await rm(kitDir(kit), { recursive: true, force: true });
			})
		);
	}
}

export default defineConfig({
	plugins: [tailwindcss(), sveltekit(), kitSave()],
	clearScreen: false,
	server: {
		port,
		strictPort: true,
		host: '127.0.0.1',
		watch: { ignored: ['**/src-tauri/**'] },
		// Kit folders are outside SvelteKit's allowed dirs; `?raw` (component sources for export and
		// "Copy default into kit") is only served from allowed ones.
		fs: { allow: ['kits'] }
	},
	// `vite preview` serves the built showcase on the same port, with the same kit endpoints.
	preview: { port, strictPort: true, host: '127.0.0.1' }
});
