import { useRef, useState, type DragEvent, type PointerEvent } from "react";

export interface DraggableHandlers {
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onPointerCancel: (e: PointerEvent) => void;
  onLostPointerCapture: (e: PointerEvent) => void;
  onDragStart: (e: DragEvent) => void;
}

export interface Draggable {
  pos: { x: number; y: number };
  handlers: DraggableHandlers;
}

/**
 * The one "drag this element by its header to reposition" implementation —
 * every floating window (ColorPickerWindow, SettingsWindow, ...) wires its
 * header through this instead of re-declaring the same pointer-tracking
 * state each time.
 */
export function useDraggable(initial: { x: number; y: number }): Draggable {
  const [pos, setPos] = useState(initial);
  const origin = useRef<{ pointerId: number; x: number; y: number; startX: number; startY: number } | null>(null);

  function end(e: PointerEvent) {
    if (origin.current?.pointerId !== e.pointerId) return;
    origin.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  return {
    pos,
    handlers: {
      onPointerDown: (e) => {
        if (!e.isPrimary || e.button !== 0 || origin.current) return;
        // Don't start a drag (or steal pointer capture) for clicks that
        // land on an interactive control inside the header, e.g. a close
        // button — otherwise it never gets its own click.
        if (e.target instanceof Element && e.target.closest("button, input, select, textarea, a, [role='button']")) return;
        // Pointer capture alone does not stop WebKit's default selection /
        // native HTML drag. That gesture can cancel our pointer sequence and
        // leave a browser drag image instead of the real floating window.
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        origin.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, startX: pos.x, startY: pos.y };
      },
      onPointerMove: (e) => {
        const o = origin.current;
        if (!o || o.pointerId !== e.pointerId) return;
        if (e.pointerType === "mouse" && !(e.buttons & 1)) {
          end(e);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        setPos({ x: o.startX + (e.clientX - o.x), y: o.startY + (e.clientY - o.y) });
      },
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: (e) => {
        if (origin.current?.pointerId === e.pointerId) origin.current = null;
      },
      onDragStart: (e) => {
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
