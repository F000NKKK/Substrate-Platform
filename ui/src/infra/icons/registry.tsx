import type { ComponentType } from "react";
import type { IconProps } from "./Icon";
import * as glyphs from "./glyphs";

export type IconComponent = ComponentType<IconProps>;

/** The platform's built-in glyph set, keyed by semantic name rather than component identity — this is what `<Icon name="..." />` resolves against by default. */
const defaultIcons: Record<string, IconComponent> = {
  window: glyphs.IconWindow,
  grid: glyphs.IconGrid,
  folder: glyphs.IconFolder,
  folderOpen: glyphs.IconFolderOpen,
  file: glyphs.IconFile,
  package: glyphs.IconPackage,
  download: glyphs.IconDownload,
  puzzle: glyphs.IconPuzzle,
  layers: glyphs.IconLayers,
  bell: glyphs.IconBell,
  chevronRight: glyphs.IconChevronRight,
  sliders: glyphs.IconSliders,
  list: glyphs.IconList,
  terminal: glyphs.IconTerminal,
  float: glyphs.IconFloat,
  settings: glyphs.IconSettings,
  pin: glyphs.IconPin,
  pinOff: glyphs.IconPinOff,
  close: glyphs.IconClose,
  palette: glyphs.IconPalette,
  minimize: glyphs.IconMinimize,
  maximize: glyphs.IconMaximize,
  restore: glyphs.IconRestore,
  plus: glyphs.IconPlus,
  trash: glyphs.IconTrash,
  more: glyphs.IconMore,
  split: glyphs.IconSplit,
  splitRows: glyphs.IconSplitRows,
  swap: glyphs.IconSwap,
  collapse: glyphs.IconCollapse,
  expand: glyphs.IconExpand,
  play: glyphs.IconPlay,
  pause: glyphs.IconPause,
  save: glyphs.IconSave,
  undo: glyphs.IconUndo,
  redo: glyphs.IconRedo,
  comment: glyphs.IconComment,
  format: glyphs.IconFormat,
  hotReload: glyphs.IconHotReload,
  restart: glyphs.IconRestart,
  stop: glyphs.IconStop,
  categorized: glyphs.IconCategorized,
  alphabetical: glyphs.IconAlphabetical,
  info: glyphs.IconInfo,
  error: glyphs.IconError,
  warning: glyphs.IconWarning,
  eye: glyphs.IconEye,
  eyeOff: glyphs.IconEyeOff,
  preview: glyphs.IconPreview,
  previewSide: glyphs.IconPreviewSide,
  code: glyphs.IconCode,
  lightbulb: glyphs.IconLightbulb,
  extract: glyphs.IconExtract,
  inline: glyphs.IconInline,
  hierarchy: glyphs.IconHierarchy,
  renameSymbol: glyphs.IconRenameSymbol,
  search: glyphs.IconSearch,
  branch: glyphs.IconBranch,
  arrowDown: glyphs.IconArrowDown,
  arrowUp: glyphs.IconArrowUp,
  replace: glyphs.IconReplace,
  replaceAll: glyphs.IconReplaceAll,
  fetch: glyphs.IconFetch,
  sync: glyphs.IconSync,
  minus: glyphs.IconMinus,
  check: glyphs.IconCheck,
  history: glyphs.IconHistory,
  stash: glyphs.IconStash,
  table: glyphs.IconTable,
  folderTable: glyphs.IconFolderTable,
  arrowLeft: glyphs.IconArrowLeft,
  arrowRight: glyphs.IconArrowRight,
  home: glyphs.IconHome,
  refresh: glyphs.IconRefresh,
  filter: glyphs.IconFilter,
  files: glyphs.IconFiles,
  locate: glyphs.IconLocate,
  link: glyphs.IconLink,
  properties: glyphs.IconProperties,
};

const globalOverrides: Record<string, IconComponent> = {};

/**
 * Registers or replaces one icon in the platform-wide registry — the way a
 * product swaps a built-in glyph, or adds its own domain-specific one, for
 * every `<Icon name="...">` in the app without forking this package's source.
 * For overrides scoped to one subtree instead of the whole app, use
 * `IconProvider` rather than this global registration.
 */
export function registerIcon(name: string, component: IconComponent): void {
  globalOverrides[name] = component;
}

/** Bulk form of `registerIcon`. */
export function registerIcons(icons: Record<string, IconComponent>): void {
  Object.assign(globalOverrides, icons);
}

/** Resolves a name through global overrides, then the built-in set. Returns undefined for an unknown name — `IconProvider`'s `<Icon>` also checks its own scoped overrides first. */
export function getRegisteredIcon(name: string): IconComponent | undefined {
  return globalOverrides[name] ?? defaultIcons[name];
}
