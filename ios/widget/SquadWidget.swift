import WidgetKit
import SwiftUI
import AppIntents
import UIKit
import ImageIO

// Widżet Squad: najbliższy drop z odliczaniem. Dane zapisuje aplikacja (wtyczka SquadWidget) w App Group.
private let appGroup = "group.com.cubemobilegames.squad"
private let siteURL = "https://squad-64cd5.web.app"

struct WDrop: Codable, Identifiable {
    let id: String
    let t: String      // tytuł
    let ts: Double     // start (ms)
    let pl: String?    // miejsce
    let e: String      // emoji kategorii
    let c1: String     // kolory motywu
    let c2: String
    let r: String?     // rola: host / in / late
    let n: Int?        // ile osób „in”
    let ph: String?    // zdjęcie dropa (ścieżka na stronie, np. /ph/sport7.webp)
    var start: Date { Date(timeIntervalSince1970: ts / 1000) }
}

struct WEntry: TimelineEntry {
    let date: Date
    let drops: [WDrop]
    var photos: [String: UIImage] = [:]
}

/// Zdjęcia dropów: pobierane do Caches rozszerzenia, dekodowane jako miniatury (limit pamięci widżetu).
private func photoFile(_ ph: String) -> URL {
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    return dir.appendingPathComponent("swp" + ph.replacingOccurrences(of: "/", with: "_"))
}

private func loadPhoto(_ ph: String?) -> UIImage? {
    guard let ph = ph, !ph.isEmpty else { return nil }
    guard let src = CGImageSourceCreateWithURL(photoFile(ph) as CFURL, nil) else { return nil }
    let opts: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 640,
    ]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    return UIImage(cgImage: cg)
}

private func loadPhotos(_ drops: [WDrop]) -> [String: UIImage] {
    var out: [String: UIImage] = [:]
    for d in drops.prefix(3) {
        if let p = d.ph, out[p] == nil, let im = loadPhoto(p) { out[p] = im }
    }
    return out
}

private func fetchPhotos(_ drops: [WDrop], done: @escaping () -> Void) {
    let group = DispatchGroup()
    for d in drops.prefix(3) {
        guard let ph = d.ph, !ph.isEmpty, !FileManager.default.fileExists(atPath: photoFile(ph).path),
              let url = URL(string: siteURL + ph) else { continue }
        group.enter()
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            if let data = data, let http = resp as? HTTPURLResponse, http.statusCode == 200, data.count > 100 {
                try? data.write(to: photoFile(ph), options: .atomic)
            }
            group.leave()
        }.resume()
    }
    group.notify(queue: .main, execute: done)
}

private func loadDrops(now: Date) -> [WDrop] {
    guard let data = UserDefaults(suiteName: appGroup)?.data(forKey: "drops"),
          let all = try? JSONDecoder().decode([WDrop].self, from: data) else { return [] }
    return all.filter { $0.start.addingTimeInterval(2 * 3600) > now }.sorted { $0.ts < $1.ts }
}

