<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { open, save } from '@tauri-apps/plugin-dialog';
	import { exportData, importData } from '$lib/api';
	import { todayKey } from '$lib/dates';
	import { isPhone } from '$lib/platform';
	import { displayName, exportOnPhone, importOnPhone, pickImportOnPhone } from '$lib/dataFiles';

	const filters = [{ name: 'JSON', extensions: ['json'] }];

	// The three steps of export and import, as the platform does them.
	type DataFiles = {
		/** The name shown for a picked path or address. */
		name: (address: string) => string;
		/** Asks where to export and exports there; the text after "Exported to", or null if cancelled. */
		exportFile: () => Promise<string | null>;
		/** Asks for a file to import; its path or address, or null if cancelled. */
		pickImport: () => Promise<string | null>;
		importFile: (address: string) => Promise<void>;
	};

	// Desktop: the dialogs give paths.
	const desktop: DataFiles = {
		name: (path) => path.split(/[\\/]/).pop() ?? '',
		exportFile: async () => {
			const path = await save({ defaultPath: `task-tracker-${todayKey()}.json`, filters });
			if (!path) return null;
			await exportData(path);
			return path;
		},
		pickImport: () => open({ filters }),
		importFile: importData
	};

	// Phone: the pickers give content:// addresses, which dataFiles.ts hands to the backend.
	const phone: DataFiles = {
		name: (address) => displayName(address),
		exportFile: exportOnPhone,
		pickImport: pickImportOnPhone,
		importFile: importOnPhone
	};
	const files = isPhone ? phone : desktop;

	let status = $state<{ text: string; error: boolean } | null>(null);
	let importPath = $state<string | null>(null);
	let confirmOpen = $state(false);

	const importName = $derived(files.name(importPath ?? ''));

	async function exportFile() {
		try {
			const shown = await files.exportFile();
			if (shown) status = { text: `Exported to ${shown}`, error: false };
		} catch (e) {
			status = { text: String(e), error: true };
		}
	}

	async function pickImport() {
		const path = await files.pickImport();
		if (!path) return;
		importPath = path;
		confirmOpen = true;
	}

	async function confirmImport() {
		confirmOpen = false;
		if (!importPath) return;
		try {
			await files.importFile(importPath);
			status = { text: `Imported ${importName}`, error: false };
		} catch (e) {
			status = { text: String(e), error: true };
		}
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Data</Card.Title>
		<Card.Description>Back up your tasks and tags, or restore them from a file.</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		<div class="flex flex-wrap gap-2">
			<Button variant="outline" onclick={exportFile}>Export data…</Button>
			<Button variant="outline" onclick={pickImport}>Import data…</Button>
		</div>
		{#if status}
			<p class="text-sm break-all {status.error ? 'text-destructive' : 'text-muted-foreground'}">
				{status.text}
			</p>
		{/if}
	</Card.Content>
</Card.Root>

<Dialog.Root bind:open={confirmOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Import data?</Dialog.Title>
			<Dialog.Description>
				Replace all tasks and tags with the contents of {importName}? You can undo this afterwards
				until the app closes.
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (confirmOpen = false)}>Cancel</Button>
			<Button
				variant="destructive"
				class="bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive/90"
				onclick={confirmImport}>Import</Button
			>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
