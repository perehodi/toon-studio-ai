import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
const root = resolve("dist");
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    ).replace(/^\/toon-studio-ai\//, "/");
    const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    if (!file.startsWith(root + "/")) throw Error();
    res.setHeader(
      "content-type",
      { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" }[
        extname(file)
      ] || "application/octet-stream",
    );
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/toon-studio-ai/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
await mkdir("test-results", { recursive: true });
try {
  for (const width of [375, 390, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      isMobile: width < 500,
    });
    await context.addInitScript(() => {
      window.said = [];
      window.canvasText = [];
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          cancel() {},
          getVoices() {
            return [];
          },
          speak(u) {
            window.said.push(u.text);
          },
        },
      });
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text;
        }
      };
      CanvasRenderingContext2D.prototype.fillText = function (text) {
        window.canvasText.push(text);
      };
    });
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(
      () => document.querySelector("#visualStatus").textContent.length > 0,
    );
    assert.equal(await page.locator("#characters .bibleItem").count(), 0);
    assert.equal(await page.locator("#locations .bibleItem").count(), 0);
    await page
      .locator("#prompt")
      .fill(
        "Ледяной мост исчезает.\nПутник: «Стой! Где мост?» Он останавливается.\nРассказчик: Наступила тишина.",
      );
    const draftText = await page.locator("#prompt").inputValue();
    await page.reload();
    await page.waitForFunction(
      () => document.querySelector("#visualStatus").textContent.length > 0,
    );
    assert.equal(await page.locator("#prompt").inputValue(), draftText);
    await page.locator("#generateBtn").click();
    assert.equal(await page.locator("[data-shot]").count(), 3);
    await page.locator("#play").click();
    assert.deepEqual(await page.evaluate(() => window.said), []);
    await page.locator("#stop").click();
    await page.locator('[data-shot="1"]').click();
    assert.equal(
      await page.locator('[data-s="description"]').inputValue(),
      "Он останавливается.",
    );
    await page.locator("#play").click();
    assert.deepEqual(await page.evaluate(() => window.said), [
      "Стой! Где мост?",
    ]);
    await page.locator("#stop").click();
    await page.locator('[data-shot="1"]').click();
    await page.locator('[data-s="text"]').fill("Новая реплика");
    await page.locator('[data-s="text"]').dispatchEvent("change");
    assert.equal(await page.locator("#approveSpeech").isChecked(), false);
    await page.locator("#approveSpeech").check();
    // Manual procedural controls still work, but never activate by parsing a voice.
    await page
      .locator('[data-ci="0"][data-field="visualStatus"]')
      .selectOption("procedural");
    await page.locator("[data-cast]").check();
    await page.locator('[data-s="actor"]').selectOption({ index: 1 });
    await page.locator('[data-s="action"]').selectOption("wave");
    await page.locator("#newLocation").click();
    await page.locator('[data-s="location"]').selectOption({ index: 1 });
    await page.locator("#newProp").click();
    await page.locator("#clone").click();
    assert.equal(await page.locator("[data-shot]").count(), 4);
    await page.locator("[data-cast]").uncheck();
    await page.locator('[data-shot="1"]').click();
    assert.equal(await page.locator("[data-cast]").isChecked(), true);
    await page.locator("#aspect").selectOption("9:16");
    assert.equal(await page.locator("#screen").getAttribute("width"), "540");
    await page.locator("#save").click();
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("toon-studio-v6")),
    );
    await page.reload();
    await page.waitForFunction(
      () => document.querySelectorAll("[data-shot]").length === 4,
    );
    assert.deepEqual(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem("toon-studio-v6")),
      ),
      saved,
    );
    await page.locator("#prompt").fill("Фиолетовый океан поднимается в небо.");
    await page.locator("#generateBtn").click();
    assert.equal(await page.locator("#characters .bibleItem").count(), 0);
    assert.equal(await page.locator("#locations .bibleItem").count(), 0);
    assert.equal(await page.locator('[data-s="text"]').inputValue(), "");
    await page.locator("#history").selectOption(saved.id);
    await page.locator("#restoreProject").click();
    assert.equal(await page.locator("[data-shot]").count(), 4);
    assert.equal(await page.locator("#prompt").inputValue(), saved.prompt);
    const download = page.waitForEvent("download");
    await page.locator("#download").click();
    assert.equal(
      (await download).suggestedFilename(),
      "toon-studio-project.json",
    );
    const before = await page.evaluate(() =>
      localStorage.getItem("toon-studio-v6"),
    );
    page.once("dialog", (d) => d.accept());
    await page.locator("#file").setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":99}'),
    });
    assert.equal(
      await page.evaluate(() => localStorage.getItem("toon-studio-v6")),
      before,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(await page.evaluate(() => window.canvasText), []);
    await page.screenshot({
      path: `test-results/editor-${width}.png`,
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${width}px: speech, editing, scene cast, manual animation, portrait, history, reload, JSON, no subtitles/overflow/errors`,
    );
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
