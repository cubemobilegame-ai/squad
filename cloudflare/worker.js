// Squad – natychmiastowe powiadomienia push (Cloudflare Workers, plan darmowy).
// Aplikacja po wysłaniu wiadomości / odpowiedzi IN-LATE-OUT / dołączeniu do grupy / zmianie dropa woła POST /notify.
// Worker sprawdza token logowania Firebase, czyta dane z Firestore i wysyła powiadomienia przez Firebase Cloud Messaging.
// Sekret: FIREBASE_SA (cały plik JSON konta usługi Firebase).

const ORIGINS = ["https://squad-64cd5.web.app", "https://squad-64cd5.firebaseapp.com", "http://localhost:8766"];
const TX = {
  pl: { ask: (ti, w, p) => [`🕒 Będziesz na czas?`, `${ti} · start ${w}`], free: (n) => [n + " jest wolny dziś", "Zrobicie coś razem?"], sos: (n, ti, p) => ["🆘 " + n + " potrzebuje wsparcia", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Niespodzianka odsłonięta!", `${ti}: ${p} · start ${w}`], album: (ti) => ["📸 Drop wystartował!", `Wrzuć zdjęcie do albumu: ${ti}`], kreq: (n) => [`👋 ${n} chce dodać cię do kontaktów`, "Otwórz Squad, żeby przyjąć"], kacc: (n) => [`🤝 ${n} przyjmuje zaproszenie`, "Jesteście w kontaktach – łatwo zaprosicie się do dropów"], kinv: (n, ti, g) => [`👋 ${n} zaprasza cię ${g ? "do grupy" : "na drop"}`, ti], remind: (ti, w, p) => [`⏰ Za ok. godzinę: ${ti}`, `start ${w} · ${p}`], rjoin: (n) => `⚡ ${n} dołącza`, rleft: (n) => `👋 ${n} się wycofuje`, reply: (ti) => `odpowiedzi w dropie „${ti}”`, join: (n, g) => [`👋 ${n} dołącza do ekipy`, `grupa „${g}”`], change: (ti, w, p) => [`✏️ Zmiana w dropie „${ti}”`, `nowy plan: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} zakłada zrzutkę`, `${ti} · ${a} na osobę`], paid: (n, ti) => [`✅ ${n}: zapłacone`, `zrzutka · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: jednak nie zapłacone`, `zrzutka · ${ti}`], surprise: "niespodzianka 🎁" },
  en: { ask: (ti, w, p) => [`🕒 Will you be on time?`, `${ti} · starts ${w}`], free: (n) => [n + " is free today", "Want to do something together?"], sos: (n, ti, p) => ["🆘 " + n + " needs support", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Surprise revealed!", `${ti}: ${p} · starts ${w}`], album: (ti) => ["📸 The drop has started!", `Add a photo to the album: ${ti}`], kreq: (n) => [`👋 ${n} wants to add you`, "Open Squad to accept"], kacc: (n) => [`🤝 ${n} accepted your request`, "You're contacts now – inviting each other is easy"], kinv: (n, ti, g) => [`👋 ${n} invites you ${g ? "to a group" : "to a drop"}`, ti], remind: (ti, w, p) => [`⏰ In about an hour: ${ti}`, `starts ${w} · ${p}`], rjoin: (n) => `⚡ ${n} is in`, rleft: (n) => `👋 ${n} dropped out`, reply: (ti) => `replies to “${ti}”`, join: (n, g) => [`👋 ${n} joined the crew`, `group “${g}”`], change: (ti, w, p) => [`✏️ “${ti}” has changed`, `new plan: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} started a chip-in`, `${ti} · ${a} each`], paid: (n, ti) => [`✅ ${n} paid`, `chip-in · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: not paid after all`, `chip-in · ${ti}`], surprise: "surprise 🎁" },
  es: { ask: (ti, w, p) => [`🕒 ¿Llegarás a tiempo?`, `${ti} · empieza ${w}`], free: (n) => [n + " está libre hoy", "¿Hacemos algo juntos?"], sos: (n, ti, p) => ["🆘 " + n + " necesita apoyo", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 ¡Sorpresa revelada!", `${ti}: ${p} · empieza ${w}`], album: (ti) => ["📸 ¡El drop ha empezado!", `Sube una foto al álbum: ${ti}`], kreq: (n) => [`👋 ${n} quiere añadirte`, "Abre Squad para aceptar"], kacc: (n) => [`🤝 ${n} aceptó tu solicitud`, "Ya sois contactos"], kinv: (n, ti, g) => [`👋 ${n} te invita ${g ? "a un grupo" : "a un drop"}`, ti], remind: (ti, w, p) => [`⏰ En aproximadamente una hora: ${ti}`, `empieza ${w} · ${p}`], rjoin: (n) => `⚡ ${n} se apunta`, rleft: (n) => `👋 ${n} se baja`, reply: (ti) => `respuestas en «${ti}»`, join: (n, g) => [`👋 ${n} se une a la crew`, `grupo «${g}»`], change: (ti, w, p) => [`✏️ Cambio en «${ti}»`, `nuevo plan: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} abre un bote`, `${ti} · ${a} por persona`], paid: (n, ti) => [`✅ ${n} ha pagado`, `bote · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: al final no ha pagado`, `bote · ${ti}`], surprise: "sorpresa 🎁" },
  de: { ask: (ti, w, p) => [`🕒 Kommst du pünktlich?`, `${ti} · Start ${w}`], free: (n) => [n + " ist heute frei", "Habt ihr Lust auf etwas zusammen?"], sos: (n, ti, p) => ["🆘 " + n + " braucht Unterstützung", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Überraschung enthüllt!", `${ti}: ${p} · Start ${w}`], album: (ti) => ["📸 Der Drop läuft!", `Lade ein Foto ins Album hoch: ${ti}`], kreq: (n) => [`👋 ${n} will dich hinzufügen`, "Öffne Squad zum Annehmen"], kacc: (n) => [`🤝 ${n} hat angenommen`, "Ihr seid jetzt Kontakte"], kinv: (n, ti, g) => [`👋 ${n} lädt dich ${g ? "in eine Gruppe" : "zu einem Drop"} ein`, ti], remind: (ti, w, p) => [`⏰ In ca. einer Stunde: ${ti}`, `Start ${w} · ${p}`], rjoin: (n) => `⚡ ${n} ist dabei`, rleft: (n) => `👋 ${n} ist raus`, reply: (ti) => `Antworten zu „${ti}“`, join: (n, g) => [`👋 ${n} ist jetzt in der Crew`, `Gruppe „${g}“`], change: (ti, w, p) => [`✏️ „${ti}“ wurde geändert`, `neuer Plan: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} startet eine Kasse`, `${ti} · ${a} pro Person`], paid: (n, ti) => [`✅ ${n} hat bezahlt`, `Kasse · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: doch nicht bezahlt`, `Kasse · ${ti}`], surprise: "Überraschung 🎁" },
  fr: { ask: (ti, w, p) => [`🕒 Tu seras à l’heure ?`, `${ti} · début ${w}`], free: (n) => [n + " est libre aujourd'hui", "On fait quelque chose ensemble ?"], sos: (n, ti, p) => ["🆘 " + n + " a besoin de soutien", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Surprise dévoilée !", `${ti} : ${p} · début ${w}`], album: (ti) => ["📸 Le drop a commencé !", `Ajoute une photo à l'album : ${ti}`], kreq: (n) => [`👋 ${n} veut t'ajouter`, "Ouvre Squad pour accepter"], kacc: (n) => [`🤝 ${n} a accepté`, "Vous êtes maintenant contacts"], kinv: (n, ti, g) => [`👋 ${n} t'invite ${g ? "dans un groupe" : "à un drop"}`, ti], remind: (ti, w, p) => [`⏰ Dans environ une heure : ${ti}`, `début ${w} · ${p}`], rjoin: (n) => `⚡ ${n} participe`, rleft: (n) => `👋 ${n} se désiste`, reply: (ti) => `réponses à « ${ti} »`, join: (n, g) => [`👋 ${n} rejoint la team`, `groupe « ${g} »`], change: (ti, w, p) => [`✏️ « ${ti} » a changé`, `nouveau plan : ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} lance une cagnotte`, `${ti} · ${a} par personne`], paid: (n, ti) => [`✅ ${n} a payé`, `cagnotte · ${ti}`], unpaid: (n, ti) => [`↩️ ${n} : finalement pas payé`, `cagnotte · ${ti}`], surprise: "surprise 🎁" },
  it: { ask: (ti, w, p) => [`🕒 Sarai puntuale?`, `${ti} · inizio ${w}`], free: (n) => [n + " è libero oggi", "Facciamo qualcosa insieme?"], sos: (n, ti, p) => ["🆘 " + n + " ha bisogno di supporto", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Sorpresa svelata!", `${ti}: ${p} · inizio ${w}`], album: (ti) => ["📸 Il drop è iniziato!", `Aggiungi una foto all'album: ${ti}`], kreq: (n) => [`👋 ${n} vuole aggiungerti`, "Apri Squad per accettare"], kacc: (n) => [`🤝 ${n} ha accettato`, "Ora siete contatti"], kinv: (n, ti, g) => [`👋 ${n} ti invita ${g ? "in un gruppo" : "a un drop"}`, ti], remind: (ti, w, p) => [`⏰ Tra circa un'ora: ${ti}`, `inizio ${w} · ${p}`], rjoin: (n) => `⚡ ${n} partecipa`, rleft: (n) => `👋 ${n} si ritira`, reply: (ti) => `risposte a «${ti}»`, join: (n, g) => [`👋 ${n} entra nella crew`, `gruppo «${g}»`], change: (ti, w, p) => [`✏️ «${ti}» è cambiato`, `nuovo piano: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} apre una cassa comune`, `${ti} · ${a} a persona`], paid: (n, ti) => [`✅ ${n} ha pagato`, `cassa comune · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: in realtà non ha pagato`, `cassa comune · ${ti}`], surprise: "sorpresa 🎁" },
  cs: { ask: (ti, w, p) => [`🕒 Přijdeš včas?`, `${ti} · začátek ${w}`], free: (n) => [n + " je dnes volný", "Podnikneme něco spolu?"], sos: (n, ti, p) => ["🆘 " + n + " potřebuje podporu", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Překvapení odhaleno!", `${ti}: ${p} · začátek ${w}`], album: (ti) => ["📸 Drop začal!", `Přidej fotku do alba: ${ti}`], kreq: (n) => [`👋 ${n} si tě chce přidat`, "Otevři Squad a přijmi"], kacc: (n) => [`🤝 ${n} přijal(a) žádost`, "Teď jste v kontaktech"], kinv: (n, ti, g) => [`👋 ${n} tě zve ${g ? "do skupiny" : "na drop"}`, ti], remind: (ti, w, p) => [`⏰ Asi za hodinu: ${ti}`, `začátek ${w} · ${p}`], rjoin: (n) => `⚡ ${n} se přidává`, rleft: (n) => `👋 ${n} odpadá`, reply: (ti) => `odpovědi na „${ti}“`, join: (n, g) => [`👋 ${n} se přidává k partě`, `skupina „${g}“`], change: (ti, w, p) => [`✏️ Změna v „${ti}“`, `nový plán: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} zakládá společnou kasu`, `${ti} · ${a} na osobu`], paid: (n, ti) => [`✅ ${n} zaplatil(a)`, `kasa · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: přece jen nezaplaceno`, `kasa · ${ti}`], surprise: "překvapení 🎁" },
  uk: { ask: (ti, w, p) => [`🕒 Ти будеш вчасно?`, `${ti} · початок ${w}`], free: (n) => [n + " вільний сьогодні", "Зробимо щось разом?"], sos: (n, ti, p) => ["🆘 " + n + " потрібна підтримка", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Сюрприз розкрито!", `${ti}: ${p} · початок ${w}`], album: (ti) => ["📸 Дроп розпочався!", `Додай фото в альбом: ${ti}`], kreq: (n) => [`👋 ${n} хоче додати тебе`, "Відкрий Squad, щоб прийняти"], kacc: (n) => [`🤝 ${n} прийняв(ла) запит`, "Тепер ви в контактах"], kinv: (n, ti, g) => [`👋 ${n} запрошує тебе ${g ? "в групу" : "на дроп"}`, ti], remind: (ti, w, p) => [`⏰ Приблизно за годину: ${ti}`, `початок ${w} · ${p}`], rjoin: (n) => `⚡ ${n} приєднується`, rleft: (n) => `👋 ${n} виходить`, reply: (ti) => `відповіді на «${ti}»`, join: (n, g) => [`👋 ${n} приєднується до компанії`, `група «${g}»`], change: (ti, w, p) => [`✏️ Зміна в «${ti}»`, `новий план: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} збирає гроші`, `${ti} · ${a} з людини`], paid: (n, ti) => [`✅ ${n}: сплачено`, ti], unpaid: (n, ti) => [`↩️ ${n}: все ж не сплачено`, `${ti}`], surprise: "сюрприз 🎁" },
  pt: { ask: (ti, w, p) => [`🕒 Vais chegar a horas?`, `${ti} · início ${w}`], free: (n) => [n + " está livre hoje", "Fazemos algo juntos?"], sos: (n, ti, p) => ["🆘 " + n + " precisa de apoio", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Surpresa revelada!", `${ti}: ${p} · início ${w}`], album: (ti) => ["📸 O drop começou!", `Adiciona uma foto ao álbum: ${ti}`], kreq: (n) => [`👋 ${n} quer adicionar-te`, "Abre o Squad para aceitar"], kacc: (n) => [`🤝 ${n} aceitou o teu pedido`, "Já são contactos – é fácil convidarem-se para drops"], kinv: (n, ti, g) => [`👋 ${n} convida-te ${g ? "para um grupo" : "para um drop"}`, ti], remind: (ti, w, p) => [`⏰ Daqui a cerca de uma hora: ${ti}`, `início ${w} · ${p}`], rjoin: (n) => `⚡ ${n} vai`, rleft: (n) => `👋 ${n} desistiu`, reply: (ti) => `respostas em “${ti}”`, join: (n, g) => [`👋 ${n} juntou-se à malta`, `grupo “${g}”`], change: (ti, w, p) => [`✏️ “${ti}” mudou`, `novo plano: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} abriu uma vaquinha`, `${ti} · ${a} por pessoa`], paid: (n, ti) => [`✅ ${n} pagou`, `vaquinha · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: afinal não pagou`, `vaquinha · ${ti}`], surprise: "surpresa 🎁" },
  ru: { ask: (ti, w, p) => [`🕒 Ты придёшь вовремя?`, `${ti} · старт ${w}`], free: (n) => [n + " сегодня свободен(а)", "Сделаем что-нибудь вместе?"], sos: (n, ti, p) => ["🆘 " + n + " нужна поддержка", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Сюрприз раскрыт!", `${ti}: ${p} · старт ${w}`], album: (ti) => ["📸 Дроп начался!", `Добавь фото в альбом: ${ti}`], kreq: (n) => [`👋 ${n} хочет добавить тебя`, "Открой Squad, чтобы принять"], kacc: (n) => [`🤝 ${n} принял(а) приглашение`, "Теперь вы в контактах – легко приглашать друг друга"], kinv: (n, ti, g) => [`👋 ${n} приглашает тебя ${g ? "в группу" : "на дроп"}`, ti], remind: (ti, w, p) => [`⏰ Примерно через час: ${ti}`, `старт ${w} · ${p}`], rjoin: (n) => `⚡ ${n} в деле`, rleft: (n) => `👋 ${n} выходит`, reply: (ti) => `ответы в «${ti}»`, join: (n, g) => [`👋 ${n} в команде`, `группа «${g}»`], change: (ti, w, p) => [`✏️ Изменения в «${ti}»`, `новый план: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} собирает деньги`, `${ti} · ${a} с человека`], paid: (n, ti) => [`✅ ${n}: оплачено`, ti], unpaid: (n, ti) => [`↩️ ${n}: всё же не оплачено`, `${ti}`], surprise: "сюрприз 🎁" },
  hu: { ask: (ti, w, p) => [`🕒 Időben érsz oda?`, `${ti} · kezdés ${w}`], free: (n) => [n + " ma szabad", "Csináljunk valamit együtt?"], sos: (n, ti, p) => ["🆘 " + n + " segítséget kér", ti + (p ? " · " + p : "")], reveal: (ti, w, p) => ["🎁 Kiderült a meglepetés!", `${ti}: ${p} · kezdés ${w}`], album: (ti) => ["📸 Elindult a drop!", `Tölts fel egy fotót az albumba: ${ti}`], kreq: (n) => [`👋 ${n} fel akar venni a kapcsolatai közé`, "Nyisd meg a Squadot az elfogadáshoz"], kacc: (n) => [`🤝 ${n} elfogadta a kérésed`, "Mostantól kapcsolatban vagytok – könnyen meghívhatjátok egymást"], kinv: (n, ti, g) => [`👋 ${n} meghív ${g ? "egy csoportba" : "egy dropra"}`, ti], remind: (ti, w, p) => [`⏰ Nagyjából egy óra múlva: ${ti}`, `kezdés ${w} · ${p}`], rjoin: (n) => `⚡ ${n} ott lesz`, rleft: (n) => `👋 ${n} kiszállt`, reply: (ti) => `válaszok: „${ti}”`, join: (n, g) => [`👋 ${n} csatlakozott a csapathoz`, `csoport: „${g}”`], change: (ti, w, p) => [`✏️ Változás: „${ti}”`, `új terv: ${w} · ${p}`], pot: (n, a, ti) => [`💸 ${n} közös kasszát indít`, `${ti} · ${a} fejenként`], paid: (n, ti) => [`✅ ${n} fizetett`, `közös kassza · ${ti}`], unpaid: (n, ti) => [`↩️ ${n}: mégsem fizetett`, `közös kassza · ${ti}`], surprise: "meglepetés 🎁" },
};
const ST = { in: "IN ⚡", out: "OUT" };

// ---------- narzędzia ----------
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = (s) => b64u(new TextEncoder().encode(s));

// ---------- odpowiedź „Będziesz na czas?” bezpośrednio z powiadomienia (bez uruchamiania aplikacji) ----------
const ASK_URL = "https://squad-push.cubemobilegame.workers.dev/ask";
async function askSig(env, str) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SA.private_key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return b64u(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(str))).slice(0, 32); }
const askTok = async (env, id, uid, exp) => `${id}.${uid}.${exp}.${await askSig(env, `${id}.${uid}.${exp}`)}`;
async function askParse(env, t) { const p = String(t || "").split("."); if (p.length !== 4) return null; const [id, uid, exp, sig] = p; if (!/^[A-Za-z0-9_]{3,40}$/.test(id) || !/^[A-Za-z0-9_-]{6,40}$/.test(uid) || !(+exp > Date.now())) return null; return (await askSig(env, `${id}.${uid}.${exp}`)) === sig ? { id, uid } : null; }
const AL = {
  pl: { in: "Na czas", late: "Spóźnię się", out: "Nie dotrę", lq: "O ile się spóźnisz?", sq: "Na pewno nie dotrzesz?", sd: "Zostaniesz wypisany z dropa i z jego czatu.", yes: "Tak, wypisz mnie", back: "Wróć", mi: "✅ Będę na czas", ml: (n) => `🐢 Spóźnię się ok. ${n} min`, mo: "👋 Nie dotrę", done: "Zapisane ✓" },
  en: { in: "On time", late: "Running late", out: "Can’t make it", lq: "How late will you be?", sq: "Are you sure you can’t make it?", sd: "You’ll be removed from the drop and its chat.", yes: "Yes, remove me", back: "Back", mi: "✅ I’ll be on time", ml: (n) => `🐢 Running late, about ${n} min`, mo: "👋 Can’t make it", done: "Saved ✓" },
  es: { in: "A tiempo", late: "Llegaré tarde", out: "No llego", lq: "¿Cuánto tarde llegarás?", sq: "¿Seguro que no llegas?", sd: "Te quitaremos del drop y de su chat.", yes: "Sí, quítame", back: "Volver", mi: "✅ Llegaré a tiempo", ml: (n) => `🐢 Llego tarde, unos ${n} min`, mo: "👋 No llego", done: "Guardado ✓" },
  de: { in: "Pünktlich", late: "Komme später", out: "Schaffe es nicht", lq: "Wie spät kommst du?", sq: "Wirklich nicht dabei?", sd: "Du wirst aus dem Drop und seinem Chat entfernt.", yes: "Ja, entfernen", back: "Zurück", mi: "✅ Ich bin pünktlich", ml: (n) => `🐢 Ich komme ca. ${n} Min. später`, mo: "👋 Ich schaffe es nicht", done: "Gespeichert ✓" },
  fr: { in: "À l’heure", late: "En retard", out: "Je ne viens pas", lq: "De combien seras-tu en retard ?", sq: "Tu es sûr de ne pas venir ?", sd: "Tu seras retiré du drop et de son chat.", yes: "Oui, retirez-moi", back: "Retour", mi: "✅ Je serai à l’heure", ml: (n) => `🐢 Je serai en retard d’environ ${n} min`, mo: "👋 Je ne viens pas", done: "Enregistré ✓" },
  it: { in: "In orario", late: "Farò tardi", out: "Non ce la faccio", lq: "Di quanto farai tardi?", sq: "Sicuro di non venire?", sd: "Verrai rimosso dal drop e dalla sua chat.", yes: "Sì, rimuovimi", back: "Indietro", mi: "✅ Sarò puntuale", ml: (n) => `🐢 Farò tardi, circa ${n} min`, mo: "👋 Non ce la faccio", done: "Salvato ✓" },
  cs: { in: "Včas", late: "Zpozdím se", out: "Nedorazím", lq: "O kolik se zpozdíš?", sq: "Opravdu nedorazíš?", sd: "Budeš odebrán z dropu a jeho chatu.", yes: "Ano, odeber mě", back: "Zpět", mi: "✅ Přijdu včas", ml: (n) => `🐢 Zpozdím se asi o ${n} min`, mo: "👋 Nedorazím", done: "Uloženo ✓" },
  uk: { in: "Вчасно", late: "Запізнюся", out: "Не прийду", lq: "На скільки запізнишся?", sq: "Точно не прийдеш?", sd: "Тебе буде видалено з дропу та його чату.", yes: "Так, видалити", back: "Назад", mi: "✅ Буду вчасно", ml: (n) => `🐢 Запізнюся приблизно на ${n} хв`, mo: "👋 Не прийду", done: "Збережено ✓" },
  pt: { in: "A horas", late: "Vou atrasar-me", out: "Não vou", lq: "Quanto vais atrasar-te?", sq: "Tens a certeza de que não vais?", sd: "Serás removido do drop e do respetivo chat.", yes: "Sim, remover-me", back: "Voltar", mi: "✅ Vou chegar a horas", ml: (n) => `🐢 Vou atrasar-me cerca de ${n} min`, mo: "👋 Não vou", done: "Guardado ✓" },
  ru: { in: "Вовремя", late: "Опоздаю", out: "Не приду", lq: "Насколько опоздаешь?", sq: "Точно не придёшь?", sd: "Тебя уберут из дропа и его чата.", yes: "Да, убрать", back: "Назад", mi: "✅ Буду вовремя", ml: (n) => `🐢 Опоздаю примерно на ${n} мин`, mo: "👋 Не приду", done: "Сохранено ✓" },
  hu: { in: "Időben", late: "Késni fogok", out: "Nem jövök", lq: "Mennyit fogsz késni?", sq: "Biztos, hogy nem jössz?", sd: "Eltávolítunk a dropból és a chatjéből.", yes: "Igen, töröljetek", back: "Vissza", mi: "✅ Időben ott leszek", ml: (n) => `🐢 Kb. ${n} percet késem`, mo: "👋 Nem jövök", done: "Mentve ✓" },
};
const askL = (lang) => AL[lang] || AL.en;
const askActs = (l) => [["in", l.in], ["late", l.late], ["out", l.out]];
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const cut = (s, n = 110) => { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const json = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json", ...h } });

// ---------- weryfikacja tokenu logowania Firebase ----------
let JWKS = null, JWKS_AT = 0;
async function verifyIdToken(tok, pid) {
  const [h, p, sig] = tok.split(".");
  const head = JSON.parse(new TextDecoder().decode(fromB64u(h))), pay = JSON.parse(new TextDecoder().decode(fromB64u(p)));
  const now = Date.now() / 1000;
  if (pay.aud !== pid || pay.iss !== `https://securetoken.google.com/${pid}` || !pay.sub || pay.exp < now - 60 || pay.iat > now + 300) throw new Error("token");
  if (!JWKS || Date.now() - JWKS_AT > 36e5) { JWKS = (await (await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")).json()).keys; JWKS_AT = Date.now(); }
  const jwk = JWKS.find((k) => k.kid === head.kid); if (!jwk) throw new Error("kid");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64u(sig), new TextEncoder().encode(h + "." + p));
  if (!ok) throw new Error("sig");
  return pay.sub;
}

// ---------- token dostępu konta usługi (Firestore + FCM) ----------
let ACC = null, ACC_EXP = 0;
async function access(sa) {
  if (ACC && Date.now() < ACC_EXP) return ACC;
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim)));
  const r = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${head}.${claim}.${sig}` })).json();
  if (!r.access_token) throw new Error("oauth " + JSON.stringify(r).slice(0, 200));
  ACC = r.access_token; ACC_EXP = Date.now() + 50 * 60e3; return ACC;
}

// ---------- Firestore (REST) ----------
const val = (v) => v == null ? null : "stringValue" in v ? v.stringValue : "integerValue" in v ? +v.integerValue : "doubleValue" in v ? v.doubleValue : "booleanValue" in v ? v.booleanValue
  : "timestampValue" in v ? Date.parse(v.timestampValue) : "nullValue" in v ? null : "mapValue" in v ? obj(v.mapValue.fields || {}) : "arrayValue" in v ? (v.arrayValue.values || []).map(val) : null;
// UWAGA: id dokumentu zawsze po rozwinięciu danych ({ ...dane, id }), żeby pole „id” z bazy nie podmieniło tożsamości
const obj = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, val(v)]));
function fs(env) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.PID}/databases/(default)/documents/`;
  const H = async () => ({ Authorization: "Bearer " + (await access(env.SA)) });
  return {
    get: async (path) => { const r = await fetch(base + path, { headers: await H() }); if (!r.ok) return null; const d = await r.json(); return { ...obj(d.fields), id: d.name.split("/").pop(), _ut: d.updateTime }; },
    list: async (path) => { const r = await fetch(base + path + "?pageSize=300", { headers: await H() }); if (!r.ok) return []; const d = await r.json(); return (d.documents || []).map((x) => ({ ...obj(x.fields), id: x.name.split("/").pop() })); },
    patch: async (path, kv, ut) => { const f = {}; for (const k in kv) f[k] = typeof kv[k] === "boolean" ? { booleanValue: kv[k] } : { integerValue: String(kv[k]) };
      // ut = updateTime odczytanego dokumentu: zapis przejdzie tylko, jeśli nikt go w międzyczasie nie zmienił (atomowe „zajęcie” zdarzenia)
      const r = await fetch(base + path + "?" + Object.keys(kv).map((k) => "updateMask.fieldPaths=" + k).join("&") + (ut ? "&currentDocument.updateTime=" + encodeURIComponent(ut) : ""), { method: "PATCH", headers: { ...(await H()), "Content-Type": "application/json" }, body: JSON.stringify({ fields: f }) }).catch(() => null);
      return !!(r && r.ok) || !(r && [400, 404, 409, 412].includes(r.status)); },   // false tylko gdy zdarzenie zajął już ktoś inny; błąd sieci/limitu nie blokuje powiadomienia
    add: async (path, kv) => { const f = {}; for (const k in kv) f[k] = k === "at" ? { timestampValue: kv[k] } : { stringValue: String(kv[k] ?? "").slice(0, 300) };
      await fetch(base + path, { method: "POST", headers: { ...(await H()), "Content-Type": "application/json" }, body: JSON.stringify({ fields: f }) }).catch(() => {}); },
    del: async (path) => { await fetch(base + path, { method: "DELETE", headers: await H() }).catch(() => {}); },
  };
}

// ---------- dziennik (Firestore: pushlog) ----------
async function logEv(env, o) {
  try {
    const fields = Object.fromEntries(Object.entries({ ...o, at: new Date().toISOString() }).map(([k, v]) => [k, typeof v === "number" ? { integerValue: String(v) } : { stringValue: String(v ?? "").slice(0, 500) }]));
    await fetch(`https://firestore.googleapis.com/v1/projects/${env.PID}/databases/(default)/documents/pushlog`, { method: "POST", headers: { Authorization: "Bearer " + (await access(env.SA)), "Content-Type": "application/json" }, body: JSON.stringify({ fields }) });
  } catch {}
}

// ---------- wysyłka ----------
async function notify(env, db, uids, kind, build, link, from, muteKey, ask) {
  // duża ikona = awatar osoby, która napisała (albo logo Squad)
  let icon = `https://${env.PID}.web.app/icon-192.png`;
  if (from) { const f = await db.get(`users/${from}`); if (f && f.avUrl) icon = f.avUrl; else if (f && f.avImg) icon = `${env.SELF}/av/${from}?v=${f.avV || 0}`; }
  let sent = 0; const st = env.stats = { to: 0, users: 0, toks: 0, errs: [] };
  await Promise.all([...new Set(uids)].filter(Boolean).map(async (uid) => {
    st.to++; const u = await db.get(`users/${uid}`); if (!u) { st.errs.push("brak profilu " + uid.slice(0, 6)); return; }
    if (kind === "rem") { if (env.offUid === undefined) { try { const h = await db.get("handles/squadforfans"); env.offUid = (h && h.uid) || ""; } catch { env.offUid = ""; } } if (env.offUid && uid === env.offUid) { st.errs.push("konto oficjalne – bez przypomnień"); return; } }   // konto SquadFans nie dostaje automatycznych powiadomień o publicznych dropach
    if (kind && u.notif && u.notif[kind] === false) { st.errs.push("wyłączone " + uid.slice(0, 6)); return; }
    if (muteKey && u.muted && u.muted[muteKey]) { st.errs.push("wyciszony czat " + uid.slice(0, 6)); return; }
    const L = TX[u.lang] ? u.lang : "en", [title, body] = build(TX[L], L);
    const tk = ask ? await askTok(env, ask.id, uid, ask.exp) : null, acts = ask ? ask.acts(askL(u.lang)) : null;
    // kopia w aplikacji (dzwonek): wszystko poza czatem i odpowiedziami IN/LATE/OUT (te są pokazywane osobno)
    if (kind !== "chat" && kind !== "rsp" && kind !== "ask2") await db.add(`users/${uid}/inbox`, { title, body, link, kind: kind || "inv", from: from || "", at: new Date().toISOString() });
    const toks = await db.list(`users/${uid}/tokens`); st.users++; if (!toks.length) { st.errs.push("brak tokenu " + uid.slice(0, 6)); return; } st.toks += toks.length;
    await Promise.all(toks.map(async (t) => {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${env.PID}/messages:send`, {
        method: "POST", headers: { Authorization: "Bearer " + (await access(env.SA)), "Content-Type": "application/json" },
        body: JSON.stringify(ask && t.native && t.cap && verGE(t.v, "2.1.0") ? { message: { token: t.id, data: { kind: "ask", title, body, url: `https://${env.PID}.web.app${link}`, tok: tk, ep: ASK_URL, acts: JSON.stringify(acts), nid: ask.id }, android: { priority: "HIGH", ttl: "3600s" } } } : t.ios ? { message: { token: t.id, notification: { title, body }, data: { url: link, ...(tk ? { tok: tk } : {}) }, apns: { headers: { "apns-priority": "10" }, payload: { aps: { sound: "default", ...(ask ? { category: ask.cat || "SQUAD_ASK" } : {}) } } } } } : t.native && t.cap ? { message: { token: t.id, notification: { title, body }, data: { url: link }, android: { priority: "HIGH", ttl: "86400s", notification: { channel_id: "squad", sound: "default", tag: link, color: "#FF4F86", notification_priority: "PRIORITY_HIGH" } } } } : t.native && verGE(t.v, "1.0.7") ? { message: { token: t.id, data: { title, body, url: link, tag: link, icon }, android: { priority: "HIGH", ttl: "86400s" } } } : { message: { token: t.id, notification: { title, body }, data: { url: link }, ...(t.native ? { android: { priority: "HIGH", notification: { channel_id: "squad", sound: "default", tag: link, default_vibrate_timings: true, color: "#FF4F86", icon: "ic_stat_squad", notification_priority: "PRIORITY_HIGH" } } } : {}),
          webpush: { headers: { Urgency: "high", TTL: "86400" }, fcm_options: { link: `https://${env.PID}.web.app${link}` },
            notification: { icon, badge: `https://${env.PID}.web.app/badge-96.png`, tag: link, renotify: true, vibrate: [200, 100, 200], silent: false, timestamp: Date.now() } } } }),
      });
      if (r.ok) { sent++; return; }
      const e = await r.text(); st.errs.push("FCM " + r.status + " " + e.slice(0, 160)); if (/UNREGISTERED|NOT_FOUND|INVALID_ARGUMENT/.test(e)) await db.del(`users/${uid}/tokens/${t.id}`);
    }));
  }));
  return sent;
}
const verGE = (v, min) => { const a = String(v || "0").split(".").map(Number), b = min.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; } return true; };
const hhmm = (ms) => new Date(ms).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" });
const isCode = (s) => typeof s === "string" && /^[A-Za-z0-9_-]{3,40}$/.test(s);

// prosty limit: do 40 żądań na minutę na użytkownika (pamięć instancji workera – ogranicza nadużycia, nie jest twardym limitem globalnym)
const RL = new Map();
function rateOk(uid) {
  const now = Date.now(), a = (RL.get(uid) || []).filter((t) => now - t < 60000);
  if (a.length >= 40) { RL.set(uid, a); return false; }
  a.push(now); RL.set(uid, a); if (RL.size > 5000) for (const k of RL.keys()) { RL.delete(k); if (RL.size < 2500) break; }
  return true;
}
async function handle(env, uid, b) {
  if (!rateOk(uid)) return 0;
  const db = fs(env);
  if (b.kind === "msg" && isCode(b.code) && isCode(b.id)) {           // nowa wiadomość w czacie dropa albo grupy
    const G = !!b.group, root = G ? `groups/${b.code}` : `drops/${b.code}`;
    const m = await db.get(`${root}/messages/${b.id}`); if (!m) { env.why = "msg: nie znaleziono wiadomości"; return 0; } if (m.authorId !== uid) { env.why = "msg: autor inny niż nadawca"; return 0; }
    if (m.notified) { env.why = "msg: już wysłane"; return 0; } if (!(await db.patch(`${root}/messages/${b.id}`, { notified: true }, m._ut))) { env.why = "msg: zajęte przez inne wywołanie"; return 0; }   // to samo wywołanie nie wyśle drugiego powiadomienia
    const chat = await db.get(root); if (!chat) { env.why = "msg: brak czatu"; return 0; }
    const ppl = (await db.list(`${root}/${G ? "members" : "participants"}`)).filter((p) => p.id !== uid && (G || p.status !== "out"));   // kto jest OUT w dropie, nie dostaje powiadomień z jego czatu
    const title = G ? chat.name : chat.title;
    return notify(env, db, ppl.map((p) => p.id), "chat", () => [`${m.nickname} · ${title}`, cut(m.text, 140)], G ? `/gc/${b.code}` : `/c/${b.code}`, uid, (G ? "g_" : "") + b.code);
  }
  if (b.kind === "rsp" && isCode(b.code)) {                            // odpowiedź IN / LATE / OUT -> autor dropa i reszta ekipy
    const d = await db.get(`drops/${b.code}`), p = await db.get(`drops/${b.code}/participants/${uid}`);
    if (!d || !p) return 0;
    if (Date.now() - (+p.rspAt || 0) < 5000) return 0; await db.patch(`drops/${b.code}/participants/${uid}`, { rspAt: Date.now() });   // limit tempa
    const isIn = (x) => x === "in" || x === "late", prev = typeof b.prev === "string" ? b.prev : "";
    const st = p.status === "late" ? `LATE ${p.etaMin || 15} min` : ST[p.status] || p.status;
    // kogo powiadomić: organizator + osoby, które są IN / LATE (poza autorem akcji)
    const crew = (await db.list(`drops/${b.code}/participants`)).filter((x) => x.id !== uid && isIn(x.status)).map((x) => x.id);
    const to = [...new Set([d.hostId, ...crew])].filter((x) => x && x !== uid);
    if (isIn(p.status) && !isIn(prev)) return notify(env, db, to, "rsp", (T) => [p.status === "late" ? `${p.nickname}: ${st}` : T.rjoin(p.nickname), d.title], `/d/${b.code}`, uid, b.code);
    if (p.status === "out" && isIn(prev)) return notify(env, db, to, "rsp", (T) => [T.rleft(p.nickname), d.title], `/d/${b.code}`, uid, b.code);
    if (d.hostId === uid) return 0;
    return notify(env, db, [d.hostId], "rsp", (T) => [`${p.nickname}: ${st}`, T.reply(d.title)], `/d/${b.code}`, uid, b.code);   // zmiana IN<->LATE / odrzucone zaproszenie -> tylko organizator
  }
  if (b.kind === "join" && isCode(b.code)) {                           // nowa osoba w grupie
    const g = await db.get(`groups/${b.code}`), me = await db.get(`groups/${b.code}/members/${uid}`); if (!g || !me) return 0;
    const ppl = (await db.list(`groups/${b.code}/members`)).filter((p) => p.id !== uid);
    return notify(env, db, ppl.map((p) => p.id), "grp", (T) => T.join(me.nickname, g.name), `/g/${b.code}`, uid);
  }
  if (b.kind === "report" && typeof b.id === "string" && /^[A-Za-z0-9]{10,40}$/.test(b.id)) {   // zgłoszenie -> e-mail do administratora
    const r = await db.get(`reports/${b.id}`); if (!r || r.reporterId !== uid || r.mailed) return 0;
    if (!(await db.patch(`reports/${b.id}`, { mailed: true }, r._ut))) return 0;   // atomowe zajęcie zgłoszenia: drugie wywołanie nie wyśle drugiego maila
    const R = { hate: "Hejt / nękanie", sex: "Treści seksualne", vio: "Przemoc", danger: "Niebezpieczne / nielegalne", spam: "Spam / oszustwo", other: "Inne" };
    const T = { message: "wiadomość na czacie", drop: "drop", group: "grupa", photo: "zdjęcie w albumie" };
    const where = r.code ? (r.chat === "group" || r.target === "group" ? `https://${env.PID}.web.app/g/${r.code}` : `https://${env.PID}.web.app/d/${r.code}`) : "-";
    const res = await fetch("https://formsubmit.co/ajax/cubemobilegame@gmail.com", { method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Origin: `https://${env.PID}.web.app`, Referer: `https://${env.PID}.web.app/` },
      body: JSON.stringify({ _subject: `Squad – nowe zgłoszenie: ${R[r.reason] || r.reason}`, _template: "table", _captcha: "false",
        "Powód": R[r.reason] || r.reason, "Co zgłoszono": T[r.target] || r.target || "-", "Gdzie": where,
        "Szczegóły (Firebase)": `https://console.firebase.google.com/project/${env.PID}/firestore/data/~2Freports~2F${b.id}`,
        "Czas": new Date().toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }) }) });
    const txt = await res.text().catch(() => ""); env.stats = { to: 1, toks: 0, errs: res.ok ? [] : ["mail " + res.status + " " + txt.slice(0, 120)] };
    if (!res.ok) await db.patch(`reports/${b.id}`, { mailed: false });   // wysyłka nieudana: zwolnij, żeby dało się spróbować ponownie
    return res.ok ? 1 : 0;
  }
  const isUid = (x) => typeof x === "string" && /^[A-Za-z0-9]{10,40}$/.test(x);
  if (b.kind === "free") {                                             // „Wolny dziś”: powiadom kontakty, które też są dziś wolne
    const f = await db.get(`free/${uid}`); if (!f) return 0;
    const until = +f.until || 0; if (until && until < Date.now()) return 0;
    const me = await db.get(`users/${uid}`); const nick = (me && me.nick) || "Squad";
    const cons = (await db.list(`users/${uid}/contacts`)).map((c) => c.id), to = [];
    for (const c of cons.slice(0, 60)) { const o = await db.get(`free/${c}`); const u2 = o && (+o.until || 0); if (o && (!u2 || u2 > Date.now())) to.push(c); }
    if (!to.length) return 0;
    return notify(env, db, to, "free", (T) => T.free(nick), "/", uid);
  }
  if (b.kind === "creq" && isUid(b.to)) {                              // zaproszenie do kontaktów
    const r = await db.get(`creq/${uid}_${b.to}`); if (!r) return 0;
    return notify(env, db, [b.to], null, (T) => T.kreq(r.nickname), "/k", uid);
  }
  if (b.kind === "cacc" && isUid(b.to)) {                              // przyjęte zaproszenie do kontaktów
    const c = await db.get(`users/${b.to}/contacts/${uid}`); if (!c) return 0;
    return notify(env, db, [b.to], null, (T) => T.kacc(c.nickname), "/k", uid);
  }
  if (b.kind === "inv" && Array.isArray(b.to) && isCode(b.code) && (b.k === "d" || b.k === "g")) {   // zaproszenie z kontaktów na drop / do grupy
    const ok = []; let iv = null;
    for (const x of b.to.slice(0, 50)) { if (!isUid(x)) continue; const i = await db.get(`users/${x}/invites/${b.k}_${b.code}`); if (i && i.from === uid) { ok.push(x); iv = i; } }
    if (!iv) return 0;
    return notify(env, db, ok, null, (T) => T.kinv(iv.nickname, iv.title, b.k === "g"), `/${b.k}/${b.code}`, uid);
  }
  if (b.kind === "sos" && b.a && typeof b.a === "object") {            // przycisk bezpieczeństwa -> zaufane osoby (alert musi istnieć, od nadawcy, świeży)
    const ok = [];                                                       // [uid, aid, alert]
    for (const [x, aid] of Object.entries(b.a).slice(0, 3)) {
      if (!isUid(x) || typeof aid !== "string" || !/^[A-Za-z0-9]{10,40}$/.test(aid)) continue;
      const a = await db.get(`users/${x}/alerts/${aid}`);
      if (a && a.from === uid && a.kind === "sos" && Date.now() - Number(a.at || 0) < 120000) ok.push([x, aid, a]);
      else (env.sosWhy = env.sosWhy || []).push(!a ? "alert nie istnieje" : a.from !== uid ? "inny nadawca" : a.kind !== "sos" ? "zły rodzaj" : "alert za stary/bez daty (" + String(a.at).slice(0, 24) + ")");
    }
    if (!ok.length) { env.stats = { to: 0, users: 0, toks: 0, errs: ["sos odrzucony: " + (env.sosWhy || ["brak odbiorców"]).join("; ")] }; return 0; }
    // kliknięcie powiadomienia otwiera od razu okno alarmu (drop + lokalizacja): /n?sos=<id alertu odbiorcy>
    let sent = 0;
    for (const [x, aid, al] of ok) sent += await notify(env, db, [x], null, (T) => T.sos(String(al.nick || "Squad").slice(0, 40), String(al.title || "").slice(0, 80), String(al.place || "").slice(0, 80)), `/n?sos=${aid}`, uid);
    return sent;
  }
  if (b.kind === "pot" && isCode(b.code)) {                            // organizator włączył zrzutkę (raz na drop) -> reszta ekipy
    const d = await db.get(`drops/${b.code}`); if (!d || d.hostId !== uid || !d.pot || d.public) return 0;
    if (d.potNt) return 0; if (!(await db.patch(`drops/${b.code}`, { potNt: true }, d._ut))) return 0;
    const hp = await db.get(`drops/${b.code}/participants/${uid}`), nm = (hp && hp.nickname) || d.hostNick || "?";
    const ppl = (await db.list(`drops/${b.code}/participants`)).filter((p) => p.id !== uid && p.status !== "out");
    return notify(env, db, ppl.map((p) => p.id), "pot", (T) => T.pot(nm, d.pot.a + " " + d.pot.c, d.title), `/d/${b.code}?pot=1`, uid, b.code);
  }
  if (b.kind === "paid" && isCode(b.code)) {                           // uczestnik oznaczył / cofnął „zapłacone" -> organizator
    const d = await db.get(`drops/${b.code}`), pd = await db.get(`drops/${b.code}/paid/${uid}`), p = await db.get(`drops/${b.code}/participants/${uid}`);
    if (!d || !p || !d.pot || d.public || d.hostId === uid) return 0;
    const paidNow = b.paid !== false; if (paidNow !== !!pd) return 0;        // komunikat tylko zgodny ze stanem w bazie
    if (Date.now() - (+p.paidNt || 0) < 60000) return 0; await db.patch(`drops/${b.code}/participants/${uid}`, { paidNt: Date.now() });   // limit: raz na minutę
    return notify(env, db, [d.hostId], "pot", (T) => paidNow ? T.paid(p.nickname, d.title) : T.unpaid(p.nickname, d.title), `/d/${b.code}?pot=1`, uid, b.code);
  }
  if (b.kind === "edit" && isCode(b.code)) {                           // autor zmienił godzinę / miejsce
    const d = await db.get(`drops/${b.code}`); if (!d || d.hostId !== uid) return 0;
    const ppl = (await db.list(`drops/${b.code}/participants`)).filter((p) => p.id !== uid && p.status !== "out");
    return notify(env, db, ppl.map((p) => p.id), null, (T) => T.change(d.title, hhmm(d.startsAt), d.surprise && d.startsAt - Date.now() > 36e5 ? T.surprise : d.place), `/d/${b.code}`, uid);
  }
  return 0;
}

// awatar do powiadomień: /av/<uid> -> PNG zapisany przez aplikację w users/<uid>.avImg
async function avatar(envRaw, uid) {
  try {
    if (!/^[A-Za-z0-9]{10,40}$/.test(uid)) return new Response("", { status: 404 });
    const SA = JSON.parse(envRaw.FIREBASE_SA), u = await fs({ SA, PID: SA.project_id }).get(`users/${uid}`);
    const m = u && typeof u.avImg === "string" && u.avImg.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
    if (!m) return Response.redirect(`https://${SA.project_id}.web.app/icon-192.png`, 302);
    const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    return new Response(bin, { headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=604800" } });
  } catch { return new Response("", { status: 500 }); }
}

// "Dodaj do kalendarza" dla iPhone'a (aplikacja z ekranu początkowego nie otwiera plików z pamięci)
function ics(q) {
  const s = +q.get("s"), e = +q.get("e") || s + 7200000; if (!s || s < 1.5e12 || s > 4e12) return new Response("bad", { status: 400 });
  const z = (x) => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), f = (x, n = 300) => String(x || "").slice(0, n).replace(/[\\;,]/g, (m) => "\\" + m).replace(/[\r\n]+/g, " ");
  const u = /^https:\/\/[a-z0-9.-]+\/[A-Za-z0-9/_-]*$/.test(q.get("u") || "") ? q.get("u") : "";
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Squad//PL", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${s}-${Math.abs([...(u + q.get("t")).slice(0, 80)].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7))}@squad`, "DTSTAMP:" + z(Date.now()), "DTSTART:" + z(s), "DTEND:" + z(e),
    "SUMMARY:" + f(q.get("t"), 120), "LOCATION:" + f(q.get("l"), 200), "DESCRIPTION:" + f(q.get("d"), 300), ...(u ? ["URL:" + u] : []), "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:" + f(q.get("t"), 120), "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="squad-drop.ics"', "Cache-Control": "no-store" } });
}


// ---------- przypomnienia ok. 1 h przed startem (Cloudflare Cron co 5 min – GitHub Actions bywa spóźniony o godziny) ----------
async function reminders(envRaw) {
  const SA = JSON.parse(envRaw.FIREBASE_SA), env = { SA, PID: SA.project_id, SELF: "https://squad-push.workers.dev" }, db = fs(env);
  const now = Date.now(), H = { Authorization: "Bearer " + (await access(SA)), "Content-Type": "application/json" };
  const base = `https://firestore.googleapis.com/v1/projects/${env.PID}/databases/(default)/documents`;
  const q = { structuredQuery: { from: [{ collectionId: "drops" }], where: { compositeFilter: { op: "AND", filters: [
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "GREATER_THAN_OR_EQUAL", value: { timestampValue: new Date(now + 50 * 6e4).toISOString() } } },
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: new Date(now + 65 * 6e4).toISOString() } } }] } }, limit: 200 } };
  const rows = await (await fetch(base + ":runQuery", { method: "POST", headers: H, body: JSON.stringify(q) })).json();
  let n = 0;
  for (const r of rows || []) {
    if (!r.document) continue; const id = r.document.name.split("/").pop(), d = obj(r.document.fields);
    if (d.reminded || (d.createdAt && d.createdAt > d.startsAt - 70 * 6e4)) continue;   // drop zrobiony w ostatniej godzinie – przypomnienie „za godzinę” nie ma sensu
    // najpierw znacznik (z warunkiem aktualnej wersji dokumentu), żeby nie wysłać dwa razy razem z automatem z GitHuba
    const up = await fetch(`${base}/drops/${id}?updateMask.fieldPaths=reminded&currentDocument.updateTime=${encodeURIComponent(r.document.updateTime)}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { reminded: { booleanValue: true } } }) });
    if (!up.ok) continue;
    const to = (await db.list(`drops/${id}/participants`)).filter((p) => p.status === "in" || p.status === "late").map((p) => p.id);
    n += await notify(env, db, to, "rem", (T) => T.remind(d.title, hhmm(d.startsAt), d.place), `/d/${id}`);
  }
  // pytanie „Będziesz na czas?” 20 min przed startem – do osób, które wpadają (z organizatorem); dotknięcie otwiera okno odpowiedzi w aplikacji
  const qa = { structuredQuery: { from: [{ collectionId: "drops" }], where: { compositeFilter: { op: "AND", filters: [
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "GREATER_THAN_OR_EQUAL", value: { timestampValue: new Date(now + 5 * 6e4).toISOString() } } },
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: new Date(now + 25 * 6e4).toISOString() } } }] } }, limit: 200 } };
  const rowsA = await (await fetch(base + ":runQuery", { method: "POST", headers: H, body: JSON.stringify(qa) })).json();
  for (const r of rowsA || []) {
    if (!r.document) continue; const id = r.document.name.split("/").pop(), d = obj(r.document.fields);
    if (d.askPing || (d.createdAt && d.createdAt > d.startsAt - 10 * 6e4)) continue;   // drop zrobiony w ostatnich 10 minutach – pytanie bez sensu
    const up = await fetch(`${base}/drops/${id}?updateMask.fieldPaths=askPing&currentDocument.updateTime=${encodeURIComponent(r.document.updateTime)}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { askPing: { booleanValue: true } } }) });
    if (!up.ok) continue;
    const to = [d.hostId, ...(await db.list(`drops/${id}/participants`)).filter((p) => p.status === "in" || p.status === "late").map((p) => p.id)].filter(Boolean);
    n += await notify(env, db, to, "rem", (T) => (T.ask || TX.en.ask)(d.title, hhmm(d.startsAt), d.place), `/d/${id}?ask=1`, undefined, undefined, { id, exp: d.startsAt, cat: "SQUAD_ASK", acts: askActs });
  }
  // album: tuż po starcie dropu – zaproszenie do wrzucenia zdjęcia
  const q2 = { structuredQuery: { from: [{ collectionId: "drops" }], where: { compositeFilter: { op: "AND", filters: [
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "GREATER_THAN_OR_EQUAL", value: { timestampValue: new Date(now - 20 * 6e4).toISOString() } } },
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: new Date(now).toISOString() } } }] } }, limit: 200 } };
  const rows2 = await (await fetch(base + ":runQuery", { method: "POST", headers: H, body: JSON.stringify(q2) })).json();
  for (const r of rows2 || []) {
    if (!r.document) continue; const id = r.document.name.split("/").pop(), d = obj(r.document.fields);
    if (d.albumPing) continue;
    const up = await fetch(`${base}/drops/${id}?updateMask.fieldPaths=albumPing&currentDocument.updateTime=${encodeURIComponent(r.document.updateTime)}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { albumPing: { booleanValue: true } } }) });
    if (!up.ok) continue;
    const to = (await db.list(`drops/${id}/participants`)).filter((p) => p.status === "in" || p.status === "late").map((p) => p.id);
    n += await notify(env, db, to, "rem", (T) => T.album(d.title), `/d/${id}`);
  }
  // niespodzianka: godzinę przed startem miejsce jest odsłaniane – powiadomienie (klient pokazuje je od tej samej chwili)
  const q3 = { structuredQuery: { from: [{ collectionId: "drops" }], where: { compositeFilter: { op: "AND", filters: [
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "GREATER_THAN" , value: { timestampValue: new Date(now).toISOString() } } },
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: new Date(now + 60 * 6e4).toISOString() } } }] } }, limit: 200 } };
  const rows3 = await (await fetch(base + ":runQuery", { method: "POST", headers: H, body: JSON.stringify(q3) })).json();
  for (const r of rows3 || []) {
    if (!r.document) continue; const id = r.document.name.split("/").pop(), d = obj(r.document.fields);
    if (!d.surprise || d.revealPing) continue;
    const up = await fetch(`${base}/drops/${id}?updateMask.fieldPaths=revealPing&currentDocument.updateTime=${encodeURIComponent(r.document.updateTime)}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { revealPing: { booleanValue: true } } }) });
    if (!up.ok) continue;
    const to = (await db.list(`drops/${id}/participants`)).filter((p) => p.status === "in" || p.status === "late").map((p) => p.id).filter((x) => x !== d.hostId);
    n += await notify(env, db, to, "rem", (T) => T.reveal(d.title, hhmm(d.startsAt), d.place), `/d/${id}#map`);
  }
  if (n) await logEv(env, { kind: "rem", sent: n });
}

