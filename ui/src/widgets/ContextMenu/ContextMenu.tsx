import { useEffect,useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { Tab } from "../Tab";
import { IconChevronRight } from "../../infra/icons";
import { useViewportPosition, ViewportPortal } from "../../infra/portal";
import { formatShortcut, useLocale } from "../../infra/i18n";
import "./ContextMenu.css";

export interface ContextMenuItem {
  label: ReactNode;
  icon?: ReactNode;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Shows a check glyph — used for toggles like a column's visibility. */
  checked?: boolean;
  /** Renders a nested panel instead of firing `onSelect` directly. */
  submenu?: ContextMenuItem[];
  /** Open the submenu on entry, e.g. a keyboard shortcut to Quick Actions. */
  initiallyOpen?: boolean;
  /** Draws a divider line above this item — for grouping unrelated actions within one menu. */
  separatorBefore?: boolean;
  /** A keybinding hint shown right-aligned in the row (e.g. `"Ctrl+Shift+`"`), rendered through `formatShortcut` — display only, doesn't register any actual keybinding. */
  shortcut?: string;
}

export type ContextMenuPlacement = { mode: "viewport"; x: number; y: number } | { mode: "anchor" };

export interface ContextMenuProps {
  target: ContextMenuPlacement | null;
  items: ContextMenuItem[];
  onClose: () => void;
  /** Focus the menu and support keyboard navigation; restore origin on Escape. */
  keyboardNavigation?: boolean;
  /** Keep a blur-committing text field focused while acting on its menu. */
  preserveFocus?: boolean;
}

const SUBMENU_CLOSE_DELAY = 150;

/** A submenu, portaled and positioned from its trigger row's rect — same viewport-clamping `ViewportMenu` gives the root menu, so a deep list can't run off the edge of the screen either. Flips to the trigger's left when there isn't room on the right. */
function SubmenuPanel({
  anchorRect,
  items,
  onClose,
  onPointerEnter,
  onPointerLeave,
  focusFirst,
  onBack,
}: {
  anchorRect: DOMRect;
  items: ContextMenuItem[];
  onClose: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  focusFirst: boolean;
  onBack: () => void;
}) {
  const { ref, style } = useViewportPosition(anchorRect, { flip: true });
  useEffect(() => {
    if (!focusFirst) return;
    // The parent menu also restores focus on mount. Defer until both have
    // committed, and wait for an enabled item when results are still loading.
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({preventScroll:true});
    });
    return () => { mounted = false; };
  }, [focusFirst, items, ref]);

  return (
    <ViewportPortal>
      <div
        ref={ref}
        className="sp-contextmenu-submenu"
        style={style}
        onPointerDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onKeyDown={event=>{if(event.key==="ArrowLeft"){event.preventDefault();event.stopPropagation();onBack();}}}
      >
        <ContextMenuList items={items} onClose={onClose} />
      </div>
    </ViewportPortal>
  );
}

