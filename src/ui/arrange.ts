/**
 * Global "arrange buttons" support: every HUD control with a `data-arrange`
 * attribute can be dragged to a new spot (the green edge arrows stay fixed to
 * the cube). Offsets are stored in localStorage and applied on load.
 */
interface Offset {
  dx: number;
  dy: number;
}

const STORAGE_KEY = 'kingdoms.ui-offsets.v1';
const applied = new WeakMap<HTMLElement, Offset>();

function loadOffsets(): Record<string, Offset> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') return {};
    const result: Record<string, Offset> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value === null || typeof value !== 'object') continue;
      const entry = value as Record<string, unknown>;
      const dx = Number(entry.dx);
      const dy = Number(entry.dy);
      if (Number.isFinite(dx) && Number.isFinite(dy)) result[id] = { dx, dy };
    }
    return result;
  } catch {
    return {};
  }
}

function saveOffsets(offsets: Record<string, Offset>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(offsets));
  } catch {
    /* ignore */
  }
}

function applyOffset(el: HTMLElement, offset: Offset | undefined): void {
  if (!offset || (offset.dx === 0 && offset.dy === 0)) {
    el.style.transform = '';
    applied.delete(el);
    return;
  }
  el.style.transform = `translate(${offset.dx}px, ${offset.dy}px)`;
  applied.set(el, offset);
}

/** Apply all stored offsets to the current HUD buttons. */
export function applyUiOffsets(): void {
  const offsets = loadOffsets();
  for (const el of document.querySelectorAll<HTMLElement>('[data-arrange]')) {
    const id = el.dataset.arrange;
    if (id === undefined) continue;
    applyOffset(el, offsets[id]);
  }
}

/** Remove every custom button position and restore the default layout. */
export function resetUiOffsets(): void {
  saveOffsets({});
  for (const el of document.querySelectorAll<HTMLElement>('[data-arrange]')) {
    el.style.transform = '';
    applied.delete(el);
  }
}

let listening = false;

function onDragStart(event: PointerEvent): void {
  if (!document.body.classList.contains('is-arranging')) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const el = target.closest<HTMLElement>('[data-arrange]');
  if (!el) return;
  event.preventDefault();
  event.stopPropagation();
  const id = el.dataset.arrange;
  if (id === undefined) return;
  const base = applied.get(el) ?? { dx: 0, dy: 0 };
  const startX = event.clientX;
  const startY = event.clientY;
  let dx = base.dx;
  let dy = base.dy;
  el.classList.add('is-arranged');

  const onMove = (moveEvent: PointerEvent): void => {
    dx = base.dx + (moveEvent.clientX - startX);
    dy = base.dy + (moveEvent.clientY - startY);
    el.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onUp = (): void => {
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    const offsets = loadOffsets();
    offsets[id] = { dx, dy };
    saveOffsets(offsets);
    applied.set(el, { dx, dy });
  };
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
}

function onCaptureClick(event: Event): void {
  if (!document.body.classList.contains('is-arranging')) return;
  event.preventDefault();
  event.stopPropagation();
}

/** Toggle arrange mode (drag any `[data-arrange]` button). */
export function setArrangeMode(on: boolean): void {
  document.body.classList.toggle('is-arranging', on);
  if (on && !listening) {
    document.addEventListener('pointerdown', onDragStart, true);
    document.addEventListener('click', onCaptureClick, true);
    listening = true;
  } else if (!on && listening) {
    document.removeEventListener('pointerdown', onDragStart, true);
    document.removeEventListener('click', onCaptureClick, true);
    listening = false;
  }
}

export function isArranging(): boolean {
  return document.body.classList.contains('is-arranging');
}