// ---------- Wyspa (Live Activity) uruchamiana z serwera na 2 h przed dropem (push-to-start przez APNs; sekrety APNS_KEY_P8, APNS_KEY_ID) ----------
async function liveStart(envRaw) {
  if (!envRaw.APNS_KEY_P8 || !envRaw.APNS_KEY_ID) return;
  const SA = JSON.parse(envRaw.FIREBASE_SA), env = { SA, PID: SA.project_id }, db = fs(env), now = Date.now();
  const H = { Authorization: "Bearer " + (await access(SA)), "Content-Type": "application/json" };
  const base = `https://firestore.googleapis.com/v1/projects/${env.PID}/databases/(default)/documents`;
  const q = { structuredQuery: { from: [{ collectionId: "drops" }], where: { compositeFilter: { op: "AND", filters: [
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "GREATER_THAN_OR_EQUAL", value: { timestampValue: new Date(now).toISOString() } } },
    { fieldFilter: { field: { fieldPath: "startsAt" }, op: "LESS_THAN_OR_EQUAL", value: { timestampValue: new Date(now + 2 * 36e5).toISOString() } } }] } }, limit: 100 } };
  const rows = await (await fetch(base + ":runQuery", { method: "POST", headers: H, body: JSON.stringify(q) })).json();
  const best = new Map();
  for (const r of rows || []) {
    if (!r.document) continue; const id = r.document.name.split("/").pop(), d = obj(r.document.fields);
    const ids = new Set([d.hostId, ...(await db.list(`drops/${id}/participants`)).filter((p) => p.status === "in" || p.status === "late").map((p) => p.id)].filter(Boolean));
    for (const uid of ids) { const b = best.get(uid); if (!b || d.startsAt < b.d.startsAt) best.set(uid, { id, d }); }
  }
  if (!best.size) return;
  const pem = envRaw.APNS_KEY_P8.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const hd = b64uStr(JSON.stringify({ alg: "ES256", kid: envRaw.APNS_KEY_ID })), cl = b64uStr(JSON.stringify({ iss: "QSZS4P7LQB", iat: Math.floor(now / 1000) }));
  const jwt = hd + "." + cl + "." + b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(hd + "." + cl)));
  const ref = (ms) => ms / 1000 - 978307200; // ActivityKit czyta daty jako sekundy od 2001
  let n = 0;
  for (const [uid, { id, d }] of best) {
    const u = await db.get(`users/${uid}`);
    if (!u || !u.liveTok || u.liveOn === false || u.liveId === id) continue;
    const mk = await fetch(`${base}/liveSent?documentId=${id}_${uid}`, { method: "POST", headers: H, body: JSON.stringify({ fields: { at: { timestampValue: new Date(now).toISOString() } } }) });
    if (!mk.ok) continue; // już wysłane (albo wysłał automat z GitHuba)
    const cfg = u.liveCfg || {}, st = d.startsAt;
    const res = await fetch("https://api.push.apple.com/3/device/" + u.liveTok, { method: "POST", headers: { authorization: "bearer " + jwt, "apns-push-type": "liveactivity", "apns-topic": "com.cubemobilegames.squad.push-type.liveactivity", "apns-priority": "10", "content-type": "application/json" },
      body: JSON.stringify({ aps: { timestamp: Math.floor(now / 1000), event: "start", "stale-date": Math.floor(st / 1000), "attributes-type": "SquadLiveAttributes", attributes: { id },
        "content-state": { title: cut(d.title, 60), place: d.surprise ? "" : cut(d.place, 40), cat: "", start: ref(st), from: ref(st - 72e5), faces: [], people: "", more: 0, pre: cfg.pre || "za", open: cfg.open || "Otwórz drop", live: cfg.lv || "Trwa", seg: [], hi: 1, ini: "", none: false, msg1: "", msg2: "", cta: "", short: "" },
        alert: { title: cut(d.title, 60), body: hhmm(st) } } }) }).catch(() => null);
    if (res && res.ok) { n++; continue; }
    const t = res ? await res.text().catch(() => "") : "brak połączenia";
    await logEv(env, { kind: "live", err: ((res && res.status) || 0) + " " + t.slice(0, 100) });
    if (!res || res.status >= 500 || res.status === 429) await db.del(`liveSent/${id}_${uid}`); // błąd chwilowy – spróbuj ponownie za 5 min
  }
  if (n) await logEv(env, { kind: "live", sent: n });
}

