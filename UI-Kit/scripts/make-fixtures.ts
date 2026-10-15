/**
 * Regenerates the test kits in fixtures/ from kits/default/ (run: `bun scripts/make-fixtures.ts`):
 * - incomplete.kit.json: names, component files and values missing;
 * - broken.kit.json: panel.Card fails to load (its module throws), control.Toggle throws while rendering.
 * Both are kit export files (`format: ui-kit`), importable from the showcase's Import button.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const read = (p: string) => readFileSync(join(root, 'kits/default', p), 'utf8');
const readJson = (p: string) => JSON.parse(read(p));
const components = () =>
	Object.fromEntries(
		readdirSync(join(root, 'kits/default/components')).map((f) => [
			`components/${f}`,
			read(`components/${f}`)
		])
	);
const values = () => ({
	fonts: readJson('values/fonts.json'),
	colors: readJson('values/colors.json'),
	components: readJson('values/components.json')
});
const bundle = (name: string, manifest: unknown, v: object, c: Record<string, string>) => ({
	format: 'ui-kit',
	version: 1,
	name,
	manifest,
	values: v,
	components: c
});
const write = (file: string, b: unknown) =>
	writeFileSync(join(root, 'fixtures', file), JSON.stringify(b, null, '\t') + '\n');
mkdirSync(join(root, 'fixtures'), { recursive: true });

// Incomplete: 3 names left out of the manifest, a component file missing, a font step, a colour role in every
// scheme, and the whole values/components.json.
{
	const manifest = readJson('manifest.json');
	const dropped = ['control.Tabs', 'panel.TagBadge', 'font.xl'];
	manifest.kit = 'Incomplete fixture';
	manifest.elements = manifest.elements.filter((e: { name: string }) => !dropped.includes(e.name));
	const v = values();
	delete v.fonts.scale.xl;
	for (const modes of Object.values(v.colors) as Record<
		string,
		{ roles: Record<string, string> }
	>[])
		for (const t of Object.values(modes)) delete t.roles.ring;
	const c = components();
	delete c['components/Tabs.svelte'];
	delete c['components/TagBadge.svelte'];
	delete c['components/TimerButton.svelte'];
	write(
		'incomplete.kit.json',
		bundle('Incomplete fixture', manifest, { fonts: v.fonts, colors: v.colors }, c)
	);
}

// Broken: complete, but one component fails to load and one fails while rendering.
{
	const manifest = readJson('manifest.json');
	manifest.kit = 'Broken fixture';
	const c = components();
	c['components/Card.svelte'] = `<script module lang="ts">
	// Fixture: this component fails to load (its module throws on import).
	throw new Error('broken fixture: Card fails to load');
</script>
`;
	c['components/Toggle.svelte'] = `<script lang="ts">
	// Fixture: this component fails while rendering (a showcase control: test the safety switch with it).
	let { label = '' }: { label?: string } = $props();
	throw new Error('broken fixture: Toggle fails to render');
</script>

<span>{label}</span>
`;
	write('broken.kit.json', bundle('Broken fixture', manifest, values(), c));
}
