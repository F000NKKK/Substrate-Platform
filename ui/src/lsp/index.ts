// Language servers through the host plugin (feature `lsp`): the host's
// commands, one shared session per root and language, and the editor's
// extension for a file.

export { tauriLspHost, languageFor } from "./lspHost";
export type { ClientAction, LanguageInfo, LspHost, LspHostNames, LspNotification, LspOutput } from "./lspHost";
export { LspSession, lspSession, useLspSession, stopLspSessions, activeLspSessions } from "./lspSession";
export { lspExtension, CHANGE_DEBOUNCE_MS } from "./lspExtension";
export { uriFromPath, pathFromUri } from "./uri";

export { hoverDocumentation } from "./hoverDocumentation";
export { documentationLanguageAliases } from "./documentationCode";
export { languageIntelligence, languageCompletionSource, canFindReferences, findReferences, canRenameSymbol, renameSymbol, canGoToTypeDefinition, canGoToImplementation, goToTypeDefinition, goToImplementation, canCodeActions, showCodeActions, canFormat, formatLanguageDocument } from "./languageIntelligence";
export type { LanguageIntelligenceProvider, LanguageRequest, CompletionRequest, ReferenceRequest, FormattingResult } from "./languageIntelligence";
export { completionSymbolIcon, languageSymbolTheme, languageSymbols, showLanguageSymbols, symbolDocumentationAt } from "./languageSymbols";
export type { SymbolRange, SymbolRole } from "./languageSymbols";
export { utf8LanguageProvider, utf8SymbolRanges } from "./utf8Language";
export type { ByteCompletion, ByteSemanticToken } from "./utf8Language";

export type { LanguageSignature, SignatureRequest } from "./signatureHelp";

export { RenameHost, RenamePreviewPanel } from "./RenamePreviewPanel";
export { RENAME_PREVIEW_PANEL } from "./renameDockStore";

export { prepareSessionFileRename } from "./lspExtension";
export type { FileMove } from "./fileOperations";
export { renameProjectEntry } from "./projectFileRename";

export { DocumentSymbolOutline } from "./DocumentSymbolOutline";
export { documentSymbolProvider } from "./languageIntelligence";
export type { DocumentSymbol, DocumentSymbolProvider } from "./documentSymbols";

export { searchWorkspaceSymbols, workspaceSymbolHits, isWorkspaceType } from "./workspaceSymbols";
export type { WorkspaceSymbolHit, WorkspaceSymbolSearchResult, WorkspaceSymbolSession } from "./workspaceSymbols";
export { documentSymbolIcon } from "./documentSymbols";
export { HierarchyHost, HierarchyPanel } from "./HierarchyPanel";
export { HIERARCHY_PANEL } from "./hierarchyDockStore";
export { canShowHierarchy, showHierarchy } from "./languageIntelligence";
export type { HierarchyDirection } from "./hierarchy";
export { previewWorkspaceCleanup, prepareWorkspaceCleanup } from "./projectCleanup";