// ---------- e-mail w dniu premiery do osób zapisanych na stronie getsquad.web.app (Brevo; sekret BREVO_KEY) ----------
const MAIL = {
  pl: { s: "Squad jest już dostępny! 🎉", h: "Zbierz ekipę. Wbijajcie razem.", p: "Obiecaliśmy, że napiszemy raz, w dniu premiery. Squad już działa – jeden link i odpowiedź IN, LATE albo OUT. Znajomi nie muszą nic instalować.",
    a: "Pobierz na Androida", w: "Otwórz w przeglądarce (iPhone: Udostępnij → Do ekranu początkowego)", f: "To jedyna wiadomość, jaką od nas dostaniesz – wysłaliśmy ją, bo zapisałeś(-aś) się na getsquad.web.app. Twój adres e-mail usuwamy zaraz po wysyłce. Pytania: cubemobilegame@gmail.com" },
  en: { s: "Squad is live! 🎉", h: "Get your crew together. Show up together.", p: "We promised to write once, on launch day. Squad is live – one link and an IN, LATE or OUT reply. Friends don’t need to install anything.",
    a: "Get it on Android", w: "Open in your browser (iPhone: Share → Add to Home Screen)", f: "This is the only message you’ll get from us – you signed up at getsquad.web.app. We delete your e-mail address right after sending. Questions: cubemobilegame@gmail.com" },
};
const mailHtml = (T) => `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px;background:#0b0b12;color:#fff;border-radius:20px"><div style="font-size:30px;font-weight:900;letter-spacing:-1px">Squad <span style="color:#FF4F86">✦</span></div><h1 style="font-size:24px;margin:22px 0 10px">${T.h}</h1><p style="color:#c8c8d4;line-height:1.55;font-size:16px">${T.p}</p><p style="margin:24px 0 10px"><a href="https://play.google.com/store/apps/details?id=com.cubemobilegames.squad" style="background:#FF4F86;color:#fff;text-decoration:none;padding:14px 22px;border-radius:99px;font-weight:700;display:inline-block">${T.a}</a></p><p style="margin:6px 0 22px"><a href="https://squad-64cd5.web.app" style="color:#ff9bbd;font-size:15px">${T.w}</a></p><p style="color:#8a8a99;font-size:12px;line-height:1.5">${T.f}</p></div>`;