function MenuItemRow({ item, onClose,showIcons }: { item: ContextMenuItem; onClose: () => void; showIcons:boolean }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [focusFirst, setFocusFirst] = useState(!!item.initiallyOpen);
  useEffect(() => { if (item.initiallyOpen) setOpen(true); }, [item.initiallyOpen]);
  const closeTimer = useRef<number | undefined>(undefined);
  useLocale();

  function scheduleClose() {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), SUBMENU_CLOSE_DELAY);
  }
  function cancelClose() {
    window.clearTimeout(closeTimer.current);
  }

  return (
    <div
      className="sp-contextmenu-itemwrap"
      ref={rowRef}
      onPointerEnter={() => {
        if (!item.submenu || item.disabled) return;
        cancelClose();
        setOpen(true);
      }}
      onPointerLeave={() => {
        if (!item.submenu || item.disabled) return;
        scheduleClose();
      }}
    >
      {item.separatorBefore && <div className="sp-contextmenu-separator" />}
      <Tab
        orientation="list"
        role={item.checked!==undefined?"menuitemcheckbox":"menuitem"}
        aria-checked={item.checked}
        aria-haspopup={item.submenu?"menu":undefined}
        aria-expanded={item.submenu?open:undefined}
        disabled={item.disabled}
        className={item.destructive ? "sp-contextmenu-item--destructive" : undefined}
        onKeyDown={event=>{
          if(event.key==="ArrowRight"&&item.submenu&&!item.disabled){event.preventDefault();event.stopPropagation();cancelClose();setFocusFirst(true);setOpen(true);}
          if(event.key==="ArrowLeft"&&open){event.preventDefault();event.stopPropagation();cancelClose();setFocusFirst(false);setOpen(false);}
        }}
        onClick={event => {
          if (item.disabled) return;
          if (item.submenu) {
            cancelClose();
            if (event.detail === 0) setFocusFirst(true);
            setOpen(true);
            return;
          }
          item.onSelect?.();
          onClose();
        }}
      >
        {(showIcons||item.checked!==undefined)&&<span className="sp-contextmenu-icon" aria-hidden="true">{item.checked?"✓":item.icon}</span>}
        <span className="sp-contextmenu-label">{item.label}</span>
        {item.shortcut && <span className="sp-contextmenu-shortcut">{formatShortcut(item.shortcut)}</span>}
        {item.submenu && <IconChevronRight className="sp-contextmenu-chevron" aria-hidden="true" size={12}/>}
      </Tab>
      {item.submenu && !item.disabled && open && rowRef.current && (
        <SubmenuPanel
          anchorRect={rowRef.current.getBoundingClientRect()}
          items={item.submenu}
          onClose={onClose}
          onPointerEnter={cancelClose}
          onPointerLeave={scheduleClose}
          focusFirst={focusFirst}
          onBack={()=>{cancelClose();setFocusFirst(false);setOpen(false);rowRef.current?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});}}
        />
      )}
    </div>
  );
}

function ContextMenuList({ items, onClose, keyboardNavigation=false, preserveFocus=false }: { items: ContextMenuItem[]; onClose: () => void; keyboardNavigation?:boolean; preserveFocus?:boolean }) {
  const ref=useRef<HTMLDivElement>(null);
  const originRef=useRef<HTMLElement|null>(null);
  const buttons=()=>Array.from(ref.current?.querySelectorAll<HTMLButtonElement>(":scope > .sp-contextmenu-itemwrap > button:not(:disabled)")??[]);
  useEffect(()=>{
    if(!keyboardNavigation)return;
    if (preserveFocus) {
      // Moving focus out of an inline field would commit and unmount it. Keep
      // keyboard navigation within the menu without moving DOM focus.
      let index = 0;
      const mark = () => {
        const choices = buttons();
        choices.forEach((button,i)=>{ if(i===index) button.dataset.menuKeyboardActive=""; else delete button.dataset.menuKeyboardActive; });
        choices[index]?.scrollIntoView?.({block:"nearest"});
      };
      mark();
      const navigatePreserved = (event: globalThis.KeyboardEvent) => {
        const choices = buttons();
        if (!choices.length) return;
        switch (event.key) {
          case "ArrowDown": index = (index + 1) % choices.length; break;
          case "ArrowUp": index = (index - 1 + choices.length) % choices.length; break;
          case "Home": index = 0; break;
          case "End": index = choices.length - 1; break;
          case "Enter":
          case " ": choices[index]?.click(); break;
          case "Escape": onClose(); break;
          case "Tab": onClose(); return;
          default: return;
        }
        event.preventDefault();
        event.stopPropagation();
        mark();
      };
      window.addEventListener("keydown", navigatePreserved, true);
      return () => window.removeEventListener("keydown", navigatePreserved, true);
    }
    const origin=document.activeElement;
    originRef.current=origin instanceof HTMLElement?origin:null;
    buttons()[0]?.focus({preventScroll:true});
    const escape=(event:globalThis.KeyboardEvent)=>{
      if(event.key!=="Escape")return;
      if(origin instanceof HTMLElement&&origin.isConnected)origin.focus({preventScroll:true});
    };
    window.addEventListener("keydown",escape,true);
    return()=>window.removeEventListener("keydown",escape,true);
  },[keyboardNavigation,preserveFocus]);
  function navigate(event:KeyboardEvent<HTMLDivElement>){
    const choices=buttons(),current=choices.indexOf(document.activeElement as HTMLButtonElement);
    if(!choices.length)return;
    let next:number;
    switch(event.key){
      case "ArrowDown":next=(current+1)%choices.length;break;
      case "ArrowUp":next=current<0?choices.length-1:(current-1+choices.length)%choices.length;break;
      case "Home":next=0;break;
      case "End":next=choices.length-1;break;
      case "Tab":if(keyboardNavigation){event.preventDefault();onClose();originRef.current?.focus({preventScroll:true});}return;
      default:return;
    }
    event.preventDefault();
    event.stopPropagation();
    choices[next]?.focus({preventScroll:true});
    choices[next]?.scrollIntoView({block:"nearest"});
  }
  return (
    <div ref={ref} className="sp-contextmenu-list" role="menu" onKeyDown={navigate}>
      {items.map((item, i) => (
        <MenuItemRow item={item} onClose={onClose} key={i} showIcons={items.some(entry=>entry.icon!==undefined||entry.checked!==undefined)} />
      ))}
    </div>
  );
}

