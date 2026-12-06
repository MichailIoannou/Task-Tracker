// UI smoke tests: the real frontend in a browser with the Tauri backend faked in the page
// (e2e/fake-backend.ts). They run in Chromium, while the real app runs in WebKitGTK (Linux) and the
// Android WebView, so a pass here says nothing about engine-specific rendering or behaviour.
import { defineConfig } from '@playwright/test';

// PW_PORT moves both dev servers (desktop PW_PORT, phone PW_PORT + 1), so runs in sibling worktrees
// don't reuse each other's server.
const desktopPort = Number(process.env.PW_PORT) || 4310;
const phonePort = desktopPort + 1;

export default defineConfig({
	testMatch: '*.spec.ts',
	// Traces, reports and failure artefacts. Deliberate screenshots go to e2e/screenshots/<project>/.
	outputDir: 'e2e/.output/results',
	reporter: [['list'], ['html', { outputFolder: 'e2e/.output/report', open: 'never' }]],
	fullyParallel: true,
	// One run at a time: a second run wipes the shared outputDir (ENOENT on trace files), and a file
	// saved under src/ during a run reloads the page ("Execution context was destroyed").
	// PW_CHANNEL picks an installed browser (e.g. `msedge`); unset, Playwright's own Chromium runs.
	use: { trace: 'retain-on-failure', channel: process.env.PW_CHANNEL || undefined },
	// Own ports: `tauri dev` owns 1420 (strictPort).
	webServer: [
		{
			command: `bunx vite dev --port ${desktopPort} --strictPort`,
			url: `http://127.0.0.1:${desktopPort}`,
			reuseExistingServer: true,
			timeout: 120_000
		},
		{
			// `env`, not a `VITE_PHONE=1` prefix: Windows' shell does not know that form.
			command: `bunx vite dev --port ${phonePort} --strictPort`,
			env: { VITE_PHONE: '1' },
			url: `http://127.0.0.1:${phonePort}`,
			reuseExistingServer: true,
			timeout: 120_000
		}
	],
	projects: [
		{
			name: 'desktop',
			testDir: 'e2e/desktop',
			use: {
				browserName: 'chromium',
				viewport: { width: 1280, height: 800 },
				baseURL: `http://127.0.0.1:${desktopPort}`
			}
		},
		{
			// Not a test: refreshes the What's new media (skipped unless CAPTURE_WHATS_NEW is set).
			name: 'whats-new',
			testDir: 'e2e/whats-new',
			use: {
				browserName: 'chromium',
				viewport: { width: 1280, height: 800 },
				baseURL: `http://127.0.0.1:${desktopPort}`
			}
		},
		{
			name: 'phone',
			testDir: 'e2e/phone',
			use: {
				browserName: 'chromium',
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
				deviceScaleFactor: 2,
				baseURL: `http://127.0.0.1:${phonePort}`
			}
		}
	]
});
