import { writable } from 'svelte/store';
import { startBall } from '$lib/dragBall';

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

/** `ondrop` gets a status target; `onmenu` is a right-click, or a long press released without moving or dropping. */
export type HoldDragOptions = { ondrop: (target: string) => void; onmenu?: () => void };

export function holdDrag(node: HTMLElement, options: HoldDragOptions) {
	let opts = options;
	let state = IDLE;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pointerId = -1;
	let ball: ReturnType<typeof startBall> | null = null;
	let over: string | null = null;
	let lastDimmed = '';
	let moved = false;

	const run = (e: HoldEvent) => (state = step(state, e));

	function position(x: number, y: number) {
		ball?.move(x, y);
	}

	function start(x: number, y: number) {
		run({ type: 'hold' });
		if (state.phase !== 'dragging') return;
		navigator.vibrate?.(10);
		ball = startBall(node, x, y, { topLayer: true });
		position(x, y);
		lastDimmed = node.style.opacity;
		node.style.opacity = '0.35';
		try {
			node.setPointerCapture(pointerId);
		} catch {
			/* the pointer is already gone */
		}
		over = null;
		moved = false;
		dragging.set({ over });
	}

	function finish(drop: boolean) {
		clearTimeout(timer);
		const wasDragging = state.phase === 'dragging';
		const target = over;
		state = step(state, { type: 'cancel' });
		if (!wasDragging) return;
		ball?.end(false);
		ball = null;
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
		else if (drop && !moved) opts.onmenu?.();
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
		if (state.origin && movedBeyond(state.origin, { x: e.clientX, y: e.clientY }, SLOP_PX * 2))
			moved = true;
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
	// A mouse right-click opens the menu; a touch long press is handled on release (it is also the drag start).
	function onContextMenu(e: MouseEvent) {
		e.preventDefault();
		if (state.phase === 'idle' && (e as PointerEvent).pointerType !== 'touch') opts.onmenu?.();
	}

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
