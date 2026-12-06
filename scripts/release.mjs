// Build a signed release for the in-app updater and (with --upload) publish it on GitHub.
// Usage: bun scripts/release.mjs [--upload]        (Windows; package.json: bun run release)
//
// 0. Installs the packages in bun.lock (a pull may have added some).
// 1. Reads the version (APP_VERSION in src/lib/constants.ts, e.g. 1.00b) and its notes (the top entry of
//    BUNDLED_RELEASES in src/lib/updates/releases.ts).
// 2. Signs with the updater key, by default ~/.tauri/task-tracker.key (TAURI_SIGNING_PRIVATE_KEY_PATH
//    picks another; its password, if it has one, comes from TAURI_SIGNING_PRIVATE_KEY_PASSWORD). The
//    first run copies the key's public half into tauri.conf.json (plugins.updater.pubkey) and stops:
//    commit that, as the apps that should trust the releases are built with it, then run again.
// 3. Builds the Windows installer (NSIS) and its signature, then writes Publish/release-<version>/:
//    Task-Tracker-<version>-setup.exe, latest.json (what the apps read; the notes ride in its `notes`
//    field as JSON, their media pointing at this release's files) and the media files.
// 4. --upload creates the GitHub release for the tag v<version> (push the tag first) in the repository
//    of the updater endpoint in tauri.conf.json, with those files, as the latest release (gh CLI).
//    Without it, the folder is ready to upload by hand.
import { spawnSync } from 'node:child_process';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONF = join(ROOT, 'src-tauri/tauri.conf.json');
const upload = process.argv.includes('--upload');

function die(message) {
	console.error(`release: error: ${message}`);
	process.exit(1);
}

function run(command, args, env = {}) {
	const result = spawnSync(command, args, {
		stdio: 'inherit',
		cwd: ROOT,
		env: { ...process.env, ...env }
	});
	if (result.error) die(`could not run '${command}': ${result.error.message}`);
	if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.platform !== 'win32') die('the installer is built on Windows');

// The packages main needs (a pull may have added some), exactly as bun.lock lists them.
run('bun', ['install', '--frozen-lockfile']);

// The version and its notes.
const label = readFileSync(join(ROOT, 'src/lib/constants.ts'), 'utf8').match(
	/APP_VERSION = '([^']+)'/
)?.[1];
if (!label) die('APP_VERSION not found in src/lib/constants.ts');
const { BUNDLED_RELEASES } = await import(join(ROOT, 'src/lib/updates/releases.ts'));
const notes = BUNDLED_RELEASES[0];
if (notes?.version !== label)
	die(`the newest notes in releases.ts are for ${notes?.version}, not ${label}`);
const conf = JSON.parse(readFileSync(CONF, 'utf8'));
const semver = conf.version;

// The key, and its public half in tauri.conf.json.
const keyPath =
	process.env.TAURI_SIGNING_PRIVATE_KEY_PATH || join(homedir(), '.tauri/task-tracker.key');
if (!existsSync(keyPath) || !existsSync(`${keyPath}.pub`))
	die(`no updater key at ${keyPath}. Make one with:\n  bunx tauri signer generate -w "${keyPath}"`);
const pubkey = readFileSync(`${keyPath}.pub`, 'utf8').trim();
const updater = conf.plugins.updater;
if (!updater.pubkey) {
	updater.pubkey = pubkey;
	writeFileSync(CONF, JSON.stringify(conf, null, 2) + '\n');
	run('bunx', ['prettier', '--write', CONF]);
	// The installer must match the committed source, so the first run stops here.
	die(
		'the public key is now in src-tauri/tauri.conf.json: commit and push it, then run this again'
	);
} else if (updater.pubkey !== pubkey) {
	die(`${keyPath}.pub is not the key in tauri.conf.json: installed apps would reject this release`);
}
const releases = updater.endpoints[0].match(
	/^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\//
)?.[1];
if (!releases) die('the updater endpoint in tauri.conf.json is not a GitHub release address');
const download = (file) => `https://github.com/${releases}/releases/download/v${label}/${file}`;

// The signed installer. Updater artifacts only here, so other builds (publish.sh's AppImage) need no key.
run(
	'bun',
	[
		'run',
		'tauri',
		'build',
		'--bundles',
		'nsis',
		'--config',
		JSON.stringify({ bundle: { createUpdaterArtifacts: true } })
	],
	{
		TAURI_SIGNING_PRIVATE_KEY: readFileSync(keyPath, 'utf8'),
		TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? ''
	}
);
const nsis = join(ROOT, 'src-tauri/target/release/bundle/nsis');
const built = readdirSync(nsis).find((f) => f.endsWith(`_${semver}_x64-setup.exe`));
if (!built || !existsSync(join(nsis, `${built}.sig`)))
	die(`no signed installer for ${semver} in ${nsis}`);

const out = join(ROOT, 'Publish', `release-${label}`);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const setup = `Task-Tracker-${label}-setup.exe`;
copyFileSync(join(nsis, built), join(out, setup));

// The notes, their media served from this release.
const media = new Set();
const remote = (src) => {
	if (typeof src === 'object' && src)
		return Object.fromEntries(Object.entries(src).map(([k, v]) => [k, remote(v)]));
	if (typeof src !== 'string' || !src.startsWith('/')) return src;
	media.add(src);
	return download(basename(src));
};
const blocks = notes.blocks.map((b) =>
	'src' in b || 'poster' in b ? { ...b, src: remote(b.src), poster: remote(b.poster) } : b
);
for (const src of media) copyFileSync(join(ROOT, 'static', src), join(out, basename(src)));

const latest = {
	version: semver,
	notes: JSON.stringify({ ...notes, blocks, sizeBytes: statSync(join(out, setup)).size }),
	pub_date: new Date().toISOString(),
	platforms: {
		'windows-x86_64': {
			signature: readFileSync(join(nsis, `${built}.sig`), 'utf8').trim(),
			url: download(setup)
		}
	}
};
writeFileSync(join(out, 'latest.json'), JSON.stringify(latest, null, 2) + '\n');
const files = readdirSync(out).map((f) => join(out, f));
console.log(`release: ${out}\n${files.map((f) => `  ${basename(f)}`).join('\n')}`);

if (!upload) {
	console.log(
		`release: to publish, create the release v${label} on https://github.com/${releases}/releases/new, attach every file above, leave "pre-release" unticked (the apps read the latest release) and publish. Or run again with --upload (needs gh auth login).`
	);
	process.exit(0);
}
run('gh', [
	'release',
	'create',
	`v${label}`,
	...files,
	'--repo',
	releases,
	'--title',
	`Task Tracker ${label}`,
	'--notes',
	notes.summary,
	'--latest',
	'--verify-tag'
]);
console.log(`release: published https://github.com/${releases}/releases/tag/v${label}`);