async function launchMail(envRaw) {
  const at = Date.parse(envRaw.LAUNCH_AT || ""), now = Date.now();
  if (!envRaw.BREVO_KEY || !at || now < at || now > at + 14 * 864e5) return;           // jeszcze nie czas / brak klucza / okno 14 dni minęło
  const SA = JSON.parse(envRaw.FIREBASE_SA), PID = SA.project_id, tok = await access(SA);
  const H = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
  const base = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents`;
  const r = await fetch(`${base}/waitlist?pageSize=60`, { headers: H }); if (!r.ok) return;
  const docs = (await r.json()).documents || []; let ok = 0, bad = 0;
  for (const d of docs) {
    const id = d.name.split("/").pop(), v = obj(d.fields); if (v.sent === true || !v.email) continue;
    // zajmij wpis (warunek aktualnej wersji) – dwa równoległe uruchomienia nie wyślą dwa razy
    const claim = await fetch(`${base}/waitlist/${id}?updateMask.fieldPaths=sent&currentDocument.updateTime=${encodeURIComponent(d.updateTime)}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { sent: { booleanValue: true } } }) });
    if (!claim.ok) continue;
    const T = MAIL[v.lang] || MAIL.pl;
    const res = await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", headers: { "api-key": envRaw.BREVO_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: { name: "Squad", email: envRaw.MAIL_FROM || "cubemobilegame@gmail.com" }, to: [{ email: v.email }], replyTo: { email: "cubemobilegame@gmail.com" }, subject: T.s, htmlContent: mailHtml(T) }) });
    if (res.ok) { ok++; await fetch(`${base}/waitlist/${id}`, { method: "DELETE", headers: H }).catch(() => {}); }   // po wysyłce adres usuwamy
    else { bad++; await fetch(`${base}/waitlist/${id}?updateMask.fieldPaths=sent`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { sent: { booleanValue: false } } }) }).catch(() => {}); }
  }
  if (ok || bad) await logEv({ SA, PID }, { kind: "launchmail", sent: ok, errs: bad ? bad + " nieudanych (limit Brevo/błąd)" : "" });
}