/// Język z listy preferowanych języków systemu (Locale.current w rozszerzeniu zależy od lokalizacji zawartych w pakiecie i potrafi zwrócić angielski).
private let lang: String = {
    let p = (Locale.preferredLanguages.first ?? "en").lowercased()
    let c = String(p.prefix(2))
    return ["pl", "en", "es", "de", "fr", "it", "cs", "uk", "pt", "ru", "hu"].contains(c) ? c : "en"
}()
private let loc = Locale(identifier: Locale.preferredLanguages.first ?? "en")
private let STR: [String: [String: String]] = [
    "pre": ["pl": "za", "en": "in", "es": "en", "de": "in", "fr": "dans", "it": "tra", "cs": "za", "uk": "через", "pt": "em", "ru": "через", "hu": ""],
    "live": ["pl": "TERAZ", "en": "NOW", "es": "AHORA", "de": "JETZT", "fr": "ICI", "it": "ORA", "cs": "TEĎ", "uk": "ЗАРАЗ", "pt": "AGORA", "ru": "СЕЙЧАС", "hu": "MOST"],
    "todayUp": ["pl": "DZISIAJ", "en": "TODAY", "es": "HOY", "de": "HEUTE", "fr": "AUJ.", "it": "OGGI", "cs": "DNES", "uk": "СЬОГОДНІ", "pt": "HOJE", "ru": "СЕГОДНЯ", "hu": "MA"],
    "around": ["pl": "w okolicy", "en": "nearby", "es": "cerca", "de": "in der Nähe", "fr": "à proximité", "it": "nelle vicinanze", "cs": "v okolí", "uk": "поблизу", "pt": "por perto", "ru": "рядом", "hu": "a közelben"],
    "going": ["pl": "w drodze", "en": "going", "es": "van", "de": "dabei", "fr": "partants", "it": "in arrivo", "cs": "jde", "uk": "йдуть", "pt": "vão", "ru": "идут", "hu": "jön"],
    "newDrop": ["pl": "Nowy drop", "en": "New drop", "es": "Nuevo drop", "de": "Neuer Drop", "fr": "Nouveau drop", "it": "Nuovo drop", "cs": "Nový drop", "uk": "Новий дроп", "pt": "Novo drop", "ru": "Новый дроп", "hu": "Új drop"],
    "next": ["en": "Next", "pl": "Następny", "es": "Siguiente", "de": "Nächster", "fr": "Suivant", "it": "Prossimo", "cs": "Další", "uk": "Наступний", "pt": "Próximo", "ru": "Следующий", "hu": "Következő"],
    "now": ["pl": "TRWA TERAZ", "en": "HAPPENING NOW", "es": "EN CURSO", "de": "LÄUFT JETZT", "fr": "EN COURS", "it": "IN CORSO", "cs": "PROBÍHÁ", "uk": "ТРИВАЄ ЗАРАЗ", "pt": "A DECORRER", "ru": "ИДЁТ СЕЙЧАС", "hu": "ZAJLIK"],
    "none": ["pl": "Brak nadchodzących dropów", "en": "No upcoming drops", "es": "No hay drops próximos", "de": "Keine anstehenden Drops", "fr": "Aucun drop à venir", "it": "Nessun drop in arrivo", "cs": "Žádné nadcházející dropy", "uk": "Немає майбутніх дропів", "pt": "Sem drops a seguir", "ru": "Нет предстоящих дропов", "hu": "Nincs közelgő drop"],
    "noneHint": ["pl": "Stwórz drop i zbierz ekipę ✨", "en": "Create a drop and get the crew ✨", "es": "Crea un drop y reúne a la crew ✨", "de": "Erstelle einen Drop und trommle die Crew zusammen ✨", "fr": "Crée un drop et rassemble la team ✨", "it": "Crea un drop e raduna la crew ✨", "cs": "Vytvoř drop a svolej partu ✨", "uk": "Створи дроп і зібери компанію ✨", "pt": "Cria um drop e junta a malta ✨", "ru": "Создай дроп и собери компанию ✨", "hu": "Hozz létre egy dropot és hívd a csapatot ✨"],
    "starts": ["pl": "ZA", "en": "IN", "es": "EN", "de": "IN", "fr": "DANS", "it": "TRA", "cs": "ZA", "uk": "ЧЕРЕЗ", "pt": "EM", "ru": "ЧЕРЕЗ", "hu": "MÚLVA"],
    "host": ["pl": "TWÓJ DROP", "en": "YOUR DROP", "es": "TU DROP", "de": "DEIN DROP", "fr": "TON DROP", "it": "IL TUO DROP", "cs": "TVŮJ DROP", "uk": "ТВІЙ ДРОП", "pt": "O TEU DROP", "ru": "ТВОЙ ДРОП", "hu": "A TE DROPOD"],
    "today": ["pl": "Dziś", "en": "Today", "es": "Hoy", "de": "Heute", "fr": "Aujourd'hui", "it": "Oggi", "cs": "Dnes", "uk": "Сьогодні", "pt": "Hoje", "ru": "Сегодня", "hu": "Ma"],
    "tomorrow": ["pl": "Jutro", "en": "Tomorrow", "es": "Mañana", "de": "Morgen", "fr": "Demain", "it": "Domani", "cs": "Zítra", "uk": "Завтра", "pt": "Amanhã", "ru": "Завтра", "hu": "Holnap"],
    "more": ["pl": "Więcej dropów wkrótce", "en": "More drops soon", "es": "Más drops pronto", "de": "Bald mehr Drops", "fr": "Bientôt d'autres drops", "it": "Presto altri drop", "cs": "Brzy další dropy", "uk": "Незабаром більше дропів", "pt": "Mais drops em breve", "ru": "Скоро больше дропов", "hu": "Hamarosan több drop"],
    "post": ["en": "", "hu": "múlva"],
    "desc": ["pl": "Najbliższy drop z odliczaniem.", "en": "Your next drop with a countdown.", "es": "Tu próximo drop con cuenta atrás.", "de": "Dein nächster Drop mit Countdown.", "fr": "Ton prochain drop avec compte à rebours.", "it": "Il tuo prossimo drop con conto alla rovescia.", "cs": "Tvůj nejbližší drop s odpočtem.", "uk": "Твій найближчий дроп з відліком.", "pt": "O teu próximo drop com contagem decrescente.", "ru": "Твой ближайший дроп с обратным отсчётом.", "hu": "A következő dropod visszaszámlálással."],
]
private func tr(_ k: String) -> String { STR[k]?[lang] ?? STR[k]?["en"] ?? k }
private enum Tx {
    static var now: String { tr("now") }
    static var none: String { tr("none") }
    static var noneHint: String { tr("noneHint") }
    static var starts: String { tr("starts") }
    static var host: String { tr("host") }
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> WEntry {
        WEntry(date: Date(), drops: [WDrop(id: "x", t: "Skate session", ts: Date().addingTimeInterval(5400).timeIntervalSince1970 * 1000, pl: "West Skatepark", e: "🛹", c1: "#7c3aed", c2: "#ec4899", r: "host", n: 3, ph: nil)])
    }
    func getSnapshot(in context: Context, completion: @escaping (WEntry) -> Void) {
        if context.isPreview { completion(placeholder(in: context)); return }
        let d = loadDrops(now: Date())
        completion(WEntry(date: Date(), drops: d, photos: loadPhotos(d)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<WEntry>) -> Void) {
        let now = Date()
        let drops = loadDrops(now: now)
        var dates: [Date] = [now]
        for d in drops.prefix(4) {
            if d.start > now { dates.append(d.start) }
            let end = d.start.addingTimeInterval(2 * 3600)
            if end > now { dates.append(end) }
        }
        let when = Array(Set(dates)).sorted().prefix(8)
        fetchPhotos(drops) {
            let photos = loadPhotos(drops)
            let entries = when.map { t in WEntry(date: t, drops: drops.filter { $0.start.addingTimeInterval(2 * 3600) > t }, photos: photos) }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(20 * 60))))
        }
    }
}

