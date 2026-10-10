import { writable } from 'svelte/store';

// Hold a card, drag it onto a target (a status). One action (`holdDrag`) plus the pure parts:
// the long-press state machine (`step`) and the hit test (`hitTest`). Targets are any elements
// with a `data-drop-target="<id>"` attribute; `dragging` tells them (and the drop bar) what is going on.

export const HOLD_MS = 400;
export const SLOP_PX = 8;

export type Phase = 'idle' | 'pending' | 'dragging';
export type Point = { x: number; y: number };
export type HoldState = { phase: Phase; origin: Point | null };
export type HoldEvent =
	| { type: 'down'; x: number; y: number }
	| { type: 'move'; x: number; y: number }
	| { type: 'hold' }
	| { type: 'up' }
	| { type: 'cancel' };
export type TargetRect = { id: string; left: number; top: number; right: number; bottom: number };

export const IDLE: HoldState = { phase: 'idle', origin: null };

export function movedBeyond(a: Point, b: Point, slop = SLOP_PX): boolean {
	return Math.hypot(a.x - b.x, a.y - b.y) > slop;
}

/**
 * Press -> pending; the hold timer firing while still pending -> dragging; moving more than the
 * slop while pending (a scroll or a swipe) -> idle; up / cancel -> idle.
 */
export function step(state: HoldState, e: HoldEvent): HoldState {
	switch (e.type) {
		case 'down':
			return { phase: 'pending', origin: { x: e.x, y: e.y } };
		case 'move':
			return state.phase === 'pending' && state.origin && movedBeyond(state.origin, e)
				? IDLE
				: state;
		case 'hold':
			return state.phase === 'pending' ? { ...state, phase: 'dragging' } : state;
		default:
			return IDLE;
	}
}

/** The id of the first target whose rectangle contains the point, or null. */
export function hitTest(targets: TargetRect[], x: number, y: number): string | null {
	const hit = targets.find((t) => x >= t.left && x <= t.right && y >= t.top && y <= t.bottom);
	return hit ? hit.id : null;
}

/** Whether a drag is under way, and the target id under the finger. */
export const dragging = writable<{ over: string | null } | null>(null);

function targetRects(): TargetRect[] {
	return [...document.querySelectorAll<HTMLElement>('[data-drop-target]')].map((el) => {
		const r = el.getBoundingClientRect();
		return {
			id: el.dataset.dropTarget!,
			left: r.left,
			top: r.top,
			right: r.right,
			bottom: r.bottom
		};
	});
}

export type HoldDragOptions = { ondrop: (target: string) => void };

export function holdDrag(node: HTMLElement, options: HoldDragOptions) {
	let opts = options;
	let state = IDLE;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pointerId = -1;
	let ghost: HTMLElement | null = null;
	let grab: Point = { x: 0, y: 0 };
	let over: string | null = null;
	let lastDimmed = '';

	const run = (e: HoldEvent) => (state = step(state, e));

	function position(x: number, y: number) {
		if (ghost) ghost.style.transform = `translate(${x - grab.x}px, ${y - grab.y}px)`;
	}

	function start(x: number, y: number) {
		run({ type: 'hold' });
		if (state.phase !== 'dragging') return;
		navigator.vibrate?.(10);
		const rect = node.getBoundingClientRect();
		grab = { x: x - rect.left, y: y - rect.top };
		ghost = node.cloneNode(true) as HTMLElement;
		ghost.removeAttribute('data-task-id');
		ghost.setAttribute('aria-hidden', 'true');
		ghost.inert = true;
		Object.assign(ghost.style, {
			position: 'fixed',
			left: '0',
			top: '0',
			width: `${rect.width}px`,
			zIndex: '100',
			pointerEvents: 'none',
			opacity: '0.92',
			boxShadow: '0 8px 24px rgb(0 0 0 / 0.3)',
			scale: '1.02'
		});
		document.body.appendChild(ghost);
		position(x, y);
		lastDimmed = node.style.opacity;
		node.style.opacity = '0.35';
		try {
			node.setPointerCapture(pointerId);
		} catch {
			/* the pointer is already gone */
		}
		over = null;
		dragging.set({ over });
	}

	function finish(drop: boolean) {
		clearTimeout(timer);
		const wasDragging = state.phase === 'dragging';
		const target = over;
		state = step(state, { type: 'cancel' });
		if (!wasDragging) return;
		ghost?.remove();
		ghost = null;
		node.style.opacity = lastDimmed;
		over = null;
		dragging.set(null);
		try {
			node.releasePointerCapture(pointerId);
		} catch {
			/* already released */
		}
		// The click that follows the release must not open the task.
		const swallow = (ev: Event) => {
			node.removeEventListener('click', swallow, true);
			ev.preventDefault();
			ev.stopPropagation();
		};
		node.addEventListener('click', swallow, true);
		setTimeout(() => node.removeEventListener('click', swallow, true), 150);
		if (drop && target) opts.ondrop(target);
	}

	function onDown(e: PointerEvent) {
		if (state.phase !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return;
		pointerId = e.pointerId;
		run({ type: 'down', x: e.clientX, y: e.clientY });
		const { clientX: x, clientY: y } = e;
		timer = setTimeout(() => start(x, y), HOLD_MS);
	}

	function onMove(e: PointerEvent) {
		if (e.pointerId !== pointerId || state.phase === 'idle') return;
		run({ type: 'move', x: e.clientX, y: e.clientY });
		if ((state.phase as Phase) === 'idle') return clearTimeout(timer);
		if (state.phase !== 'dragging') return;
		e.preventDefault();
		position(e.clientX, e.clientY);
		const id = hitTest(targetRects(), e.clientX, e.clientY);
		if (id !== over) {
			over = id;
			dragging.set({ over });
		}
	}

	function onUp(e: PointerEvent) {
		if (e.pointerId === pointerId) finish(true);
	}
	function onCancel(e: PointerEvent) {
		if (e.pointerId === pointerId) finish(false);
	}
	// Once the drag has started the page must not scroll; before that, scrolling is left alone.
	function onTouchMove(e: TouchEvent) {
		if (state.phase === 'dragging' && e.cancelable) e.preventDefault();
	}
	const onContextMenu = (e: Event) => e.preventDefault();

	node.addEventListener('pointerdown', onDown);
	node.addEventListener('pointermove', onMove);
	node.addEventListener('pointerup', onUp);
	node.addEventListener('pointercancel', onCancel);
	node.addEventListener('touchmove', onTouchMove, { passive: false });
	node.addEventListener('contextmenu', onContextMenu);

	return {
		update(next: HoldDragOptions) {
			opts = next;
		},
		destroy() {
			finish(false);
			node.removeEventListener('pointerdown', onDown);
			node.removeEventListener('pointermove', onMove);
			node.removeEventListener('pointerup', onUp);
			node.removeEventListener('pointercancel', onCancel);
			node.removeEventListener('touchmove', onTouchMove);
			node.removeEventListener('contextmenu', onContextMenu);
		}
	};
}
