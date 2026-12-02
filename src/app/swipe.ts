// Swipe an entry of a list sideways on a touch screen, as in the mail apps of
// phones: the entry follows the finger, the action shows behind it, and letting
// go beyond the threshold does it. Ablago has no swipe gestures; this is new in
// laserlog. Every action also has a visible button (keyboard, screen reader,
// mouse), and what a swipe deletes comes back with Undo right there.

export interface SwipeAction {
  /** Shown behind the entry while it is swiped, e.g. "Delete". */
  label: string;
  /** 'remove' for deleting (left), 'create' for adding (right). */
  kind: 'remove' | 'create';
  act(): void;
}

export interface SwipeOptions {
  /** Swipe to the left. */
  left?: SwipeAction;
  /** Swipe to the right. */
  right?: SwipeAction;
  /** Called once a swipe was done, e.g. to hide the hint. */
  used?(): void;
}

/** How far (px) a finger moves before the move counts as a swipe and not as a tap or scroll. */
const START = 12;

/** Distance (px) at which letting go does the action: a third of the row, at most 120 px. */
export function threshold(width: number): number {
  return Math.min(120, Math.max(60, width * 0.35));
}

/** Where the entry stands while swiped: free towards an action, with resistance where there is none. */
export function offset(dx: number, hasLeft: boolean, hasRight: boolean): number {
  if (dx < 0 && !hasLeft) return dx * 0.15;
  if (dx > 0 && !hasRight) return dx * 0.15;
  return dx;
}

export function swipeable(li: HTMLLIElement, target: HTMLElement, o: SwipeOptions): void {
  li.classList.add('swipe');
  for (const [side, action] of [['left', o.left], ['right', o.right]] as const) {
    if (!action) continue;
    const behind = document.createElement('span');
    behind.className = `swipe-act swipe-act--${side} swipe-act--${action.kind}`;
    behind.setAttribute('aria-hidden', 'true');
    behind.textContent = action.label;
    li.prepend(behind);
  }
  target.style.touchAction = 'pan-y';

  let start: { x: number; y: number; id: number } | null = null;
  let swiping = false;
  let dx = 0;
  let swallowClick = false;

  const reset = () => {
    start = null;
    swiping = false;
    dx = 0;
    target.style.transform = '';
    li.removeAttribute('data-swipe');
    li.classList.remove('swipe-armed');
  };

  target.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiping = false;
  });
  target.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const mx = e.clientX - start.x;
    const my = e.clientY - start.y;
    if (!swiping) {
      if (Math.abs(my) > START && Math.abs(my) > Math.abs(mx)) return reset();
      if (Math.abs(mx) < START || Math.abs(mx) < Math.abs(my) * 1.5) return;
      swiping = true;
      try {
        target.setPointerCapture?.(e.pointerId);
      } catch {
        // the pointer is gone already
      }
    }
    dx = offset(mx, !!o.left, !!o.right);
    target.style.transform = `translateX(${dx}px)`;
    li.dataset.swipe = dx < 0 ? 'left' : 'right';
    const action = dx < 0 ? o.left : o.right;
    li.classList.toggle('swipe-armed', !!action && Math.abs(dx) >= threshold(li.clientWidth));
  });
  const end = () => {
    if (!start) return;
    if (swiping) {
      // Some browsers send a click after a moved touch, some do not: swallow it for a moment only.
      swallowClick = true;
      setTimeout(() => (swallowClick = false), 400);
      const action = dx < 0 ? o.left : o.right;
      const done = !!action && Math.abs(dx) >= threshold(li.clientWidth);
      reset();
      if (done) {
        o.used?.();
        action!.act();
      }
    } else reset();
  };
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', reset);
  // A swipe is not a tap: the link under the finger must not open.
  target.addEventListener(
    'click',
    (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
}