extension Color {
    init(hex: String) {
        var s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

private let ink = Color(red: 0.09, green: 0.09, blue: 0.12)
private let night = Color(red: 0.043, green: 0.043, blue: 0.071)

extension View {
    @ViewBuilder func widgetBG<B: View>(_ b: B) -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) { b }
        } else {
            self.padding(14).background(b)
        }
    }
}

private func dayLabel(_ d: Date) -> String {
    let f = DateFormatter()
    f.locale = loc
    let cal = Calendar.current
    f.dateFormat = "HH:mm"
    let time = f.string(from: d)
    if cal.isDateInToday(d) { return tr("today") + " " + time }
    if cal.isDateInTomorrow(d) { return tr("tomorrow") + " " + time }
    f.setLocalizedDateFormatFromTemplate("EEE d MMM")
    return f.string(from: d) + " · " + time
}

/// Odliczanie: <24 h – żywy zegar, później data.
struct CountdownText: View {
    let drop: WDrop
    let now: Date
    var body: some View {
        if drop.start <= now {
            Text(Tx.now)
        } else if drop.start.timeIntervalSince(now) < 24 * 3600 {
            Text(drop.start, style: .timer).monospacedDigit()
        } else {
            Text(dayLabel(drop.start))
        }
    }
}

private let fallbackA = Color(red: 0.165, green: 0.247, blue: 0.478)
private let fallbackB = Color(red: 0.043, green: 0.043, blue: 0.071)

