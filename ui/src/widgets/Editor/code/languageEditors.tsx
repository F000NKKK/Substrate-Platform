import { json } from "@codemirror/lang-json";
import { rust } from "@codemirror/lang-rust";
import { autoCloseTags, xmlLanguage as xmlSyntax } from "@codemirror/lang-xml";
import { useMemo } from "react";
import { jsonLanguageProvider } from "../../../lsp/jsonLanguage";
import { documentationLanguageAliases, inlineDocumentationContexts } from "../../../lsp/documentationCode";
import { documentationReferences, type DocumentationReference } from "../../../lsp/documentationLinks";
import { languageIntelligence } from "../../../lsp/languageIntelligence";
import { xmlLanguageProvider, type XmlSchema } from "../../../lsp/xmlLanguage";

export type { XmlSchema } from "../../../lsp/xmlLanguage";
import { java } from "@codemirror/lang-java";
import { markdown } from "@codemirror/lang-markdown";
import { StreamLanguage } from "@codemirror/language";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { groovy } from "@codemirror/legacy-modes/mode/groovy";
import { python } from "@codemirror/legacy-modes/mode/python";
import type { Extension } from "@codemirror/state";
import { fileTypeOf } from "../../../infra/fileTypes";
import { CodeEditor, type CodeEditorProps } from "./CodeEditor";
import { TextEditor, type TextEditorProps } from "./TextEditor";

// Every one of these "subclasses" a base editor the same way a language-aware
// editor would extend a base text-editing class in an OOP hierarchy — fixed
// language support, everything else (content sync, read-only, styling,
// breakpoints where applicable) inherited unchanged. New languages join by
// adding one more of these, not by touching `TextEditor`/`CodeEditor`
// themselves.
//
// Genuine programming-language editors compose `CodeEditor` (breakpoint
// gutter support); data/config/prose formats compose plain `TextEditor` —
// a JSON/YAML/TOML/Markdown/XML/properties file has no notion of a
// breakpoint, so their own contract simply doesn't offer one.
//
// Every `language` extension is built exactly once at module load, not
// inline in JSX: `TextEditor` reconfigures its CodeMirror view whenever the
// `language` prop's *identity* changes, and `json()`/`rust()`/... each
// return a brand new object on every call — calling them inline would
// trigger a pointless (re-highlighting) reconfigure on every single render.

export const jsonLanguage = json();
export const rustLanguage = rust();
export const xmlLanguage: Extension = [xmlSyntax, autoCloseTags];
const xmlIntelligence = xmlSchemaLanguage({ elements: [] });
export const javaLanguage = java();
export const markdownLanguage = markdown();
export const tomlLanguage = StreamLanguage.define(toml);
export const yamlLanguage = StreamLanguage.define(yaml);
export const shellLanguage = StreamLanguage.define(shell);
export const propertiesLanguage = StreamLanguage.define(properties);
export const groovyLanguage = StreamLanguage.define(groovy);
export const pythonLanguage = StreamLanguage.define(python);

export function PlainTextEditor(props: TextEditorProps) {
  return <TextEditor {...props} />;
}

/** A source editor that obtains its lexical grammar from the registered file type. */
export function RegisteredTextEditor(props: TextEditorProps) {
  const type = fileTypeOf(props.path);
  const extensions = useMemo(() => [
    ...(type?.extensions ?? []).map((name) => documentationLanguageAliases.of(name)),
    ...(props.extensions ?? []),
  ], [type, props.extensions]);
  return <TextEditor {...props} language={type?.language} extensions={extensions} />;
}


export type JsonEditorProps = TextEditorProps & { schemas?: Parameters<typeof jsonLanguageProvider>[1] };

export function JsonEditor({ path, schemas, ...props }: JsonEditorProps) {
  const language = useMemo(() => [jsonLanguage, languageIntelligence(jsonLanguageProvider(path, schemas))], [path, schemas]);
  return <TextEditor {...props} path={path} language={language} />;
}

const rustWithDocumentation = [
  rustLanguage,
  inlineDocumentationContexts.of({ prefix: "type DocFragment = ", suffix: ";" }),
  documentationReferences.of((tree) => {
  const links: DocumentationReference[] = [];
  tree.iterate({ enter(node) {
    if (node.name !== "macro_rules" || node.node.parent?.name !== "MacroDefinition") return;
    const bang = node.node.nextSibling;
    if (bang?.name === "!") links.push({
      from: node.from, to: bang.to,
      url: "https://doc.rust-lang.org/stable/reference/macros-by-example.html",
      title: "Rust Reference · Macros by Example",
    });
  } });
  return links;
  }),
];

export function RustEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} language={rustWithDocumentation} />;
}

export function XmlEditor(props: TextEditorProps) {
  return <TextEditor {...props} language={xmlIntelligence} />;
}

export function JavaEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} language={javaLanguage} />;
}

export function MarkdownEditor(props: TextEditorProps) {
  return <TextEditor {...props} language={markdownLanguage} />;
}

export function TomlEditor(props: TextEditorProps) {
  return <TextEditor {...props} language={tomlLanguage} />;
}

export function YamlEditor(props: TextEditorProps) {
  return <TextEditor {...props} language={yamlLanguage} />;
}

export function ShellEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} language={shellLanguage} />;
}

export function PropertiesTextEditor(props: TextEditorProps) {
  return <TextEditor {...props} language={propertiesLanguage} />;
}

export function GroovyEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} language={groovyLanguage} />;
}

export function PythonEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} language={pythonLanguage} />;
}

/** XML highlighting, auto-close and shared intelligence for one XML dialect. */
export function xmlSchemaLanguage(schema: XmlSchema): Extension {
  return [xmlLanguage, languageIntelligence(xmlLanguageProvider(schema))];
}

/** The syntax highlighting the language editors use for `path`'s kind of file (its `FileType.language`) — for a CodeMirror view outside them (a diff). `undefined` for plain text. */
export function languageForPath(path: string): Extension | undefined {
  return fileTypeOf(path)?.language;
}
