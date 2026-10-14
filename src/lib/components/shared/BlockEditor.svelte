<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { Editor, Extension, type Range } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import TaskList from '@tiptap/extension-task-list';
	import TaskItem from '@tiptap/extension-task-item';
	import { Markdown } from '@tiptap/markdown';
	import Suggestion from '@tiptap/suggestion';
	import {
		filterSlashItems,
		headingLevel,
		normalizeLinkHref,
		tidyMarkdown,
		type SlashItem
	} from '$lib/blockEditor';
	import { tooltipProps } from '$lib/tooltip';
	import { isPhone } from '$lib/platform';
	import type { Component } from 'svelte';
	import BoldIcon from '@lucide/svelte/icons/bold';
	import ItalicIcon from '@lucide/svelte/icons/italic';
	import StrikethroughIcon from '@lucide/svelte/icons/strikethrough';
	import CodeIcon from '@lucide/svelte/icons/code';
	import LinkIcon from '@lucide/svelte/icons/link';
	import Heading1Icon from '@lucide/svelte/icons/heading-1';
	import Heading2Icon from '@lucide/svelte/icons/heading-2';
	import Heading3Icon from '@lucide/svelte/icons/heading-3';
	import ListIcon from '@lucide/svelte/icons/list';
	import ListOrderedIcon from '@lucide/svelte/icons/list-ordered';
	import ListTodoIcon from '@lucide/svelte/icons/list-todo';
	import QuoteIcon from '@lucide/svelte/icons/quote';
	import SquareCodeIcon from '@lucide/svelte/icons/square-code';

	let {
		value,
		onchange,
		'aria-label': ariaLabel,
		placeholder = 'Notes…'
	}: {
		value: string;
		onchange: (markdown: string) => void;
		'aria-label': string;
		placeholder?: string;
	} = $props();

	const SAVE_DELAY = 1000;

	let element: HTMLDivElement;
	let editor: Editor | undefined;
	let empty = $state(true);
	let focused = false;
	// The Markdown the editor was last loaded from or saved as: `value` only replaces the content
	// when it differs from this, i.e. when it changed somewhere else.
	let source = '';
	// True from the first edit until it is saved. Merely opening a task never rewrites it.
	let dirty = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	// The callback this editor was created with; it is still the one to call while closing.
	let emit: typeof onchange | undefined;

	// Slash menu
	type Menu = {
		items: SlashItem[];
		index: number;
		x: number;
		y: number;
		run: (i: SlashItem) => void;
	};
	let menu = $state<Menu | null>(null);

	// Formatting toolbar: shown while the pointer is over the area or focus is inside it. Block buttons
	// use the slash menu's ids (same commands); `mark` buttons toggle an inline mark; the link button
	// opens the link bar.
	type Tool = {
		id: string;
		label: string;
		icon: Component;
		mark?: string;
		node?: [string, Record<string, unknown>?];
	};
	const tools: Tool[] = [
		{ id: 'bold', label: 'Bold', icon: BoldIcon, mark: 'bold' },
		{ id: 'italic', label: 'Italic', icon: ItalicIcon, mark: 'italic' },
		{ id: 'strike', label: 'Strikethrough', icon: StrikethroughIcon, mark: 'strike' },
		{ id: 'inlineCode', label: 'Inline code', icon: CodeIcon, mark: 'code' },
		{ id: 'link', label: 'Link', icon: LinkIcon, mark: 'link' },
		{ id: 'h1', label: 'Heading 1', icon: Heading1Icon, node: ['heading', { level: 1 }] },
		{ id: 'h2', label: 'Heading 2', icon: Heading2Icon, node: ['heading', { level: 2 }] },
		{ id: 'h3', label: 'Heading 3', icon: Heading3Icon, node: ['heading', { level: 3 }] },
		{ id: 'bullet', label: 'Bulleted list', icon: ListIcon, node: ['bulletList'] },
		{ id: 'numbered', label: 'Numbered list', icon: ListOrderedIcon, node: ['orderedList'] },
		{ id: 'todo', label: 'Check list', icon: ListTodoIcon, node: ['taskList'] },
		{ id: 'quote', label: 'Quote', icon: QuoteIcon, node: ['blockquote'] },
		{ id: 'code', label: 'Code block', icon: SquareCodeIcon, node: ['codeBlock'] }
	];
	let hovering = $state(false);
	let focusWithin = $state(false);
	// Bumped on every transaction so the active states are re-read.
	let revision = $state(0);
	const toolbarVisible = $derived(focusWithin || (hovering && !isPhone));

	function isActive(tool: Tool): boolean {
		void revision;
		if (!editor) return false;
		if (tool.mark) return editor.isActive(tool.mark);
		const [name, attrs] = tool.node ?? [];
		return name ? editor.isActive(name, attrs) : false;
	}

	function runTool(tool: Tool) {
		if (tool.id === 'link') return openLink();
		if (!tool.mark) return apply(tool.id);
		return editor!.chain().focus().toggleMark(tool.mark).run();
	}

	// Link bar
	let linkOpen = $state(false);
	let linkUrl = $state('');
	let linkInput = $state<HTMLInputElement>();

	function serialize() {
		return tidyMarkdown(editor!.getMarkdown());
	}

	function save() {
		clearTimeout(timer);
		if (!editor || !dirty) return;
		dirty = false;
		const markdown = serialize();
		if (markdown === source) return;
		source = markdown;
		emit?.(markdown);
	}

	function load(markdown: string) {
		source = markdown;
		dirty = false;
		editor?.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false });
		empty = editor?.isEmpty ?? true;
	}

	// A description changed elsewhere is picked up unless the user is in the middle of editing.
	$effect(() => {
		const v = value;
		if (editor && v !== source && !focused && !dirty) load(v);
	});

	function apply(id: string, range?: Range) {
		const chain = editor!.chain().focus();
		if (range) chain.deleteRange(range);
		switch (id) {
			case 'paragraph':
				return chain.setParagraph().run();
			case 'h1':
			case 'h2':
			case 'h3': {
				const level = headingLevel(id);
				// From the toolbar, a second click on the active heading turns it back into text.
				return (range ? chain.setHeading({ level }) : chain.toggleHeading({ level })).run();
			}
			case 'bullet':
				return chain.toggleBulletList().run();
			case 'numbered':
				return chain.toggleOrderedList().run();
			case 'todo':
				return chain.toggleTaskList().run();
			case 'quote':
				return chain.toggleBlockquote().run();
			case 'code':
				return chain.toggleCodeBlock().run();
			case 'divider':
				return chain.setHorizontalRule().run();
		}
	}

	const SlashCommand = Extension.create({
		name: 'slashCommand',
		addProseMirrorPlugins() {
			return [
				Suggestion<SlashItem, SlashItem>({
					editor: this.editor,
					char: '/',
					allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
					items: ({ query }) => filterSlashItems(query),
					command: ({ range, props }) => apply(props.id, range),
					render: () => {
						const place = (
							props: {
								items: SlashItem[];
								clientRect?: (() => DOMRect | null) | null;
								command: (i: SlashItem) => void;
							},
							index: number
						) => {
							const rect = props.clientRect?.();
							menu = {
								items: props.items,
								index,
								x: rect?.left ?? 0,
								y: rect?.bottom ?? 0,
								run: props.command
							};
						};
						return {
							onStart: (props) => place(props, 0),
							onUpdate: (props) => place(props, 0),
							onKeyDown: ({ event }) => {
								if (!menu) return false;
								const n = menu.items.length;
								if (event.key === 'Escape') {
									menu = null;
									return true;
								}
								if (n === 0) return false;
								if (event.key === 'ArrowDown') menu.index = (menu.index + 1) % n;
								else if (event.key === 'ArrowUp') menu.index = (menu.index + n - 1) % n;
								else if (event.key === 'Enter' || event.key === 'Tab')
									menu.run(menu.items[menu.index]);
								else return false;
								return true;
							},
							onExit: () => {
								menu = null;
							}
						};
					}
				})
			];
		}
	});

	async function openLink() {
		if (!editor) return;
		linkUrl = (editor.getAttributes('link').href as string | undefined) ?? '';
		linkOpen = true;
		await tick();
		linkInput?.focus();
		linkInput?.select();
	}

	function closeLink() {
		linkOpen = false;
		editor?.commands.focus();
	}

	function applyLink() {
		const href = normalizeLinkHref(linkUrl);
		const chain = editor!.chain().focus().extendMarkRange('link');
		if (href === '') chain.unsetLink().run();
		else chain.setLink({ href }).run();
		linkOpen = false;
	}

	onMount(() => {
		source = value;
		emit = onchange;
		editor = new Editor({
			element,
			content: value,
			contentType: 'markdown',
			extensions: [
				StarterKit.configure({
					underline: false, // Markdown has no underline
					link: { openOnClick: false, autolink: true }
				}),
				TaskList,
				TaskItem.configure({ nested: true }),
				Markdown.configure({ markedOptions: { breaks: true } }),
				SlashCommand
			],
			editorProps: {
				attributes: {
					role: 'textbox',
					'aria-multiline': 'true',
					'aria-label': ariaLabel,
					class: 'block-editor'
				},
				handleKeyDown: (_view, event) => {
					if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
						event.preventDefault();
						openLink();
						return true;
					}
					return false;
				}
			},
			onUpdate: ({ editor: e }) => {
				dirty = true;
				empty = e.isEmpty;
				clearTimeout(timer);
				timer = setTimeout(save, SAVE_DELAY);
			},
			onFocus: () => (focused = true),
			onBlur: () => {
				focused = false;
				save();
				if (value !== source && !dirty) load(value);
			}
		});
		empty = editor.isEmpty;
		editor.on('transaction', () => revision++);
		return () => {
			save();
			editor?.destroy();
			editor = undefined;
		};
	});
