// Run: npm run test:lsp-refresh; Playwright must be resolvable via NODE_PATH.
// REFRESH_SHOTS=dir saves the actual editor before, during and after refresh.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createServer } from "vite";

const { chromium }=createRequire(import.meta.url)("playwright");
const server=await createServer({server:{host:"127.0.0.1",port:0}});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.REFRESH_BROWSER_EXECUTABLE,args:["--no-sandbox"]});
  const shots=process.env.REFRESH_SHOTS;
  if(shots)await mkdir(shots,{recursive:true});
  const page=await browser.newPage({viewport:{width:980,height:600}});
  await page.goto(new URL("e2e/lsp-refresh.html",server.resolvedUrls.local[0]).href);
  const labels=()=>page.locator(".cm-lsp-code-lens-link").allTextContents();
  const geometry=()=>page.locator(".cm-line, .cm-lsp-code-lens").evaluateAll(nodes=>nodes.map(node=>{
    const {y,height}=node.getBoundingClientRect();return [y,height];
  }));
  await page.waitForFunction(()=>document.querySelectorAll(".cm-lsp-code-lens-link").length===2
    && document.querySelectorAll(".cm-language-symbol-method").length===2
    && document.querySelector(".cm-lsp-inlay-hint")?.textContent===": i32");
  const before=await geometry();
  assert.deepEqual(await labels(),["References: 2","References: 3"]);
  if(shots)await page.screenshot({path:join(shots,"before.png")});
  const stale=await page.locator(".cm-lsp-code-lens-link").first().elementHandle();
  await page.evaluate(()=>window.refreshProbe.edit());
  await page.waitForFunction(()=>window.refreshProbe.waiting()===3);
  assert.deepEqual(await labels(),["References: …","References: …"]);
  assert.equal(await page.locator(".cm-lsp-code-lens-link:disabled").count(),2);
  assert.equal(await page.locator(".cm-lsp-inlay-hint").textContent(),": i32");
  assert.equal(await page.locator(".cm-language-symbol-method").count(),2);
  assert.deepEqual(await geometry(),before);
  await stale.evaluate(node=>node.click());
  assert.equal(await page.evaluate(()=>window.refreshProbe.actions()),0);
  if(shots)await page.screenshot({path:join(shots,"pending.png")});
  await page.evaluate(()=>window.refreshProbe.release());
  await page.waitForFunction(()=>document.querySelector(".cm-lsp-code-lens-link")?.textContent==="References: 6"
    && document.querySelector(".cm-lsp-inlay-hint")?.textContent===": i64");
  assert.deepEqual(await labels(),["References: 6","References: 7"]);
  assert.equal(await page.locator(".cm-lsp-code-lens-link:disabled").count(),0);
  assert.deepEqual(await geometry(),before);
  if(shots)await page.screenshot({path:join(shots,"after.png")});
  await page.evaluate(()=>window.refreshProbe.scroll());
  await page.waitForFunction(()=>window.refreshProbe.scrollTop()>100);
  await page.waitForTimeout(100);
  const scroll=await page.evaluate(()=>window.refreshProbe.scrollTop());
  const scrolledGeometry=await geometry();
  if(shots)await page.screenshot({path:join(shots,"scrolled.png")});
  assert.equal(await page.evaluate(()=>window.refreshProbe.format()),"applied");
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>window.refreshProbe.scrollTop()),scroll);
  assert.deepEqual(await geometry(),scrolledGeometry);
  if(shots)await page.screenshot({path:join(shots,"formatted.png")});
  await page.evaluate(()=>window.refreshProbe.refactor());
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>window.refreshProbe.scrollTop()),scroll);
  assert.deepEqual(await geometry(),scrolledGeometry);
  if(shots)await page.screenshot({path:join(shots,"refactored.png")});
  console.log("PASS: whole-document format and refactor retain scrolled viewport geometry");
  console.log("PASS: all editor line and CodeLens row y/height positions remained identical");
  console.log(JSON.stringify(before));
} finally { await browser?.close(); await server.close(); }
