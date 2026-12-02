import type { FaceId } from '../../engine';
import {
  CYCLES,
  anchorScroll,
  beltOrder,
  beltRotation,
  clampZoom,
  loopWrap,
  lowerAttachment,
  upperAttachment,
  zoomByPinch,
} from './flatNetModel';

export interface FlatNetOptions {
  /** The live face elements (with the pieces the game controller renders). */
  faces: Map<FaceId, HTMLElement>;
  /** Tap on a square; coordinates are the face's own row/col. */
  onSquareTap: (face: FaceId, row: number, col: number) => void;
}

export interface FlatNet {
  readonly element: HTMLElement;
  /** Pause/resume clone syncing (call with false when leaving 2D to save work). */
  setActive(active: boolean): void;
  setFlipped(flipped: boolean): void;
  focusFace(face: FaceId): void;
  dispose(): void;
}

/**
 * 2D "flat net" view: the belt as a continuously sliding strip (repeated
 * cycles so West's right side meets North again), with a copy of the Top and
 * Bottom kingdom attached above/below every belt kingdom — each rotated to the
 * orientation that matches that belt kingdom's edge (taken from the engine's
 * cardinal transitions). Tapping a copied square maps straight back to the
 * real face/row/col, so the game stays playable.
 */
export function createFlatNet(options: FlatNetOptions): FlatNet {
  const element = document.createElement('div');
  element.className = 'flat-net';
  const scroller = document.createElement('div');
  scroller.className = 'flat-net-scroller';
  const content = document.createElement('div');
  content.className = 'flat-net-content';
  scroller.append(content);
  element.append(scroller);

  let flipped = false;
  let zoom = 1;
  let cycleWidth = 0;
  let active = false;
  let activeFace: FaceId = 'north';
  const wrappers = new Map<FaceId, HTMLElement[]>();
  const observers: MutationObserver[] = [];
  const syncTimers = new Map<FaceId, number>();

  function copyFaceInto(inner: HTMLElement, face: FaceId, rotation: number): void {
    const real = options.faces.get(face);
    if (!real) return;
    inner.className = `${real.className} flat-board-inner`;
    inner.style.cssText = real.style.cssText;
    inner.style.setProperty('--flat-rot', `${rotation}deg`);
    inner.innerHTML = real.innerHTML;
  }

  function syncFace(face: FaceId): void {
    const real = options.faces.get(face);
    if (!real) return;
    // Always sync: square-level state (selection, legal-move dots, last-move
    // highlight, lock pulse) only changes classes, not the face's child count
    // or className, so a cheap "did the face change?" guard would drop it.
    for (const wrapper of wrappers.get(face) ?? []) {
      const inner = wrapper.querySelector<HTMLElement>('.flat-board-inner');
      if (!inner) continue;
      const rotation = Number(wrapper.dataset.rot ?? '0');
      copyFaceInto(inner, face, rotation);
    }
  }

  function makeBoard(face: FaceId, kind: 'belt' | 'top' | 'bottom', rotation: number): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = `flat-board flat-board--${kind}`;
    wrapper.dataset.face = face;
    wrapper.dataset.rot = String(rotation);
    const inner = document.createElement('div');
    inner.className = 'flat-board-inner';
    wrapper.append(inner);
    copyFaceInto(inner, face, rotation);
    if (kind !== 'belt') {
      const label = document.createElement('div');
      label.className = 'flat-board-label';
      label.textContent = kind === 'top' ? 'Top ↥' : 'Bottom ↧';
      wrapper.append(label);
    }
    const list = wrappers.get(face) ?? [];
    list.push(wrapper);
    wrappers.set(face, list);
    return wrapper;
  }

  function build(): void {
    content.replaceChildren();
    wrappers.clear();
    // Measure the loop cycle at zoom 1 so `cycleWidth` stays in unzoomed units;
    // every zoom/wrap calculation then scales it by the current zoom.
    zoom = 1;
    content.style.zoom = '';
    const order = beltOrder(flipped);
    for (let cycle = 0; cycle < CYCLES; cycle += 1) {
      for (const face of order) {
        const column = document.createElement('div');
        column.className = 'flat-column';

        const upper = upperAttachment(flipped, face);
        const lower = lowerAttachment(flipped, face);
        const upperBoard = makeBoard(upper.face, upper.face, upper.rotation);
        const beltBoard = makeBoard(face, 'belt', beltRotation(flipped));
        const lowerBoard = makeBoard(lower.face, lower.face, lower.rotation);
        column.append(createZone(upperBoard), beltBoard, createZone(lowerBoard));
        content.append(column);
      }
    }
    for (const face of options.faces.keys()) syncFace(face);
    requestAnimationFrame(() => {
      // Measure one true belt cycle from board-to-board offsets (independent of
      // the content's horizontal padding, which would otherwise skew the wrap).
      const northBoards = content.querySelectorAll<HTMLElement>(
        '.flat-board--belt[data-face="north"]',
      );
      const first = northBoards[0]?.offsetLeft ?? 0;
      const second = northBoards[1]?.offsetLeft ?? 0;
      cycleWidth = second - first;
      scroller.scrollLeft = cycleWidth;
    });
  }

  function createZone(board: HTMLElement): HTMLElement {
    const zone = document.createElement('div');
    zone.className = 'flat-zone';
    zone.append(board);
    return zone;
  }

  for (const [face, real] of options.faces) {
    const observer = new MutationObserver(() => {
      if (!active) return;
      if (syncTimers.has(face)) return;
      const timer = window.setTimeout(() => {
        syncTimers.delete(face);
        syncFace(face);
      }, 60);
      syncTimers.set(face, timer);
    });
    observer.observe(real, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
    observers.push(observer);
  }

  // ---- taps (with drag suppression) ----
  let downX = 0;
  let downY = 0;
  let downAt = 0;
  element.addEventListener('pointerdown', (event) => {
    downX = event.clientX;
    downY = event.clientY;
    downAt = performance.now();
  });
  element.addEventListener('click', (event) => {
    // Accept a deliberate (slow) press up to 1s; reject drags and stale taps.
    if (performance.now() - downAt > 1000) return;
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 10) return;
    const target = event.target as HTMLElement | null;
    const square = target?.closest<HTMLElement>('.board-square');
    const board = square?.closest<HTMLElement>('.flat-board');
    if (!square || !board) return;
    const face = board.dataset.face;
    const row = Number(square.dataset.row);
    const col = Number(square.dataset.col);
    if (face === undefined || !Number.isFinite(row) || !Number.isFinite(col)) return;
    if (!(options.faces.has(face as FaceId))) return;
    activeFace = face as FaceId;
    options.onSquareTap(face as FaceId, row, col);
  });

  // ---- touch: one finger pans, two fingers zoom (never both) ----
  let panLast: { x: number; y: number } | null = null;
  let panOrigin: { x: number; y: number } | null = null;
  let panMoved = false;
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  let pinching = false;

  function setPinching(next: boolean): void {
    if (pinching === next) return;
    pinching = next;
    // Freeze native scrolling for the duration of the pinch so it can't pan
    // the boards while zooming.
    scroller.style.overflow = next ? 'hidden' : 'auto';
  }

  function touchDistance(first: Touch, second: Touch): number {
    return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
  }

  /** Single place that changes zoom: re-anchor scroll, then keep the loop window valid. */
  function applyZoom(next: number, midX?: number, midY?: number): void {
    const startZoom = zoom;
    zoom = clampZoom(next);
    content.style.zoom = zoom === 1 ? '' : String(zoom);
    if (midX !== undefined && midY !== undefined && startZoom !== zoom) {
      const factor = zoom / startZoom;
      scroller.scrollLeft = anchorScroll(scroller.scrollLeft, midX, factor);
      scroller.scrollTop = anchorScroll(scroller.scrollTop, midY, factor);
    }
    scroller.scrollLeft = loopWrap(scroller.scrollLeft, cycleWidth, zoom);
  }

  element.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length === 2) {
        const [a, b] = [event.touches[0], event.touches[1]];
        if (!a || !b) return;
        panLast = null;
        pinchStartDistance = touchDistance(a, b);
        pinchStartZoom = zoom;
        setPinching(true);
        return;
      }
      const first = event.touches[0];
      panLast = first ? { x: first.clientX, y: first.clientY } : null;
      panOrigin = panLast;
      panMoved = false;
    },
    { passive: true },
  );

  element.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length === 2) {
        event.preventDefault();
        const [a, b] = [event.touches[0], event.touches[1]];
        if (!a || !b || pinchStartDistance <= 0) return;
        const rect = scroller.getBoundingClientRect();
        const midX = (a.clientX + b.clientX) / 2 - rect.left;
        const midY = (a.clientY + b.clientY) / 2 - rect.top;
        const ratio = touchDistance(a, b) / pinchStartDistance;
        applyZoom(zoomByPinch(pinchStartZoom, ratio), midX, midY);
        return;
      }
      if (event.touches.length !== 1 || !panLast) return;
      const first = event.touches[0];
      if (!first) return;
      // Let small finger jitter count as a tap: only start panning once the
      // finger has actually moved, otherwise the click would be cancelled.
      if (!panMoved && panOrigin) {
        const moved = Math.hypot(first.clientX - panOrigin.x, first.clientY - panOrigin.y);
        if (moved < 7) return;
        panMoved = true;
      }
      event.preventDefault();
      scroller.scrollLeft -= first.clientX - panLast.x;
      scroller.scrollTop -= first.clientY - panLast.y;
      panLast = { x: first.clientX, y: first.clientY };
    },
    { passive: false },
  );

  element.addEventListener('touchend', () => {
    panLast = null;
    panOrigin = null;
    panMoved = false;
    pinchStartDistance = 0;
    setPinching(false);
  });

  // iOS Safari/WKWebView gesture events can zoom/pan the page on pinch.
  const blockGesture = (event: Event): void => {
    event.preventDefault();
  };
  element.addEventListener('gesturestart', blockGesture, { passive: false });
  element.addEventListener('gesturechange', blockGesture, { passive: false });

  element.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    applyZoom(zoom * (1 - event.deltaY * 0.0008));
  });

  // ---- seamless horizontal wrap ----
  scroller.addEventListener('scroll', () => {
    if (cycleWidth <= 0) return;
    const wrapped = loopWrap(scroller.scrollLeft, cycleWidth, zoom);
    // Only write when the value actually changes: writing every scroll event
    // cancels an in-flight smooth scroll (e.g. focusFace).
    if (wrapped !== scroller.scrollLeft) scroller.scrollLeft = wrapped;
  });

  function focusFace(face: FaceId): void {
    activeFace = face;
    const candidates = content.querySelectorAll<HTMLElement>(
      `.flat-board--belt[data-face="${face}"]`,
    );
    const target = candidates[1] ?? candidates[0];
    if (!target) return;
    const scale = zoom;
    scroller.scrollTo({
      left: Math.max(
        0,
        target.offsetLeft * scale - (scroller.clientWidth - target.offsetWidth * scale) / 2,
      ),
      top: Math.max(
        0,
        target.offsetTop * scale - (scroller.clientHeight - target.offsetHeight * scale) / 2,
      ),
      behavior: 'smooth',
    });
  }

  build();

  return {
    element,
    setActive(next: boolean): void {
      active = next;
      if (active) {
        for (const face of options.faces.keys()) syncFace(face);
      }
    },
    setFlipped(next: boolean): void {
      if (next === flipped) return;
      flipped = next;
      build();
      focusFace(activeFace);
    },
    focusFace,
    dispose(): void {
      for (const observer of observers) observer.disconnect();
      for (const timer of syncTimers.values()) window.clearTimeout(timer);
      element.remove();
    },
  };
}
