// Where the GitHub releases live, read from the updater settings in tauri.conf.json so the address is
// written once. Until the release script has filled in the signing key's public half (`pubkey`), the
// app has no way to trust a download, so it does not look for updates and shows no release links.
import tauriConf from '../../../src-tauri/tauri.conf.json';

const updater = tauriConf.plugins.updater;

/** The public key is in place: updates can be checked, downloaded and verified. */
export const UPDATER_CONFIGURED = updater.pubkey.trim() !== '';

/** "https://github.com/<owner>/<repo>/releases", from the latest.json endpoint. */
export const RELEASES_URL: string | null = UPDATER_CONFIGURED
	? (updater.endpoints[0].match(/^(https:\/\/github\.com\/[^/]+\/[^/]+\/releases)\//)?.[1] ?? null)
	: null;