/* ---------- podgląd linków w czacie (GET /lp?u=...) ---------- */
const lpBad = (h) => !h || !h.includes(".") || /^(localhost|.*\.(local|internal|lan|home|localdomain))$/i.test(h) || /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":") || h.startsWith("[");
const lpOk = (u) => { try { const t = new URL(u); if (!/^https?:$/.test(t.protocol)) return null; if (t.username || t.password) return null; if (t.port && t.port !== "80" && t.port !== "443") return null; if (lpBad(t.hostname)) return null; return t; } catch { return null; } };
const lpDec = (s) => String(s || "").replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => { const k = e.toLowerCase(); if (k === "amp") return "&"; if (k === "lt") return "<"; if (k === "gt") return ">"; if (k === "quot") return '"'; if (k === "apos") return "'"; if (k === "nbsp") return " "; try { return String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)); } catch { return ""; } }).replace(/\s+/g, " ").trim();
async function linkPreview(u, cors, ctx) {
  let t = lpOk(u);
  if (!t) return json({ error: "bad url" }, 400, cors);
  const ck = new Request("https://lp.cache.local/?u=" + encodeURIComponent(t.href)), cache = caches.default;
  const hit = await cache.match(ck);
  if (hit) return new Response(hit.body, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600", ...cors } });
  let res = null;
  try {
    for (let i = 0; i < 4; i++) {
      res = await fetch(t.href, { redirect: "manual", signal: AbortSignal.timeout(4500), headers: { "User-Agent": "Mozilla/5.0 (compatible; SquadLinkPreview/1.0; +https://getsquad.web.app)", Accept: "text/html,application/xhtml+xml", "Accept-Language": "pl,en;q=0.8" }, cf: { cacheTtl: 3600 } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("Location")) { const n = lpOk(new URL(res.headers.get("Location"), t).href); if (!n) { res = null; break; } t = n; continue; }
      break;
    }
  } catch { res = null; }
  const out = { h: t.hostname.replace(/^www\./, ""), u: t.href };
  if (res && res.ok && /html/i.test(res.headers.get("Content-Type") || "") && res.body) {
    let html = "";
    try {
      const rd = res.body.getReader(), dec = new TextDecoder("utf-8", { fatal: false });
      while (html.length < 220000) { const { done, value } = await rd.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html) || html.length > 160000) break; }
      try { rd.cancel(); } catch {}
    } catch {}
    const meta = {};
    for (const m of html.matchAll(/<meta\s+([^>]*?)\/?>/gi)) {
      const a = m[1], k = (a.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1], c = (a.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i) || []);
      if (k && (c[1] !== undefined || c[2] !== undefined) && !meta[k.toLowerCase()]) meta[k.toLowerCase()] = c[1] !== undefined ? c[1] : c[2];
    }
    const ti = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    const title = lpDec(meta["og:title"] || meta["twitter:title"] || ti).slice(0, 120), desc = lpDec(meta["og:description"] || meta["twitter:description"] || meta["description"]).slice(0, 160);
    let img = meta["og:image"] || meta["og:image:url"] || meta["twitter:image"] || meta["twitter:image:src"] || "";
    if (img) { try { const iu = new URL(lpDec(img), t); img = /^https?:$/.test(iu.protocol) ? iu.href : ""; } catch { img = ""; } }
    if (title) out.t = title;
    if (desc) out.d = desc;
    if (img) out.i = img;
    if (meta["og:site_name"]) out.s = lpDec(meta["og:site_name"]).slice(0, 40);
  }
  const resp = new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600", ...cors } });
  ctx.waitUntil(cache.put(ck, resp.clone()));
  return resp;
}


