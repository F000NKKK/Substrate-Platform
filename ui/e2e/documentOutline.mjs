// Run: npm run test:document-outline (Playwright must be resolvable via NODE_PATH).
// OUTLINE_SHOTS=dir saves the actual UI; OUTLINE_BROWSER_EXECUTABLE selects a local Chromium.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await chromium.launch({ executablePath: process.env.OUTLINE_BROWSER_EXECUTABLE });
  const shots = process.env.OUTLINE_SHOTS;
  if (shots) await mkdir(shots, { recursive: true });

  for (const [width, height] of [[1360, 720], [900, 600]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await page.goto(new URL("e2e/document-outline.html", base).href);
      const title = page.locator(".sp-panel-surface-title");
      assert.equal(await title.textContent(), "Document structure");
      assert.equal(await title.evaluate(node => getComputedStyle(node).textTransform), "none");
      const rows = page.locator(".sp-tree-row");
      await rows.nth(4).waitFor();
      const labels = await rows.locator(".sp-document-symbol-label").allTextContents();
      assert.deepEqual(labels, ["example", "fn compute(value: i32) -> i32", "nested",
        "fn compute(left: i32, right: i32) -> i32", "fn last()"]);

      const selected = () => page.locator(".sp-tree-row[data-selected] .sp-document-symbol-label").allTextContents();
      const expectSelected = async label => {
        await page.waitForFunction(expected => [...document.querySelectorAll(".sp-tree-row[data-selected] .sp-document-symbol-label")]
          .map(node => node.textContent).join("|") === expected, label);
        assert.deepEqual(await selected(), label ? [label] : []);
      };
      const move = async (line, column) => page.evaluate(([line, column]) => window.outlineProbe.move(line, column), [line, column]);
      await move(3, 10);
      await expectSelected(labels[1]);
      await move(7, 15);
      await expectSelected(labels[3]);
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).focused, true);
      if (shots) await page.screenshot({ animations: "disabled", path: join(shots, `outline-${width}x${height}.png`) });

      // The tree is independently navigable and a manual selection doesn't move the caret.
      const head = (await page.evaluate(() => window.outlineProbe.state())).head;
      await rows.nth(1).click();
      await expectSelected(labels[1]);
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).head, head);
      await move(7, 16);
      await expectSelected(labels[3]);
      await rows.nth(2).locator(".sp-tree-chevron").click();
      await expectSelected(labels[2]);
      assert.equal(await rows.nth(2).getAttribute("aria-expanded"), "false");

      // Search opens matching paths temporarily. Case and multiple terms
      // address the exact overload rather than a sibling with the same name.
      const search = page.getByRole("textbox", { name: "Search document symbols" });
      await search.fill("missing symbol");
      await page.getByText("No matching document symbols.").waitFor();
      assert.equal(await rows.count(), 0);
      await search.fill("(");
      await page.waitForFunction(() => document.querySelector(".sp-document-symbol-match-count")?.textContent === "Matches: 3");
      await search.fill("compute RIGHT");
      await page.waitForFunction(() => document.querySelectorAll(".sp-tree-row").length === 3);
      assert.deepEqual(await rows.locator(".sp-document-symbol-label").allTextContents(), [labels[0], labels[2], labels[3]]);
      assert.equal(await page.locator(".sp-document-symbol-match-count").textContent(), "Matches: 1");
      assert.deepEqual(await rows.nth(2).locator(".sp-hl-match").allTextContents(), ["compute", "right"]);
      assert.equal(await rows.nth(1).getAttribute("aria-expanded"), "true");
      if (shots) await page.screenshot({ animations: "disabled", path: join(shots, `outline-search-${width}x${height}.png`) });
      await search.press("Enter");
      await expectSelected(labels[3]);
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).head,
        "mod example {\n    fn compute(value: i32) -> i32 {\n        value\n    }\n    mod nested {\n        fn compute".length);
      await search.click();
      await search.press("Escape");
      await page.waitForFunction(() => document.querySelectorAll(".sp-tree-row").length === 5);
      assert.equal(await rows.nth(2).getAttribute("aria-expanded"), "false");
      await expectSelected(labels[2]);
      await move(11, 0);
      await expectSelected("");
      await move(12, 4);
      await expectSelected(labels[4]);
      await page.waitForTimeout(250); // a mistaken debounce would have refetched by now
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).requests, 1);
      // Editing keeps the same visible tree and refuses old locations until
      // the new server snapshot arrives. Collapse state must survive refresh.
      await move(7, 16);
      await expectSelected(labels[2]);
      await page.evaluate(() => window.outlineProbe.insertPrefix());
      const outline = page.locator(".sp-document-symbol-outline");
      await page.waitForFunction(() => window.outlineProbe.state().pending);
      assert.equal(await outline.getAttribute("aria-busy"), "true");
      assert.deepEqual(await rows.locator(".sp-document-symbol-label").allTextContents(), labels);
      await expectSelected(labels[2]);
      const shiftedHead = (await page.evaluate(() => window.outlineProbe.state())).head;
      await search.fill("RIGHT");
      await search.press("Enter");
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).head, shiftedHead);
      await search.press("Escape");
      await rows.nth(1).dblclick();
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).head, shiftedHead);
      if (shots) await page.screenshot({ animations: "disabled", path: join(shots, `outline-refresh-${width}x${height}.png`) });
      await page.evaluate(() => window.outlineProbe.releaseRefresh());
      await page.waitForFunction(() => !document.querySelector(".sp-document-symbol-outline[aria-busy]"));
      await expectSelected(labels[2]);
      assert.equal(await rows.nth(2).getAttribute("aria-expanded"), "false");
      assert.equal((await page.evaluate(() => window.outlineProbe.state())).requests, 2);
      await rows.nth(1).dblclick();
      const expectedHead = await page.evaluate(() => window.outlineProbe.state().head);
      // A prepended newline shifts the selection of the first function by 1.
      assert.equal(expectedHead, "\nmod example {\n    fn compute".length);
      console.log(`ok ${width}x${height}: signatures, cursor, search, collapse, stale navigation guard and refresh`);
    } finally { await page.close(); }
  }
} finally {
  await browser?.close();
  await server.close();
}
