import { expect, it } from "vitest";
import { hoverDocumentation } from "./hoverDocumentation";

it("renders Markdown signatures and emphasis from Rust documentation", () => {
  const content = hoverDocumentation([
    { language: "rust", value: "fn increment(value: u32) -> u32" },
    { kind: "markdown", value: "Adds **one** to `value`." },
    { kind: "plaintext", value: "**literal**" },
  ]);
  expect(content.querySelector("pre code")?.textContent).toBe("fn increment(value: u32) -> u32");
  expect(content.querySelector("p strong")?.textContent).toBe("one");
  expect(content.querySelector("p code")?.textContent).toBe("value");
  expect(content.lastElementChild?.textContent).toBe("**literal**");
});

it("does not render workspace HTML, active links, or remote images", () => {
  const content = hoverDocumentation({ kind: "markdown", value:
    '<img src="https://invalid.test/x" onerror="boom()">\n\n[reference](https://invalid.test) ![image](https://invalid.test/image)',
  });
  expect(content.querySelector("a, img, script, [onerror]")).toBeNull();
  expect(content.textContent).toContain("reference");
});
