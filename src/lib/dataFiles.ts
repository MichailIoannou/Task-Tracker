// Export / import on the phone. The system file pickers return `content://` addresses, which only
// the backend can open (uri_files.rs), so the page hands the address on instead of a path.
import { open, save } from '@tauri-apps/plugin-dialog';
import { exportToUri, importFromUri } from '$lib/api';
import { todayKey } from '$lib/dates';

const filters = [{ name: 'JSON', extensions: ['json'] }];

/**
 * The file name in a picked path or `content://` address: its last part, percent-decoded
 * (`…/document/primary%3ADownload%2Fbackup.json` gives `backup.json`). Some providers give an id
 * with no name (`…/msf%3A1234`); then `fallback` is returned, as for an empty address.
 */
export function displayName(address: string, fallback = 'the file'): string {
	let decoded = address;
	try {
		decoded = decodeURIComponent(address);
	} catch {
		// keep the raw text
	}
	const name = decoded.split(/[\\/:]/).pop() ?? '';
	return name.includes('.') ? name : fallback;
}

/** Asks where to save, writes the export there; the file's name, or null if the user cancelled. */
export async function exportOnPhone(): Promise<string | null> {
	const fileName = `task-tracker-${todayKey()}.json`;
	const uri = await save({ defaultPath: fileName, filters });
	if (!uri) return null;
	await exportToUri(uri);
	return displayName(uri, fileName);
}

/** Asks for a file to import; its address, or null if the user cancelled. */
export const pickImportOnPhone = () => open({ filters });

export const importOnPhone = (uri: string) => importFromUri(uri);