async function askAct(env, tokStr, a) {
  const tk = await askParse(env, tokStr); if (!tk) return { ok: false, error: "token" };
  const db = fs(env), { id, uid } = tk, d = await db.get(`drops/${id}`); if (!d || !(d.startsAt > Date.now())) return { ok: false, error: "closed" };
  const u = (await db.get(`users/${uid}`)) || {}, l = askL(u.lang), p = await db.get(`drops/${id}/participants/${uid}`), host = d.hostId === uid;
  if (!host && !p) return { ok: false, error: "nopart" };
  const nick = (p && p.nickname) || u.nickname || d.hostNick || "?", exp = d.startsAt;
  const ask = (cat, acts) => ({ id, exp, cat, acts });
  const base = `https://firestore.googleapis.com/v1/projects/${env.PID}/databases/(default)/documents`, H = { Authorization: "Bearer " + (await access(env.SA)), "Content-Type": "application/json" }, nowIso = new Date().toISOString();
  const say = (text, em) => fetch(`${base}/drops/${id}/messages`, { method: "POST", headers: H, body: JSON.stringify({ fields: { authorId: { stringValue: uid }, nickname: { stringValue: nick }, text: { stringValue: text }, em: { stringValue: em }, createdAt: { timestampValue: nowIso } } }) });
  const apply = async (st, eta) => {
    const prev = p ? p.status : "in";
    if (!host) {
      const f = { status: { stringValue: st }, ack: { integerValue: "1" }, updatedAt: { timestampValue: nowIso }, ...(st === "late" ? { etaMin: { integerValue: String(eta) } } : {}) };
      await say(st === "late" ? l.ml(eta) : st === "out" ? l.mo : l.mi, st === "late" ? "ar:l:" + eta : st === "out" ? "ar:o" : "ar:i");
      await fetch(`${base}/drops/${id}/participants/${uid}?updateMask.fieldPaths=status&updateMask.fieldPaths=ack&updateMask.fieldPaths=updatedAt&updateMask.fieldPaths=etaMin`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: f }) });
    } else {
      await say(st === "late" ? l.ml(eta) : l.mi, st === "late" ? "ar:l:" + eta : "ar:i");
      const f = { status: { stringValue: st === "late" ? "late" : "in" }, ack: { integerValue: "1" }, updatedAt: { timestampValue: nowIso }, ...(st === "late" ? { etaMin: { integerValue: String(eta) } } : {}) };
      await fetch(`${base}/drops/${id}/participants/${uid}?updateMask.fieldPaths=status&updateMask.fieldPaths=ack&updateMask.fieldPaths=updatedAt&updateMask.fieldPaths=etaMin`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: f }) });
    }
    return { ok: true };
  };
  if (a === "in") return apply("in");
  if (/^l(10|20|30)$/.test(a)) return apply("late", +a.slice(1));
  if (a === "yes") { if (host) return { ok: false, error: "host" }; return apply("out"); }
  if (a === "late") { await notify(env, db, [uid], "ask2", () => ["🕒 " + l.lq, d.title], `/d/${id}?ask=late`, undefined, undefined, ask("SQUAD_LATE", () => [["l10", "+10 min"], ["l20", "+20 min"], ["l30", "+30 min"]])); return { ok: true, next: "late" }; }
  if (a === "out") { if (host) return { ok: false, error: "host" }; await notify(env, db, [uid], "ask2", () => ["🕒 " + l.sq, l.sd], `/d/${id}?ask=out`, undefined, undefined, ask("SQUAD_SURE", (L2) => [["yes", L2.yes], ["back", L2.back]])); return { ok: true, next: "sure" }; }
  if (a === "back") { await notify(env, db, [uid], "ask2", (T, lg) => (T.ask || TX.en.ask)(d.title, hhmm(d.startsAt), d.place), `/d/${id}?ask=1`, undefined, undefined, { id, exp, cat: "SQUAD_ASK", acts: askActs }); return { ok: true, next: "ask" }; }
  return { ok: false, error: "act" };
}