</script>

<div
	role="group"
	class="relative"
	onpointerenter={() => (hovering = true)}
	onpointerleave={() => (hovering = false)}
	onfocusin={() => (focusWithin = true)}
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node | null)) focusWithin = false;
	}}
>
	<!-- Overlay above the editor: takes no room and never moves the content. mousedown keeps the
	     editor focused; hidden it is invisible (so not tabbable) and ignores the pointer. -->
	<div
		role="toolbar"
		aria-label="Formatting"
		aria-orientation="horizontal"
		class="absolute right-0 bottom-full z-10 mb-1 flex max-w-full gap-0.5 overflow-x-auto rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md transition-[opacity,visibility] duration-150 motion-reduce:transition-none {toolbarVisible
			? 'visible opacity-100'
			: 'pointer-events-none invisible opacity-0'}"
	>
		{#each tools as tool (tool.id)}
			{@const Icon = tool.icon}
			<button
				type="button"
				aria-label={tool.label}
				aria-pressed={isActive(tool)}
				{...tooltipProps(tool.label)}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => runTool(tool)}
				class="inline-flex shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:bg-accent aria-pressed:text-foreground {isPhone
					? 'size-11'
					: 'size-8'}"
			>
				<Icon class="size-4" />
			</button>
		{/each}
	</div>
	<div
		bind:this={element}
		style="--placeholder: {JSON.stringify(placeholder)}"
		data-empty={empty}
		class="block-editor-wrap rounded-md focus-within:ring-[3px] focus-within:ring-ring/50"
	></div>

	{#if linkOpen}
		<form
			class="mt-2 flex items-center gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				applyLink();
			}}
		>
			<input
				bind:this={linkInput}
				bind:value={linkUrl}
				aria-label="Link address"
				placeholder="https://… (empty removes the link)"
				onkeydown={(e) => {
					if (e.key === 'Escape') {
						e.preventDefault();
						closeLink();
					}
				}}
				class="min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 py-1 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
			/>
			<button type="submit" class="rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground">
				Apply
			</button>
		</form>
	{/if}
</div>

{#if menu}
	<div
		role="listbox"
		aria-label="Block types"
		style="left: {menu.x}px; top: {menu.y + 4}px"
		class="fixed z-50 max-h-72 w-60 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
	>
		{#each menu.items as item, i (item.id)}
			<!-- mousedown keeps the editor focused; keyboard use goes through the editor itself -->
			<div
				role="option"
				tabindex="-1"
				aria-selected={i === menu.index}
				onmousedown={(e) => {
					e.preventDefault();
					menu?.run(item);
				}}
				onmousemove={() => menu && (menu.index = i)}
				class="flex cursor-pointer items-baseline justify-between gap-2 rounded-sm px-2 py-1.5 text-sm aria-selected:bg-accent aria-selected:text-accent-foreground"
			>
				<span>{item.title}</span>
				<span class="text-xs text-muted-foreground">{item.hint}</span>
			</div>
		{:else}
			<div class="px-2 py-1.5 text-sm text-muted-foreground">No matching block</div>
		{/each}
	</div>
{/if}
