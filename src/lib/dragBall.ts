// The pick-up animation of a dragged task card: a solid ball of the card's highlight colour shrinks out of the card centred on the
// pointer and follows it (`startBall`); on a desktop drop that moved or created a task the ball flies to it and expands there, else in place (`end(true, id)`).
// The card itself stays where it is, with a dashed outline (`data-drag-source`, styled in app.css).
// A dragged break box (`draggableBreak` in `dnd.ts`) has no task yet: its ball flies to the block the drop added (`end(true, find)`).
// Only the desktop (`dnd.ts`) flies the ball to the task on a drop; the phone (`holdDrag.ts`) only ever calls `end(false)`, so its ball is just removed.

import { prefersReducedMotion } from '$lib/motion';

export const BALL_RADIUS = 14;
export const BALL_MS = 180;
export const FLY_MS = 230;
/** How long a drop waits for the moved or created task to show up before the ball expands in place. */
const FIND_MS = 600;
/** How long a drop in the card's own list waits for the task to be re-created before the ball goes to the card it has. */
const SETTLE_MS = 120;

type Box = { width: number; height: number };
type Point = { x: number; y: number };
type Rect = { left: number; top: number; width: number; height: number };

/** The clip-path circles of the ball (small) and of a circle that shows the whole card (large), both at `grab`. */
export function ballClips(box: Box, grab: Point, radius = BALL_RADIUS) {
	const far = Math.hypot(
		Math.max(grab.x, box.width - grab.x),
		Math.max(grab.y, box.height - grab.y)
	);
	const at = `at ${grab.x}px ${grab.y}px`;
	return { ball: `circle(${radius}px ${at})`, full: `circle(${Math.ceil(far)}px ${at})` };
}

/** A rect of `width` x `height` centred on `rect`'s centre: the box of an element with its own transforms (such as the wheel's scale) left out. */
export function unscaledRect(rect: Rect, width: number, height: number): Rect {
	const cx = rect.left + rect.width / 2;
	const cy = rect.top + rect.height / 2;
	return { left: cx - width / 2, top: cy - height / 2, width, height };
}

type Finishable = Pick<Animation, 'finish'> & {
	effect: { getComputedTiming(): { endTime?: number | CSSNumberish } } | null;
};

/**
 * Finishes the running animations of a target the ball is about to reveal. An endless one (the running task's
 * pulsing tracking dot) is left alone: `finish()` throws on it, which stopped the flight and left the ball stuck.
 */
export function finishFinite(animations: Finishable[]) {
	for (const a of animations) if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
}

/** The elements showing task `id` (cards and timeline blocks). */
const shownIds = (id: string) =>
	[...document.querySelectorAll<HTMLElement>('[data-task-id]')].filter(
		(e) => e.dataset.taskId === id
	);

type BallOptions = {
	/** Phone: show the ball in the top layer (popover) so nothing covers it; desktop: a plain z-index. */
	topLayer?: boolean;
};

/** Layers `ghost` above the page: the phone's popover top layer (nothing, such as the bottom bar, covers it) or the desktop's z-index. */
function layerGhost(ghost: HTMLElement, topLayer: boolean) {
	// Desktop: above the page but below the top progress bar and the bottom timeline (z-index 2, see the today page).
	ghost.style.zIndex = topLayer ? '1000' : '1';
	if (!topLayer) return;
	try {
		ghost.popover = 'manual';
		ghost.showPopover();
	} catch {
		/* no popover support: the z-index stands in */
	}
}

/** The fixed, click-through ball element over `rect`, clipped to `ball`, not yet in the document. */
function createGhost(rect: Rect, ball: string) {
	const ghost = document.createElement('div');
	ghost.setAttribute('aria-hidden', 'true');
	Object.assign(ghost.style, {
		position: 'fixed',
		left: `${rect.left}px`,
		top: `${rect.top}px`,
		width: `${rect.width}px`,
		height: `${rect.height}px`,
		background: 'var(--color-muted)',
		pointerEvents: 'none',
		clipPath: ball,
		// Reset the popover's own styling (the browser's default popover margin, padding, border and overflow).
		margin: '0',
		padding: '0',
		border: '0',
		overflow: 'visible'
	});
	return ghost;
}

/** What a drop's ball flies to: the shown elements of a task (its id), or the elements a function finds. */
export type BallTarget = string | (() => HTMLElement[]);

/**
 * Puts a solid ball (the colour of a highlighted task card) over `node` and shrinks it into a ball under
 * the pointer (`x`, `y`). `move` follows the pointer; `end(expand, target)` removes the ball. On a drop
 * (`expand`) the ball first flies to a card or timeline block of `target` (a task id, or what a function
 * finds) that the drop created or moved and expands there, revealing it; with none it expands in place.
 */
