// The offline copy: build.mjs fills PRECACHE with every shipped file's SHA-256 and writes the result to dist/sw.js.

// github.io is one origin shared with every project published there, and Cache Storage is origin-wide: any page on it can rewrite this cache. So a cached file is served only while its bytes still match this build's digest; anything else is dropped and fetched again, which turns a tampered cache from a lasting takeover into nothing.

// Replaced by build.mjs, which fails the build unless it finds this exact line once.
const PRECACHE = [];

// Every name this worker writes carries the package name, and it deletes only names with its own prefix.
const PREFIX = "audio-file-inspector-precache-";
// One cache per build, named for its digests, so a new worker never writes into the cache the current one is serving from.
const BUILD = PRECACHE.map((entry) => entry.sha256).join("");
let cacheName = null;
async function ownCache() {
  cacheName ??= `${PREFIX}${(await sha256(new TextEncoder().encode(BUILD))).slice(0, 16)}`;
  return cacheName;
}

// The worker's own folder is the app: sw.js sits at the root of what it serves.
const BASE = new URL("./", self.location.href);
const BY_PATH = new Map(PRECACHE.map((entry) => [entry.url, entry]));

async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return btoa(String.fromCharCode(...digest));
}

// Fetched past the HTTP cache, and checked before it is stored: a deploy caught halfway serves a mix of two builds, and installing that would pin it.
async function fetchVerified(entry) {
  const response = await fetch(new URL(entry.url, BASE), { cache: "reload" });
  if (!response.ok) return null;
  const body = await response.arrayBuffer();
  if ((await sha256(body)) !== entry.sha256) return null;
  return new Response(body, {
    headers: { "Content-Type": response.headers.get("Content-Type") ?? "" },
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const name = await ownCache();
      const cache = await caches.open(name);
      try {
        await Promise.all(
          PRECACHE.map(async (entry) => {
            const response = await fetchVerified(entry);
            if (!response) throw new Error(`${entry.url} is not this build`);
            await cache.put(new URL(entry.url, BASE), response);
          }),
        );
      } catch (error) {
        // A half-filled cache is never left behind; the next update check tries again.
        await caches.delete(name);
        throw error;
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = await ownCache();
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== keep) await caches.delete(name);
      }
    })(),
  );
});

async function respond(entry, request) {
  const url = new URL(entry.url, BASE);
  const cache = await caches.open(await ownCache());
  const hit = await cache.match(url);
  if (hit) {
    const body = await hit.arrayBuffer();
    if ((await sha256(body)) === entry.sha256)
      return new Response(body, { headers: hit.headers });
    // Not this build's bytes: never served, and not left for next time.
    await cache.delete(url);
  }
  // Refilled only with bytes that match, so a tampered entry heals once the network answers.
  const fresh = await fetchVerified(entry).catch(() => null);
  if (fresh) {
    await cache.put(url, fresh.clone());
    return fresh;
  }
  return fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname))
    return;
  let path = url.pathname.slice(BASE.pathname.length);
  // A navigation to the app's root is the app; this app has no routes, so any other navigation goes to the network and a bad link gets the server's real 404.
  if (request.mode === "navigate" && path === "") path = "index.html";
  const entry = BY_PATH.get(path);
  if (entry) event.respondWith(respond(entry, request));
});

// Only a window of this app may ask a waiting worker to take over (see applyWaitingUpdate in src/main.js); a sibling project's page on the same origin can reach this worker too.
self.addEventListener("message", (event) => {
  const from = event.source;
  if (
    event.data?.type === "SKIP_WAITING" &&
    from?.type === "window" &&
    from.url.startsWith(BASE.href)
  )
    self.skipWaiting();
});