// ---------- logowanie kodem QR (komputer pokazuje kod, telefon z zalogowaną appką go zatwierdza) ----------
// dokument qrlogin/{id} (tylko konto usługi): sh = SHA-256 sekretu komputera, st = w|a, uid, exp, ua, pl
const QA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rid = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => QA[x % 32]).join("");
const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const QRL = new Map();
function qrRate(ip, max) { const now = Date.now(), a = (QRL.get(ip) || []).filter((t) => now - t < 60000); if (a.length >= max) { QRL.set(ip, a); return false; } a.push(now); QRL.set(ip, a); if (QRL.size > 3000) QRL.clear(); return true; }
const qrBase = (env) => `https://firestore.googleapis.com/v1/projects/${env.PID}/databases/(default)/documents/qrlogin/`;
async function qrGet(env, id) { const r = await fetch(qrBase(env) + id, { headers: { Authorization: "Bearer " + (await access(env.SA)) } }); if (!r.ok) return null; return obj((await r.json()).fields); }
async function qrPut(env, id, o) { const f = {}; for (const k in o) f[k] = typeof o[k] === "number" ? { integerValue: String(o[k]) } : { stringValue: String(o[k]) }; const r = await fetch(qrBase(env) + id, { method: "PATCH", headers: { Authorization: "Bearer " + (await access(env.SA)), "Content-Type": "application/json" }, body: JSON.stringify({ fields: f }) }); return r.ok; }
async function qrDel(env, id) { await fetch(qrBase(env) + id, { method: "DELETE", headers: { Authorization: "Bearer " + (await access(env.SA)) } }).catch(() => {}); }
async function customToken(sa, uid) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: sa.client_email, sub: sa.client_email, aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit", iat: now, exp: now + 600, uid }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  return head + "." + claim + "." + b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim)));
}
const qrUa = (ua) => { ua = String(ua || ""); const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Przeglądarka"; const o = /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : /CrOS/.test(ua) ? "ChromeOS" : ""; return o ? b + " · " + o : b; };
const qrId = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function qrApi(env, path, req, cors) {
  const b = await req.json().catch(() => ({})), ip = req.headers.get("CF-Connecting-IP") || "x";
  if (path === "/qr/new") {
    if (!qrRate(ip, 12)) return json({ error: "rate" }, 429, cors);
    const id = rid(8), s = rid(24), exp = Date.now() + 120000, c = req.cf || {};
    const pl = [c.city, c.country].filter(Boolean).join(", ");
    if (!(await qrPut(env, id, { sh: await sha256(s), st: "w", exp, ua: qrUa(req.headers.get("User-Agent")), pl }))) return json({ error: "store" }, 500, cors);
    return json({ id, s, exp }, 200, cors);
  }
  if (path === "/qr/poll") {
    if (!qrRate(ip + "p", 90)) return json({ error: "rate" }, 429, cors);
    const id = qrId(b.id); if (id.length !== 8) return json({ st: "x" }, 200, cors);
    const d = await qrGet(env, id); if (!d || d.exp < Date.now()) { if (d) qrDel(env, id); return json({ st: "x" }, 200, cors); }
    if (d.st !== "a" || d.sh !== await sha256(String(b.s || ""))) return json({ st: "w" }, 200, cors);
    await qrDel(env, id);
    return json({ st: "ok", token: await customToken(env.SA, d.uid) }, 200, cors);
  }
  // info / approve: tylko zalogowany użytkownik telefonu
  let uid; try { uid = await verifyIdToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.PID); } catch { return json({ error: "auth" }, 401, cors); }
  if (!qrRate("u" + uid, 20)) return json({ error: "rate" }, 429, cors);
  const id = qrId(b.id); if (id.length !== 8) return json({ error: "code" }, 400, cors);
  const d = await qrGet(env, id); if (!d || d.exp < Date.now() || d.st !== "w") return json({ error: "code" }, 404, cors);
  if (path === "/qr/info") return json({ ua: d.ua || "", pl: d.pl || "" }, 200, cors);
  if (path === "/qr/approve") { if (!(await qrPut(env, id, { ...d, st: "a", uid }))) return json({ error: "store" }, 500, cors); return json({ ok: true }, 200, cors); }
  return json({ error: "not found" }, 404, cors);
}
async function qrClean(envRaw) { const SA = JSON.parse(envRaw.FIREBASE_SA), env = { SA, PID: SA.project_id }; const r = await fetch(qrBase(env) + "?pageSize=100", { headers: { Authorization: "Bearer " + (await access(SA)) } }); if (!r.ok) return; for (const x of (await r.json()).documents || []) { const o = obj(x.fields); if (!(o.exp > Date.now())) await qrDel(env, x.name.split("/").pop()); } }

