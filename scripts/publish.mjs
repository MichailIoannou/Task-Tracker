// Build a release on this machine and copy it to Publish/Task-Tracker-<YYYY-MM-DD-HH-MM>.<ext>
// Usage: bun scripts/publish.mjs linux|windows|android   (package.json: bun run publish:<target>)
//        bun scripts/publish.mjs launcher   (Windows: only Publish/Task-Tracker-Latest.exe, see below)
//
// One entry for every host, so the same command works on Linux and on Windows:
// - on Windows, `windows` builds the .exe here with the MSVC toolchain (needs bun, Rust and
//   WebView2). There is no `bash` to rely on, so nothing here goes through scripts/publish.sh.
// - everywhere else the work is done by scripts/publish.sh (`windows` cross-compiles with MinGW).
// - on Windows, `windows` (and `launcher` alone) also builds Publish/Task-Tracker-Latest.exe, which
//   starts the newest Task-Tracker-*.exe beside it (scripts/launcher/Launcher.cs, compiled with the
//   csc.exe that ships with Windows; skipped with a note when there is none).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGETS = ['linux', 'windows', 'android', 'launcher'];

function die(message) {
	console.error(`publish: error: ${message}`);
	process.exit(1);
}

/** Runs a command with its output shown; stops the publish when it fails or cannot be started. */
function run(command, args) {
	const result = spawnSync(command, args, { stdio: 'inherit' });
	if (result.error) die(`could not run '${command}': ${result.error.message}`);
	if (result.status !== 0) process.exit(result.status ?? 1);
}

/** Local time as YYYY-MM-DD-HH-MM, as `date +%Y-%m-%d-%H-%M` in publish.sh. */
function stamp(now = new Date()) {
	const two = (n) => String(n).padStart(2, '0');
	return [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate()), two(now.getHours()), two(now.getMinutes())].join('-');
}

/** Compiles Publish/Task-Tracker-Latest.exe (Windows only), with the app's icon. */
function buildLauncher() {
	const csc = join(process.env.WINDIR ?? 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
	if (!existsSync(csc)) {
		console.warn(`publish: no ${csc}; Task-Tracker-Latest.exe not built`);
		return;
	}
	mkdirSync('Publish', { recursive: true });
	run(csc, [
		'/nologo',
		'/target:winexe',
		'/optimize+',
		`/win32icon:${join('src-tauri', 'icons', 'icon.ico')}`,
		'/r:System.Windows.Forms.dll',
		`/out:${join('Publish', 'Task-Tracker-Latest.exe')}`,
		join('scripts', 'launcher', 'Launcher.cs')
	]);
	console.log(`Launcher: ${resolve('Publish/Task-Tracker-Latest.exe')}`);
}

const target = process.argv[2] ?? '';
if (!TARGETS.includes(target)) {
	console.error(`Usage: bun scripts/publish.mjs ${TARGETS.join('|')}`);
	process.exit(2);
}

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));

if (target === 'launcher') {
	if (process.platform !== 'win32') die("'launcher' is built on Windows only.");
	buildLauncher();
} else if (process.platform !== 'win32') {
	run('bash', ['scripts/publish.sh', target]);
} else if (target === 'windows') {
	if (!existsSync('node_modules')) run('bun', ['install']);
	run('bun', ['run', 'tauri', 'build', '--no-bundle']);
	const src = 'src-tauri/target/release/task-tracker.exe';
	if (!existsSync(src)) die(`expected binary not found: ${src}`);
	mkdirSync('Publish', { recursive: true });
	const out = `Publish/Task-Tracker-${stamp()}.exe`;
	copyFileSync(src, out);
	console.log(`Published: ${resolve(out)}`);
	buildLauncher();
} else {
	die(`'${target}' is published from Linux (scripts/publish.sh); on Windows only 'windows' can be built.`);
}
