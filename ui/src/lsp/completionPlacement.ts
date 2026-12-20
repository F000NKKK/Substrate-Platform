import { Direction, type EditorView, type Rect } from "@codemirror/view";

const gap = 6;
const preferredWidth = 780;
const minimumSideWidth = 420;

type Location = { left: number; top?: number; bottom?: number; width: number; height: number };

/** Adjacent panes align to the list, not to the moving selection. With less
 * room they stack outside the list and scroll within the available height. */
export function completionPaneLocation(list: Rect, space: Rect, rtl: boolean): Location {
  const availableLeft = list.left - space.left - gap;
  const availableRight = space.right - list.right - gap;
  const left = rtl ? availableLeft >= minimumSideWidth || availableLeft >= availableRight
    : availableRight < minimumSideWidth && availableLeft > availableRight;
  const availableSide = left ? availableLeft : availableRight;
  if (availableSide >= minimumSideWidth) {
    const width = Math.min(preferredWidth, availableSide);
    return {
      left: left ? -width - gap : list.right - list.left + gap,
      top: 0, width, height: Math.max(0, space.bottom - list.top - gap),
    };
  }
  const width = Math.max(0, Math.min(preferredWidth, space.right - space.left - 2 * gap));
  const aligned = rtl ? list.right - width : list.left;
  const x = Math.max(space.left + gap, Math.min(aligned, space.right - gap - width));
  const below = space.bottom - list.bottom - gap;
  const above = list.top - space.top - gap;
  const height = Math.max(0, below >= 220 ? below : Math.max(below, above));
  const vertical = below >= 220 || below >= above ? { top: list.bottom - list.top + gap }
    : { bottom: list.bottom - list.top + gap };
  return { left: x - list.left, ...vertical, width, height };
}

export function positionCompletionPane(view: EditorView, list: Rect, _option: Rect, _info: Rect, space: Rect) {
  const at = completionPaneLocation(list, space, view.textDirection === Direction.RTL);
  const x = (n: number) => `${n / view.scaleX}px`;
  const y = (n: number) => `${n / view.scaleY}px`;
  const vertical = at.top === undefined ? `bottom:${y(at.bottom ?? 0)}` : `top:${y(at.top)}`;
  return {
    class: "sp-positioned-completion-info",
    style: `left:${x(at.left)};${vertical};width:${x(at.width)};max-width:${x(at.width)};max-height:${y(at.height)};--sp-doc-card-height:${y(at.height)}`,
  };
}
