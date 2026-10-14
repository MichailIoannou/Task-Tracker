export type SlashItem = { id: string; title: string; hint: string; keywords: string[] };

export const slashItems: SlashItem[] = [
	{ id: 'paragraph', title: 'Text', hint: 'Plain paragraph', keywords: ['paragraph', 'p'] },
	{ id: 'h1', title: 'Heading 1', hint: 'Big heading', keywords: ['h1', 'title', 'heading'] },
	{ id: 'h2', title: 'Heading 2', hint: 'Medium heading', keywords: ['h2', 'heading'] },
	{ id: 'h3', title: 'Heading 3', hint: 'Small heading', keywords: ['h3', 'heading'] },
	{ id: 'bullet', title: 'Bulleted list', hint: '- item', keywords: ['ul', 'unordered', 'list'] },
	{ id: 'numbered', title: 'Numbered list', hint: '1. item', keywords: ['ol', 'ordered', 'list'] },
	{ id: 'todo', title: 'Check list', hint: '[ ] item', keywords: ['todo', 'task', 'checkbox'] },
	{ id: 'quote', title: 'Quote', hint: '> text', keywords: ['blockquote', 'citation'] },
	{ id: 'code', title: 'Code block', hint: '```', keywords: ['pre', 'snippet'] },
	{ id: 'divider', title: 'Divider', hint: '---', keywords: ['hr', 'rule', 'line', 'separator'] }
];

/** Items whose title or keywords contain the query (case-insensitive); title matches come first. */
export function filterSlashItems(query: string, items: SlashItem[] = slashItems): SlashItem[] {
	const q = query.trim().toLowerCase();
	if (q === '') return items;
	const byTitle = items.filter((i) => i.title.toLowerCase().includes(q));
	const byKeyword = items.filter(
		(i) => !byTitle.includes(i) && i.keywords.some((k) => k.toLowerCase().startsWith(q))
	);
	return [...byTitle, ...byKeyword];
}

/**
 * The serializer writes a line break inside a paragraph as "  \n". The editor reads a plain "\n" as
 * a line break too, so drop the two trailing spaces (outside fenced code, where they are content).
 */
export function tidyMarkdown(markdown: string): string {
	let inFence = false;
	return markdown
		.split('\n')
		.map((line) => {
			if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
			return inFence ? line : line.replace(/ {2,}$/, '');
		})
		.join('\n');
}

/** The address typed in the link bar, trimmed; an empty result means "remove the link". */
export function normalizeLinkHref(raw: string): string {
	return raw.trim();
}

/** The heading level of a slash-menu / toolbar id ('h1'..'h3'). */
export function headingLevel(id: string): 1 | 2 | 3 {
	return Number(id[1]) as 1 | 2 | 3;
}
