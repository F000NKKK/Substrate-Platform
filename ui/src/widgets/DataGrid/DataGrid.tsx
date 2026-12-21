import { useImperativeHandle, type CSSProperties, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from "react";
import { ContextMenu, useContextMenu } from "../ContextMenu";
import { IconButton } from "../IconButton";
import { IconClose } from "../../infra/icons";
import { tn, useT } from "../../infra/i18n";
import { useDataGrid, formatAggregate, DEFAULT_ROW_HEIGHT } from "./state/useDataGrid";
import { buildDataGridMenuItems } from "./contextMenuItems";
import "./DataGrid.css";

export type SortDirection = "asc" | "desc";

export interface DataGridSortState {
  key: string;
  direction: SortDirection;
}

export interface DataGridColumn<T> {
  key: string;
  header: ReactNode;
  /** Initial pixel width; the user can resize from here. */
  width?: number;
  minWidth?: number;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  /** Value the default comparator sorts on; omit for columns rendered from more than one field. */
  sortValue?: (row: T) => string | number;
  /** Text the filter row matches against (case-insensitive substring). Falls back to `sortValue`; omit both to make the column unfilterable. */
  filterValue?: (row: T) => string;
  /** Value rows are bucketed by when this column is dragged into the group panel. Falls back to `filterValue`/`sortValue`. */
  groupValue?: (row: T) => string;
  /** Aggregate shown in a group's summary line and the grid's footer row. */
  summary?: "sum" | "count" | "avg";
  /** Required for "sum"/"avg" — the numeric value each row contributes. */
  summaryValue?: (row: T) => number;
  formatSummary?: (value: number) => string;
  render?: (row: T) => ReactNode;
  /** Set false to force this column permanently visible — the context menu's hide/manage-columns actions no-op on it. Default true. */
  hideable?: boolean;
  /** Disables the sort interaction (header click and the context menu's sort actions) without touching `sortable`, which still gates whether the column can ever be sorted at all. */
  lockSort?: boolean;
  /** Column can't be dragged or menu'd into the group panel. Column reordering is unaffected. */
  lockGroup?: boolean;
  /** Enables double-click/Enter inline editing on this column's cells. */
  editable?: boolean;
  /** Read value the default editor pre-fills with; falls back to the raw cell value. Distinct from `sortValue`, which can be numeric and serves a comparator, not display/edit text. */
  editValue?: (row: T) => string;
  /** Called with the row, this column's key, and the committed string value when an edit commits. */
  onCellEdit?: (row: T, key: string, newValue: string) => void;
  /**
   * Custom editor overriding the default text `<input>`; call `commit(value)`
   * or `cancel()` to end editing. `commit`'s `move` steps the active cell on
   * like the default editor's Enter/Tab; `initial` is the text the edit was
   * started by typing, if it was.
   */
  renderEdit?: (
    row: T,
    commit: (value: string, move?: "down" | "next" | "prev") => void,
    cancel: () => void,
    initial?: string
  ) => ReactNode;
}

export interface DataGridProps<T> {
  columns: DataGridColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Row height in px — also the virtualization unit, so keep it fixed. Default 24 (`--sp-control-height`). */
  rowHeight?: number;
  selectable?: boolean;
  selectedIds?: Set<string>;
  defaultSelectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  sort?: DataGridSortState[];
  defaultSort?: DataGridSortState[];
  onSortChange?: (sort: DataGridSortState[]) => void;
  groupBy?: string[];
  defaultGroupBy?: string[];
  onGroupByChange?: (groupBy: string[]) => void;
  hiddenColumns?: Set<string>;
  defaultHiddenColumns?: Set<string>;
  onHiddenColumnsChange?: (hidden: Set<string>) => void;
  /** Shows a per-column text filter beneath the header. Default true. */
  filterRow?: boolean;
  onRowActivate?: (row: T) => void;
  /** Right-click on a row — the row is selected first (if it wasn't), as in a desktop list. Without it a row has no menu. */
  onRowContextMenu?: (row: T, e: ReactMouseEvent) => void;
  /** Grid-level catch-all fired alongside any column's own `onCellEdit` when an edit commits. */
  onCellEditCommit?: (row: T, key: string, newValue: string) => void;
  /** When set, column order/widths/sort/groupBy/hidden-columns/group-panel-visibility survive a reload via `localStorage`, keyed by this string (make it unique per grid instance in the app). Only affects state left uncontrolled by its matching prop (`sort`, `groupBy`, `hiddenColumns`). */
  persistKey?: string;
  emptyState?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /**
   * Spreadsheet-style cells: an active cell moved with the arrows, Tab and
   * Home/End; F2, Enter or just typing edits it; in the editor Enter commits
   * and goes down, Tab/Shift+Tab commit and go across, Esc cancels. With
   * `selectable`, arrows select the row (Shift extends, Ctrl only moves)
   * and Ctrl+A selects all. Default false.
   */
  cellNavigation?: boolean;
  /** The "drag a column header here" group panel — false for a grid that's never grouped. Default true. */
  showGroupPanel?: boolean;
  /** The checkbox column of a `selectable` grid — set false to select by clicking rows only (Ctrl/Shift-click). Default true. */
  showSelectColumn?: boolean;
  /** Rows shown after all the others, untouched by sort, filter and grouping — e.g. an empty "new row" to type into. Not selectable. */
  pinnedRows?: T[];
  rowClassName?: (row: T) => string | undefined;
  /** Per-cell class — for validation marks (`data-invalid` styling is up to the host's CSS). */
  cellClassName?: (row: T, columnKey: string) => string | undefined;
  /** Per-cell tooltip — e.g. why it's marked invalid. */
  cellTitle?: (row: T, columnKey: string) => string | undefined;
  /** Keys on a focused row, before the grid's own handling — `preventDefault()` to stop it. `row` is null on a group row. */
  onGridKeyDown?: (e: KeyboardEvent, row: T | null, columnKey: string | null) => void;
  /** Imperative access: focus a cell, start editing one. */
  handleRef?: Ref<DataGridHandle>;
}

export interface DataGridHandle {
  /** Scrolls to, activates and focuses the cell (the active column when `columnKey` is omitted). */
  focusCell: (rowId: string, columnKey?: string) => void;
  /** Starts editing the cell, if its column is `editable`. */
  editCell: (rowId: string, columnKey: string) => void;
}

/**
 * A dense, virtualized data grid with the trimmings of a full desktop grid:
 * multi-column sort (ctrl/cmd-click a header to add a secondary key),
 * drag-to-group with per-group aggregates, a per-column filter row, and
 * drag-to-reorder columns. Rows above ~50 items should always go through
 * this rather than a plain mapped `<div>` list — the windowing is what keeps
 * a few-thousand-row grid smooth, and grouping/filtering both run before it.
 * All state and behavior live in `useDataGrid`; this component is the view.
 */
export function DataGrid<T>(props: DataGridProps<T>) {
  const { selectable: selectableRows = false, filterRow = true, onRowActivate, emptyState, className, style, rowHeight = DEFAULT_ROW_HEIGHT } = props;
  const { cellNavigation = false, showSelectColumn = true, showGroupPanel = true, rowClassName, cellClassName, cellTitle, handleRef, onRowContextMenu } = props;
  const grid = useDataGrid(props);
  const t = useT();
  const cellMenu = useContextMenu<{ rowId: string; key: string; text: string; editable: boolean }>();
  // `selectable` below means "has the checkbox column"; row selection itself is `selectableRows`.
  const selectable = selectableRows && showSelectColumn;

  useImperativeHandle(handleRef, () => ({
    focusCell: (rowId, columnKey) => grid.focusCell(rowId, columnKey),
    editCell: (rowId, columnKey) => {
      grid.focusCell(rowId, columnKey);
      grid.startEdit(rowId, columnKey);
    },
  }));

  return (
    <div className={["sp-datagrid", className].filter(Boolean).join(" ")} style={style}>
      {grid.groupPanelVisible && showGroupPanel && (
        <div
          className="sp-datagrid-grouppanel"
          data-hover={grid.groupPanelHover || undefined}
          onDragOver={grid.handleGroupPanelDragOver}
          onDragLeave={() => grid.setGroupPanelHover(false)}
          onDrop={grid.handleGroupPanelDrop}
        >
          {grid.activeGroupBy.length === 0 ? (
            <span className="sp-datagrid-grouppanel-placeholder">{t("Drag a column header here to group by that column")}</span>
          ) : (
            grid.activeGroupBy.map((key) => (
              <span className="sp-datagrid-groupchip" key={key}>
                {grid.columnByKey.get(key)?.header ?? key}
                <IconButton
                  size="sm"
                  className="sp-datagrid-groupchip-remove"
                  aria-label={t("Stop grouping by {column}", { column: key })}
                  title={t("Stop grouping by {column}", { column: key })}
                  onClick={() => grid.commitGroupBy(grid.activeGroupBy.filter((k) => k !== key))}
                >
                  <IconClose />
                </IconButton>
              </span>
            ))
          )}
        </div>
      )}

      <div
        className="sp-datagrid-header"
        role="row"
        style={{ gridTemplateColumns: grid.gridTemplate }}
        onContextMenu={(e) => {
          if (e.target === e.currentTarget) grid.gridMenu.openAtPoint({ kind: "grid" }, e);
        }}
      >
        {selectable && (
          <div className="sp-datagrid-headercell sp-datagrid-headercell--select">
            <input
              type="checkbox"
              checked={grid.allSelected}
              onChange={() =>
                grid.commitSelection(grid.allSelected ? new Set() : new Set(grid.sortedRows.map(props.getRowId)))
              }
              aria-label={t("Select all rows")}
            />
          </div>
        )}
        {grid.visibleColumns.map((column) => {
          const sortIndex = grid.activeSort.findIndex((s) => s.key === column.key);
          const isSorted = sortIndex !== -1;
          return (
            <div
              key={column.key}
              className="sp-datagrid-headercell"
              data-align={column.align ?? "left"}
              data-sortable={column.sortable || undefined}
              data-dragging={grid.dragColumnKey === column.key || undefined}
              data-drop={grid.dropIndicator?.key === column.key ? grid.dropIndicator.side : undefined}
              role="columnheader"
              aria-sort={isSorted ? (grid.activeSort[sortIndex].direction === "asc" ? "ascending" : "descending") : "none"}
              draggable
              onClick={(e) => grid.handleHeaderClick(e, column)}
              onDragStart={(e) => grid.handleHeaderDragStart(e, column)}
              onDragOver={(e) => grid.handleHeaderDragOver(e, column)}
              onDrop={(e) => grid.handleHeaderDrop(e, column)}
              onDragEnd={grid.handleHeaderDragEnd}
              onContextMenu={(e) => grid.gridMenu.openAtPoint({ kind: "header", column }, e)}
            >
              <span className="sp-datagrid-headercell-label">{column.header}</span>
              {column.sortable && (
                <span
                  className="sp-datagrid-sorticon"
                  data-active={isSorted || undefined}
                  data-dir={isSorted ? grid.activeSort[sortIndex].direction : "asc"}
                >
                  ▾
                </span>
              )}
              {grid.activeSort.length > 1 && isSorted && <span className="sp-datagrid-sortbadge">{sortIndex + 1}</span>}
              <span
                className="sp-datagrid-resize-handle"
                onPointerDown={(e) => grid.handleResizeStart(e, column)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          );
        })}
      </div>

      {filterRow && (
        <div className="sp-datagrid-filterrow" style={{ gridTemplateColumns: grid.gridTemplate }}>
          {selectable && <div className="sp-datagrid-filtercell sp-datagrid-filtercell--select" />}
          {grid.visibleColumns.map((column) => {
            const filterable = !!(column.filterValue || column.sortValue);
            return (
              <div className="sp-datagrid-filtercell" key={column.key}>
                {filterable && (
                  <input
                    className="sp-datagrid-filterinput"
                    placeholder={t("Filter…")}
                    value={grid.filters[column.key] ?? ""}
                    onChange={(e) => grid.setFilters((f) => ({ ...f, [column.key]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") grid.setFilters((f) => ({ ...f, [column.key]: "" }));
                    }}
                    aria-label={t("Filter {column}", { column: typeof column.header === "string" ? column.header : column.key })}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <div
        className="sp-datagrid-body"
        ref={grid.attachScrollRef}
        role="rowgroup"
        data-flash={grid.flash || undefined}
        onScroll={(e) => grid.setScrollTop(e.currentTarget.scrollTop)}
        onContextMenu={(e) => {
          if (e.target === e.currentTarget) grid.gridMenu.openAtPoint({ kind: "grid" }, e);
        }}
      >
        {grid.visibleColumns.length === 0 || grid.displayItems.length === 0 ? (
          <div className="sp-datagrid-empty">{emptyState ?? t("No rows")}</div>
        ) : (
          <div
            className="sp-datagrid-spacer"
            style={{ height: grid.totalHeight }}
            onContextMenu={(e) => {
              if (e.target === e.currentTarget) grid.gridMenu.openAtPoint({ kind: "grid" }, e);
            }}
          >
            {grid.visibleItems.map((item, i) => {
              const index = grid.startIndex + i;

              if (item.kind === "group") {
                const collapsed = grid.collapsedGroups.has(item.key);
                const column = grid.columnByKey.get(item.columnKey);
                return (
                  <div
                    key={item.key}
                    className="sp-datagrid-grouprow"
                    role="row"
                    tabIndex={index === grid.activeIndex ? 0 : -1}
                    style={{ top: index * rowHeight, height: rowHeight, paddingLeft: item.level * 20 }}
                    onFocus={() => grid.setActiveIndex(index)}
                    onKeyDown={(e) => grid.handleItemKeyDown(e, index)}
                    onClick={() => {
                      grid.setActiveIndex(index);
                      grid.toggleGroupCollapsed(item.key);
                    }}
                  >
                    <span className="sp-datagrid-groupchevron" data-collapsed={collapsed || undefined}>
                      ▾
                    </span>
                    <span className="sp-datagrid-grouplabel">
                      {column?.header ?? item.columnKey}: <strong>{item.label}</strong>
                    </span>
                    <span className="sp-datagrid-groupcount">{tn(item.count, "{count} item", "{count} items")}</span>
                    {Object.entries(item.aggregates).map(([key, value]) => {
                      const col = grid.columnByKey.get(key);
                      if (!col) return null;
                      return (
                        <span className="sp-datagrid-groupaggregate" key={key}>
                          {col.summary}({typeof col.header === "string" ? col.header : key}): {formatAggregate(col, value)}
                        </span>
                      );
                    })}
                  </div>
                );
              }

              const row = item.row;
              const id = props.getRowId(row);
              const selected = grid.activeSelection.has(id);
              const rowIndexInSorted = grid.sortedIndexOf(row);
              const rowActive = cellNavigation && index === grid.activeIndex;
              return (
                <div
                  key={id}
                  className={["sp-datagrid-row", rowClassName?.(row)].filter(Boolean).join(" ")}
                  role="row"
                  data-index={index}
                  data-selected={selected || undefined}
                  tabIndex={index === grid.activeIndex ? 0 : -1}
                  style={{ top: index * rowHeight, height: rowHeight, gridTemplateColumns: grid.gridTemplate }}
                  onFocus={() => grid.setActiveIndex(index)}
                  onKeyDown={(e) => grid.handleItemKeyDown(e, index)}
                  onDoubleClick={() => onRowActivate?.(row)}
                  onContextMenu={(e) => {
                    if (e.defaultPrevented || !(e.target instanceof Element) || e.target.closest("input, textarea, [contenteditable=true]")) return;
                    e.stopPropagation();
                    e.preventDefault();
                    grid.setActiveIndex(index);
                    if (selectableRows && !selected && rowIndexInSorted >= 0) grid.selectRow(rowIndexInSorted, { toggle: false, range: false });
                    if (onRowContextMenu) {
                      onRowContextMenu(row, e);
                      return;
                    }
                    const cell = e.target.closest<HTMLElement>("[data-column-key]");
                    const column = cell && grid.columnByKey.get(cell.dataset.columnKey ?? "");
                    if (!cell || !column) return;
                    const text = column.editValue?.(row) ?? cell.textContent ?? "";
                    if (text.length === 0 && !column.editable) return;
                    grid.setActiveColumnKey(column.key);
                    cellMenu.openAtPoint({ rowId: id, key: column.key, text, editable: !!column.editable }, e);
                  }}
                  onClick={(e) => {
                    grid.setActiveIndex(index);
                    if (!selectableRows || rowIndexInSorted < 0) return;
                    grid.selectRow(rowIndexInSorted, { toggle: e.metaKey || e.ctrlKey, range: e.shiftKey });
                  }}
                >
                  {selectable && (
                    <div className="sp-datagrid-cell sp-datagrid-cell--select" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => grid.selectRow(rowIndexInSorted, { toggle: true })}
                        aria-label={t("Select row {id}", { id })}
                      />
                    </div>
                  )}
                  {grid.visibleColumns.map((column) => {
                    const editing = grid.editingCell?.rowId === id && grid.editingCell.columnKey === column.key;
                    return (
                      <div
                        key={column.key}
                        className={["sp-datagrid-cell", cellClassName?.(row, column.key)].filter(Boolean).join(" ")}
                        title={editing ? undefined : cellTitle?.(row, column.key)}
                        data-align={column.align ?? "left"}
                        data-column-key={column.key}
                        data-active={(rowActive && grid.activeCellKey === column.key) || undefined}
                        data-editing={editing || undefined}
                        onClick={() => grid.setActiveColumnKey(column.key)}
                        onDoubleClick={(e) => {
                          if (!column.editable) return;
                          e.stopPropagation();
                          grid.startEdit(id, column.key);
                        }}
                      >
                        {editing ? (
                          column.renderEdit ? (
                            column.renderEdit(
                              row,
                              (value, move) => grid.commitEdit(row, column.key, value, move),
                              grid.cancelEdit,
                              grid.editingCell?.initial
                            )
                          ) : (
                            <input
                              className="sp-datagrid-cell-editor"
                              autoFocus
                              defaultValue={
                                grid.editingCell?.initial ??
                                column.editValue?.(row) ??
                                String((row as Record<string, unknown>)[column.key] ?? "")
                              }
                              onFocus={(e) => {
                                // Started by typing: keep the typed character, caret after it.
                                const end = e.currentTarget.value.length;
                                if (grid.editingCell?.initial !== undefined) e.currentTarget.setSelectionRange(end, end);
                                else e.currentTarget.select();
                              }}
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                              onBlur={(e) => grid.commitEdit(row, column.key, e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                const value = (e.target as HTMLInputElement).value;
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  grid.commitEdit(row, column.key, value, "down");
                                } else if (e.key === "Tab" && cellNavigation) {
                                  e.preventDefault();
                                  grid.commitEdit(row, column.key, value, e.shiftKey ? "prev" : "next");
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  grid.cancelEdit();
                                }
                              }}
                            />
                          )
                        ) : column.render ? (
                          column.render(row)
                        ) : (
                          (row as Record<string, ReactNode>)[column.key]
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {grid.summaryColumns.length > 0 && (
        <div className="sp-datagrid-footer" style={{ gridTemplateColumns: grid.gridTemplate }}>
          {selectable && <div className="sp-datagrid-footercell sp-datagrid-footercell--select" />}
          {grid.visibleColumns.map((column) => (
            <div className="sp-datagrid-footercell" key={column.key} data-align={column.align ?? "left"}>
              {column.summary && column.summaryValue ? formatAggregate(column, grid.footerAggregates[column.key] ?? 0) : ""}
            </div>
          ))}
        </div>
      )}

      <ContextMenu
        target={cellMenu.target}
        items={cellMenu.target ? [
          { label: t("Copy"), disabled: !cellMenu.target.node.text, onSelect: () => { void navigator.clipboard.writeText(cellMenu.target!.node.text).catch(() => {}); } },
          ...(cellMenu.target.node.editable ? [{ label: t("Edit…"), onSelect: () => grid.startEdit(cellMenu.target!.node.rowId, cellMenu.target!.node.key) }] : []),
        ] : []}
        onClose={cellMenu.close}
      />
      <ContextMenu
        target={grid.gridMenu.target && grid.gridMenu.target.mode === "viewport" ? { mode: "viewport", x: grid.gridMenu.target.x, y: grid.gridMenu.target.y } : null}
        onClose={grid.gridMenu.close}
        items={buildDataGridMenuItems(grid.gridMenu.target?.node ?? null, grid)}
      />
    </div>
  );
}
