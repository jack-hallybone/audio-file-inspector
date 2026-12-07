// Stages the site into dist/, then writes the service worker with every shipped file's digest.
import { createHash } from "node:crypto";
import { cp, readFile, readdir, rm, writeFile } from "node:fs/promises";

const OUT = "dist";

await rm(OUT, { recursive: true, force: true });
// src/ becomes dist/ itself (not nested), because cp only nests under an existing destination — creating dist fresh flattens it.
await cp("src", OUT, { recursive: true });
// THIRD-PARTY-NOTICES.md ships too — a notice only a repository reader can find has not actually been given.
await cp("THIRD-PARTY-NOTICES.md", `${OUT}/THIRD-PARTY-NOTICES.md`);

// What the worker keeps offline: the page, its scripts, styles and icons. Paths use "/" whatever the build machine's separator.
const precached = (path) =>
  ["index.html", "manifest.webmanifest", "THIRD-PARTY-NOTICES.md"].includes(
    path,
  ) ||
  /^[^/]+\.(?:js|css)$/u.test(path) ||
  /^icons\/.+\.(?:svg|png)$/u.test(path);
const files = (await readdir(OUT, { recursive: true }))
  .map((path) => path.split("\\").join("/"))
  .filter(precached)
  .sort();

// A digest per file, checked by the worker each time it serves one: github.io is a shared origin, so any project's page there can rewrite this app's cache, and bytes that no longer match are never served.
const entries = [];
let size = 0;
for (const url of files) {
  const bytes = await readFile(`${OUT}/${url}`);
  size += bytes.length;
  entries.push({
    url,
    sha256: createHash("sha256").update(bytes).digest("base64"),
  });
}

const PLACEHOLDER = "const PRECACHE = [];";
const template = await readFile("sw/sw.js", "utf8");
if (template.split(PLACEHOLDER).length !== 2) {
  throw new Error(`sw/sw.js must contain "${PLACEHOLDER}" exactly once.`);
}
// Written after the digests are taken, so the worker never lists itself.
await writeFile(
  `${OUT}/sw.js`,
  // A function replacement, so no `$` in the JSON is read as a pattern.
  template.replace(
    PLACEHOLDER,
    () => `const PRECACHE = ${JSON.stringify(entries)};`,
  ),
);
console.log(`${OUT}/sw.js: precaches ${entries.length} files, ${size} bytes`);
