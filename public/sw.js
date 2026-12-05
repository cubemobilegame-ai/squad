/* Squad – service worker: powiadomienia push (Firebase Cloud Messaging) + komunikat bez internetu */
/* kliknięcie w powiadomienie: od razu właściwy czat / drop (ten handler jest przed Firebase, żeby to on decydował) */
self.addEventListener("notificationclick", (e) => {
  const d = e.notification.data || {}, F = d.FCM_MSG || {};
  let url = d.url || (F.data && F.data.url) || (F.fcmOptions && F.fcmOptions.link) || (F.notification && F.notification.click_action) || "/";
  try { const u = new URL(url, self.location.origin); url = u.origin === self.location.origin ? u.pathname + u.search + (/^#(map)$/.test(u.hash) ? u.hash : "") : "/"; } catch (x) { url = "/"; }
  e.stopImmediatePropagation();
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const c = list.find((w) => new URL(w.url).origin === self.location.origin);
    if (c) { c.postMessage({ type: "open", url }); return c.focus().catch(() => {}); }
    return self.clients.openWindow(url);
  }));
});
try {
  importScripts("/config.js");
  importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
  firebase.initializeApp(self.SQUAD_CONFIG);
  firebase.messaging(); // powiadomienia w tle pokazuje biblioteka Firebase (z linkiem do czatu / dropa)
} catch (e) {}
const SHELL = "squad-shell-v1", RUN = "squad-run-v1";
const SDKU = ["app", "auth", "firestore", "storage"].map((n) => "https://www.gstatic.com/firebasejs/10.12.2/firebase-" + n + ".js").concat(["/icon-192.png", "/favicon.png"]);
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(Promise.all([caches.open(SHELL).then((c) => c.addAll(["/", "/config.js"]).catch(() => {})), caches.open(RUN).then((c) => Promise.all(SDKU.map((u) => c.match(u).then((h) => h || fetch(u).then((r) => (r.ok || r.type === "opaque") && c.put(u, r)).catch(() => {}))))).catch(() => {})]).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("squad-") && k !== SHELL && k !== RUN).map((k) => caches.delete(k))))])));
const OFFLINE = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="background:#0b0b12;color:#fff;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h1>📡</h1><p>Brak internetu – Squad wróci, gdy złapiesz zasięg.</p></div>', { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
const sigOf = async (x) => { const t = await x.clone().text(); let h = t.length; for (let i = 0; i < t.length; i += 61) h = (h * 31 + t.charCodeAt(i)) | 0; return h; };
/* sprawdza, czy na serwerze jest nowsza wersja; jeśli tak – zapisuje ją i powiadamia WSZYSTKIE otwarte okna */
const chkNew = async (hit0) => { try {
  const c = await caches.open(SHELL), hit = hit0 || await c.match("/"), res = await fetch("/", { cache: "no-store" });
  if (!res.ok) return;
  const changed = !hit || (await sigOf(res)) !== (await sigOf(hit));
  await c.put("/", res.clone());
  if (changed && hit) { const cl = await self.clients.matchAll({ type: "window", includeUncontrolled: true }); cl.forEach((w) => w.postMessage({ type: "shellnew" })); }
} catch (x) {} };
self.addEventListener("message", (e) => { if (e.data && e.data.type === "chk") e.waitUntil(chkNew()); });
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (r.mode === "navigate") {
    const spa = u.origin === self.location.origin && (u.pathname === "/" || u.pathname === "/index.html" || /^\/(d|c)\//.test(u.pathname));
    const toCache = (res) => { if (res.ok && u.origin === self.location.origin && (u.pathname === "/" || u.pathname === "/index.html")) { const cp = res.clone(); caches.open(SHELL).then((c) => c.put("/", cp)); } return res; };
    const offline = () => caches.open(SHELL).then((c) => c.match("/")).then((m) => m || OFFLINE());
    if (spa) {
      /* start natychmiast z zapamiętanej wersji; nowszą pobieramy w tle (pojawi się przy następnym uruchomieniu albo od razu, jeśli appka dopiero się otwiera) */
      e.respondWith(caches.open(SHELL).then((c) => c.match("/")).then((hit) => {
        if (!hit) return fetch(r).then(toCache).catch(offline);
        e.waitUntil(chkNew(hit));
        return hit;
      }));
      return;
    }
    /* pozostałe strony: sieć najpierw, a bez internetu – ostatnia zapamiętana wersja */
    e.respondWith(fetch(r).then(toCache).catch(offline));
    return;
  }
  const same = u.origin === self.location.origin && /^\/(e|fonts|avatars|ph|st|js|splash|og)\/|^\/(config\.js|manifest\.json|favicon\.png|icon-\d+\.png|apple-touch-icon\.png)$/.test(u.pathname);
  const sdk = u.hostname === "www.gstatic.com" && /^\/firebasejs\//.test(u.pathname);
  if (!same && !sdk) return;
  /* pliki statyczne i biblioteki Firebase: z pamięci, w tle odświeżane */
  e.respondWith(caches.open(RUN).then((c) => c.match(r).then((hit) => {
    const net = fetch(r).then((res) => { if (res.ok || res.type === "opaque") c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  })));
});
