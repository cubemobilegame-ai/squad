// Testy reguł Firestore na emulatorze (limity dropów i wiadomości). Uruchamiane w GitHub Actions.
import fs from "fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, writeBatch, serverTimestamp, Timestamp, updateDoc, getDoc, deleteDoc, deleteField } from "firebase/firestore";

const src = fs.readFileSync("firestore.rules", "utf8");
let fails = 0;
const ok = (n) => console.log("  ✓", n);
const bad = (n, e) => { fails++; console.log("  ✗", n, String(e).slice(0, 200)); };
const check = async (n, p) => { try { await p; ok(n); } catch (e) { bad(n, e); } };
const day = () => +new Date().toISOString().slice(0, 10).replace(/-/g, "");
const old = () => Timestamp.fromMillis(Date.now() - 60000);

async function env(enforce) {
  const rules = enforce ? src : src.replace("function enforce() { return true; }", "function enforce() { return false; }");
  if (!enforce && rules === src) throw new Error("brak enforce()");
  return initializeTestEnvironment({ projectId: "demo-squad-" + (enforce ? "on" : "off"), firestore: { rules, host: "127.0.0.1", port: 8080 } });
}
const G = { firebase: { sign_in_provider: "google.com" } };
const dropData = (u, pub) => ({ code: "abc", hostId: u, title: "Test", ...(pub ? { public: true } : {}), expiresAt: Timestamp.fromMillis(Date.now() + 864e5), startsAt: Timestamp.fromMillis(Date.now() + 36e5) });
async function seed(t, fn) { await t.withSecurityRulesDisabled(async (c) => fn(c.firestore())); }
async function createDrop(db, u, code, pub, lim) {
  const b = writeBatch(db); b.set(doc(db, "drops", code), { ...dropData(u, pub), code });
  b.set(doc(db, "users", u, "lim", "d"), { at: serverTimestamp(), day: day(), n: lim.n, pub: lim.pub }); return b.commit();
}
async function sendMsg(db, u, code) {
  const b = writeBatch(db); b.set(doc(db, "drops", code, "messages", "m" + Math.random().toString(36).slice(2)), { authorId: u, nickname: "x", text: "hej", createdAt: serverTimestamp() });
  b.set(doc(db, "users", u, "lim", "m"), { at: serverTimestamp() }); return b.commit();
}

