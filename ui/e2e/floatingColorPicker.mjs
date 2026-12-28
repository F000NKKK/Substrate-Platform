// Real browser regression, using the same optional Playwright dependency as
// the other UI visual tests. COLOR_PICKER_ENGINE=webkit runs WebKit instead
// of Chromium. COLOR_PICKER_SHOTS=dir saves the visual evidence.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createServer } from "vite";

const engine = process.env.COLOR_PICKER_ENGINE ?? "chromium";
assert(["chromium", "webkit"].includes(engine));
const playwright = createRequire(import.meta.url)("playwright");
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await playwright[engine].launch({
    executablePath: process.env.COLOR_PICKER_BROWSER_EXECUTABLE,
    ...(engine === "chromium" ? { args: ["--no-sandbox"] } : {}),
  });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => {
    window.nativeDragStarts = 0;
    document.addEventListener("dragstart", () => { window.nativeDragStarts += 1; }, true);
  });
  await page.goto(new URL("e2e/floating-color-picker.html", server.resolvedUrls.local[0]).href);
  const input = page.getByRole("textbox", { name: "Resource hex" });
  const button = page.getByRole("button", { name: "Pick resource color" });
  const dialog = page.getByRole("dialog", { name: "Pick resource color" });
  await input.focus();
  await input.selectText();
  await button.click();
  const original = await dialog.boundingBox();
  assert(original);
  await dialog.getByRole("button", { name: "Close" }).click();
  await dialog.waitFor({ state: "hidden" });
  const crop = { x: original.x, y: original.y, width: original.width, height: original.height };
  // Closing a floating dialog leaves the pointer on its old close button;
  // remove the underlying grid row's hover before recording its baseline.
  await page.mouse.move(1190, 790);
  const clean = await page.screenshot({ clip: crop, caret: "hide" });
  await input.selectText();
  await button.click();
  assert.equal(await dialog.count(), 1);
  const shots = process.env.COLOR_PICKER_SHOTS;
  if (shots) {
    await mkdir(shots, { recursive: true });
    await page.screenshot({ path: join(shots, "before.png"), caret: "hide" });
  }
  const selection = () => input.evaluate(node => ({
    text: window.getSelection()?.toString() ?? "",
    start: node.selectionStart, end: node.selectionEnd,
    focused: document.activeElement === node,
  }));
  const originalSelection = await selection();
  const header = await dialog.locator(".sp-color-picker-header").boundingBox();
  assert(header);
  const start = { x: header.x + 40, y: header.y + header.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  // First thrust moves further than a header's width; later moves must be
  // received continuously even outside its original viewport bounds.
  await page.mouse.move(start.x + 470, start.y + 100, { steps: 1 });
  await page.mouse.move(start.x + 600, start.y + 210, { steps: 18 });
  const moved = await dialog.boundingBox();
  assert(moved);
  assert.equal(moved.x, original.x + 600);
  assert.equal(moved.y, original.y + 210);
  assert.equal(await page.locator(".sp-color-wheel-canvas").count(), 1);
  assert.equal(await page.evaluate(() => window.nativeDragStarts), 0);
  assert.deepEqual(await selection(), originalSelection, "drag changed the focused cell selection");
  if (shots) await page.screenshot({ path: join(shots, "dragging.png"), caret: "hide" });
  await page.mouse.up();
  const restored = await page.screenshot({ clip: crop, caret: "hide" });
  if (shots) {
    await writeFile(join(shots, "clean-region.png"), clean);
    await writeFile(join(shots, "restored-region.png"), restored);
    await page.screenshot({ path: join(shots, "after.png"), caret: "hide" });
  }
  const pixelDifference = await page.evaluate(async ({ before, after }) => {
    async function pixels(encoded) {
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const a = await pixels(before);
    const b = await pixels(after);
    if (a.length !== b.length) throw new Error("picker region changed dimensions");
    let maximum = 0;
    for (let i = 0; i < a.length; i++) maximum = Math.max(maximum, Math.abs(a[i] - b[i]));
    return maximum;
  }, { before: clean.toString("base64"), after: restored.toString("base64") });
  // Hover/compositor antialiasing can differ by one rounding level; stale
  // color-wheel pixels or a shifted table would exceed this tolerance.
  assert(pixelDifference <= 2, `old picker region differs by ${pixelDifference} color levels`);
  await dialog.getByRole("button", { name: "Close" }).click();
  await dialog.waitFor({ state: "hidden" });
  console.log(`PASS: real pointer capture, no native drag/text selection or duplicated palette; old resource grid pixels restored (max channel delta ${pixelDifference}).`);
} finally {
  await browser?.close();
  await server.close();
}
