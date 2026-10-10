import { formatHM, parseDuration } from '$lib/utils';
import type { Tag, Task } from '$lib/types';

/** What a line of text describes; tags are names, not ids. */
export interface TaskLine {
	title: string;
	duration: number;
	tags: string[];
}

/** A leading list marker ("- ", "* ", "• ", "1. ", "2) ") and an optional checkbox after it. */
const MARKER = /^(?:[-*•]|\d+[.)])(?:\s+|$)(?:\[[ xX]\]\s+)?/;
/** A trailing "[Tag, Tag]" part. */
const TAGS = /\s*\[([^[\]]*)\]$/;
/** A trailing "(duration)" part, kept only when parseDuration accepts it. */
const DURATION = /\s*\(([^()]*)\)$/;

/**
 * One line per task, in the given order: "Title (1:30) [Work, Deep focus]".
 * Tag ids not found in `tags` are skipped. Titles that end in "(...)" or "[...]", or that
 * start with a list marker, cannot round-trip through parseTasks; they are not escaped.
 * Tag names containing "," or "]" cannot round-trip either.
 */
export function formatTasks(
	tasks: Pick<Task, 'title' | 'duration' | 'tagIds'>[],
	tags: Tag[]
): string {
	const nameById = new Map(tags.map((t) => [t.id, t.name]));
	return tasks
		.map((task) => {
			const duration = Math.round(task.duration * 60) > 0 ? ` (${formatHM(task.duration)})` : '';
			const names = task.tagIds
				.map((id) => nameById.get(id))
				.filter((name): name is string => name !== undefined);
			const tagPart = names.length > 0 ? ` [${names.join(', ')}]` : '';
			return `${task.title}${duration}${tagPart}`;
		})
		.join('\n');
}

/**
 * Reads text in the format of formatTasks back; lines that hold no title are skipped.
 * Accepts \n or \r\n line endings and one leading list marker or checkbox per line.
 */
export function parseTasks(text: string): TaskLine[] {
	const lines: TaskLine[] = [];
	for (const raw of text.split(/\r?\n/)) {
		let rest = raw.trim().replace(MARKER, '');

		const tags: string[] = [];
		const tagMatch = rest.match(TAGS);
		if (tagMatch) {
			rest = rest.slice(0, tagMatch.index);
			const seen = new Set<string>();
			for (const part of tagMatch[1].split(',')) {
				const name = part.trim();
				if (name && !seen.has(name.toLowerCase())) {
					seen.add(name.toLowerCase());
					tags.push(name);
				}
			}
		}

		let duration = 0;
		const durationMatch = rest.match(DURATION);
		if (durationMatch) {
			const hours = parseDuration(durationMatch[1]);
			if (hours !== null) {
				duration = hours;
				rest = rest.slice(0, durationMatch.index);
			}
		}

		const title = rest.trim();
		if (title) lines.push({ title, duration, tags });
	}
	return lines;
}
