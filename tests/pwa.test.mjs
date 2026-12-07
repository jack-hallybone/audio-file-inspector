// The installed-app paths a browser tab never takes: the browser's install offer, and files the OS hands over through launchQueue.

//   node --test tests/pwa.test.mjs   (builds the site; needs playwright's chromium)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test, { after, before } from "node:test";

import { chromium } from "playwright";

import { buildWav } from "./fixtures.mjs";
import { serveBuiltSite } from "./site.mjs";

let site;
let browser;
let page;

before(async () => {
  site = await serveBuiltSite("pwa");
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
  // Stands in for the browser's launchQueue, which only an OS file launch of an installed app ever fills; the test plays the OS by calling the consumer.
  await page.addInitScript(() => {
    Object.defineProperty(window, "launchQueue", {
      configurable: true,
      value: {
        setConsumer(consumer) {
          window.__launch = consumer;
        },
      },
    });
  });
  await page.goto(site.url);
  await page.waitForFunction(() => typeof window.__launch === "function");
});

after(async () => {
  await browser?.close();
  await new Promise((closed) => site.close(closed));
});

test("a file the OS launches the app with is opened", async () => {
  const b64 = buildWav({ data: Buffer.alloc(8000) }).toString("base64");
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const file = new File([bytes], "launched.wav", { type: "audio/wav" });
    return window.__launch({
      files: [{ kind: "file", name: file.name, getFile: async () => file }],
    });
  }, b64);
  await page.waitForSelector("#player:not([hidden])");
  assert.equal(await page.textContent("#filename"), "launched.wav");
});

test("a launched file that cannot be read says so instead of doing nothing", async () => {
  await page.evaluate(() =>
    window.__launch({
      files: [
        {
          kind: "file",
          name: "locked.wav",
          getFile: async () => {
            throw new DOMException("denied", "NotAllowedError");
          },
        },
      ],
    }),
  );
  await page.waitForSelector("#toast.show");
  assert.match(await page.textContent("#toast"), /Couldn't read locked\.wav/u);
});

test("the install id is this app's own path, not the root every project on the origin shares", async () => {
  // The manifest spec resolves a relative id against start_url's ORIGIN, not the manifest's folder, so "./" named the github.io root, and every sibling app that did the same read as "already installed". Headless Chromium computes no app id, so the spec's rule is applied here at the deployed address.
  const DEPLOYED = "https://jack-hallybone.github.io/audio-file-inspector/";
  const manifestUrl = new URL("manifest.webmanifest", DEPLOYED);
  const manifest = JSON.parse(
    readFileSync(
      join(import.meta.dirname, "..", "src", "manifest.webmanifest"),
    ),
  );
  const startUrl = new URL(manifest.start_url, manifestUrl);
  const id = new URL(manifest.id, startUrl.origin);
  id.hash = "";
  assert.equal(id.href, DEPLOYED);
  assert.equal(startUrl.href, DEPLOYED);
});

test("the browser's own install offer is left to show, and the button appears too", async () => {
  const prevented = await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });
  assert.equal(prevented, false);
  await page.waitForSelector("#install-btn:not([hidden])");
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await page.waitForSelector("#install-btn", { state: "hidden" });
});