console.log("— enforce = false (faza 1: tylko liczniki, nic nie blokuje)");
{
  const t = await env(false); await t.clearFirestore();
  await seed(t, async (d) => { await setDoc(doc(d, "users", "u1"), { pub16: true, nickname: "A" }); });
  const db = t.authenticatedContext("u1", G).firestore();
  await check("drop + licznik: OK", assertSucceeds(createDrop(db, "u1", "d1", false, { n: 1, pub: 0 })));
  await check("drop bez licznika: OK (jeszcze nie wymuszamy)", assertSucceeds(setDoc(doc(db, "drops", "d2"), dropData("u1", false))));
  await check("data > 400 dni: ODMOWA", assertFails(setDoc(doc(db, "drops", "d3"), { ...dropData("u1", false), expiresAt: Timestamp.fromMillis(Date.now() + 500 * 864e5) })));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "d1", "participants", "u1"), { uid: "u1", status: "in", nickname: "A" }); });
  await check("wiadomość + licznik: OK", assertSucceeds(sendMsg(db, "u1", "d1")));
  await check("wiadomość bez licznika: OK", assertSucceeds(setDoc(doc(db, "drops", "d1", "messages", "zz"), { authorId: "u1", nickname: "x", text: "hej", createdAt: serverTimestamp() })));
  await check("licznik z cudzym uid: ODMOWA", assertFails(setDoc(doc(db, "users", "u2", "lim", "m"), { at: serverTimestamp() })));
  await check("licznik z cofniętym n: ODMOWA", (async () => { await seed(t, async (d) => setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 5, pub: 1 })); await assertFails(setDoc(doc(db, "users", "u1", "lim", "d"), { at: serverTimestamp(), day: day(), n: 1, pub: 0 })); })());
  // --- bezpieczeństwo: kształt wiadomości, identyfikatory, uid członka, blokada ponownego dołączenia
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "d1", "participants", "u2"), { uid: "u2", status: "in", nickname: "B" }); await setDoc(doc(d, "drops", "d1", "messages", "vz"), { authorId: "u1", nickname: "A", text: "🎤 0:05", au: "data:audio/mp4;base64,AAAA", ad: 5, createdAt: Timestamp.now() }); await setDoc(doc(d, "drops", "d1", "messages", "tx"), { authorId: "u1", nickname: "A", text: "hej", createdAt: Timestamp.now() }); });
  const dbL = t.authenticatedContext("u2", G).firestore();
  await check("odsłuchanie głosówki (lp.<własne uid>): OK", assertSucceeds(updateDoc(doc(dbL, "drops", "d1", "messages", "vz"), { "lp.u2": true })));
  await check("odsłuchanie za kogoś innego: ODMOWA", assertFails(updateDoc(doc(dbL, "drops", "d1", "messages", "vz"), { "lp.u1": true })));
  await check("lp na zwykłej wiadomości: ODMOWA", assertFails(updateDoc(doc(dbL, "drops", "d1", "messages", "tx"), { "lp.u2": true })));
  await check("lp z wartością inną niż true: ODMOWA", assertFails(updateDoc(doc(dbL, "drops", "d1", "messages", "vz"), { "lp.u2": "x" })));
  await check("wiadomość z obcym polem r (XSS): ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "x1"), { authorId: "u1", nickname: "x", text: "hej", r: { u9: "<img src=x onerror=alert(1)>" }, createdAt: serverTimestamp() })));
  await check("wiadomość z datą klienta zamiast serwera: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "x2"), { authorId: "u1", nickname: "x", text: "hej", createdAt: Timestamp.fromMillis(1) })));
  await check("karta dropa z kodem ze znakami specjalnymi: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "x3"), { authorId: "u1", nickname: "x", text: "🔥 x", drop: { code: "');alert(1);//", title: "t" }, createdAt: serverTimestamp() })));
  await check("wiadomość głosowa: OK", assertSucceeds(setDoc(doc(db, "drops", "d1", "messages", "au1"), { authorId: "u1", nickname: "x", text: "🎤", au: "data:audio/webm;codecs=opus;base64,AAAA", ad: 12, createdAt: serverTimestamp() })));
  await check("głosówka bez czasu: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "au2"), { authorId: "u1", nickname: "x", text: "🎤", au: "data:audio/webm;base64,AAAA", createdAt: serverTimestamp() })));
  await check("głosówka dłuższa niż 60 s: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "au3"), { authorId: "u1", nickname: "x", text: "🎤", au: "data:audio/webm;base64,AAAA", ad: 90, createdAt: serverTimestamp() })));
  await check("głosówka z nie-audio: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "au4"), { authorId: "u1", nickname: "x", text: "🎤", au: "data:text/html;base64,AAAA", ad: 5, createdAt: serverTimestamp() })));
  await check("głosówka za duża (>900 KB): ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "au5"), { authorId: "u1", nickname: "x", text: "🎤", au: "data:audio/webm;base64," + "A".repeat(900000), ad: 5, createdAt: serverTimestamp() })));
  await check("zdjęcie w czacie: OK", assertSucceeds(setDoc(doc(db, "drops", "d1", "messages", "ph1"), { authorId: "u1", nickname: "x", text: "📷 Zdjęcie", ph: "data:image/jpeg;base64,/9j/AAAA", pr: 1.5, pm: true, createdAt: serverTimestamp() })));
  await check("zdjęcie bez proporcji: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "ph2"), { authorId: "u1", nickname: "x", text: "📷", ph: "data:image/jpeg;base64,/9j/AAAA", createdAt: serverTimestamp() })));
  await check("zdjęcie nie-JPEG: ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "ph3"), { authorId: "u1", nickname: "x", text: "📷", ph: "data:image/svg+xml;base64,AAAA", pr: 1, createdAt: serverTimestamp() })));
  await check("zdjęcie za duże (>600 KB): ODMOWA", assertFails(setDoc(doc(db, "drops", "d1", "messages", "ph4"), { authorId: "u1", nickname: "x", text: "📷", ph: "data:image/jpeg;base64," + "A".repeat(600000), pr: 1, createdAt: serverTimestamp() })));
  await check("karta dropa ze zwykłym kodem: OK", assertSucceeds(setDoc(doc(db, "drops", "d1", "messages", "x4"), { authorId: "u1", nickname: "x", text: "🔥 x", drop: { code: "ABC123", title: "t" }, createdAt: serverTimestamp() })));
  await check("drop z identyfikatorem ze znakami specjalnymi: ODMOWA", assertFails(setDoc(doc(db, "drops", "a'b\"c"), dropData("u1", false))));
  await seed(t, async (d) => { await setDoc(doc(d, "groups", "g1"), { ownerId: "o1", name: "G" }); await setDoc(doc(d, "groups", "g1", "banned", "u2"), { at: 1 }); });
  const db2 = t.authenticatedContext("u2", G).firestore(), db3 = t.authenticatedContext("u3", G).firestore();
  await check("zablokowany nie dołączy ponownie: ODMOWA", assertFails(setDoc(doc(db2, "groups", "g1", "members", "u2"), { nickname: "B", uid: "u2" })));
  await check("inny użytkownik dołącza: OK", assertSucceeds(setDoc(doc(db3, "groups", "g1", "members", "u3"), { nickname: "C", uid: "u3" })));
  await check("członek z cudzym polem uid: ODMOWA", assertFails(setDoc(doc(db3, "groups", "g1", "members", "u3"), { nickname: "C", uid: "u1" })));
  await check("zwykły użytkownik nie zapisuje listy zablokowanych: ODMOWA", assertFails(setDoc(doc(db3, "groups", "g1", "banned", "u9"), { at: 1 })));
  await t.cleanup();
}

console.log("— enforce = true (faza 2: limity wymuszane)");
{
  const t = await env(true); await t.clearFirestore();
  await seed(t, async (d) => { await setDoc(doc(d, "users", "u1"), { pub16: true, nickname: "A" }); });
  const db = t.authenticatedContext("u1", G).firestore();
  await check("drop bez licznika: ODMOWA", assertFails(setDoc(doc(db, "drops", "e0"), dropData("u1", false))));
  await check("pierwszy drop z licznikiem: OK", assertSucceeds(createDrop(db, "u1", "e1", false, { n: 1, pub: 0 })));
  await check("drugi drop od razu (cooldown 10 s): ODMOWA", assertFails(createDrop(db, "u1", "e2", false, { n: 2, pub: 0 })));
  await seed(t, async (d) => setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 2, pub: 2 }));
  await check("trzeci publiczny: OK", assertSucceeds(createDrop(db, "u1", "e3", true, { n: 3, pub: 3 })));
  await seed(t, async (d) => setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 3, pub: 3 }));
  await check("czwarty publiczny: ODMOWA", assertFails(createDrop(db, "u1", "e4", true, { n: 4, pub: 4 })));
  await check("zwykły drop przy pub=3: OK", assertSucceeds(createDrop(db, "u1", "e5", false, { n: 4, pub: 3 })));
  await seed(t, async (d) => setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 20, pub: 0 }));
  await check("21. drop dnia: ODMOWA", assertFails(createDrop(db, "u1", "e6", false, { n: 21, pub: 0 })));
  await check("licznik zaniżony (oszustwo): ODMOWA", (async () => { await seed(t, async (d) => setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 20, pub: 0 })); await assertFails(createDrop(db, "u1", "e7", false, { n: 1, pub: 0 })); })());
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "f1"), { ...dropData("u1", false), code: "f1" }); await setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 3, pub: 2 }); });
  const flip = (lim) => { const b = writeBatch(db); b.update(doc(db, "drops", "f1"), { public: true }); if (lim) b.set(doc(db, "users", "u1", "lim", "d"), { at: serverTimestamp(), day: day(), n: 3, pub: lim }); return b.commit(); };
  await check("zmiana na publiczny bez licznika: ODMOWA", assertFails(flip(null)));
  await check("zmiana na publiczny z licznikiem (3. z 3): OK", assertSucceeds(flip(3)));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "f2"), { ...dropData("u1", false), code: "f2" }); await setDoc(doc(d, "users", "u1", "lim", "d"), { at: old(), day: day(), n: 3, pub: 3 }); });
  await check("zmiana na publiczny przy pub=3: ODMOWA", assertFails((async () => { const b = writeBatch(db); b.update(doc(db, "drops", "f2"), { public: true }); b.set(doc(db, "users", "u1", "lim", "d"), { at: serverTimestamp(), day: day(), n: 3, pub: 4 }); await b.commit(); })()));
  await check("zwykła edycja (bez zmiany na publiczny): OK", assertSucceeds(updateDoc(doc(db, "drops", "f2"), { hostAv: 3 })));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "e1", "participants", "u1"), { uid: "u1", status: "in", nickname: "A" }); await setDoc(doc(d, "users", "u1", "lim", "m"), { at: old() }); });
  await check("wiadomość z licznikiem: OK", assertSucceeds(sendMsg(db, "u1", "e1")));
  await check("druga wiadomość od razu (limit 1/s): ODMOWA", assertFails(sendMsg(db, "u1", "e1")));
  await check("wiadomość bez licznika: ODMOWA", assertFails(setDoc(doc(db, "drops", "e1", "messages", "qq"), { authorId: "u1", nickname: "x", text: "hej", createdAt: serverTimestamp() })));
  await t.cleanup();
}
// ---- statystyki dla twórcy (presence / act / adm) ----
{
  const t = await env(true); await t.clearFirestore();
  const u1 = t.authenticatedContext("u1", G).firestore(), u2 = t.authenticatedContext("u2", G).firestore();
  const adm = t.authenticatedContext("a1", { email: "cubemobilegame@gmail.com", email_verified: true, firebase: { sign_in_provider: "google.com" } }).firestore();
  const fake = t.authenticatedContext("a2", { email: "cubemobilegame@gmail.com", email_verified: false, firebase: { sign_in_provider: "password" } }).firestore();
  const P = { pf: "ios", g: false, lang: "pl", v: "1.1.0" };
  await check("ust: własny wpis (create): OK", assertSucceeds(setDoc(doc(u1, "ust", "u1"), { ...P, fs: serverTimestamp(), ls: serverTimestamp() })));
  await check("ust: cudzy wpis: ODMOWA", assertFails(setDoc(doc(u1, "ust", "u2"), { ...P, fs: serverTimestamp(), ls: serverTimestamp() })));
  await check("ust: update ls: OK", assertSucceeds(updateDoc(doc(u1, "ust", "u1"), { ...P, ls: serverTimestamp() })));
  await check("ust: zmiana fs: ODMOWA", assertFails(setDoc(doc(u1, "ust", "u1"), { ...P, fs: serverTimestamp(), ls: serverTimestamp() })));
  await check("ust: obca platforma: ODMOWA", assertFails(updateDoc(doc(u1, "ust", "u1"), { ...P, pf: "tv", ls: serverTimestamp() })));
  await check("ust: dodatkowe pole: ODMOWA", assertFails(updateDoc(doc(u1, "ust", "u1"), { ...P, x: 1, ls: serverTimestamp() })));
  await check("ust: odczyt przez zwykłego użytkownika: ODMOWA", assertFails(getDoc(doc(u2, "ust", "u1"))));
  await check("ust: odczyt przez właściciela: ODMOWA", assertFails(getDoc(doc(u1, "ust", "u1"))));
  await check("ust: odczyt przez admina: OK", assertSucceeds(getDoc(doc(adm, "ust", "u1"))));
  await check("ust: odczyt przez nieweryfikowany e-mail: ODMOWA", assertFails(getDoc(doc(fake, "ust", "u1"))));
  await check("act: własny dzień: OK", assertSucceeds(setDoc(doc(u1, "act", "u1_2026-11-21"), { u: "u1", d: "2026-11-21", pf: "android" })));
  await check("act: złe id: ODMOWA", assertFails(setDoc(doc(u1, "act", "u2_2026-11-21"), { u: "u1", d: "2026-11-21", pf: "android" })));
  await check("act: update (nadpisanie): ODMOWA", assertFails(setDoc(doc(u1, "act", "u1_2026-11-21"), { u: "u1", d: "2026-11-21", pf: "ios" })));
  await check("act: usunięcie własnego: OK", assertSucceeds(deleteDoc(doc(u1, "act", "u1_2026-11-21"))));
  await check("adm: zapis tylko admin", assertFails(setDoc(doc(u1, "adm", "downloads"), { ios: 5 })));
  await check("adm: zapis admina: OK", assertSucceeds(setDoc(doc(adm, "adm", "downloads"), { ios: 5 })));
  await t.cleanup();
}
console.log("— @nazwa (handles / hfind)");
{
  const t = await env(true); await t.clearFirestore();
  const u1 = t.authenticatedContext("u1", G).firestore(), u2 = t.authenticatedContext("u2", G).firestore();
  const guest = t.authenticatedContext("g1", { firebase: { sign_in_provider: "anonymous" } }).firestore();
  const claim = (db, uid, h) => { const b = writeBatch(db); b.set(doc(db, "handles", h), { uid, at: serverTimestamp() }); b.set(doc(db, "users", uid), { handle: h }, { merge: true }); return b.commit(); };
  await check("@nazwa: rezerwacja: OK", assertSucceeds(claim(u1, "u1", "kuba.w")));
  await check("@nazwa: zajęta przez kogoś innego: ODMOWA", assertFails(claim(u2, "u2", "kuba.w")));
  await check("@nazwa: druga nazwa dla tego samego konta: ODMOWA", assertFails(claim(u1, "u1", "kuba2")));
  await check("@nazwa: zła składnia: ODMOWA", assertFails(claim(u2, "u2", "Ab")));
  await check("@nazwa: zarezerwowane słowo: ODMOWA", assertFails(claim(u2, "u2", "admin")));
  await check("@nazwa: gość: ODMOWA", assertFails(claim(guest, "g1", "gosc123")));
  await check("@nazwa: cudzy uid w rezerwacji: ODMOWA", assertFails(claim(u2, "u1", "inna.nazwa")));
  await check("@nazwa: zmiana handle w profilu: ODMOWA", assertFails(updateDoc(doc(u1, "users", "u1"), { handle: "nowa.nazwa" })));
  await check("@nazwa: sprawdzenie dostępności (get): OK", assertSucceeds(getDoc(doc(u2, "handles", "kuba.w"))));
  await check("hfind: wpis właściciela: OK", assertSucceeds(setDoc(doc(u1, "hfind", "kuba.w"), { h: "kuba.w", uid: "u1", nick: "Kuba", av: 3 })));
  await check("hfind: wpis cudzej nazwy: ODMOWA", assertFails(setDoc(doc(u2, "hfind", "kuba.w"), { h: "kuba.w", uid: "u2", nick: "Kuba", av: 3 })));
  await check("hfind: odczyt przez gościa: ODMOWA", assertFails(getDoc(doc(guest, "hfind", "kuba.w"))));
  await check("hfind: odczyt przez zalogowanego: OK", assertSucceeds(getDoc(doc(u2, "hfind", "kuba.w"))));
  await check("hfind: wpis z polem nl (ksywka do szukania): OK", assertSucceeds(setDoc(doc(u1, "hfind", "kuba.w"), { h: "kuba.w", uid: "u1", nick: "Kuba", nl: "kuba", av: 3 })));
  await check("hfind: nl za długie: ODMOWA", assertFails(setDoc(doc(u1, "hfind", "kuba.w"), { h: "kuba.w", uid: "u1", nick: "Kuba", nl: "x".repeat(31), av: 3 })));
  await check("hfind: usunięcie (wyłączenie wyszukiwania): OK", assertSucceeds(deleteDoc(doc(u1, "hfind", "kuba.w"))));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "d9"), dropData("u1", false)); await setDoc(doc(d, "drops", "d9", "participants", "u1"), { uid: "u1", nickname: "Kuba", status: "in" }); await setDoc(doc(d, "drops", "d9", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); });
  await check("wiadomość z własną @nazwą: OK", assertSucceeds((() => { const b = writeBatch(u1); b.set(doc(u1, "drops", "d9", "messages", "h1"), { authorId: "u1", nickname: "Kuba", h: "kuba.w", text: "hej", createdAt: serverTimestamp() }); b.set(doc(u1, "users", "u1", "lim", "m"), { at: serverTimestamp() }); return b.commit(); })()));
  await check("wiadomość z cudzą @nazwą: ODMOWA", assertFails((() => { const b = writeBatch(u2); b.set(doc(u2, "drops", "d9", "messages", "h2"), { authorId: "u2", nickname: "Ola", h: "kuba.w", text: "hej", createdAt: serverTimestamp() }); b.set(doc(u2, "users", "u2", "lim", "m"), { at: serverTimestamp() }); return b.commit(); })()));
  // „Ustalmy razem": głosy na dni i ustawienie terminu przez uczestnika
  const u3 = t.authenticatedContext("u3", G).firestore();
  const fitD = { ...dropData("u1", false), code: "fz", fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() + 864e5 } };
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "fz"), fitD); await setDoc(doc(d, "drops", "fz", "participants", "u1"), { uid: "u1", nickname: "Kuba", status: "in" }); await setDoc(doc(d, "drops", "fz", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); await setDoc(doc(d, "drops", "nf"), { ...dropData("u1", false), code: "nf" }); await setDoc(doc(d, "drops", "nf", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); });
  await check("głos na dni: własny uczestnika: OK", assertSucceeds(setDoc(doc(u2, "drops", "fz", "votes", "u2"), { days: ["2026-12-04", "2026-12-05"], at: serverTimestamp() })));
  await check("głos na dni: za cudzą osobę: ODMOWA", assertFails(setDoc(doc(u2, "drops", "fz", "votes", "u1"), { days: ["2026-12-04"], at: serverTimestamp() })));
  await check("głos na dni: nie-uczestnik: ODMOWA", assertFails(setDoc(doc(u3, "drops", "fz", "votes", "u3"), { days: ["2026-12-04"], at: serverTimestamp() })));
  await check("głos na dni: drop bez zbierania terminu: ODMOWA", assertFails(setDoc(doc(u2, "drops", "nf", "votes", "u2"), { days: ["2026-12-04"], at: serverTimestamp() })));
  await check("głos na dni: odczyt przez uczestnika: OK", assertSucceeds(getDoc(doc(u2, "drops", "fz", "votes", "u2"))));
  await check("głos na dni: odczyt przez obcego: ODMOWA", assertFails(getDoc(doc(u3, "drops", "fz", "votes", "u2"))));
  await check("ustalenie terminu przez uczestnika (nie hosta): OK", assertSucceeds(updateDoc(doc(u2, "drops", "fz"), { startsAt: Timestamp.fromMillis(Date.now() + 5 * 864e5), expiresAt: Timestamp.fromMillis(Date.now() + 6 * 864e5), fit: deleteField(), fitDone: { n: 2, of: 2, tot: 2, day: "2026-12-04" } })));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "fy"), { ...dropData("u1", false), code: "fy", fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() } }); await setDoc(doc(d, "drops", "fy", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); });
  await check("przedłużenie zbierania (runda 2) przez uczestnika: OK", assertSucceeds(updateDoc(doc(u2, "drops", "fy"), { fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() + 864e5, r2: true } })));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "fr"), { ...dropData("u1", false), code: "fr", fitDone: { n: 2, of: 2, tot: 2, day: "2026-12-04", at: 1, f: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() + 864e5 } } }); await setDoc(doc(d, "drops", "fr", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); await setDoc(doc(d, "drops", "fq"), { ...dropData("u1", false), code: "fq", fitDone: { n: 2, of: 2, tot: 2, day: "2026-12-04", at: 1, f: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() - 1000 } } }); await setDoc(doc(d, "drops", "fq", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); });
  await check("zmiana zdania w ciągu 24 h przez obcego: ODMOWA", assertFails(updateDoc(doc(u3, "drops", "fr"), { fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: 1, ro: 1, by: "u3" }, fitDone: deleteField() })));
  await check("zmiana zdania po upływie 24 h: ODMOWA", assertFails(updateDoc(doc(u2, "drops", "fq"), { fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() - 1000, ro: 1, by: "u2" }, fitDone: deleteField() })));
  await check("zmiana zdania w ciągu 24 h przez uczestnika: OK", (async () => { const snap = await getDoc(doc(u2, "drops", "fr")); const f = snap.data().fitDone.f; return assertSucceeds(updateDoc(doc(u2, "drops", "fr"), { fit: { ...f, ro: Date.now(), by: "u2" }, fitDone: deleteField() })); })());
  await check("drugie przedłużenie: ODMOWA", assertFails(updateDoc(doc(u2, "drops", "fy"), { fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() + 2 * 864e5, r2: true } })));
  await seed(t, async (d) => { await setDoc(doc(d, "drops", "fw"), { ...dropData("u1", false), code: "fw", fit: { from: "2026-12-01", to: "2026-12-21", h: 19, m: 0, until: Date.now() } }); await setDoc(doc(d, "drops", "fw", "participants", "u2"), { uid: "u2", nickname: "Ola", status: "in" }); });
  await check("przedłużenie z podmianą zakresu dni: ODMOWA", assertFails(updateDoc(doc(u2, "drops", "fw"), { fit: { from: "2026-12-01", to: "2027-03-21", h: 19, m: 0, until: Date.now() + 864e5, r2: true } })));
  await check("zmiana tytułu przez uczestnika: ODMOWA", assertFails(updateDoc(doc(u2, "drops", "nf"), { title: "Hack" })));
  await check("zmiana terminu przez uczestnika w dropie bez fit: ODMOWA", assertFails(updateDoc(doc(u2, "drops", "nf"), { startsAt: Timestamp.fromMillis(Date.now() + 5 * 864e5) })));
  await t.cleanup();
}
console.log(fails ? `\nBŁĘDY: ${fails}` : "\nWSZYSTKO OK");
process.exit(fails ? 1 : 0);
