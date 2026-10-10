import { createAttachmentKey, type Attachment } from 'svelte/attachments';

/**
 * A small Nord-styled hover description after a short delay: `<Button {...tooltipProps('Text')}>`.
 * (Components cannot take `use:` actions, so this goes through the spread; the shadcn Button
 * forwards it to its element.) One floating element is shared by every use and appended to
 * document.body, so it is never clipped by overflow and only one tooltip is visible at a time.
 * Touch taps never show it. Keyboard focus shows it; a mouse click does not.
 */

const SHOW_DELAY_MS = 150;
const GAP = 6;
const MARGIN = 4;
const KEY = createAttachmentKey();

let tip: HTMLDivElement | null = null;
let current: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function ensureTip(): HTMLDivElement {
	if (!tip) {
		tip = document.createElement('div');
		tip.setAttribute('role', 'tooltip');
		tip.className =
			'pointer-events-none fixed top-0 left-0 z-[100] hidden rounded-md bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-md ring-1 ring-foreground/10';
		document.body.appendChild(tip);
		// Escape and any scrolling dismiss it wherever it is.
		document.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
		window.addEventListener('scroll', hide, { capture: true, passive: true });
	}
	return tip;
}

function hide() {
	clearTimeout(timer);
	timer = undefined;
	current = null;
	tip?.classList.add('hidden');
}

function show(node: HTMLElement, text: string) {
	const el = ensureTip();
	el.textContent = text;
	el.classList.remove('hidden');

	const anchor = node.getBoundingClientRect();
	const w = el.offsetWidth;
	const h = el.offsetHeight;
	const vw = document.documentElement.clientWidth;
	const vh = document.documentElement.clientHeight;

	// Above the control; below it when there is no room above.
	let top = anchor.top - h - GAP;
	if (top < MARGIN) top = anchor.bottom + GAP;
	top = Math.min(Math.max(top, MARGIN), vh - h - MARGIN);
	const left = Math.min(Math.max(anchor.left + anchor.width / 2 - w / 2, MARGIN), vw - w - MARGIN);

	el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function tooltip(text: string): Attachment<HTMLElement> {
	return (node) => {
		let ownsLabel = false;
		if (!node.hasAttribute('aria-label')) {
			node.setAttribute('aria-label', text);
			ownsLabel = true;
		}

		const schedule = () => {
			clearTimeout(timer);
			current = node;
			timer = setTimeout(() => {
				if (current === node && node.isConnected) show(node, text);
			}, SHOW_DELAY_MS);
		};
		const onPointerEnter = (e: PointerEvent) => {
			if (e.pointerType !== 'touch') schedule();
		};
		const onLeave = () => {
			if (current === node) hide();
		};
		const onFocus = () => {
			if (node.matches(':focus-visible')) schedule();
		};

		node.addEventListener('pointerenter', onPointerEnter);
		node.addEventListener('pointerleave', onLeave);
		node.addEventListener('pointerdown', onLeave);
		node.addEventListener('focus', onFocus);
		node.addEventListener('blur', onLeave);

		return () => {
			if (current === node) hide();
			if (ownsLabel) node.removeAttribute('aria-label');
			node.removeEventListener('pointerenter', onPointerEnter);
			node.removeEventListener('pointerleave', onLeave);
			node.removeEventListener('pointerdown', onLeave);
			node.removeEventListener('focus', onFocus);
			node.removeEventListener('blur', onLeave);
		};
	};
}

// One stable props object per text, so a parent re-render does not re-attach the handlers.
const cache = new Map<string, Record<symbol, Attachment<HTMLElement>>>();

/** Spread onto a button: `<Button {...tooltipProps('Stop day')}>`. */
export function tooltipProps(text: string): Record<symbol, Attachment<HTMLElement>> {
	let props = cache.get(text);
	if (!props) {
		props = { [KEY]: tooltip(text) };
		cache.set(text, props);
	}
	return props;
}