/// Zdjęcie dropa albo gradient zapasowy z kolorów motywu.
struct DropPhoto: View {
    let d: WDrop?
    let photos: [String: UIImage]
    var body: some View {
        if let p = d?.ph, let im = photos[p] {
            Image(uiImage: im).resizable().scaledToFill()
        } else {
            LinearGradient(gradient: Gradient(colors: [d.map { Color(hex: $0.c1) } ?? fallbackA, d.map { Color(hex: $0.c2) } ?? fallbackB]),
                           startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}

/// „+” z małego widżetu: iOS 17+ uruchamia aplikację i zapisuje znacznik, który aplikacja odczytuje (małe widżety nie obsługują Link).
@available(iOS 17.0, *)
struct NewDropIntent: AppIntent {
    static let title: LocalizedStringResource = "New drop"
    static let openAppWhenRun: Bool = true
    func perform() async throws -> some IntentResult {
        UserDefaults(suiteName: appGroup)?.set(true, forKey: "pendingNew")
        return .result()
    }
}

/// Szklany plus (półprzezroczyste kółko z jasną obwódką).
struct PlusGlyph: View {
    let size: CGFloat
    var body: some View {
        ZStack {
            Circle().fill(Color.black.opacity(0.32))
            Circle().stroke(Color.white.opacity(0.25), lineWidth: 1)
            Image(systemName: "plus").font(.system(size: size * 0.52, weight: .bold)).foregroundColor(.white)
        }
        .frame(width: size, height: size)
    }
}

struct PlusButton: View {
    let size: CGFloat
    var body: some View {
        if #available(iOS 17.0, *) {
            Button(intent: NewDropIntent()) { PlusGlyph(size: size) }.buttonStyle(.plain)
        } else {
            PlusGlyph(size: size)
        }
    }
}

/// „za 42 min” (żywo), w dniu startu; później data.
struct RelText: View {
    let d: WDrop
    let now: Date
    var body: some View {
        if d.start <= now {
            Text(tr("live"))
        } else if d.start.timeIntervalSince(now) < 24 * 3600 {
            let post = tr("post")
            Text(tr("pre") + " ") + Text(d.start, style: .relative) + Text(post.isEmpty ? "" : " " + post)
        } else {
            Text(dayLabel(d.start))
        }
    }
}

/// Szklana pigułka z czasem do startu.
struct TimeChip: View {
    let d: WDrop
    let now: Date
    let size: CGFloat
    var maxW: CGFloat = 400
    var body: some View {
        RelText(d: d, now: now)
            .font(.system(size: size, weight: .bold, design: .rounded)).foregroundColor(.white)
            .lineLimit(1).minimumScaleFactor(0.5).allowsTightening(true)
            .frame(maxWidth: maxW, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(Capsule().fill(Color.black.opacity(0.32)))
            .overlay(Capsule().stroke(Color.white.opacity(0.25), lineWidth: 1))
    }
}

private func hhmm(_ d: Date) -> String {
    let f = DateFormatter(); f.locale = loc; f.dateFormat = "HH:mm"; return f.string(from: d)
}

struct SmallA: View {
    let d: WDrop?
    let now: Date
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                if let d = d { TimeChip(d: d, now: now, size: 12) }
                Spacer(minLength: 4)
                PlusButton(size: 38)
            }
            Spacer(minLength: 2)
            if let d = d {
                Text(d.t).font(.system(size: 16, weight: .bold, design: .rounded)).foregroundColor(.white).lineLimit(1)
                let sub = hhmm(d.start) + ((d.pl ?? "").isEmpty ? "" : " · " + (d.pl ?? ""))
                Text(sub).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundColor(Color.white.opacity(0.8)).lineLimit(1)
            } else {
                Text(Tx.none).font(.system(size: 15, weight: .bold, design: .rounded)).foregroundColor(.white).lineLimit(2)
                Text(Tx.noneHint).font(.system(size: 11, weight: .semibold, design: .rounded)).foregroundColor(Color.white.opacity(0.8)).lineLimit(2)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// Tło małego widżetu: zdjęcie na całość + ciemniejszy dół pod tekst.
struct SmallBG: View {
    let d: WDrop?
    let photos: [String: UIImage]
    var body: some View {
        ZStack {
            DropPhoto(d: d, photos: photos)
            LinearGradient(gradient: Gradient(stops: [
                .init(color: Color.black.opacity(0), location: 0.38),
                .init(color: Color.black.opacity(0.78), location: 1.0),
            ]), startPoint: .top, endPoint: .bottom)
        }
    }
}

private func medSub(_ f: WDrop) -> String {
    let pl = f.pl ?? ""
    let n = f.n ?? 0
    if n <= 0 { return pl }
    let g = String(n) + " " + tr("going")
    return pl.isEmpty ? g : pl + " · " + g
}

struct MediumA: View {
    let drops: [WDrop]
    let photos: [String: UIImage]
    let now: Date
    @Environment(\.colorScheme) var scheme
    var body: some View {
        let dark = scheme == .dark
        let fg = dark ? Color.white : Color(red: 0.067, green: 0.067, blue: 0.078)
        let fg2 = dark ? Color.white.opacity(0.7) : Color(red: 0.067, green: 0.067, blue: 0.078).opacity(0.7)
        let sep = dark ? Color.white.opacity(0.13) : Color.black.opacity(0.10)
        let f = drops.first
        let g = drops.count > 1 ? drops[1] : nil
        HStack(spacing: 14) {
            ZStack(alignment: .topLeading) {
                DropPhoto(d: f, photos: photos)
                if let f = f { TimeChip(d: f, now: now, size: 11, maxW: 78).padding(8) }
            }
            .frame(width: 112)
            .frame(maxHeight: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            if let f = f {
                Link(destination: URL(string: siteURL + "/d/" + f.id)!) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tr("next")).font(.system(size: 11, weight: .bold, design: .rounded)).foregroundColor(fg2).lineLimit(1)
                        Text(hhmm(f.start)).font(.system(size: 32, weight: .bold, design: .rounded)).foregroundColor(fg).lineLimit(1).minimumScaleFactor(0.6)
                        Text(f.t).font(.system(size: 15, weight: .bold, design: .rounded)).foregroundColor(fg).lineLimit(1)
                        let sub = medSub(f)
                        if !sub.isEmpty {
                            Text(sub).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundColor(fg2).lineLimit(1)
                        }
                        if let g = g {
                            Rectangle().fill(sep).frame(height: 1).padding(.vertical, 7)
                            HStack(spacing: 8) {
                                DropPhoto(d: g, photos: photos)
                                    .frame(width: 30, height: 30)
                                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(g.t).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundColor(fg).lineLimit(1)
                                    Text(dayLabel(g.start)).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundColor(fg2).lineLimit(1)
                                }
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                }
            } else {
                VStack(alignment: .leading, spacing: 3) {
                    Text(Tx.none).font(.system(size: 15, weight: .bold, design: .rounded)).foregroundColor(fg).lineLimit(2)
                    Text(Tx.noneHint).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundColor(fg2).lineLimit(2)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
        }
    }
}

/// Tło średniego widżetu: szklany tint (system nie pozwala widżetowi rozmywać tapety – to półprzezroczysty gradient).
struct GlassBG: View {
    @Environment(\.colorScheme) var scheme
    var body: some View {
        if scheme == .dark {
            LinearGradient(gradient: Gradient(colors: [Color(red: 0.118, green: 0.125, blue: 0.157), Color(red: 0.055, green: 0.059, blue: 0.078)]),
                           startPoint: .topLeading, endPoint: .bottomTrailing)
        } else {
            LinearGradient(gradient: Gradient(colors: [Color.white, Color(red: 0.941, green: 0.945, blue: 0.965)]),
                           startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}

struct SquadWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: WEntry
    var body: some View {
        let f = entry.drops.first
        if family == .systemSmall {
            SmallA(d: f, now: entry.date)
                .widgetBG(SmallBG(d: f, photos: entry.photos))
                .widgetURL(URL(string: siteURL + (f.map { "/d/" + $0.id } ?? "/new")))
        } else {
            MediumA(drops: entry.drops, photos: entry.photos, now: entry.date)
                .widgetBG(GlassBG())
        }
    }
}

struct SquadWidget: Widget {
    let kind = "SquadWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            SquadWidgetView(entry: entry)
        }
        .configurationDisplayName("Squad")
        .description(Text(tr("desc")))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct SquadWidgetBundle: WidgetBundle {
    var body: some Widget {
        SquadWidget()
        if #available(iOS 16.2, *) { SquadLiveActivity() }
        if #available(iOS 16.2, *) { SquadWeekActivity() }
    }
}
