import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ThemeProvider } from "../../../infra/theme";
import { languageIntelligence } from "../../../lsp/languageIntelligence";
import { TextEditor, type TextEditorProps } from "./TextEditor";

it("renders current analyzer roles and removes them when the analyzer withdraws its result", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const parent = document.body.appendChild(document.createElement("div"));
  const root = createRoot(parent);
  const props: TextEditorProps = {
    path: "/workspace/example", content: "Type field", onChange() {},
    extensions: [languageIntelligence()],
  };
  const roles: TextEditorProps["semanticSnapshot"] = {
    text: props.content,
    ranges: [{ from: 0, to: 4, kind: "enum" }, { from: 5, to: 10, kind: "property" }],
  };
  const render = (semanticSnapshot?: TextEditorProps["semanticSnapshot"]) =>
    act(async () => root.render(createElement(ThemeProvider, null, createElement(TextEditor, { ...props, semanticSnapshot }))));
  try {
    await render({ ...roles, text: "Wrong text" });
    expect(parent.querySelector(".cm-language-symbol-enum")).toBeNull();
    await render(roles);
    expect(parent.querySelector(".cm-language-symbol-enum")?.textContent).toBe("Type");
    expect(parent.querySelector(".cm-language-symbol-property")?.textContent).toBe("field");
    await render();
    expect(parent.querySelector(".cm-language-symbol-enum")).toBeNull();
    expect(parent.querySelector(".cm-language-symbol-property")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    parent.remove();
    vi.unstubAllGlobals();
  }
});
