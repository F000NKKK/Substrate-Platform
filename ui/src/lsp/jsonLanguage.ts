import type { SchemaConfiguration } from "vscode-json-languageservice";
import { toCompletions, toOffset } from "./convert";
import type { LanguageIntelligenceProvider, LanguageRequest } from "./languageIntelligence";
import { uriFromPath } from "./uri";

const loadService = () => import("vscode-json-languageservice");

/** Built-in JSON analysis. Hosts can associate schemas; the editor never fetches a document's schema URL. */
export function jsonLanguageProvider(path: string, schemas: SchemaConfiguration[] = []): LanguageIntelligenceProvider {
  const create = async () => {
    const { getLanguageService, TextDocument } = await loadService();
    const service = getLanguageService({
      clientCapabilities: { textDocument: { completion: { completionItem: { documentationFormat: ["markdown", "plaintext"] } } } },
    });
    service.configure({ schemas });
    return { service, TextDocument };
  };
  let instance: ReturnType<typeof create> | undefined;
  const uri = uriFromPath(path);
  const parse = async ({ text, offset }: LanguageRequest) => {
    const { service, TextDocument } = await (instance ??= create());
    const document = TextDocument.create(uri, "json", 0, text);
    return { service, document, position: document.positionAt(offset), parsed: service.parseJSONDocument(document) };
  };
  return {
    triggers: ['"', ":", "{", "[", ","],
    async complete(request) {
      const doc = request.view.state.doc;
      const { service, document, position, parsed } = await parse(request);
      if (request.signal.aborted) return null;
      const result = await service.doComplete(document, position, parsed);
      return toCompletions(doc, result, request.wordStart, request.offset, undefined, () => request.view.state);
    },
    async hover(request) {
      const doc = request.view.state.doc;
      const { service, document, position, parsed } = await parse(request);
      const result = await service.doHover(document, position, parsed);
      if (!result) return null;
      return {
        from: result.range ? toOffset(doc, result.range.start) : request.offset,
        to: result.range ? toOffset(doc, result.range.end) : request.offset,
        contents: result.contents,
      };
    },
  };
}