// ---------- „Jedno zdanie”: mowa -> tekst (Google Speech-to-Text w tym samym projekcie) ----------
let ACC_CP = null, ACC_CP_EXP = 0;
async function accessCP(sa) {
  if (ACC_CP && Date.now() < ACC_CP_EXP) return ACC_CP;
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim)));
  const r = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${head}.${claim}.${sig}` })).json();
  if (!r.access_token) throw new Error("oauth");
  ACC_CP = r.access_token; ACC_CP_EXP = Date.now() + 50 * 60e3; return ACC_CP;
}
const STT_LANG = { pl: "pl-PL", en: "en-US", es: "es-ES", de: "de-DE", fr: "fr-FR", it: "it-IT", cs: "cs-CZ", uk: "uk-UA", pt: "pt-PT", ru: "ru-RU", hu: "hu-HU" };
const STT_HITS = new Map();
async function stt(envRaw, req, cors) {
  let SA; try { SA = JSON.parse(envRaw.FIREBASE_SA); } catch { return json({ ok: false, error: "config" }, 500, cors); }
  let uid; try { uid = await verifyIdToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), SA.project_id); } catch { return json({ ok: false, error: "auth" }, 401, cors); }
  const now = Date.now(), h = (STT_HITS.get(uid) || []).filter((x) => now - x < 36e5);
  if (h.length >= 40) return json({ ok: false, error: "limit" }, 429, cors);
  h.push(now); STT_HITS.set(uid, h); if (STT_HITS.size > 5000) STT_HITS.clear();
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: "bad" }, 400, cors); }
  const audio = String(b.audio || "");
  if (!audio || audio.length > 1200000 || !/^[A-Za-z0-9+/=]+$/.test(audio)) return json({ ok: false, error: "audio" }, 400, cors);
  const names = (Array.isArray(b.names) ? b.names : []).slice(0, 60).map((x) => String(x).slice(0, 30)).filter(Boolean);
  try {
    const tok = await accessCP(SA);
    const r = await fetch("https://speech.googleapis.com/v1/speech:recognize", {
      method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ config: { encoding: "LINEAR16", sampleRateHertz: 16000, languageCode: STT_LANG[b.lang] || "pl-PL", enableAutomaticPunctuation: true, ...(names.length ? { speechContexts: [{ phrases: names, boost: 10 }] } : {}) }, audio: { content: audio } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ ok: false, error: "stt " + r.status + " " + String((j.error && j.error.message) || "").replace(/\s+/g, " ").slice(0, 90) }, 502, cors);
    const text = (j.results || []).map((x) => (x.alternatives && x.alternatives[0] && x.alternatives[0].transcript) || "").join(" ").trim().slice(0, 300);
    return json({ ok: true, text }, 200, cors);
  } catch (e) { return json({ ok: false, error: "net " + String(e.message || e).slice(0, 40) }, 502, cors); }
}

// ---------- wyszukiwanie miejsc: Apple Maps Server API (sekrety: APPLE_P8, APPLE_TEAM_ID, APPLE_KEY_ID) ----------
let AMT = null, AMT_EXP = 0;
async function appleToken(env) {
  if (AMT && Date.now() < AMT_EXP) return AMT;
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: "ES256", kid: env.APPLE_KEY_ID, typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 1800 }));
  const pem = String(env.APPLE_P8).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + claim)));
  const r = await fetch("https://maps-api.apple.com/v1/token", { headers: { Authorization: `Bearer ${head}.${claim}.${sig}` } });
  const j = await r.json().catch(() => ({}));
  if (!j.accessToken) throw new Error("apple " + r.status);
  AMT = j.accessToken; AMT_EXP = Date.now() + Math.min(+j.expiresInSeconds || 1800, 1800) * 1e3 - 120e3; return AMT;
}
async function places(envRaw, req, cors) {
  if (!envRaw.APPLE_P8 || !envRaw.APPLE_TEAM_ID || !envRaw.APPLE_KEY_ID) return json({ ok: false, error: "nokey" }, 200, cors);
  const SA = JSON.parse(envRaw.FIREBASE_SA);
  try { await verifyIdToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), SA.project_id); } catch { return json({ error: "auth" }, 401, cors); }
  const b = await req.json().catch(() => ({})), q = String(b.q || "").trim().slice(0, 80), la = +b.la, lo = +b.lo;
  if (q.length < 2) return json({ ok: true, r: [] }, 200, cors);
  const u = new URL("https://maps-api.apple.com/v1/search");
  u.searchParams.set("q", q); u.searchParams.set("lang", String(b.lang || "pl-PL")); u.searchParams.set("limitToCountries", String(b.cc || "PL"));
  if (isFinite(la) && isFinite(lo)) { u.searchParams.set("userLocation", `${la},${lo}`); u.searchParams.set("searchRegion", `${la + 0.35},${lo + 0.55},${la - 0.35},${lo - 0.55}`); }
  let r = await fetch(u, { headers: { Authorization: "Bearer " + (await appleToken(envRaw)) } });
  if (r.status === 401) { AMT = null; r = await fetch(u, { headers: { Authorization: "Bearer " + (await appleToken(envRaw)) } }); }
  if (!r.ok) return json({ ok: false, error: "apple " + r.status }, 200, cors);
  const j = await r.json();
  return json({ ok: true, r: (j.results || []).slice(0, 15).map((x) => ({ la: x.coordinate && x.coordinate.latitude, lo: x.coordinate && x.coordinate.longitude, nm: x.name, ad: (x.formattedAddressLines || []).slice(0, 2).join(", "), ct: x.structuredAddress && x.structuredAddress.locality || "" })) }, 200, cors);
}

async function mapkitToken(envRaw, req, cors) {
  if (!envRaw.APPLE_P8 || !envRaw.APPLE_TEAM_ID || !envRaw.APPLE_KEY_ID) return json({ ok: false, error: "nokey" }, 200, cors);
  const SA = JSON.parse(envRaw.FIREBASE_SA);
  try { await verifyIdToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), SA.project_id); } catch { return json({ error: "auth" }, 401, cors); }
  const origin = req.headers.get("Origin") || "", ok = ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.squad-64cd5\.web\.app$/.test(origin);
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: "ES256", kid: envRaw.APPLE_KEY_ID, typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: envRaw.APPLE_TEAM_ID, iat: now, exp: now + 3600, origin: ok ? origin : ORIGINS[0] }));
  const pem = String(envRaw.APPLE_P8).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + claim)));
  return json({ ok: true, token: `${head}.${claim}.${sig}` }, 200, cors);
}

export default {
  async scheduled(ev, envRaw, ctx) { ctx.waitUntil(qrClean(envRaw).catch(() => {})); ctx.waitUntil(launchMail(envRaw).catch(() => {})); ctx.waitUntil(liveStart(envRaw).catch((e) => logEv({ SA: JSON.parse(envRaw.FIREBASE_SA), PID: JSON.parse(envRaw.FIREBASE_SA).project_id }, { kind: "live", err: String(e.message || e).slice(0, 120) }))); ctx.waitUntil(reminders(envRaw).catch((e) => logEv({ SA: JSON.parse(envRaw.FIREBASE_SA), PID: JSON.parse(envRaw.FIREBASE_SA).project_id }, { kind: "rem", err: e.message }))); },
  async fetch(req, envRaw, ctx) {
    const origin = req.headers.get("Origin") || "", allow = ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.squad-64cd5\.web\.app$/.test(origin);
    const cors = { "Access-Control-Allow-Origin": allow ? origin : ORIGINS[0], "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/ics") return ics(url.searchParams);
    if (req.method === "GET" && url.pathname.startsWith("/av/")) return avatar(envRaw, url.pathname.slice(4));
    if (req.method === "GET" && url.pathname === "/lp") return linkPreview(url.searchParams.get("u") || "", cors, ctx);
    if (req.method === "GET" && url.pathname === "/geo") { const c = req.cf || {}; return json(c.latitude ? { la: +c.latitude, lo: +c.longitude } : {}, 200, cors); }
    if (req.method === "GET") return json({ ok: true, app: "squad-push" }, 200, cors);
    if (req.method === "POST" && url.pathname === "/ask") {
      let env0; try { const SA = JSON.parse(envRaw.FIREBASE_SA); env0 = { SA, PID: SA.project_id }; } catch { return json({ error: "config" }, 500, cors); }
      try { const b = await req.json(), r = await askAct(env0, b.t, String(b.a || "")); return json(r, r.ok ? 200 : 400, cors); } catch (e) { return json({ ok: false, error: String(e.message || e).slice(0, 80) }, 500, cors); }
    }
    if (req.method === "POST" && url.pathname.startsWith("/qr/")) {
      let envq; try { const SA = JSON.parse(envRaw.FIREBASE_SA); envq = { SA, PID: SA.project_id }; } catch { return json({ error: "config" }, 500, cors); }
      try { return await qrApi(envq, url.pathname, req, cors); } catch (e) { return json({ error: String(e.message || e).slice(0, 80) }, 500, cors); }
    }
    if (req.method === "POST" && url.pathname === "/mapkit") { try { return await mapkitToken(envRaw, req, cors); } catch (e) { return json({ ok: false, error: String(e.message || e).slice(0, 60) }, 200, cors); } }
    if (req.method === "POST" && url.pathname === "/places") { try { return await places(envRaw, req, cors); } catch (e) { return json({ ok: false, error: String(e.message || e).slice(0, 60) }, 200, cors); } }
    if (req.method === "POST" && url.pathname === "/stt") return stt(envRaw, req, cors);
    if (req.method !== "POST" || url.pathname !== "/notify") return json({ error: "not found" }, 404, cors);
    let env;
    try { const SA = JSON.parse(envRaw.FIREBASE_SA); env = { SA, PID: SA.project_id, SELF: url.origin }; } catch { return json({ error: "config" }, 500, cors); }
    try {
      const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const uid = await verifyIdToken(tok, env.PID);
      const body = await req.json();
      if (body.kind === "test") {
        const db = fs(env);
        const n = await notify(env, db, [uid], null, () => ["🔔 Squad – test", "Powiadomienia działają! ✓"], "/me");
        const r = { sent: n, toks: env.stats.toks, errs: env.stats.errs };
        ctx.waitUntil(logEv(env, { kind: "test", from: uid.slice(0, 8), sent: n, to: 1, toks: env.stats.toks, errs: env.stats.errs.join(" | ") }));
        return json(r, 200, cors);
      }
      ctx.waitUntil(handle(env, uid, body).then((n) => logEv(env, { kind: body.kind, code: body.code, from: uid.slice(0, 8), sent: n || 0, to: env.stats ? env.stats.to : 0, toks: env.stats ? env.stats.toks : 0, errs: env.stats ? env.stats.errs.join(" | ") : (env.why || "brak odbiorców / odrzucone") })).catch((e) => logEv(env, { kind: body.kind, code: body.code, from: uid.slice(0, 8), err: e.message })));
      return json({ ok: true }, 202, cors);
    } catch (e) { return json({ error: "auth" }, 401, cors); }
  },
};