export function startBall(
	node: HTMLElement,
	x: number,
	y: number,
	{ topLayer = false }: BallOptions = {}
) {
	const rect = node.getBoundingClientRect();
	const grab = { x: x - rect.left, y: y - rect.top };
	const { ball, full } = ballClips(rect, grab);
	const ghost = createGhost(rect, ball);
	document.body.appendChild(ghost);
	layerGhost(ghost, topLayer);
	node.setAttribute('data-drag-source', '');
	const still = () => prefersReducedMotion() || !ghost.animate;
	const animate = (from: Keyframe, to: Keyframe, ms: number, done: () => void) => {
		if (still()) return done();
		ghost.animate([from, to], { duration: ms, easing: 'ease-out' }).onfinish = done;
	};
	animate({ clipPath: full }, { clipPath: ball }, BALL_MS, () => {});
	// The ball's offset from where it was picked up.
	let tx = 0;
	let ty = 0;
	let ownIds: () => HTMLElement[] = () => [];
	const place = () => (ghost.style.transform = `translate(${tx}px, ${ty}px)`);
	const revealInPlace = () =>
		reveal(new DOMRect(rect.left + tx, rect.top + ty, rect.width, rect.height), grab);

	/**
	 * Expands the ball over `box` (a rect) around its point `at`, fading out, then removes it. `shown` (the hidden
	 * target) is revealed at the same moment, clipped to the same growing circle, so it grows out of the ball's centre.
	 */
	function reveal(box: Rect, at: Point, shown?: HTMLElement) {
		const c = ballClips(box, at);
		Object.assign(ghost.style, {
			left: `${box.left}px`,
			top: `${box.top}px`,
			width: `${box.width}px`,
			height: `${box.height}px`,
			transform: '',
			clipPath: c.full
		});
		if (shown) {
			shown.style.visibility = '';
			if (!still())
				shown.animate([{ clipPath: c.ball }, { clipPath: c.full }], {
					duration: BALL_MS,
					easing: 'ease-out'
				});
		}
		animate({ clipPath: c.ball, opacity: 1 }, { clipPath: c.full, opacity: 0 }, BALL_MS, () =>
			ghost.remove()
		);
	}

	/**
	 * Flies the ball from where the drop left it to the shown task `found` (hidden until the ball is there, and followed
	 * live: a list that shifts or re-renders the task moves the target), then expands it there.
	 */
	function flyTo(found: HTMLElement) {
		let el = found;
		const hide = (e: HTMLElement) => {
			finishFinite(e.getAnimations?.({ subtree: true }) ?? []);
			e.style.visibility = 'hidden';
		};
		hide(el);
		const from = { x: tx, y: ty };
		const t0 = performance.now();
		const frame = () => {
			if (!el.isConnected) {
				const next = ownIds().find((e) => e.isConnected);
				if (!next) return revealInPlace();
				el = next;
				hide(el);
			}
			const t = el.getBoundingClientRect();
			const p = Math.min(1, (performance.now() - t0) / FLY_MS);
			const e = 1 - (1 - p) * (1 - p);
			tx = from.x + (t.left + t.width / 2 - (rect.left + grab.x) - from.x) * e;
			ty = from.y + (t.top + t.height / 2 - (rect.top + grab.y) - from.y) * e;
			place();
			if (p < 1) return void requestAnimationFrame(frame);
			const box = unscaledRect(t, el.offsetWidth, el.offsetHeight);
			reveal(box, { x: box.width / 2, y: box.height / 2 }, el);
		};
		frame();
	}

	/** Waits for the drop's result: flies to the task the drop created or moved, else (after a timeout) expands in place. */
	function flyToResult(sameZone: boolean) {
		// The drop handlers run after this (capture) listener: what is new once they ran is the result.
		const before = new Set(ownIds());
		const fresh = () => ownIds().find((e) => !before.has(e));
		let flying = false;
		const fly = (e: HTMLElement) => {
			flying = true;
			observer.disconnect();
			try {
				flyTo(e);
			} catch (err) {
				// Whatever goes wrong, the ball must not stay on screen.
				e.style.visibility = '';
				ghost.remove();
				throw err;
			}
		};
		// Watching the DOM hides a new card before it is ever painted, so it shows only when the ball arrives.
		const observer = new MutationObserver(() => {
			const found = flying ? undefined : fresh();
			if (found) fly(found);
		});
		observer.observe(document.body, { childList: true, subtree: true });
		setTimeout(
			() => {
				if (flying) return;
				const own = ownIds();
				const existing = sameZone ? (own.find((e) => e === node) ?? own[0]) : undefined;
				if (existing) return fly(existing);
				flying = true;
				observer.disconnect();
				revealInPlace();
			},
			sameZone ? SETTLE_MS : FIND_MS
		);
	}

	return {
		move(px: number, py: number) {
			tx = px - x;
			ty = py - y;
			place();
		},
		/** `sameZone`: the drop was in the list the card came from, so the task keeps its card (or just moves in the list). */
		end(expand: boolean, target?: BallTarget, sameZone = false) {
			node.removeAttribute('data-drag-source');
			if (!expand || still()) return ghost.remove();
			if (typeof target === 'function') ownIds = target;
			else if (target) ownIds = () => shownIds(target);
			flyToResult(sameZone);
		}
	};
}