/** Portaled viewport-fixed popup, clamped to stay fully on-screen regardless of where the triggering click landed. */
function ViewportMenu({ x, y, items, onClose, keyboardNavigation, preserveFocus }: { x: number; y: number; items: ContextMenuItem[]; onClose: () => void; keyboardNavigation?:boolean; preserveFocus?:boolean }) {
  const { ref, style } = useViewportPosition({ x, y });

  return (
    <ViewportPortal>
      <div ref={ref} className="sp-contextmenu" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }} style={style} onPointerDown={(e) => { e.stopPropagation(); if (preserveFocus) e.preventDefault(); }} onMouseDown={(e) => { if (preserveFocus) e.preventDefault(); }}>
        <ContextMenuList items={items} onClose={onClose} keyboardNavigation={keyboardNavigation} preserveFocus={preserveFocus} />
      </div>
    </ViewportPortal>
  );
}

/**
 * The one context-menu/dropdown implementation in the platform — backs
 * `Tree`'s right-click node menu, `MenuBarItem`'s dropdown, and `DataGrid`'s
 * grid/header menus. Pair with `useContextMenu` for the open/close state;
 * this component only renders. `mode: "viewport"` portals to `document.body`
 * and positions at the click coordinates (fixed), clamped to the window so it
 * can't render partially or fully off-screen near an edge or a multi-monitor
 * boundary — a right-click popup can also be triggered from inside a panel
 * with `overflow: hidden` or `backdrop-filter` (both of which trap
 * `position: fixed` to that ancestor instead of the viewport), so escaping
 * via portal is what keeps it from being clipped or mispositioned there too.
 * Submenus get the same portal + clamp treatment, anchored to their trigger
 * row instead of a click point. `mode: "anchor"` renders inline, positioned
 * via CSS relative to whatever already-positioned ancestor the consumer
 * renders it inside — that ancestor is the point, so it isn't portaled.
 */
export function ContextMenu({ target, items, onClose, keyboardNavigation, preserveFocus }: ContextMenuProps) {
  if (!target || items.length === 0) return null;

  if (target.mode === "anchor") {
    return (
      <div className="sp-contextmenu sp-contextmenu--anchor" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }} onPointerDown={(e) => e.stopPropagation()}>
        <ContextMenuList items={items} onClose={onClose} />
      </div>
    );
  }

  return <ViewportMenu x={target.x} y={target.y} items={items} onClose={onClose} keyboardNavigation={keyboardNavigation} preserveFocus={preserveFocus} />;
}
